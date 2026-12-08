import type { FastifyInstance } from 'fastify';
import { sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { audit, type DB, type Db } from '../db/index.js';
import { HttpError, parse, requireUser } from '../http.js';
import { idParam } from './projects.js';
import { copyPlanImage } from './background.js';

/** Dauer der Bearbeitungssperre; der Editor verlängert sie alle 30 s (Heartbeat) und beim Speichern */
export const LOCK_SECONDS = 90;

/** so viele Zwischenstände je Plan bleiben erhalten (die ältesten fallen weg) */
export const KEEP_VERSIONS = 50;

const versionParams = z.object({ id: z.uuid(), vid: z.uuid() });

/**
 * Aktuellen Stand eines Plans als Zwischenstand ablegen – nur, wenn `userId` die Sperre mit `lockToken` hält,
 * die erwartete `version` vorliegt, der Plan Elemente hat und der letzte Zwischenstand älter als
 * `intervalMs` ist. Gibt zurück, ob abgelegt wurde.
 */
export async function snapshotPlan(
  trx: Transaction<DB> | Db,
  planId: string,
  userId: string,
  lockToken: string,
  version: number,
  intervalMs: number,
): Promise<boolean> {
  const res = await trx
    .insertInto('plan_versions')
    .columns(['plan_id', 'content', 'content_at', 'user_id'])
    .expression((eb) =>
      eb
        .selectFrom('plans')
        .select(['id', 'content', 'updated_at', sql<string>`${userId}::uuid`.as('user_id')])
        .where('id', '=', planId)
        .where('version', '=', version)
        .where('locked_by', '=', userId)
        .where('lock_token', '=', lockToken)
        .where('lock_expires_at', '>', sql<Date>`now()`)
        .where(sql<boolean>`jsonb_array_length(content->'features'->'features') > 0`)
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom('plan_versions as v')
                .select('v.id')
                .whereRef('v.plan_id', '=', 'plans.id')
                .where(
                  'v.created_at',
                  '>',
                  sql<Date>`now() - make_interval(secs => ${intervalMs / 1000})`,
                ),
            ),
          ),
        ),
    )
    .executeTakeFirst();
  if (!Number(res.numInsertedOrUpdatedRows)) return false;
  // nur die neuesten KEEP_VERSIONS behalten
  await trx
    .deleteFrom('plan_versions')
    .where('plan_id', '=', planId)
    .where('id', 'not in', (eb) =>
      eb
        .selectFrom('plan_versions')
        .select('id')
        .where('plan_id', '=', planId)
        .orderBy('created_at', 'desc')
        .limit(KEEP_VERSIONS),
    )
    .execute();
  return true;
}

/** Versionsverlauf: Zwischenstände ansehen, wiederherstellen oder als neuen Plan öffnen. */
export async function versionRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/plans/:id/versions', async (req) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const versions = await db
      .selectFrom('plan_versions')
      .leftJoin('users', 'users.id', 'plan_versions.user_id')
      .select([
        'plan_versions.id',
        'plan_versions.content_at',
        'users.name as user_name',
        sql<number>`jsonb_array_length(plan_versions.content->'features'->'features')`.as(
          'elements',
        ),
      ])
      .where('plan_versions.plan_id', '=', id)
      .orderBy('plan_versions.created_at', 'desc')
      .execute();
    return { versions };
  });

  // Stand zurückholen: nur mit eigener Sperre; der aktuelle Stand wird vorher selbst ein Zwischenstand
  app.post('/api/plans/:id/versions/:vid/restore', async (req) => {
    const user = requireUser(req);
    const { id, vid } = parse(versionParams, req.params);
    const body = parse(
      z.object({ version: z.number().int().positive(), lockToken: z.string().min(16).max(64) }),
      req.body,
    );
    return db.transaction().execute(async (trx) => {
      const src = await trx
        .selectFrom('plan_versions')
        .select('content')
        .where('id', '=', vid)
        .where('plan_id', '=', id)
        .executeTakeFirst();
      if (!src) throw new HttpError(404, 'not_found');
      await snapshotPlan(trx, id, user.id, body.lockToken, body.version, 0);
      const saved = await trx
        .updateTable('plans')
        .set({
          content: src.content,
          version: sql`version + 1`,
          updated_at: new Date(),
          lock_expires_at: sql`now() + make_interval(secs => ${LOCK_SECONDS})`, // wie beim Speichern
        })
        .where('id', '=', id)
        .where('version', '=', body.version)
        .where('locked_by', '=', user.id)
        .where('lock_token', '=', body.lockToken)
        .where('lock_expires_at', '>', sql<Date>`now()`)
        .where('status', '=', 'active')
        .returning('version')
        .executeTakeFirst();
      if (!saved) throw new HttpError(409, 'version_conflict');
      await audit(trx, user.id, 'version_restored', { planId: id, versionId: vid });
      return { version: saved.version };
    });
  });

  // Stand als neuen Plan im selben Projekt öffnen (überschreibt nichts)
  app.post('/api/plans/:id/versions/:vid/copy', async (req, reply) => {
    const user = requireUser(req);
    const { id, vid } = parse(versionParams, req.params);
    const { label } = parse(z.object({ label: z.string().trim().min(1).max(60) }), req.body ?? {});
    const src = await db
      .selectFrom('plan_versions')
      .innerJoin('plans', 'plans.id', 'plan_versions.plan_id')
      .select([
        'plan_versions.content',
        'plans.name',
        'plans.project_id',
        'plans.background',
        'plans.responsible_user_id',
      ])
      .where('plan_versions.id', '=', vid)
      .where('plan_versions.plan_id', '=', id)
      .executeTakeFirst();
    if (!src) throw new HttpError(404, 'not_found');
    const plan = await db
      .insertInto('plans')
      .values({
        project_id: src.project_id,
        name: `${src.name} (${label})`.slice(0, 100),
        background: src.background,
        content: src.content,
        responsible_user_id: src.responsible_user_id,
        created_by: user.id,
      })
      .returning(['id', 'name'])
      .executeTakeFirstOrThrow();
    // shortcut: Lageplan-Bild im aktuellen Stand (nicht je Zwischenstand gesichert), wie beim Export
    await copyPlanImage(db, id, plan.id);
    return reply.code(201).send({ plan });
  });
}
