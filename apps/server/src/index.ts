import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const pool = new pg.Pool({ connectionString: config.DATABASE_URL });

const app = buildApp({
  checkDb: async () => {
    await pool.query('SELECT 1');
  },
  webRoot: config.WEB_ROOT ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
  trustProxy: config.TRUST_PROXY,
  logLevel: config.LOG_LEVEL,
  tiles: {
    cacheDir: config.TILE_CACHE_DIR,
    concurrency: config.TILE_UPSTREAM_CONCURRENCY,
    userAgent: 'EasyVZP/0.0.0 (+https://github.com/vionyt/easyvzp)',
  },
});

const shutdown = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ host: '0.0.0.0', port: config.PORT });
