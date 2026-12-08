import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { PNG_BASE64, authed, createUser, login, testDb, type Session } from './helpers.js';

const feature = (i: number) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [i, i] },
  properties: { kind: 'sign', signId: '250', sizeM: 6 },
});
const content = (n: number) => ({
  schemaVersion: 1,
  view: { center: [9.8, 52.3], zoom: 18, rotation: 0 },
  features: {
    type: 'FeatureCollection',
    features: Array.from({ length: n }, (_, i) => feature(i)),
  },
});

async function scenario(versionIntervalMs: number) {
  const db = await testDb();
  const app = buildApp({ db, logLevel: 'silent', versionIntervalMs });
  await createUser(db, 'anna@firma.de');
  await createUser(db, 'ben@firma.de');
  const anna = await login(app, 'anna@firma.de');
  const ben = await login(app, 'ben@firma.de');
  const call = (s: Session, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: authed(s), ...(payload && { payload }) });
  const project = (await call(anna, 'POST', '/api/projects', { name: 'P' })).json().project;
  const plan = (
    await call(anna, 'POST', '/api/plans', {
      projectId: project.id,
      name: 'Sperrung',
      background: 'map',
    })
  ).json().plan;
  const token = 'anna-fenster-token-01';
  await call(anna, 'POST', `/api/plans/${plan.id}/lock`, { token });
  let version = 1;
  const save = async (n: number) => {
    const r = await call(anna, 'PUT', `/api/plans/${plan.id}`, {
      version,
      lockToken: token,
      content: content(n),
    });
    expect(r.statusCode).toBe(200);
    version = r.json().version;
  };
  const list = async () =>
    (await call(anna, 'GET', `/api/plans/${plan.id}/versions`)).json().versions;
  return { app, db, anna, ben, call, plan, token, save, list, version: () => version };
}

describe('Versionsverlauf', () => {
  it('legt Zwischenstände an, stellt wieder her (vorher gesichert) und öffnet als neuen Plan', async () => {
    const s = await scenario(0);
    await s.save(1); // vorher leer → kein Zwischenstand
    await s.save(2); // Stand mit 1 Element wird abgelegt
    await s.save(3);
    let versions = await s.list();
    expect(versions.map((v: { elements: number }) => v.elements)).toEqual([2, 1]);
    expect(versions[0]).toMatchObject({ user_name: expect.any(String) });

    // nur mit eigener Sperre
    const one = versions[1].id;
    const foreign = await s.call(s.ben, 'POST', `/api/plans/${s.plan.id}/versions/${one}/restore`, {
      version: s.version(),
      lockToken: 'ben-fenster-token-0001',
    });
    expect(foreign.statusCode).toBe(409);

    const r = await s.call(s.anna, 'POST', `/api/plans/${s.plan.id}/versions/${one}/restore`, {
      version: s.version(),
      lockToken: s.token,
    });
    expect(r.statusCode).toBe(200);
    const now = (await s.call(s.anna, 'GET', `/api/plans/${s.plan.id}`)).json().plan;
    expect(now.content.features.features).toHaveLength(1);
    expect(now.version).toBe(r.json().version);
    versions = await s.list();
    expect(versions[0].elements).toBe(3); // Stand vor dem Wiederherstellen ist gesichert

    // Lageplan-Bild: der neue Plan übernimmt es (die Lage steckt im Inhalt)
    await s.db
      .insertInto('plan_images')
      .values({ plan_id: s.plan.id, data: Buffer.from(PNG_BASE64, 'base64'), mime: 'image/png' })
      .execute();
    const copy = await s.call(
      s.anna,
      'POST',
      `/api/plans/${s.plan.id}/versions/${versions[0].id}/copy`,
      {
        label: 'Stand 08.12.2026',
      },
    );
    expect(copy.statusCode).toBe(201);
    expect(copy.json().plan.name).toBe('Sperrung (Stand 08.12.2026)');
    const opened = (await s.call(s.anna, 'GET', `/api/plans/${copy.json().plan.id}`)).json().plan;
    expect(opened.content.features.features).toHaveLength(3);
    const image = await s.call(s.anna, 'GET', `/api/plans/${opened.id}/background-image`);
    expect(image.headers['content-type']).toBe('image/png');
  });

  it('hält den Mindestabstand ein und behält höchstens 50 Stände', async () => {
    const slow = await scenario(15 * 60_000);
    await slow.save(1);
    await slow.save(2);
    await slow.save(3);
    expect(await slow.list()).toHaveLength(1); // nur der erste, danach 15 min Pause

    const fast = await scenario(0);
    for (let i = 1; i <= 53; i++) await fast.save(i);
    const v = await fast.list();
    expect(v).toHaveLength(50);
    expect(v[0].elements).toBe(52); // neuester Zwischenstand = Stand vor dem letzten Speichern
  });

  it('Speicher-Übersicht und Ausdünnen nur für Admins; alte Zwischenstände werden gelöscht', async () => {
    const s = await scenario(0);
    for (let i = 1; i <= 4; i++) await s.save(i); // 3 Zwischenstände
    await createUser(s.db, 'chef@firma.de', 'admin');
    const chef = await login(s.app, 'chef@firma.de');

    expect((await s.call(s.anna, 'GET', '/api/admin/storage')).statusCode).toBe(403);
    const st = (await s.call(chef, 'GET', '/api/admin/storage')).json();
    expect(st.database).toBeGreaterThan(st.versions);
    expect(st.versions).toBeGreaterThan(0);
    expect(st).toMatchObject({ planCount: 1, versionCount: 3, pdfCount: 0, pdfBytes: 0 });

    // zwei Stände 100 Tage alt machen
    const ids = (await s.list()).map((v: { id: string }) => v.id);
    await s.db
      .updateTable('plan_versions')
      .set({ created_at: new Date(Date.now() - 100 * 86_400_000) })
      .where('id', 'in', ids.slice(1))
      .execute();
    expect(
      (await s.call(s.anna, 'POST', '/api/admin/versions/prune', { olderThanDays: 90 })).statusCode,
    ).toBe(403);
    const r = await s.call(chef, 'POST', '/api/admin/versions/prune', { olderThanDays: 90 });
    expect(r.json()).toEqual({ deleted: 2 });
    expect(await s.list()).toHaveLength(1);
    expect(
      (await s.call(chef, 'POST', '/api/admin/versions/prune', { olderThanDays: 0 })).statusCode,
    ).toBe(400);
  });
});
