import { sql } from 'kysely';
import type { LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.js';
import { createDb, migrate, type Db } from '../src/db/index.js';
import { hashPassword } from '../src/auth/password.js';

export const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://easyvzp:dev@127.0.0.1:5432/easyvzp_test';
export const PASSWORD = 'richtig-langes-passwort';
// kleinstes gültiges PNG (1×1)
export const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

let shared: Db | undefined;
export async function testDb(): Promise<Db> {
  if (!shared) {
    shared = createDb(TEST_DB_URL);
    await migrate(shared);
  }
  await sql`truncate users, sessions, audit_log, projects, plans, exports, templates, plan_images, share_links cascade`.execute(
    shared,
  );
  await sql`update settings set data = '{}'::jsonb, logo = null`.execute(shared);
  return shared;
}

export async function setup() {
  const db = await testDb();
  const app = buildApp({ db, logLevel: 'silent' });
  await app.ready();
  return { db, app };
}

export async function createUser(
  db: Db,
  email: string,
  role: 'user' | 'admin' = 'user',
  extra: { must_change_password?: boolean; active?: boolean } = {},
) {
  return db
    .insertInto('users')
    .values({
      email,
      name: email.split('@')[0]!,
      role,
      password_hash: await hashPassword(PASSWORD),
      ...extra,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

export interface Session {
  cookie: string;
  csrf: string;
}

export function sessionFrom(res: LightMyRequestResponse): Session {
  const cookies = Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
  return {
    cookie: `easyvzp_session=${cookies.easyvzp_session}; easyvzp_csrf=${cookies.easyvzp_csrf}`,
    csrf: cookies.easyvzp_csrf!,
  };
}

export async function login(
  app: Awaited<ReturnType<typeof setup>>['app'],
  email: string,
  password = PASSWORD,
) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
  });
  if (res.statusCode !== 200)
    throw new Error(`Login fehlgeschlagen: ${res.statusCode} ${res.body}`);
  return sessionFrom(res);
}

/** Anfrage mit Session-Cookie und CSRF-Header. */
export const authed = (s: Session) => ({ cookie: s.cookie, 'x-csrf-token': s.csrf });
