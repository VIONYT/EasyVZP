import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, email, parse, password, publicUser, requireUser } from '../http.js';
import { burnTime, hashPassword, needsRehash, verifyPassword } from '../auth/password.js';
import { RateLimiter } from '../auth/rateLimit.js';
import { createSession, deleteUserSessions, destroySession } from '../auth/session.js';

const loginBody = z.object({ email, password: z.string().min(1).max(200) });
const passwordBody = z.object({ current: z.string().min(1).max(200), next: password });

export async function authRoutes(app: FastifyInstance, { db }: { db: Db }) {
  const perIp = new RateLimiter(10, 60_000);
  // je Konto *und* IP: sonst könnte jeder, der eine E-Mail kennt, das Konto (z. B. den Admin) dauerhaft
  // aussperren. Verteiltes Raten bremsen Argon2id und die Mindestlänge von 12 Zeichen.
  const perAccount = new RateLimiter(5, 15 * 60_000);
  // Passwortwechsel: eigener Zähler je Person (Sitzung ist personengebunden), sperrt den Login nicht mit
  const perPasswordChange = new RateLimiter(5, 15 * 60_000);
  const accountKey = (email: string, ip: string) => `${email.toLowerCase()}|${ip}`;
  // Drosselung je Konto/IP höchstens einmal pro Minute protokollieren (sonst füllt ein Angriff das Protokoll)
  const throttleLogged = new Map<string, number>();
  const logThrottle = async (email: string, ip: string) => {
    const key = accountKey(email, ip);
    if ((throttleLogged.get(key) ?? 0) > Date.now()) return;
    if (throttleLogged.size > 10_000) throttleLogged.clear(); // shortcut: Speicher begrenzen, dann evtl. doppelt
    throttleLogged.set(key, Date.now() + 60_000);
    await audit(db, null, 'login_throttled', { email, ip });
  };

  app.post('/api/auth/login', async (req, reply) => {
    const body = parse(loginBody, req.body);
    if (!perIp.hit(req.ip) || !perAccount.hit(accountKey(body.email, req.ip))) {
      await logThrottle(body.email, req.ip);
      throw new HttpError(429, 'too_many_attempts');
    }
    const user = await db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', body.email)
      .executeTakeFirst();
    const ok = user
      ? await verifyPassword(user.password_hash, body.password)
      : await burnTime(body.password);
    if (!user || !ok || !user.active) {
      req.log.warn({ email: body.email, ip: req.ip }, 'Fehlgeschlagener Login'); // nie das Passwort loggen
      // ohne Person (sie hat nichts getan); Grund nur für Admins sichtbar
      const reason = !user ? 'unknown_account' : !ok ? 'wrong_password' : 'inactive';
      await audit(db, null, 'login_failed', { email: body.email, ip: req.ip, reason });
      throw new HttpError(401, 'invalid_credentials');
    }
    perAccount.reset(accountKey(body.email, req.ip));
    if (needsRehash(user.password_hash)) {
      await db
        .updateTable('users')
        .set({ password_hash: await hashPassword(body.password) })
        .where('id', '=', user.id)
        .execute();
    }
    await createSession(db, req, reply, user.id);
    await audit(db, user.id, 'login', { ip: req.ip });
    return { user: publicUser(user) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await destroySession(db, req, reply);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => ({ user: publicUser(requireUser(req)) }));

  app.post('/api/auth/password', async (req) => {
    const user = requireUser(req);
    const body = parse(passwordBody, req.body);
    const { password_hash } = await db
      .selectFrom('users')
      .select('password_hash')
      .where('id', '=', user.id)
      .executeTakeFirstOrThrow();
    // gedrosselt wie der Login: eine fremde Sitzung soll das Passwort nicht durchprobieren können
    if (!perPasswordChange.hit(user.id)) throw new HttpError(429, 'too_many_attempts');
    if (!(await verifyPassword(password_hash, body.current))) {
      await audit(db, user.id, 'password_change_failed', { ip: req.ip });
      throw new HttpError(400, 'wrong_password');
    }
    perPasswordChange.reset(user.id);
    if (body.current === body.next) throw new HttpError(400, 'same_password');
    await db
      .updateTable('users')
      .set({
        password_hash: await hashPassword(body.next),
        must_change_password: false,
        updated_at: new Date(),
      })
      .where('id', '=', user.id)
      .execute();
    await deleteUserSessions(db, user.id, req.sessionId);
    await audit(db, user.id, 'password_changed');
    return { ok: true };
  });
}
