import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, migrate } from './db/index.js';
import { ensureAdmin } from './auth/bootstrap.js';
import { sweepExportFiles } from './routes/exports.js';

const config = loadConfig();
const { version } = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
) as { version: string };
const USER_AGENT = `EasyVZP/${version} (+https://github.com/vionyt/easyvzp)`;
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
    maxBytes: config.TILE_CACHE_MAX_GB * 1024 ** 3,
    prefetchMaxTiles: config.TILE_PREFETCH_MAX_TILES,
  },
  exports: { dir: config.EXPORT_DIR, maxBytes: config.EXPORT_MAX_MB * 1024 ** 2 },
  versionIntervalMs: config.PLAN_VERSION_MINUTES * 60_000,
  auditRetentionDays: config.AUDIT_RETENTION_DAYS,
  auditIpDays: config.AUDIT_IP_DAYS,
  geocode: { url: config.NOMINATIM_URL, userAgent: USER_AGENT, email: config.NOMINATIM_EMAIL },
});

const applied = await migrate(db);
for (const m of applied)
  app.log.info({ migration: m.migrationName, status: m.status }, 'Migration');
await ensureAdmin(db, app.log, config.ADMIN_EMAIL, config.ADMIN_INITIAL_PASSWORD);
await sweepExportFiles(db, config.EXPORT_DIR);

const shutdown = async () => {
  await app.close();
  await db.destroy();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ host: '0.0.0.0', port: config.PORT });
