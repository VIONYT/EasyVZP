import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HttpError, parse, requireUser } from '../http.js';

export interface GeocodeOptions {
  url: string;
  userAgent: string;
  email?: string;
  minIntervalMs?: number;
  fetchFn?: typeof fetch;
}

interface Hit {
  label: string;
  lon: number;
  lat: number;
}

const CACHE_MS = 30 * 24 * 3600 * 1000;
const CACHE_MAX = 2000;

/**
 * Adresssuche über Nominatim – nur vom Server aus (Datenschutz), höchstens 1 Anfrage/s (Nutzungsregeln),
 * Ergebnisse 30 Tage zwischengespeichert.
 * shortcut: Cache und Takt im Prozessspeicher; reicht für einen App-Container.
 */
export async function geocodeRoutes(app: FastifyInstance, opts: GeocodeOptions) {
  const { url, userAgent, email, minIntervalMs = 1100, fetchFn = fetch } = opts;
  const cache = new Map<string, { at: number; hits: Hit[] }>();
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;
  // Warteschlange begrenzen: sonst könnte eine Person mit vielen Anfragen alle anderen stundenlang aufhalten
  let pending = 0;
  const MAX_PENDING = 20;

  const lookup = (q: string) => {
    const run = queue.then(async () => {
      const wait = last + minIntervalMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        countrycodes: 'de',
        limit: '6',
        'accept-language': 'de',
      });
      if (email) params.set('email', email);
      const res = await fetchFn(`${url}/search?${params}`, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new HttpError(502, 'geocoder');
      const data = (await res.json()) as { display_name: string; lon: string; lat: string }[];
      return data.map((d) => ({ label: d.display_name, lon: Number(d.lon), lat: Number(d.lat) }));
    });
    queue = run.catch(() => undefined);
    return run;
  };

  app.get('/api/geocode', async (req) => {
    requireUser(req);
    const { q } = parse(z.object({ q: z.string().trim().min(2).max(200) }), req.query);
    const key = q.toLowerCase();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return { results: hit.hits };
    if (pending >= MAX_PENDING) throw new HttpError(429, 'too_many_attempts');
    pending++;
    const hits = await lookup(q).finally(() => pending--);
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), hits });
    return { results: hits };
  });
}
