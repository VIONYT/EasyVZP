import { existsSync } from 'node:fs';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { tileRoutes, type TileRouteOptions } from './tiles/routes.js';

export interface AppOptions {
  checkDb: () => Promise<void>;
  webRoot?: string;
  trustProxy?: boolean;
  logLevel?: string;
  tiles?: TileRouteOptions;
}

export function buildApp({
  checkDb,
  webRoot,
  trustProxy = false,
  logLevel = 'info',
  tiles,
}: AppOptions) {
  const app = Fastify({ trustProxy, logger: { level: logLevel } });

  app.get('/healthz', async (_req, reply) => {
    try {
      await checkDb();
      return { status: 'ok' };
    } catch (err) {
      app.log.error({ err }, 'Datenbank nicht erreichbar');
      return reply.code(503).send({ status: 'error', reason: 'db' });
    }
  });

  if (tiles) app.register(tileRoutes, tiles);

  if (webRoot && existsSync(webRoot)) {
    app.register(fastifyStatic, { root: webRoot });
    // SPA: unbekannte Pfade außerhalb der API liefern die App aus.
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api/')
        ? reply.code(404).send({ error: 'not_found' })
        : reply.sendFile('index.html'),
    );
  }

  return app;
}
