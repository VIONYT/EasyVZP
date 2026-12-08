import type { FastifyBaseLogger } from 'fastify';
import { audit, type Db } from '../db/index.js';
import { hashPassword } from './password.js';

/** Legt beim ersten Start den Admin an (nur wenn es noch keine Nutzer gibt). */
export async function ensureAdmin(
  db: Db,
  log: FastifyBaseLogger,
  email?: string,
  password?: string,
) {
  const { count } = await db
    .selectFrom('users')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .executeTakeFirstOrThrow();
  if (Number(count) > 0) return;
  if (!email || !password) {
    log.warn(
      'Noch kein Konto vorhanden: ADMIN_EMAIL und ADMIN_INITIAL_PASSWORD setzen und neu starten.',
    );
    return;
  }
  const { id } = await db
    .insertInto('users')
    .values({
      email: email.toLowerCase(),
      name: 'Administrator',
      role: 'admin',
      password_hash: await hashPassword(password),
      must_change_password: true,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await audit(db, null, 'admin_bootstrapped', { userId: id });
  log.info({ email }, 'Erster Admin angelegt (Passwort muss beim ersten Login geändert werden)');
}
