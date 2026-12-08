// Startet den gebauten Server für die Browsertests auf einer leeren Datenbank (E2E_DATABASE_URL).
import pg from 'pg';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.env.E2E_DATABASE_URL;
if (!url) throw new Error('E2E_DATABASE_URL fehlt');
const client = new pg.Client({ connectionString: url });
await client.connect();
// Nur Testdatenbank: alles verwerfen, Migrationen laufen beim Serverstart neu
await client.query('drop schema public cascade; create schema public');
await client.end();

Object.assign(process.env, {
  DATABASE_URL: url,
  ADMIN_EMAIL: 'admin@example.org',
  ADMIN_INITIAL_PASSWORD: 'e2e-start-passwort',
  TILE_CACHE_DIR: mkdtempSync(join(tmpdir(), 'e2e-tiles-')),
  EXPORT_DIR: mkdtempSync(join(tmpdir(), 'e2e-exports-')),
  LOG_LEVEL: 'warn',
  PLAN_VERSION_MINUTES: '0', // jeder Speichervorgang legt einen Zwischenstand an
});
await import('../apps/server/dist/index.js');
