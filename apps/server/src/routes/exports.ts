import type { FastifyInstance, FastifyReply } from 'fastify';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, parse, requireUser } from '../http.js';
import { idParam } from './projects.js';

export interface ExportOptions {
  dir: string;
  maxBytes: number;
}

const file = (dir: string, id: string) => join(dir, `${id}.pdf`);

/** Exportdatum für Dateinamen (JJJJ-MM-TT) in deutscher Zeit, nicht UTC. */
export const fileDate = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

/** PDF eines Exports streamen; fehlt die Datei (z. B. nur die DB zurückgespielt) → 404 statt 500. */
export async function sendExportPdf(
  reply: FastifyReply,
  dir: string,
  id: string,
  name: string,
  created: Date,
) {
  const path = file(dir, id);
  if (
    !(await stat(path).then(
      () => true,
      () => false,
    ))
  )
    throw new HttpError(404, 'not_found');
  return reply
    .type('application/pdf')
    .header('Cache-Control', 'private, no-cache')
    .header(
      'Content-Disposition',
      `attachment; filename="${asciiName(name)}-${fileDate(created)}.pdf"`,
    )
    .send(createReadStream(path));
}

// Chromium verwirft den Namen bei `filename*` (UTF-8) teils ganz → ASCII-Namen ohne Sonderzeichen senden
const UMLAUTS: Record<string, string> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  Ä: 'Ae',
  Ö: 'Oe',
  Ü: 'Ue',
  ß: 'ss',
};
export const asciiName = (name: string) =>
  name
    .replace(/[äöüÄÖÜß]/g, (c) => UMLAUTS[c]!)
    .replace(/[^\w .-]+/g, '_')
    .trim()
    .slice(0, 100) || 'export';

/** Löscht PDF-Dateien ohne Export-Datensatz (z. B. nach dem Leeren des Papierkorbs). */
export async function sweepExportFiles(db: Db, dir: string): Promise<number> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const ids = names.filter((n) => /^[0-9a-f-]{36}\.pdf$/.test(n)).map((n) => n.slice(0, 36));
  if (!ids.length) return 0;
  const known = new Set(
    (await db.selectFrom('exports').select('id').where('id', 'in', ids).execute()).map((r) => r.id),
  );
  const orphans = ids.filter((id) => !known.has(id));
  await Promise.all(orphans.map((id) => unlink(file(dir, id)).catch(() => undefined)));
  return orphans.length;
}

export async function exportRoutes(
  app: FastifyInstance,
  { db, ...opts }: ExportOptions & { db: Db },
) {
  await mkdir(opts.dir, { recursive: true });
  // shortcut: PDF wird im Speicher gepuffert (bis EXPORT_MAX_MB); bei sehr großen Formaten auf Streaming umstellen
  app.addContentTypeParser(
    'application/pdf',
    { parseAs: 'buffer', bodyLimit: opts.maxBytes },
    (_req, body, done) => done(null, body),
  );

  const load = async (id: string) => {
    const row = await db
      .selectFrom('exports')
      .innerJoin('plans', 'plans.id', 'exports.plan_id')
      .select([
        'exports.id',
        'exports.created_by',
        'exports.created_at',
        'exports.pdf_size',
        'plans.name',
      ])
      .where('exports.id', '=', id)
      .executeTakeFirst();
    if (!row) throw new HttpError(404, 'not_found');
    return row;
  };

  // PDF zum Export-Datensatz hochladen (einmalig, nur wer exportiert hat)
  app.put('/api/exports/:id/pdf', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await load(id);
    if (row.created_by !== user.id) throw new HttpError(403, 'forbidden');
    if (row.pdf_size !== null) throw new HttpError(409, 'exists');
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.subarray(0, 5).toString('latin1') !== '%PDF-')
      throw new HttpError(400, 'invalid_pdf');
    const tmp = join(opts.dir, `.${randomUUID()}.tmp`);
    await writeFile(tmp, body);
    await rename(tmp, file(opts.dir, id));
    await db.updateTable('exports').set({ pdf_size: body.length }).where('id', '=', id).execute();
    return { size: body.length };
  });

  app.get('/api/exports/:id/pdf', async (req, reply) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await load(id);
    if (row.pdf_size === null) throw new HttpError(404, 'not_found');
    return sendExportPdf(reply, opts.dir, id, row.name, row.created_at);
  });

  // Stand eines früheren Exports als neuen Plan anlegen (der aktuelle Plan bleibt unverändert)
  app.post('/api/exports/:id/restore', async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    // Zusatz zum Namen des neuen Plans in der Sprache der Oberfläche, z. B. „Stand 08.12.2026“
    const { label } = parse(
      z.object({ label: z.string().trim().min(1).max(60).optional() }),
      req.body ?? {},
    );
    const src = await db
      .selectFrom('exports')
      .innerJoin('plans', 'plans.id', 'exports.plan_id')
      .innerJoin('projects', 'projects.id', 'plans.project_id')
      .select([
        'exports.snapshot',
        'exports.created_at',
        'plans.id as plan_id',
        'plans.name',
        'plans.project_id',
        'plans.background',
        'plans.responsible_user_id',
        'projects.status as project_status',
      ])
      .where('exports.id', '=', id)
      .executeTakeFirst();
    if (!src) throw new HttpError(404, 'not_found');
    if (src.project_status === 'deleted') throw new HttpError(409, 'not_active');
    const day = src.created_at.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
    const plan = await db
      .insertInto('plans')
      .values({
        project_id: src.project_id,
        name: `${src.name} (${label ?? `Stand ${day}`})`.slice(0, 100),
        background: src.background,
        content: src.snapshot,
        responsible_user_id: src.responsible_user_id,
        created_by: user.id,
      })
      .returning(['id', 'name'])
      .executeTakeFirstOrThrow();
    // shortcut: Lageplan-Bild wird im aktuellen Stand übernommen (nicht je Export gesichert)
    const image = await db
      .selectFrom('plan_images')
      .select(['data', 'mime'])
      .where('plan_id', '=', src.plan_id)
      .executeTakeFirst();
    if (image)
      await db
        .insertInto('plan_images')
        .values({ plan_id: plan.id, ...image })
        .execute();
    await audit(db, user.id, 'export_restored', { exportId: id, planId: plan.id });
    return reply.code(201).send({ plan });
  });

  // Löschen: wer exportiert hat oder ein Admin
  app.delete('/api/exports/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await load(id);
    if (row.created_by !== user.id && user.role !== 'admin') throw new HttpError(403, 'forbidden');
    await db.deleteFrom('exports').where('id', '=', id).execute();
    await unlink(file(opts.dir, id)).catch(() => undefined);
    await audit(db, user.id, 'export_deleted', { exportId: id });
    return { ok: true };
  });
}
