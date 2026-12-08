import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { TileCache, UpstreamError, type Cached } from './cache.js';
import { isValidTile, landAt } from './geo.js';
import { BASEMAP, DOP, DOP_MAX_ZOOM } from './sources.js';
import { fontRoutes } from './fonts.js';
import { Prefetcher, basemapTile, dopTile, planBounds, prefetchTiles } from './prefetch.js';
import type { Db } from '../db/index.js';
import { HttpError, parse, requireAdmin, requireUser } from '../http.js';
import { checkDop, type DopStatus } from './status.js';
import { idParam } from '../routes/projects.js';
import { SESSION_COOKIE, loadSession } from '../auth/session.js';
import { SHARE_COOKIE, findShare } from '../routes/share.js';
import { createHash } from 'node:crypto';

// 1×1 transparentes PNG für Kacheln ohne Luftbild-Dienst.
const EMPTY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const ONE_WEEK = 'public, max-age=604800';

export interface TileRouteOptions {
  cacheDir: string;
  concurrency: number;
  userAgent: string;
  /** Cache-Obergrenze in Byte (0 = unbegrenzt) */
  maxBytes?: number;
  /** Obergrenze Vorab-Laden je Plan */
  prefetchMaxTiles?: number;
  /** nur für Tests: Abruf der Dienst-Prüfung */
  fetchFn?: typeof fetch;
  /** wird intern von buildApp gesetzt (Plan-Inhalt für das Vorab-Laden) */
  db?: Db;
}

const HOUR = 3_600_000;

export async function tileRoutes(app: FastifyInstance, opts: TileRouteOptions) {
  const cache = new TileCache(opts.cacheDir, opts.concurrency, opts.userAgent, opts.maxBytes);
  const prefetcher = new Prefetcher(cache, app.log);
  const prune = () =>
    cache.prune().then(
      (n) => n && app.log.info({ removed: n }, 'Kachel-Cache bereinigt'),
      (err: unknown) => app.log.warn({ err }, 'Kachel-Cache-Bereinigung fehlgeschlagen'),
    );
  void prune();
  const timer = setInterval(() => void prune(), HOUR).unref();
  app.addHook('onClose', async () => clearInterval(timer));
  await app.register(fontRoutes);

  // Kacheln nur mit Sitzung oder gültigem Lese-Link: sonst wäre der Server ein offener Proxy für die
  // Luftbilder aller Länder (Bandbreite, Cache, Sperrung der Server-IP durch die Landesdienste).
  const granted = new Map<string, number>(); // Hash des Cookies → gültig bis
  const GRANT_MS = 60_000; // Widerruf/Abmeldung wirkt spätestens nach einer Minute
  const allowed = async (req: FastifyRequest) => {
    for (const name of [SESSION_COOKIE, SHARE_COOKIE]) {
      const value = req.cookies[name];
      if (!value) continue;
      const key = createHash('sha256').update(`${name}:${value}`).digest('hex');
      if ((granted.get(key) ?? 0) > Date.now()) return true;
      const ok =
        name === SESSION_COOKIE
          ? (await loadSession(opts.db!, req), !!req.user)
          : !!(await findShare(opts.db!, value));
      if (ok) {
        if (granted.size > 10_000) granted.clear();
        granted.set(key, Date.now() + GRANT_MS);
        return true;
      }
    }
    return false;
  };
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/tiles/') && opts.db && !(await allowed(req)))
      throw new HttpError(401, 'unauthenticated');
  });

  // Vorab-Laden: Plan-Ausdehnung + 1 km, im Hintergrund und gedrosselt (Research.md §1)
  app.post('/api/plans/:id/prefetch', async (req, reply) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const plan = await opts.db
      ?.selectFrom('plans')
      .select('content')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!plan) throw new HttpError(404, 'not_found');
    const bounds = planBounds(plan.content);
    if (!bounds) return { queued: 0 };
    const tiles = prefetchTiles(bounds, opts.prefetchMaxTiles ?? 20_000);
    const queued = prefetcher.enqueue(id, tiles);
    return reply.code(202).send({ queued: queued ? tiles.length : 0, running: !queued });
  });

  const send = async (reply: FastifyReply, load: () => Promise<Cached>) => {
    try {
      const { body, contentType } = await load();
      return reply.header('Cache-Control', ONE_WEEK).type(contentType).send(body);
    } catch (err) {
      app.log.warn({ err }, 'Kartenquelle nicht erreichbar');
      const status = err instanceof UpstreamError && err.status === 404 ? 404 : 502;
      return reply.code(status).send({ error: 'upstream' });
    }
  };

  // Stil von basemap.de: alle URLs auf den eigenen Server umbiegen.
  app.get('/tiles/basemap/style.json', async (_req, reply) => {
    let style;
    try {
      const { body } = await cache.get('basemap/style.json', BASEMAP.style, 'application/json');
      style = JSON.parse(body.toString('utf8'));
    } catch (err) {
      app.log.warn({ err }, 'basemap.de-Stil nicht erreichbar');
      return reply.code(502).send({ error: 'upstream' });
    }
    for (const key of Object.keys(style.sources)) {
      style.sources[key] = {
        type: 'vector',
        tiles: ['/tiles/basemap/{z}/{x}/{y}.pbf'],
        minzoom: 0,
        maxzoom: BASEMAP.maxZoom,
        attribution: BASEMAP.attribution,
      };
    }
    style.sprite = '/tiles/basemap/sprite';
    style.glyphs = '/tiles/basemap/fonts/{fontstack}/{range}.pbf';
    // ol-mapbox-style lädt Webfonts sonst von cdn.jsdelivr.net
    style.metadata = {
      ...style.metadata,
      'ol:webfonts': '/fonts/{font-family}/{fontweight}{-fontstyle}.css',
    };
    return reply.header('Cache-Control', 'public, max-age=3600').send(style);
  });

  app.get<{ Params: { z: string; x: string; y: string } }>(
    '/tiles/basemap/:z/:x/:y.pbf',
    (req, reply) => {
      const [z, x, y] = [req.params.z, req.params.x, req.params.y].map(Number) as [
        number,
        number,
        number,
      ];
      if (!isValidTile(z, x, y, BASEMAP.maxZoom)) return reply.code(400).send({ error: 'tile' });
      const t = basemapTile(z, x, y);
      return send(reply, () => cache.get(t.key, t.url, t.type));
    },
  );

  app.get<{ Params: { file: string } }>('/tiles/basemap/:file', (req, reply) => {
    const m = /^sprite(@2x)?\.(json|png)$/.exec(req.params.file);
    if (!m) return reply.code(404).send({ error: 'not_found' });
    const name = `sprite${m[1] ?? ''}.${m[2]}`;
    const url = `${BASEMAP.sprite}${m[1] ?? ''}.${m[2]}`;
    return send(reply, () =>
      cache.get(`basemap/${name}`, url, m[2] === 'png' ? 'image/png' : 'application/json'),
    );
  });

  app.get<{ Params: { font: string; range: string } }>(
    '/tiles/basemap/fonts/:font/:range',
    (req, reply) => {
      const { font, range } = req.params;
      if (!/^[\w ,-]{1,100}$/.test(font) || !/^\d{1,5}-\d{1,5}\.pbf$/.test(range)) {
        return reply.code(400).send({ error: 'font' });
      }
      return send(reply, () =>
        cache.get(
          `basemap/fonts/${font}/${range}`,
          `${BASEMAP.fonts}/${encodeURIComponent(font)}/${range}`,
          'application/x-protobuf',
        ),
      );
    },
  );

  // Admin: Größe des Kachel-Caches für die Speicher-Übersicht
  app.get('/api/admin/storage/tiles', async (req) => {
    requireAdmin(req);
    return { bytes: cache.size(), maxBytes: opts.maxBytes ?? 0 };
  });

  // Admin: alle Landesdienste mit einem Testbild prüfen; Ergebnis 30 s wiederverwenden (kein Dauerfeuer)
  let last: { at: number; result: Promise<DopStatus[]> } | null = null;
  app.get('/api/admin/dop-status', async (req) => {
    requireAdmin(req);
    if (!last || Date.now() - last.at > 30_000)
      last = { at: Date.now(), result: checkDop(opts.fetchFn ?? fetch, opts.userAgent) };
    return { services: await last.result };
  });

  // Luftbild: eine XYZ-Schicht für ganz Deutschland, der Server wählt das Land.
  app.get<{ Params: { z: string; x: string; y: string } }>(
    '/tiles/dop/:z/:x/:y.jpg',
    (req, reply) => {
      const [z, x, y] = [req.params.z, req.params.x, req.params.y].map(Number) as [
        number,
        number,
        number,
      ];
      if (!isValidTile(z, x, y, DOP_MAX_ZOOM)) return reply.code(400).send({ error: 'tile' });
      const t = dopTile(z, x, y);
      if (!t) return reply.header('Cache-Control', ONE_WEEK).type('image/png').send(EMPTY_PNG);
      return send(reply, () => cache.job(t));
    },
  );

  // Quellenvermerke für einen Bereich (bbox = minLon,minLat,maxLon,maxLat): nur die beteiligten Länder.
  app.get<{ Querystring: { bbox?: string } }>('/tiles/attribution', async (req, reply) => {
    const b = (req.query.bbox ?? '').split(',').map(Number);
    if (b.length !== 4 || b.some((v) => !Number.isFinite(v)))
      return reply.code(400).send({ error: 'bbox' });
    const [minLon, minLat, maxLon, maxLat] = b as [number, number, number, number];
    const codes = new Set<string>();
    // shortcut: Stichprobe auf 9×9 Punkten statt echter Flächenverschneidung; reicht für Exportbereiche.
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) {
        const code = landAt(
          minLon + ((maxLon - minLon) * i) / 8,
          minLat + ((maxLat - minLat) * j) / 8,
        );
        if (code && DOP[code]) codes.add(code);
      }
    }
    return { basemap: BASEMAP.attribution, dop: [...codes].map((c) => DOP[c]!.attribution) };
  });
}
