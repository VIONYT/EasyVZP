import { describe, expect, it } from 'vitest';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { tileRange } from '../src/tiles/prefetch.js';
import { PNG_BASE64, authed, createUser, login, setup, testDb, type Session } from './helpers.js';

const PNG = Buffer.from(PNG_BASE64, 'base64');

async function scenario(appFor?: Awaited<ReturnType<typeof setup>>) {
  const { db, app } = appFor ?? (await setup());
  await createUser(db, 'anna@firma.de');
  const anna = await login(app, 'anna@firma.de');
  const call = (
    s: Session | null,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: unknown,
  ) =>
    app.inject({
      method,
      url,
      headers: s ? authed(s) : {},
      ...(payload !== undefined && { payload: payload as object }),
    });
  const project = (await call(anna, 'POST', '/api/projects', { name: 'B6' })).json().project;
  const plan = (
    await call(anna, 'POST', '/api/plans', {
      projectId: project.id,
      name: 'Vollsperrung',
      background: 'map',
    })
  ).json().plan;
  // Lageplan ändern nur mit eigener Bearbeitungssperre
  await call(anna, 'POST', `/api/plans/${plan.id}/lock`, { token: 'anna-fenster-token-1' });
  const putImage = (body: Buffer, type = 'image/png') =>
    app.inject({
      method: 'PUT',
      url: `/api/plans/${plan.id}/background-image?token=anna-fenster-token-1`,
      headers: { ...authed(anna), 'content-type': type },
      payload: body,
    });
  return { db, app, anna, plan, call, putImage };
}

describe('Lageplan als Hintergrundbild', () => {
  it('nur echte PNG/JPEG, abrufbar, beim Kopieren mitkopiert, löschbar', async () => {
    const { anna, plan, call, putImage } = await scenario();
    expect((await putImage(Buffer.from('<svg/>'), 'image/png')).statusCode).toBe(400);
    expect((await putImage(PNG)).statusCode).toBe(200);
    const got = await call(anna, 'GET', `/api/plans/${plan.id}/background-image`);
    expect(got.headers['content-type']).toBe('image/png');
    expect(got.rawPayload.equals(PNG)).toBe(true);
    const copy = (await call(anna, 'POST', `/api/plans/${plan.id}/copy`, {})).json().plan;
    expect((await call(anna, 'GET', `/api/plans/${copy.id}/background-image`)).statusCode).toBe(
      200,
    );
    // anderes Fenster derselben Person (anderes Token): darf nicht ändern
    expect(
      (
        await call(
          anna,
          'DELETE',
          `/api/plans/${plan.id}/background-image?token=altes-fenster-token-2`,
        )
      ).statusCode,
    ).toBe(423);
    await call(anna, 'DELETE', `/api/plans/${plan.id}/background-image?token=anna-fenster-token-1`);
    expect((await call(anna, 'GET', `/api/plans/${plan.id}/background-image`)).statusCode).toBe(
      404,
    );
    expect((await call(null, 'GET', `/api/plans/${copy.id}/background-image`)).statusCode).toBe(
      401,
    );
  });

  it('nur mit eigener Sperre änderbar', async () => {
    const { db, app, plan, call } = await scenario();
    await createUser(db, 'ben@firma.de');
    const ben = await login(app, 'ben@firma.de');
    const put = await app.inject({
      method: 'PUT',
      url: `/api/plans/${plan.id}/background-image?token=anna-fenster-token-1`,
      headers: { ...authed(ben), 'content-type': 'image/png' },
      payload: PNG,
    });
    expect(put.statusCode).toBe(423);
    expect(
      (
        await call(
          ben,
          'DELETE',
          `/api/plans/${plan.id}/background-image?token=anna-fenster-token-1`,
        )
      ).statusCode,
    ).toBe(423);
  });
});

describe('Lese-Links', () => {
  it('ohne Konto lesbar, nur Hash gespeichert, widerrufbar, Ablauf und Papierkorb sperren', async () => {
    const { db, anna, plan, call, putImage } = await scenario();
    await putImage(PNG);
    const created = await call(anna, 'POST', `/api/plans/${plan.id}/shares`, { days: 14 });
    expect(created.statusCode).toBe(201);
    const { token, share } = created.json();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const stored = await db
      .selectFrom('share_links')
      .select('token_hash')
      .executeTakeFirstOrThrow();
    expect(stored.token_hash).not.toContain(token);

    const view = await call(null, 'GET', `/api/share/${token}`);
    expect(view.statusCode).toBe(200);
    expect(view.json().plan).toMatchObject({
      name: 'Vollsperrung',
      project_name: 'B6',
      hasImage: true,
    });
    expect(view.json().plan).not.toHaveProperty('id');
    expect((await call(null, 'GET', `/api/share/${token}/background-image`)).statusCode).toBe(200);
    expect((await call(null, 'GET', `/api/share/${'x'.repeat(43)}`)).statusCode).toBe(404);
    expect((await call(null, 'GET', '/api/share/kurz')).statusCode).toBe(400);
    expect((await call(anna, 'GET', `/api/plans/${plan.id}/shares`)).json().shares).toHaveLength(1);

    // Papierkorb: Link wirkt nicht mehr
    await call(anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'deleted' });
    expect((await call(null, 'GET', `/api/share/${token}`)).statusCode).toBe(404);
    await call(anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'active' });
    expect((await call(null, 'GET', `/api/share/${token}`)).statusCode).toBe(200);

    // Projekt im Papierkorb (Bereinigung durch Admin): Link wirkt nicht mehr
    const projectId = (await call(anna, 'GET', `/api/plans/${plan.id}`)).json().plan.project_id;
    await db
      .updateTable('projects')
      .set({ status: 'deleted' })
      .where('id', '=', projectId)
      .execute();
    expect((await call(null, 'GET', `/api/share/${token}`)).statusCode).toBe(404);
    await db
      .updateTable('projects')
      .set({ status: 'active' })
      .where('id', '=', projectId)
      .execute();
    expect((await call(null, 'GET', `/api/share/${token}`)).statusCode).toBe(200);

    // abgelaufen
    await db
      .updateTable('share_links')
      .set({ expires_at: new Date(Date.now() - 1000) })
      .execute();
    expect((await call(null, 'GET', `/api/share/${token}`)).statusCode).toBe(404);
    expect((await call(anna, 'GET', `/api/plans/${plan.id}/shares`)).json().shares).toHaveLength(0);

    // widerrufen
    const second = (await call(anna, 'POST', `/api/plans/${plan.id}/shares`, { days: 1 })).json();
    expect((await call(anna, 'DELETE', `/api/shares/${second.share.id}`)).statusCode).toBe(200);
    expect((await call(null, 'GET', `/api/share/${second.token}`)).statusCode).toBe(404);
    expect(
      (await call(anna, 'POST', `/api/plans/${plan.id}/shares`, { days: 400 })).statusCode,
    ).toBe(400);
    expect(share.expires_at).toBeTruthy();
  });
});

describe('Kacheln nur mit Sitzung oder Lese-Link', () => {
  it('ohne Cookie 401, mit Sitzung oder gültigem Lese-Link erlaubt', async () => {
    const db = await testDb();
    const app = buildApp({
      db,
      logLevel: 'silent',
      tiles: {
        cacheDir: await mkdtemp(join(tmpdir(), 'tiles-')),
        concurrency: 1,
        userAgent: 'test',
      },
    });
    await app.ready();
    const { anna, plan, call } = await scenario({ db, app });
    // Kachel über Amsterdam: außerhalb Deutschlands, liefert ohne Abruf beim Landesdienst ein leeres Bild
    const r = tileRange(13, [4.9, 52.37, 4.9, 52.37]);
    const url = `/tiles/dop/13/${r.x0}/${r.y0}.jpg`;
    const tile = (cookie?: string) => app.inject({ url, headers: cookie ? { cookie } : {} });
    expect((await tile()).statusCode).toBe(401);
    expect((await app.inject('/tiles/attribution?bbox=9,52,10,53')).statusCode).toBe(401);
    expect((await tile(anna.cookie)).statusCode).toBe(200);

    const { token, share } = (
      await call(anna, 'POST', `/api/plans/${plan.id}/shares`, { days: 1 })
    ).json();
    const view = await call(null, 'GET', `/api/share/${token}`);
    const cookie = view.cookies.find((c) => c.name === 'easyvzp_share')!;
    expect(cookie).toMatchObject({ path: '/tiles', httpOnly: true, sameSite: 'Lax' });
    expect((await tile(`easyvzp_share=${cookie.value}`)).statusCode).toBe(200);
    expect((await tile('easyvzp_share=erfunden')).statusCode).toBe(401);
    await call(anna, 'DELETE', `/api/shares/${share.id}`);
    // widerrufen: neuer, nicht gemerkter Link desselben Musters wirkt nicht
    const other = (await call(anna, 'POST', `/api/plans/${plan.id}/shares`, { days: 1 })).json();
    await call(anna, 'DELETE', `/api/shares/${other.share.id}`);
    expect((await tile(`easyvzp_share=${other.token}`)).statusCode).toBe(401);
    await app.close();
  });
});
