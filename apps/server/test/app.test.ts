import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/index.js';
import { testDb } from './helpers.js';

describe('GET /healthz', () => {
  it('meldet ok, wenn die Datenbank antwortet', async () => {
    const app = buildApp({ db: await testDb(), logLevel: 'silent' });
    const res = await app.inject('/healthz');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('meldet 503, wenn die Datenbank nicht erreichbar ist', async () => {
    const db = createDb('postgres://x:y@127.0.0.1:1/x');
    const app = buildApp({ db, logLevel: 'silent' });
    const res = await app.inject('/healthz');
    expect(res.statusCode).toBe(503);
    await db.destroy();
  });

  it('setzt Sicherheits-Header (CSP, kein Framing)', async () => {
    const app = buildApp({ db: await testDb(), logLevel: 'silent' });
    const res = await app.inject('/healthz');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('loadConfig', () => {
  it('verlangt DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('setzt Standardwerte', () => {
    const c = loadConfig({ DATABASE_URL: 'postgres://x' });
    expect(c.PORT).toBe(3000);
    expect(c.TRUST_PROXY).toBe(false);
  });

  it('leere Variablen aus compose gelten als nicht gesetzt', () => {
    const c = loadConfig({
      DATABASE_URL: 'postgres://x',
      ADMIN_EMAIL: '',
      ADMIN_INITIAL_PASSWORD: '',
      NOMINATIM_EMAIL: '',
    });
    expect(c.ADMIN_EMAIL).toBeUndefined();
    expect(c.NOMINATIM_EMAIL).toBeUndefined();
    expect(c.TILE_CACHE_MAX_GB).toBe(20);
  });

  it('verlangt ein ausreichend langes Startpasswort', () => {
    expect(() =>
      loadConfig({ DATABASE_URL: 'postgres://x', ADMIN_INITIAL_PASSWORD: 'kurz' }),
    ).toThrow();
  });
});

describe('GET /fonts', () => {
  let app: ReturnType<typeof buildApp>;
  afterAll(() => app?.close());

  it('liefert Webfont-CSS und Schriftdateien lokal aus', async () => {
    app = buildApp({
      db: await testDb(),
      logLevel: 'silent',
      tiles: { cacheDir: '/nonexistent', concurrency: 1, userAgent: 'test' },
    });
    const css = await app.inject('/fonts/roboto/500-italic.css');
    expect(css.statusCode).toBe(200);
    expect(css.headers['content-type']).toContain('text/css');
    const file = /url\(\.\/files\/([\w-]+\.woff2)\)/.exec(css.body)![1];
    const woff = await app.inject(`/fonts/roboto/files/${file}`);
    expect(woff.statusCode).toBe(200);
    expect(woff.headers['content-type']).toBe('font/woff2');
  });

  it('verweigert fremde Familien und Pfadtricks', async () => {
    expect((await app.inject('/fonts/arial/400.css')).statusCode).toBe(404);
    expect((await app.inject('/fonts/roboto/..%2Fpackage.json')).statusCode).toBe(404);
    expect((await app.inject('/fonts/roboto/files/..%2F..%2Fpackage.json')).statusCode).toBe(404);
  });
});

describe('GET /catalog', () => {
  it('liefert nur catalog.json und Schilder-SVGs aus dem Katalogordner', async () => {
    const dir = new URL('../../../catalog', import.meta.url).pathname;
    const app = buildApp({ db: await testDb(), logLevel: 'silent', catalogDir: dir });
    expect((await app.inject('/catalog/selection.json')).statusCode).toBe(404);
    expect((await app.inject('/catalog/scripts/import.mjs')).statusCode).toBe(404);
    expect((await app.inject('/catalog/signs/..%2Fselection.json')).statusCode).toBe(404);
    const svg = await app.inject('/catalog/signs/250.svg');
    expect([200, 404]).toContain(svg.statusCode); // 404, solange der Import noch läuft
    if (svg.statusCode === 200) {
      expect(svg.headers['content-type']).toContain('image/svg+xml');
      expect(svg.headers['content-security-policy']).toBeDefined();
    }
  });
});
