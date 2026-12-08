import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/index.js';
import type { User } from '../http.js';

export const SESSION_COOKIE = 'easyvzp_session';
export const CSRF_COOKIE = 'easyvzp_csrf';
const IDLE_MS = 12 * 60 * 60 * 1000;
const MAX_MS = 30 * 24 * 60 * 60 * 1000;
const TOUCH_MS = 5 * 60 * 1000;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const random = () => randomBytes(32).toString('base64url');

const cookieOptions = (req: FastifyRequest, httpOnly: boolean) => ({
  path: '/',
  httpOnly,
  sameSite: 'lax' as const,
  secure: req.protocol === 'https',
});

/** Neue Session (immer neues Token nach dem Login → kein Session-Fixation). */
export async function createSession(
  db: Db,
  req: FastifyRequest,
  reply: FastifyReply,
  userId: string,
) {
  const token = random();
  const csrf = random();
  await db
    .insertInto('sessions')
    .values({ id: sha256(token), user_id: userId, csrf })
    .execute();
  reply.setCookie(SESSION_COOKIE, token, cookieOptions(req, true));
  reply.setCookie(CSRF_COOKIE, csrf, cookieOptions(req, false));
}

export async function destroySession(db: Db, req: FastifyRequest, reply: FastifyReply) {
  if (req.sessionId) await db.deleteFrom('sessions').where('id', '=', req.sessionId).execute();
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
  reply.clearCookie(CSRF_COOKIE, { path: '/' });
}

/** Lädt Session und Nutzer zum Cookie; abgelaufene oder deaktivierte Sessions werden gelöscht. */
export async function loadSession(db: Db, req: FastifyRequest) {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return;
  const id = sha256(token);
  const row = await db
    .selectFrom('sessions')
    .innerJoin('users', 'users.id', 'sessions.user_id')
    .select([
      'sessions.id as sid',
      'sessions.csrf',
      'sessions.created_at',
      'sessions.last_seen_at',
      'users.id',
      'users.email',
      'users.name',
      'users.role',
      'users.must_change_password',
      'users.active',
    ])
    .where('sessions.id', '=', id)
    .executeTakeFirst();
  if (!row) return;
  const now = Date.now();
  const created = row.created_at.getTime();
  const seen = row.last_seen_at.getTime();
  if (!row.active || now - seen > IDLE_MS || now - created > MAX_MS) {
    await db.deleteFrom('sessions').where('id', '=', id).execute();
    return;
  }
  if (now - seen > TOUCH_MS) {
    await db
      .updateTable('sessions')
      .set({ last_seen_at: new Date() })
      .where('id', '=', id)
      .execute();
  }
  req.sessionId = row.sid;
  req.csrf = row.csrf;
  req.user = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    must_change_password: row.must_change_password,
    active: row.active,
  } satisfies User;
}

export function csrfValid(req: FastifyRequest): boolean {
  const header = req.headers['x-csrf-token'];
  if (typeof header !== 'string' || !req.csrf) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(req.csrf);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const deleteUserSessions = (db: Db, userId: string, exceptId?: string) =>
  db
    .deleteFrom('sessions')
    .where('user_id', '=', userId)
    .$if(!!exceptId, (q) => q.where('id', '!=', exceptId!))
    .execute();
