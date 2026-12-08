import type { FastifyInstance, FastifyReply } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { type Db } from '../db/index.js';
import { HttpError, parse, requireUser } from '../http.js';
import { imageType } from '../images.js';
import { idParam } from './projects.js';

export const MAX_BACKGROUND_BYTES = 20 * 1024 * 1024;

/** Bild ausliefern (Typ aus der DB, die beim Hochladen per Magic Bytes geprüft wurde). */
export async function sendPlanImage(db: Db, planId: string, reply: FastifyReply) {
  const row = await db
    .selectFrom('plan_images')
    .select(['data', 'mime'])
    .where('plan_id', '=', planId)
    .executeTakeFirst();
  if (!row) throw new HttpError(404, 'not_found');
  return reply.header('Cache-Control', 'private, no-cache').type(row.mime).send(row.data);
}

/** Lageplan-Bild eines Plans für einen neuen Plan übernehmen (Kopie, Wiederherstellen; die Lage steckt im Inhalt). */
export const copyPlanImage = (db: Db, fromPlanId: string, toPlanId: string) =>
  db
    .insertInto('plan_images')
    .columns(['plan_id', 'data', 'mime'])
    .expression((eb) =>
      eb
        .selectFrom('plan_images')
        .select([sql<string>`${toPlanId}::uuid`.as('plan_id'), 'data', 'mime'])
        .where('plan_id', '=', fromPlanId),
    )
    .execute();

/** Lageplan (PNG/JPEG) als Hintergrund eines Plans; PDFs rechnet der Browser vorher in ein Bild um. */
export async function backgroundRoutes(app: FastifyInstance, { db }: { db: Db }) {
  for (const type of ['image/png', 'image/jpeg'])
    app.addContentTypeParser(
      type,
      { parseAs: 'buffer', bodyLimit: MAX_BACKGROUND_BYTES },
      (_req, body, done) => done(null, body),
    );

  /** Ändern nur mit eigener Bearbeitungssperre – wie der Planinhalt (ein Bearbeiter je Plan). */
  const requireLock = async (id: string, userId: string, query: unknown) => {
    // wie beim Speichern: nur das Editor-Fenster mit der Sperre (nicht ein älteres desselben Nutzers)
    const { token } = parse(z.object({ token: z.string().min(16).max(64) }), query);
    const plan = await db
      .selectFrom('plans')
      .select(['status', 'locked_by', 'lock_token', 'lock_expires_at'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    if (plan.status !== 'active') throw new HttpError(409, 'not_active');
    if (
      plan.locked_by !== userId ||
      plan.lock_token !== token ||
      !plan.lock_expires_at ||
      plan.lock_expires_at < new Date()
    )
      throw new HttpError(423, 'not_locked');
  };

  app.put('/api/plans/:id/background-image', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = req.body;
    const mime = Buffer.isBuffer(body) ? imageType(body) : undefined;
    if (!mime) throw new HttpError(400, 'image_type');
    await requireLock(id, user.id, req.query);
    await db
      .insertInto('plan_images')
      .values({ plan_id: id, data: body as Buffer, mime })
      .onConflict((oc) =>
        oc.column('plan_id').doUpdateSet({ data: body as Buffer, mime, updated_at: new Date() }),
      )
      .execute();
    return { ok: true };
  });

  app.get('/api/plans/:id/background-image', async (req, reply) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    return sendPlanImage(db, id, reply);
  });

  app.delete('/api/plans/:id/background-image', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    await requireLock(id, user.id, req.query);
    await db.deleteFrom('plan_images').where('plan_id', '=', id).execute();
    return { ok: true };
  });
}
