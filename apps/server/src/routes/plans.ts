import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, name, parse, requireAdmin, requireUser, type User } from '../http.js';
import { imageType } from '../images.js';
import { snapshotPlan } from './versions.js';
import { idParam, statusFields } from './projects.js';

const LOCK_SECONDS = 90; // Heartbeat des Editors alle 30 s
const MAX_CONTENT_BYTES = 5 * 1024 * 1024;

const lonLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const blankSize = z.object({
  widthM: z.number().min(1).max(5000),
  lengthM: z.number().min(1).max(5000),
});
// Prüfung des Plan-Inhalts: Struktur und bekannte Feature-Arten; Detailwerte stellt der Editor dar
// (Texte nur im Canvas bzw. von React maskiert, daher kein HTML-Risiko).
export const feature = z.looseObject({
  type: z.literal('Feature'),
  geometry: z.looseObject({ type: z.enum(['Point', 'LineString', 'Polygon']) }),
  properties: z.looseObject({
    kind: z.enum(['sign', 'signLine', 'line', 'area', 'text', 'point']),
    text: z.string().max(1000).optional(),
    label: z.string().max(200).optional(),
  }),
});
const content = z.looseObject({
  schemaVersion: z.literal(1),
  view: z
    .looseObject({ center: lonLat, zoom: z.number().min(0).max(25), rotation: z.number() })
    .optional(),
  blankSize: blankSize.optional(),
  features: z.object({
    type: z.literal('FeatureCollection'),
    features: z.array(feature).max(20_000),
  }),
});

const createBody = z.object({
  projectId: z.uuid(),
  name,
  background: z.enum(['map', 'blank']),
  blankSize: blankSize.optional(),
  view: z.object({ center: lonLat, zoom: z.number().min(0).max(25) }).optional(),
});

const token = z.string().min(16).max(64);
const tokenBody = z.object({ token });

const PLAN_COLUMNS = [
  'id',
  'project_id',
  'name',
  'background',
  'status',
  'version',
  'responsible_user_id',
  'updated_at',
] as const;

export async function planRoutes(
  app: FastifyInstance,
  { db, versionIntervalMs }: { db: Db; versionIntervalMs: number },
) {
  /** mine = diese Editor-Instanz hält die Sperre (gleicher Nutzer und gleiches Token). */
  const lockState = async (id: string, user: User, lockToken?: string) => {
    const row = await db
      .selectFrom('plans')
      .leftJoin('users', 'users.id', 'plans.locked_by')
      .select([
        'plans.locked_by',
        'plans.lock_token',
        'plans.lock_expires_at',
        'plans.version',
        'users.name',
      ])
      .where('plans.id', '=', id)
      .executeTakeFirst();
    if (!row) throw new HttpError(404, 'not_found');
    const active =
      !!row.locked_by && !!row.lock_expires_at && row.lock_expires_at.getTime() > Date.now();
    const mine = active && row.locked_by === user.id && row.lock_token === lockToken;
    return {
      mine,
      byName: active && !mine ? row.name : null,
      expiresAt: row.lock_expires_at,
      // Stand des Plans: wer die Sperre neu bekommt, merkt so, ob seine geladene Fassung veraltet ist
      version: row.version,
    };
  };

  app.post('/api/plans', async (req, reply) => {
    const user = requireUser(req);
    const body = parse(createBody, req.body);
    if (body.background === 'blank' && !body.blankSize) throw new HttpError(400, 'invalid');
    const project = await db
      .selectFrom('projects')
      .select('status')
      .where('id', '=', body.projectId)
      .executeTakeFirst();
    if (!project || project.status === 'deleted') throw new HttpError(404, 'not_found');
    const plan = await db
      .insertInto('plans')
      .values({
        project_id: body.projectId,
        name: body.name,
        background: body.background,
        created_by: user.id,
        content: {
          schemaVersion: 1,
          view: {
            center: body.view?.center ?? [10.45, 51.16],
            zoom: body.view?.zoom ?? 6,
            rotation: 0,
          },
          ...(body.blankSize && { blankSize: body.blankSize }),
          features: { type: 'FeatureCollection', features: [] },
        },
      })
      .returning(PLAN_COLUMNS)
      .executeTakeFirstOrThrow();
    return reply.code(201).send({ plan });
  });

  app.get('/api/plans/:id', async (req) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const plan = await db
      .selectFrom('plans')
      .innerJoin('projects', 'projects.id', 'plans.project_id')
      .select([
        ...PLAN_COLUMNS.map((c) => `plans.${c}` as const),
        'plans.content',
        'projects.name as project_name',
      ])
      .where('plans.id', '=', id)
      .executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    return { plan };
  });

  // Unterschrift der verantwortlichen Person für das Schriftfeld: die eigene immer, fremde nur mit
  // Freigabe der Person (Profil) und nur solange sie aktiv ist; fremde Nutzung wird protokolliert.
  app.get('/api/plans/:id/signature', async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await db
      .selectFrom('plans')
      .innerJoin('users', 'users.id', 'plans.responsible_user_id')
      .select(['users.id', 'users.signature', 'users.signature_shared', 'users.active'])
      .where('plans.id', '=', id)
      .executeTakeFirst();
    if (!row?.signature) throw new HttpError(404, 'not_found');
    if (row.id !== user.id) {
      if (!row.signature_shared || !row.active) throw new HttpError(403, 'signature_not_shared');
      await audit(db, user.id, 'signature_used', { planId: id, userId: row.id });
    }
    return reply
      .header('Cache-Control', 'private, no-store')
      .type(imageType(row.signature)!)
      .send(row.signature);
  });

  // Speichern des Inhalts: nur mit eigener, gültiger Sperre und passender Version (sonst 423/409).
  app.put('/api/plans/:id', { bodyLimit: MAX_CONTENT_BYTES }, async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(
      z.object({ version: z.number().int().positive(), lockToken: token, content }),
      req.body,
    );
    // vorher ggf. den bisherigen Stand als Zwischenstand ablegen (Versionsverlauf)
    const saved = await db.transaction().execute(async (trx) => {
      await snapshotPlan(trx, id, user.id, body.lockToken, body.version, versionIntervalMs);
      return trx
        .updateTable('plans')
        .set({
          content: body.content,
          version: sql`version + 1`,
          updated_at: new Date(),
          lock_expires_at: sql`now() + make_interval(secs => ${LOCK_SECONDS})`,
        })
        .where('id', '=', id)
        .where('version', '=', body.version)
        .where('locked_by', '=', user.id)
        .where('lock_token', '=', body.lockToken)
        .where('lock_expires_at', '>', sql<Date>`now()`)
        .where('status', '=', 'active')
        .returning('version')
        .executeTakeFirst();
    });
    if (saved) return { version: saved.version };
    const current = await db
      .selectFrom('plans')
      .select(['version', 'status'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!current) throw new HttpError(404, 'not_found');
    if (current.status !== 'active') throw new HttpError(409, 'not_active');
    if (!(await lockState(id, user, body.lockToken)).mine) throw new HttpError(423, 'not_locked');
    throw new HttpError(409, 'version_conflict');
  });

  app.patch('/api/plans/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(
      z.object({
        name: name.optional(),
        projectId: z.uuid().optional(),
        status: z.enum(['active', 'archived', 'deleted']).optional(),
        responsibleUserId: z.uuid().nullable().optional(),
      }),
      req.body,
    );
    if (body.responsibleUserId) {
      const u = await db
        .selectFrom('users')
        .select('active')
        .where('id', '=', body.responsibleUserId)
        .executeTakeFirst();
      if (!u?.active) throw new HttpError(400, 'invalid_user');
    }
    if (body.projectId) {
      const target = await db
        .selectFrom('projects')
        .select('status')
        .where('id', '=', body.projectId)
        .executeTakeFirst();
      if (!target || target.status === 'deleted') throw new HttpError(404, 'not_found');
    }
    const plan = await db
      .updateTable('plans')
      .set({
        ...(body.name !== undefined && { name: body.name }),
        ...(body.projectId !== undefined && { project_id: body.projectId }),
        ...(body.responsibleUserId !== undefined && {
          responsible_user_id: body.responsibleUserId,
        }),
        ...(body.status !== undefined && statusFields(body.status)),
        // Archivieren/Löschen beendet eine laufende Bearbeitung
        ...(body.status !== undefined &&
          body.status !== 'active' && { locked_by: null, lock_token: null, lock_expires_at: null }),
        updated_at: new Date(),
      })
      .where('id', '=', id)
      .returning(PLAN_COLUMNS)
      .executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    if (body.status) await audit(db, user.id, 'plan_status', { planId: id, status: body.status });
    return { plan };
  });

  // Export-Datensatz: Parameter + Schnappschuss des Inhalts (für spätere „frühere Exporte“, P1)
  app.post('/api/plans/:id/exports', { bodyLimit: MAX_CONTENT_BYTES }, async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(
      z.object({ params: z.record(z.string(), z.unknown()), snapshot: content }),
      req.body,
    );
    if (JSON.stringify(body.params).length > 20_000) throw new HttpError(400, 'invalid');
    const plan = await db.selectFrom('plans').select('id').where('id', '=', id).executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    const row = await db
      .insertInto('exports')
      .values({ plan_id: id, created_by: user.id, params: body.params, snapshot: body.snapshot })
      .returning(['id', 'created_at'])
      .executeTakeFirstOrThrow();
    return reply.code(201).send({ export: row });
  });

  app.get('/api/plans/:id/exports', async (req) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const exports = await db
      .selectFrom('exports')
      .leftJoin('users', 'users.id', 'exports.created_by')
      .select([
        'exports.id',
        'exports.created_at',
        'exports.created_by',
        'exports.params',
        'exports.pdf_size',
        'users.name as created_by_name',
      ])
      .where('exports.plan_id', '=', id)
      .orderBy('exports.created_at', 'desc')
      .limit(100)
      .execute();
    return { exports };
  });

  app.post('/api/plans/:id/copy', async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(z.object({ name: name.optional() }), req.body ?? {});
    const src = await db.selectFrom('plans').selectAll().where('id', '=', id).executeTakeFirst();
    if (!src) throw new HttpError(404, 'not_found');
    const plan = await db
      .insertInto('plans')
      .values({
        project_id: src.project_id,
        name: body.name ?? `${src.name} (Kopie)`,
        background: src.background,
        content: src.content,
        responsible_user_id: src.responsible_user_id,
        created_by: user.id,
      })
      .returning(PLAN_COLUMNS)
      .executeTakeFirstOrThrow();
    // Lageplan-Bild mitkopieren (Kalibrierung steckt im Inhalt)
    const image = await db
      .selectFrom('plan_images')
      .select(['data', 'mime'])
      .where('plan_id', '=', id)
      .executeTakeFirst();
    if (image)
      await db
        .insertInto('plan_images')
        .values({ plan_id: plan.id, ...image })
        .execute();
    return reply.code(201).send({ plan });
  });

  // Sperre holen oder verlängern (Heartbeat). Derselbe Nutzer darf seine Sperre aus einem anderen
  // Fenster übernehmen (z. B. nach Neuladen); das alte Fenster wird dann nur lesend.
  app.post('/api/plans/:id/lock', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const { token: lockToken } = parse(tokenBody, req.body);
    await db
      .updateTable('plans')
      .set({
        locked_by: user.id,
        lock_token: lockToken,
        lock_expires_at: sql`now() + make_interval(secs => ${LOCK_SECONDS})`,
      })
      .where('id', '=', id)
      .where('status', '=', 'active')
      .where((eb) =>
        eb.or([
          eb('locked_by', 'is', null),
          eb('locked_by', '=', user.id),
          eb('lock_expires_at', '<', sql<Date>`now()`),
        ]),
      )
      .execute();
    return { lock: await lockState(id, user, lockToken) };
  });

  // Freigabe nur durch die Instanz, die die Sperre hält (verspätete Freigaben alter Fenster wirken nicht).
  app.delete('/api/plans/:id/lock', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const { token: lockToken } = parse(tokenBody, req.query);
    await db
      .updateTable('plans')
      .set({ locked_by: null, lock_token: null, lock_expires_at: null })
      .where('id', '=', id)
      .where('locked_by', '=', user.id)
      .where('lock_token', '=', lockToken)
      .execute();
    return { ok: true };
  });

  app.post('/api/plans/:id/lock/takeover', async (req) => {
    const admin = requireAdmin(req);
    const { id } = parse(idParam, req.params);
    const { token: lockToken } = parse(tokenBody, req.body);
    const before = await lockState(id, admin, lockToken);
    await db
      .updateTable('plans')
      .set({
        locked_by: admin.id,
        lock_token: lockToken,
        lock_expires_at: sql`now() + make_interval(secs => ${LOCK_SECONDS})`,
      })
      .where('id', '=', id)
      .where('status', '=', 'active')
      .execute();
    await audit(db, admin.id, 'lock_takeover', { planId: id, from: before.byName });
    return { lock: await lockState(id, admin, lockToken) };
  });
}
