import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { authed, createUser, login, testDb } from './helpers.js';

function setupWith(fetchFn: typeof fetch) {
  return testDb().then(async (db) => {
    const app = buildApp({
      db,
      logLevel: 'silent',
      geocode: { url: 'https://nominatim.test', userAgent: 'test', minIntervalMs: 300, fetchFn },
    });
    await createUser(db, 'anna@firma.de');
    return { app, s: await login(app, 'anna@firma.de') };
  });
}

describe('GET /api/geocode', () => {
  it('fragt Nominatim gedrosselt an, nur mit Login, und cacht Ergebnisse', async () => {
    const calls: { url: string; at: number }[] = [];
    const fake = (async (url: string) => {
      calls.push({ url, at: Date.now() });
      return new Response(
        JSON.stringify([{ display_name: 'Laatzen, Niedersachsen', lon: '9.81', lat: '52.31' }]),
        {
          headers: { 'content-type': 'application/json' },
        },
      );
    }) as unknown as typeof fetch;
    const { app, s } = await setupWith(fake);
    expect((await app.inject('/api/geocode?q=Laatzen')).statusCode).toBe(401);
    const get = (q: string) =>
      app.inject({ url: `/api/geocode?q=${encodeURIComponent(q)}`, headers: authed(s) });
    const [a, b] = await Promise.all([get('Laatzen'), get('Hannover')]);
    expect(a.json().results).toEqual([{ label: 'Laatzen, Niedersachsen', lon: 9.81, lat: 52.31 }]);
    expect(b.statusCode).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.at - calls[0]!.at).toBeGreaterThanOrEqual(290);
    expect(calls[0]!.url).toContain('countrycodes=de');
    await get('laatzen'); // gleiche Suche (Groß/Klein egal) → aus dem Cache
    expect(calls).toHaveLength(2);
    expect((await get('x')).statusCode).toBe(400);
  });

  it('meldet Fehler des Dienstes als 502', async () => {
    const { app, s } = await setupWith(
      (async () => new Response('busy', { status: 503 })) as unknown as typeof fetch,
    );
    const res = await app.inject({ url: '/api/geocode?q=Laatzen', headers: authed(s) });
    expect(res.statusCode).toBe(502);
  });
});
