import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, migrate } from './db/index.js';
import { ensureAdmin } from './auth/bootstrap.js';

const config = loadConfig();
const USER_AGENT = 'EasyVZP/0.0.0 (+https://github.com/vionyt/easyvzp)';
const db = createDb(config.DATABASE_URL);

const app = buildApp({
  db,
  webRoot: config.WEB_ROOT ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
  catalogDir: config.CATALOG_DIR ?? fileURLToPath(new URL('../../../catalog', import.meta.url)),
  trustProxy: config.TRUST_PROXY,
  logLevel: config.LOG_LEVEL,
  tiles: {
    cacheDir: config.TILE_CACHE_DIR,
    concurrency: config.TILE_UPSTREAM_CONCURRENCY,
    userAgent: USER_AGENT,
  },
  geocode: { url: config.NOMINATIM_URL, userAgent: USER_AGENT, email: config.NOMINATIM_EMAIL },
});

const applied = await migrate(db);
for (const m of applied)
  app.log.info({ migration: m.migrationName, status: m.status }, 'Migration');
await ensureAdmin(db, app.log, config.ADMIN_EMAIL, config.ADMIN_INITIAL_PASSWORD);

const shutdown = async () => {
  await app.close();
  await db.destroy();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ host: '0.0.0.0', port: config.PORT });
