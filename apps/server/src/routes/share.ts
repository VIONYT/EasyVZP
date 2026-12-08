import type { FastifyInstance } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, parse, requireUser } from '../http.js';
import { RateLimiter } from '../auth/rateLimit.js';
import { idParam } from './projects.js';
import { sendPlanImage } from './background.js';
import { sendExportPdf } from './exports.js';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenParam = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

/** Cookie des Lese-Links (nur für /tiles): erlaubt Empfängern ohne Konto, die Karte zu laden. */
export const SHARE_COOKIE = 'easyvzp_share';

/** Gültiger Lese-Link zum Token: nicht abgelaufen, Plan und Projekt aktiv. */
export const findShare = (db: Db, token: string) =>
  db
    .selectFrom('share_links')
    .innerJoin('plans', 'plans.id', 'share_links.plan_id')
    .innerJoin('projects', 'projects.id', 'plans.project_id')
    .select([
      'plans.id',
      'plans.name',
      'plans.background',
      'plans.content',
      'projects.name as project_name',
      'share_links.expires_at',
    ])
    .where('share_links.token_hash', '=', hash(token))
    .where('share_links.expires_at', '>', sql<Date>`now()`)
    .where('plans.status', '=', 'active')
    // Projekt archiviert/im Papierkorb → Link wirkt nicht mehr
    .where('projects.status', '=', 'active')
    .executeTakeFirst();

/** Lese-Links: ein Plan ohne Konto ansehen (z. B. Behörde, Bauherr), mit Ablaufdatum, widerrufbar. */
export async function shareRoutes(
  app: FastifyInstance,
  { db, exportDir }: { db: Db; exportDir?: string },
) {
  const perIp = new RateLimiter(120, 60_000);

  app.post('/api/plans/:id/shares', async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const { days } = parse(z.object({ days: z.number().int().min(1).max(365) }), req.body);
    const plan = await db.selectFrom('plans').select('id').where('id', '=', id).executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    const token = randomBytes(32).toString('base64url');
    const share = await db
      .insertInto('share_links')
      .values({
        token_hash: hash(token),
        plan_id: id,
        created_by: user.id,
        expires_at: new Date(Date.now() + days * 86_400_000),
      })
      .returning(['id', 'created_at', 'expires_at'])
      .executeTakeFirstOrThrow();
    await audit(db, user.id, 'share_created', { planId: id, shareId: share.id, days });
    // Das Token gibt es nur in dieser Antwort; gespeichert wird nur sein Hash.
    return reply.code(201).send({ share, token });
  });

  app.get('/api/plans/:id/shares', async (req) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const shares = await db
      .selectFrom('share_links')
      .leftJoin('users', 'users.id', 'share_links.created_by')
      .select([
        'share_links.id',
        'share_links.created_at',
        'share_links.expires_at',
        'users.name as created_by_name',
      ])
      .where('share_links.plan_id', '=', id)
      .where('share_links.expires_at', '>', sql<Date>`now()`)
      .orderBy('share_links.created_at', 'desc')
      .execute();
    return { shares };
  });

  // Widerrufen darf jede angemeldete Person (alle sehen alle Pläne; schnelles Sperren bei Weitergabe)
  app.delete('/api/shares/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const res = await db.deleteFrom('share_links').where('id', '=', id).executeTakeFirst();
    if (!Number(res.numDeletedRows)) throw new HttpError(404, 'not_found');
    await audit(db, user.id, 'share_revoked', { shareId: id });
    return { ok: true };
  });

  // --- ohne Anmeldung ---
  const resolve = async (ip: string, params: unknown) => {
    if (!perIp.hit(ip)) throw new HttpError(429, 'too_many_attempts');
    const { token } = parse(tokenParam, params);
    const row = await findShare(db, token);
    if (!row) throw new HttpError(404, 'not_found');
    return { ...row, token };
  };
  const latestPdf = (planId: string) =>
    db
      .selectFrom('exports')
      .select(['id', 'created_at'])
      .where('plan_id', '=', planId)
      .where('pdf_size', 'is not', null)
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

  app.get('/api/share/:token', async (req, reply) => {
    const { id, token, ...plan } = await resolve(req.ip, req.params);
    // Karte des Lese-Links: Kacheln nur mit Sitzung oder gültigem Lese-Link (kein offener Proxy)
    reply.setCookie(SHARE_COOKIE, token, {
      path: '/tiles',
      httpOnly: true,
      sameSite: 'lax',
      secure: req.protocol === 'https',
      expires: plan.expires_at,
    });
    const [image, pdf] = await Promise.all([
      db.selectFrom('plan_images').select('plan_id').where('plan_id', '=', id).executeTakeFirst(),
      latestPdf(id),
    ]);
    return {
      plan: { ...plan, hasImage: !!image, pdfDate: exportDir ? (pdf?.created_at ?? null) : null },
    };
  });

  app.get('/api/share/:token/background-image', async (req, reply) => {
    const { id } = await resolve(req.ip, req.params);
    return sendPlanImage(db, id, reply);
  });

  app.get('/api/share/:token/pdf', async (req, reply) => {
    const { id, name } = await resolve(req.ip, req.params);
    const pdf = exportDir ? await latestPdf(id) : undefined;
    if (!pdf) throw new HttpError(404, 'not_found');
    return sendExportPdf(reply, exportDir!, pdf.id, name, pdf.created_at);
  });
}
