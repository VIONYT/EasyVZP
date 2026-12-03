import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

describe('GET /healthz', () => {
  it('meldet ok, wenn die Datenbank antwortet', async () => {
    const app = buildApp({ checkDb: async () => {}, logLevel: 'silent' });
    const res = await app.inject('/healthz');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('meldet 503, wenn die Datenbank nicht erreichbar ist', async () => {
    const app = buildApp({
      checkDb: async () => {
        throw new Error('down');
      },
      logLevel: 'silent',
    });
    const res = await app.inject('/healthz');
    expect(res.statusCode).toBe(503);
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
});

describe('GET /fonts', () => {
  const app = buildApp({
    checkDb: async () => {},
    logLevel: 'silent',
    tiles: { cacheDir: '/nonexistent', concurrency: 1, userAgent: 'test' },
  });

  it('liefert Webfont-CSS und Schriftdateien lokal aus', async () => {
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
