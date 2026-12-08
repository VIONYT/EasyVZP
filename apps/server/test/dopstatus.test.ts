import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { checkDop } from '../src/tiles/status.js';
import { createUser, login, testDb } from './helpers.js';

// Bayern antwortet nicht, BW meldet einen WMS-Fehler (wie im Dezember 2026), Saarland HTTP 500
const fakeFetch = (async (url: string) => {
  const host = new URL(url).host;
  if (host.includes('bayern')) throw Object.assign(new Error('t'), { name: 'TimeoutError' });
  if (host.includes('saarland')) return new Response('x', { status: 500 });
  if (host.includes('lgl-bw'))
    return new Response(
      '<ServiceExceptionReport><ServiceException code="LayerNotDefined">\n Dataset IMAGES_DOP_20_RGB not found &quot;x&quot;\n</ServiceException></ServiceExceptionReport>',
      { headers: { 'content-type': 'text/xml' } },
    );
  return new Response(new Uint8Array([0xff, 0xd8]), { headers: { 'content-type': 'image/jpeg' } });
}) as unknown as typeof fetch;

describe('Luftbild-Dienste prüfen', () => {
  it('meldet je Land erreichbar oder den Fehler', async () => {
    const s = await checkDop(fakeFetch, 'test');
    expect(s).toHaveLength(16);
    const by = Object.fromEntries(s.map((x) => [x.code, x]));
    expect(by['03']).toMatchObject({ name: 'Niedersachsen', ok: true });
    expect(by['08']).toMatchObject({ ok: false, error: 'Dataset IMAGES_DOP_20_RGB not found "x"' });
    expect(by['09']).toMatchObject({ ok: false, error: 'Zeitüberschreitung' });
    expect(by['10']).toMatchObject({ ok: false, error: 'HTTP 500' });
  });

  it('nur für Admins', async () => {
    const db = await testDb();
    const app = buildApp({
      db,
      logLevel: 'silent',
      tiles: { cacheDir: '/nonexistent', concurrency: 1, userAgent: 'test', fetchFn: fakeFetch },
    });
    await createUser(db, 'chef@firma.de', 'admin');
    await createUser(db, 'anna@firma.de');
    const admin = await login(app, 'chef@firma.de');
    const anna = await login(app, 'anna@firma.de');
    const get = (cookie: string) =>
      app.inject({ url: '/api/admin/dop-status', headers: { cookie } });
    expect((await get(anna.cookie)).statusCode).toBe(403);
    const r = await get(admin.cookie);
    expect(r.statusCode).toBe(200);
    expect(r.json().services.filter((x: { ok: boolean }) => !x.ok)).toHaveLength(3);
    await app.close();
  });
});
