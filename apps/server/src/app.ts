import { existsSync } from 'node:fs';
import Fastify, { type FastifyError } from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import { sql } from 'kysely';
import type { Db } from './db/index.js';
import { HttpError } from './http.js';
import { csrfValid, loadSession } from './auth/session.js';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { meRoutes } from './routes/me.js';
import { settingsRoutes } from './routes/settings.js';
import { projectRoutes } from './routes/projects.js';
import { planRoutes } from './routes/plans.js';
import { versionRoutes } from './routes/versions.js';
import { adminRoutes } from './routes/admin.js';
import { tileRoutes, type TileRouteOptions } from './tiles/routes.js';
import { geocodeRoutes, type GeocodeOptions } from './routes/geocode.js';
import { exportRoutes, type ExportOptions } from './routes/exports.js';
import { templateRoutes } from './routes/templates.js';
import { backgroundRoutes } from './routes/background.js';
import { shareRoutes } from './routes/share.js';

export interface AppOptions {
  db: Db;
  webRoot?: string;
  catalogDir?: string;
  trustProxy?: boolean;
  logLevel?: string;
  tiles?: TileRouteOptions;
  geocode?: GeocodeOptions;
  /** Ablage früherer Export-PDFs (Volume) */
  exports?: ExportOptions;
  /** Mindestabstand der Zwischenstände im Versionsverlauf (ms) */
  versionIntervalMs?: number;
  /** Protokoll nach so vielen Tagen löschen (täglich geprüft); weggelassen/0 = nie */
  auditRetentionDays?: number;
  /** IP-Adressen im Protokoll nach so vielen Tagen entfernen; weggelassen/0 = so lange wie der Eintrag */
  auditIpDays?: number;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Diese Routen bleiben erreichbar, solange ein Startpasswort geändert werden muss.
const ALLOWED_WITH_TEMP_PASSWORD = new Set([
  '/api/auth/me',
  '/api/auth/password',
  '/api/auth/logout',
]);

export function buildApp({
  db,
  webRoot,
  catalogDir,
  trustProxy = false,
  logLevel = 'info',
  tiles,
  geocode,
  exports,
  versionIntervalMs = 15 * 60_000,
  auditRetentionDays = 0,
  auditIpDays = 0,
}: AppOptions) {
  const app = Fastify({ trustProxy, logger: { level: logLevel } });

  app.register(fastifyCookie);
  app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"], // Mantine setzt Inline-Styles
        fontSrc: ["'self'", 'data:'],
        workerSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: null, // TLS entscheidet der Reverse-Proxy
      },
    },
    hsts: false, // setzt der Reverse-Proxy, der HTTPS terminiert
  });

  app.setErrorHandler((err: FastifyError | HttpError, req, reply) => {
    if (err instanceof HttpError) {
      return reply
        .code(err.status)
        .send({ error: err.code, ...(err.details ? { details: err.details } : {}) });
    }
    const status = err.statusCode ?? 500;
    if (status >= 500) req.log.error({ err }, 'Unerwarteter Fehler');
    return reply.code(status).send({ error: status >= 500 ? 'internal' : 'bad_request' });
  });

  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    await loadSession(db, req);
    if (!req.user) return;
    if (!SAFE_METHODS.has(req.method) && !csrfValid(req)) throw new HttpError(403, 'csrf');
    const path = req.url.split('?')[0]!;
    if (req.user.must_change_password && !ALLOWED_WITH_TEMP_PASSWORD.has(path)) {
      throw new HttpError(403, 'password_change_required');
    }
  });

  // Healthcheck läuft alle 30 s → nicht ins Log
  app.get('/healthz', { logLevel: 'silent' }, async (_req, reply) => {
    try {
      await sql`select 1`.execute(db);
      return { status: 'ok' };
    } catch (err) {
      app.log.error({ err }, 'Datenbank nicht erreichbar');
      return reply.code(503).send({ status: 'error', reason: 'db' });
    }
  });

  app.register(authRoutes, { db });
  app.register(userRoutes, { db });
  app.register(meRoutes, { db });
  app.register(settingsRoutes, { db });
  app.register(projectRoutes, { db });
  app.register(planRoutes, { db, versionIntervalMs });
  app.register(versionRoutes, { db });
  app.register(templateRoutes, { db });
  app.register(backgroundRoutes, { db });
  app.register(shareRoutes, { db, exportDir: exports?.dir });
  app.register(adminRoutes, { db, exportDir: exports?.dir, auditRetentionDays, auditIpDays });
  if (exports) app.register(exportRoutes, { ...exports, db });
  if (tiles) app.register(tileRoutes, { ...tiles, db });
  if (geocode) app.register(geocodeRoutes, geocode);

  // Schilderkatalog (gemeinfreie Grafiken): nur catalog.json und signs/*.svg, nichts anderes aus dem Ordner
  if (catalogDir && existsSync(catalogDir)) {
    app.register(fastifyStatic, {
      root: catalogDir,
      prefix: '/catalog/',
      decorateReply: false,
      allowedPath: (path) => path === '/catalog.json' || /^\/signs\/[\w.-]+\.svg$/.test(path),
      maxAge: '1d',
    });
  }

  if (webRoot && existsSync(webRoot)) {
    app.register(fastifyStatic, { root: webRoot });
    // SPA: unbekannte Pfade außerhalb der API liefern die App aus.
    app.setNotFoundHandler((req, reply) =>
      /^\/(api|tiles|fonts|catalog)\//.test(req.url)
        ? reply.code(404).send({ error: 'not_found' })
        : reply.sendFile('index.html'),
    );
  }

  return app;
}
