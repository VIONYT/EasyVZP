import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, name, parse, requireUser } from '../http.js';
import { idParam } from './projects.js';
import { feature } from './plans.js';

/** Ordner der Vorlage; leer = ohne Ordner */
const folder = z.string().trim().max(100);

// Vorlage = Elemente mit Koordinaten als Meter-Versatz zum Einfügepunkt (nicht ortsgebunden)
const templateBody = z.object({
  name,
  folder: folder.optional(),
  data: z.object({
    type: z.literal('FeatureCollection'),
    features: z.array(feature).min(1).max(500),
  }),
  // nur PNG als Data-URL; wird ausschließlich als <img src> angezeigt
  preview: z
    .string()
    .max(200_000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
});

export async function templateRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // Alle Vorlagen der Firma (eine Firma je Instanz, alle sehen alles)
  app.get('/api/templates', async (req) => {
    requireUser(req);
    const templates = await db
      .selectFrom('templates')
      .leftJoin('users', 'users.id', 'templates.created_by')
      .select([
        'templates.id',
        'templates.name',
        'templates.created_by',
        'templates.data',
        'templates.preview',
        'templates.folder',
        'users.name as created_by_name',
      ])
      .orderBy('templates.name')
      .limit(500)
      .execute();
    return { templates };
  });

  app.post('/api/templates', { bodyLimit: 1024 * 1024 }, async (req, reply) => {
    const user = requireUser(req);
    const body = parse(templateBody, req.body);
    const template = await db
      .insertInto('templates')
      .values({
        name: body.name,
        created_by: user.id,
        data: body.data,
        preview: body.preview ?? null,
        folder: body.folder || null,
      })
      .returning(['id', 'name', 'created_by', 'data', 'folder'])
      .executeTakeFirstOrThrow();
    return reply.code(201).send({ template });
  });

  app.patch('/api/templates/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(
      z
        .object({ name: name.optional(), folder: folder.optional() })
        .refine((b) => b.name !== undefined || b.folder !== undefined),
      req.body,
    );
    const row = await db
      .selectFrom('templates')
      .select('created_by')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) throw new HttpError(404, 'not_found');
    if (row.created_by !== user.id && user.role !== 'admin') throw new HttpError(403, 'forbidden');
    await db
      .updateTable('templates')
      .set({
        ...(body.name !== undefined && { name: body.name }),
        ...(body.folder !== undefined && { folder: body.folder || null }),
      })
      .where('id', '=', id)
      .execute();
    return { ok: true };
  });

  app.delete('/api/templates/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await db
      .selectFrom('templates')
      .select('created_by')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) throw new HttpError(404, 'not_found');
    if (row.created_by !== user.id && user.role !== 'admin') throw new HttpError(403, 'forbidden');
    await db.deleteFrom('templates').where('id', '=', id).execute();
    await audit(db, user.id, 'template_deleted', { templateId: id });
    return { ok: true };
  });
}
