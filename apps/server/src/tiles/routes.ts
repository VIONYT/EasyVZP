import type { FastifyInstance, FastifyReply } from 'fastify';
import { TileCache, UpstreamError, type Cached } from './cache.js';
import { isValidTile, landAt, tileBounds3857, toLonLat } from './geo.js';
import { BASEMAP, DOP, DOP_MAX_ZOOM, dopGetMapUrl } from './sources.js';
import { fontRoutes } from './fonts.js';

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
}

export async function tileRoutes(app: FastifyInstance, opts: TileRouteOptions) {
  const cache = new TileCache(opts.cacheDir, opts.concurrency, opts.userAgent);
  await app.register(fontRoutes);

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
      return send(reply, () =>
        cache.get(
          `basemap/${z}/${x}/${y}.pbf`,
          `${BASEMAP.tiles}/${z}/${x}/${y}.pbf`,
          'application/x-protobuf',
        ),
      );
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
      const bbox = tileBounds3857(z, x, y);
      const code = landAt(...toLonLat((bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2));
      const src = code ? DOP[code] : undefined;
      if (!src) return reply.header('Cache-Control', ONE_WEEK).type('image/png').send(EMPTY_PNG);
      return send(reply, () =>
        cache.get(`dop/${code}/${z}/${x}/${y}.jpg`, dopGetMapUrl(src, bbox), 'image/jpeg'),
      );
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
