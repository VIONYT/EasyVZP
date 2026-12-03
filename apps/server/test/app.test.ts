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
