import { describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { PNG_BASE64, authed, createUser, login, setup, type Session } from './helpers.js';

type App = Awaited<ReturnType<typeof setup>>['app'];

async function scenario() {
  const { db, app } = await setup();
  await createUser(db, 'chef@firma.de', 'admin');
  await createUser(db, 'anna@firma.de');
  await createUser(db, 'ben@firma.de');
  const admin = await login(app, 'chef@firma.de');
  const anna = await login(app, 'anna@firma.de');
  const ben = await login(app, 'ben@firma.de');
  const project = (
    await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: authed(anna),
      payload: { name: 'B6 Laatzen' },
    })
  ).json().project;
  const plan = (
    await app.inject({
      method: 'POST',
      url: '/api/plans',
      headers: authed(anna),
      payload: {
        projectId: project.id,
        name: 'Vollsperrung',
        background: 'map',
        view: { center: [9.85, 52.27], zoom: 18 },
      },
    })
  ).json().plan;
  return { db, app, admin, anna, ben, project, plan };
}

const req = (
  app: App,
  s: Session,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  payload?: unknown,
) =>
  app.inject({
    method,
    url,
    headers: authed(s),
    ...(payload !== undefined && { payload: payload as object }),
  });

// Ein Editor-Fenster je Nutzer (Token), wie im Browser
const TOKENS = new Map<Session, string>();
const tok = (s: Session) => {
  if (!TOKENS.has(s)) TOKENS.set(s, `token-${Math.random().toString(36).slice(2).padEnd(12, 'x')}`);
  return TOKENS.get(s)!;
};
const lock = (app: App, s: Session, id: string, suffix = '') =>
  req(app, s, 'POST', `/api/plans/${id}/lock${suffix}`, { token: tok(s) });
const put = (app: App, s: Session, id: string, version: number, c: unknown) =>
  req(app, s, 'PUT', `/api/plans/${id}`, { version, lockToken: tok(s), content: c });

const feature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [9.85, 52.27] },
  properties: { kind: 'sign' },
};
const content = (n: number) => ({
  schemaVersion: 1,
  view: { center: [9.85, 52.27], zoom: 18, rotation: 0 },
  features: { type: 'FeatureCollection', features: Array(n).fill(feature) },
});

describe('Projekte und Pläne', () => {
  it('unbekannte Feature-Art wird abgelehnt', async () => {
    const { app, anna, plan } = await scenario();
    await lock(app, anna, plan.id);
    const bad = content(1);
    bad.features.features = [{ ...feature, properties: { kind: 'script' } }];
    expect((await put(app, anna, plan.id, 1, bad)).statusCode).toBe(400);
    expect((await put(app, anna, plan.id, 1, content(1))).statusCode).toBe(200);
  });

  it('alle Nutzer sehen alle Projekte; neuer Plan hat leeren Inhalt und Version 1', async () => {
    const { app, ben, plan } = await scenario();
    const list = (await req(app, ben, 'GET', '/api/projects')).json().projects;
    expect(list).toHaveLength(1);
    expect(list[0].plans.map((p: { name: string }) => p.name)).toEqual(['Vollsperrung']);
    const got = (await req(app, ben, 'GET', `/api/plans/${plan.id}`)).json();
    expect(got.plan.version).toBe(1);
    expect(got.plan.content.features.features).toEqual([]);
    expect(got.plan.project_name).toBe('B6 Laatzen');
  });

  it('weißer Hintergrund braucht Breite und Länge', async () => {
    const { app, anna, project } = await scenario();
    const bad = await req(app, anna, 'POST', '/api/plans', {
      projectId: project.id,
      name: 'Leer',
      background: 'blank',
    });
    expect(bad.statusCode).toBe(400);
    const ok = await req(app, anna, 'POST', '/api/plans', {
      projectId: project.id,
      name: 'Leer',
      background: 'blank',
      blankSize: { widthM: 100, lengthM: 60 },
    });
    expect(ok.statusCode).toBe(201);
  });

  it('Archiv und Papierkorb: Pläne und Projekte wandern in die richtige Ansicht und zurück', async () => {
    const { app, anna, project, plan } = await scenario();
    await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'archived' });
    const view = async (s: string) =>
      (await req(app, anna, 'GET', `/api/projects?status=${s}`))
        .json()
        .projects.map((p: { name: string; plans: { name: string }[] }) => [
          p.name,
          p.plans.map((x) => x.name),
        ]);
    expect(await view('active')).toEqual([['B6 Laatzen', []]]);
    expect(await view('archived')).toEqual([['B6 Laatzen', ['Vollsperrung']]]);
    await req(app, anna, 'PATCH', `/api/projects/${project.id}`, { status: 'deleted' });
    expect(await view('active')).toEqual([]);
    expect(await view('deleted')).toEqual([['B6 Laatzen', ['Vollsperrung']]]);
    await req(app, anna, 'PATCH', `/api/projects/${project.id}`, { status: 'active' });
    await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'active' });
    expect(await view('active')).toEqual([['B6 Laatzen', ['Vollsperrung']]]);
  });

  it('kopiert, benennt um und verschiebt Pläne', async () => {
    const { app, anna, plan } = await scenario();
    const other = (await req(app, anna, 'POST', '/api/projects', { name: 'Kreuzung' })).json()
      .project;
    const copy = (await req(app, anna, 'POST', `/api/plans/${plan.id}/copy`, {})).json().plan;
    expect(copy.name).toBe('Vollsperrung (Kopie)');
    const moved = await req(app, anna, 'PATCH', `/api/plans/${copy.id}`, {
      name: 'Abschnitt 2',
      projectId: other.id,
    });
    expect(moved.json().plan).toMatchObject({ name: 'Abschnitt 2', project_id: other.id });
  });
});

describe('Bearbeitungssperre und Speichern', () => {
  it('nur eine Person bearbeitet; die andere sieht, wer sperrt', async () => {
    const { app, anna, ben, plan } = await scenario();
    expect((await lock(app, anna, plan.id)).json().lock.mine).toBe(true);
    const benLock = (await lock(app, ben, plan.id)).json().lock;
    expect(benLock).toMatchObject({ mine: false, byName: 'anna' });
    const save = await req(app, ben, 'PUT', `/api/plans/${plan.id}`, {
      lockToken: tok(ben),
      version: 1,
      content: content(1),
    });
    expect(save.statusCode).toBe(423);
  });

  it('speichert mit Version, erkennt Konflikte und verlängert die Sperre', async () => {
    const { app, anna, plan } = await scenario();
    await lock(app, anna, plan.id);
    const first = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      lockToken: tok(anna),
      version: 1,
      content: content(2),
    });
    expect(first.json()).toEqual({ version: 2 });
    const stale = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      lockToken: tok(anna),
      version: 1,
      content: content(3),
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toBe('version_conflict');
    const reloaded = (await req(app, anna, 'GET', `/api/plans/${plan.id}`)).json().plan;
    expect(reloaded.content.features.features).toHaveLength(2);
  });

  it('abgelaufene Sperren kann jemand anderes übernehmen', async () => {
    const { db, app, anna, ben, plan } = await scenario();
    await lock(app, anna, plan.id);
    await db
      .updateTable('plans')
      .set({ lock_expires_at: sql`now() - interval '1 second'` })
      .execute();
    expect((await lock(app, ben, plan.id)).json().lock.mine).toBe(true);
    expect((await put(app, anna, plan.id, 1, content(1))).statusCode).toBe(423);
  });

  it('Sperre meldet den aktuellen Stand: wer sie neu bekommt, erkennt eine veraltete Fassung', async () => {
    const { app, anna, ben, plan } = await scenario();
    expect((await lock(app, anna, plan.id)).json().lock.version).toBe(1);
    await put(app, anna, plan.id, 1, content(1));
    await req(app, anna, 'DELETE', `/api/plans/${plan.id}/lock?token=${tok(anna)}`);
    // Ben hatte Version 1 geladen; beim Übernehmen der freien Sperre sieht er Version 2
    expect((await lock(app, ben, plan.id)).json().lock).toMatchObject({ mine: true, version: 2 });
  });

  it('Admin übernimmt eine Sperre (protokolliert); Nutzer dürfen das nicht', async () => {
    const { db, app, admin, anna, ben, plan } = await scenario();
    await lock(app, anna, plan.id);
    expect((await lock(app, ben, plan.id, '/takeover')).statusCode).toBe(403);
    expect((await lock(app, admin, plan.id, '/takeover')).json().lock.mine).toBe(true);
    expect((await lock(app, anna, plan.id)).json().lock).toMatchObject({
      mine: false,
      byName: 'chef',
    });
    const log = await db
      .selectFrom('audit_log')
      .select(['action', 'details'])
      .where('action', '=', 'lock_takeover')
      .execute();
    expect(log[0]!.details).toMatchObject({ from: 'anna' });
  });

  it('gibt die Sperre frei; archivierte Pläne sind nicht bearbeitbar', async () => {
    const { app, anna, ben, plan } = await scenario();
    await lock(app, anna, plan.id);
    await req(app, anna, 'DELETE', `/api/plans/${plan.id}/lock?token=${tok(anna)}`);
    expect((await lock(app, ben, plan.id)).json().lock.mine).toBe(true);
    await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'archived' });
    expect((await lock(app, ben, plan.id)).json().lock.mine).toBe(false);
  });

  it('derselbe Nutzer übernimmt seine Sperre in einem neuen Fenster; das alte darf weder speichern noch freigeben', async () => {
    const { app, anna, plan } = await scenario();
    const oldWindow = 'altes-fenster-0000';
    const newWindow = 'neues-fenster-0000';
    await req(app, anna, 'POST', `/api/plans/${plan.id}/lock`, { token: oldWindow });
    expect(
      (await req(app, anna, 'POST', `/api/plans/${plan.id}/lock`, { token: newWindow })).json().lock
        .mine,
    ).toBe(true);
    const stale = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      version: 1,
      lockToken: oldWindow,
      content: content(1),
    });
    expect(stale.json()).toEqual({ error: 'not_locked' });
    await req(app, anna, 'DELETE', `/api/plans/${plan.id}/lock?token=${oldWindow}`);
    expect(
      (await req(app, anna, 'POST', `/api/plans/${plan.id}/lock`, { token: newWindow })).json().lock
        .mine,
    ).toBe(true);
    const ok = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      version: 1,
      lockToken: newWindow,
      content: content(1),
    });
    expect(ok.statusCode).toBe(200);
  });

  it('prüft den Inhalt (Schema, Anzahl)', async () => {
    const { app, anna, plan } = await scenario();
    await lock(app, anna, plan.id);
    const bad = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      lockToken: tok(anna),
      version: 1,
      content: { schemaVersion: 2 },
    });
    expect(bad.statusCode).toBe(400);
    const tooMany = await req(app, anna, 'PUT', `/api/plans/${plan.id}`, {
      lockToken: tok(anna),
      version: 1,
      content: content(20_001),
    });
    expect([400, 413]).toContain(tooMany.statusCode);
  });
});

describe('Admin-Bereinigung', () => {
  it('listet Projekte mit letzter Aktivität, archiviert/löscht in Massen und leert den Papierkorb', async () => {
    const { db, app, admin, anna, project, plan } = await scenario();
    expect((await req(app, anna, 'GET', '/api/admin/projects')).statusCode).toBe(403);
    const list = (await req(app, admin, 'GET', '/api/admin/projects')).json().projects;
    expect(list[0]).toMatchObject({ name: 'B6 Laatzen', planCount: 1 });
    expect(new Date(list[0].lastActivity).getTime()).toBeGreaterThan(Date.now() - 60_000);
    await req(app, admin, 'POST', '/api/admin/cleanup', {
      projectIds: [project.id],
      action: 'delete',
    });
    const emptied = (await req(app, admin, 'POST', '/api/admin/trash/empty')).json();
    expect(emptied).toEqual({ plans: 0, projects: 1 });
    expect(await db.selectFrom('plans').select('id').where('id', '=', plan.id).execute()).toEqual(
      [],
    );
  });
});

describe('Schriftfeld und Export (M7)', () => {
  it('verantwortliche Person: Namensliste für alle, nur aktive Nutzer wählbar', async () => {
    const { app, anna, ben, plan } = await scenario();
    const names = (await req(app, ben, 'GET', '/api/users/names')).json().users;
    expect(names.map((u: { name: string }) => u.name).length).toBe(3);
    expect(names[0]).not.toHaveProperty('email');
    const target = names[2].id;
    const r = await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, { responsibleUserId: target });
    expect(r.json().plan.responsible_user_id).toBe(target);
    const bad = await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, {
      responsibleUserId: '00000000-0000-4000-8000-000000000000',
    });
    expect(bad.statusCode).toBe(400);
  });

  it('Unterschrift: eigene immer, fremde nur mit Freigabe (protokolliert), kein Direktabruf', async () => {
    const { db, app, anna, ben, plan } = await scenario();
    const annaId = (await req(app, anna, 'GET', '/api/me')).json().user.id;
    await req(app, anna, 'PUT', '/api/me/signature', { data: PNG_BASE64 });
    await req(app, anna, 'PATCH', `/api/plans/${plan.id}`, { responsibleUserId: annaId });
    const sig = (s: Session) => req(app, s, 'GET', `/api/plans/${plan.id}/signature`);
    const names = async (s: Session) =>
      (await req(app, s, 'GET', '/api/users/names'))
        .json()
        .users.find((u: { id: string }) => u.id === annaId).hasSignature;

    expect((await sig(anna)).headers['content-type']).toBe('image/png');
    expect((await sig(ben)).statusCode).toBe(403);
    expect(await names(anna)).toBe(true);
    expect(await names(ben)).toBe(false);
    // der frühere Direktabruf fremder Unterschriften ist weg
    expect((await req(app, ben, 'GET', `/api/users/${annaId}/signature`)).statusCode).toBe(404);

    const shared = await req(app, anna, 'PUT', '/api/me/signature/shared', { shared: true });
    expect(shared.json()).toEqual({ shared: true });
    expect((await req(app, anna, 'GET', '/api/me')).json().user.signatureShared).toBe(true);
    expect((await sig(ben)).statusCode).toBe(200);
    expect(await names(ben)).toBe(true);
    const log = await db
      .selectFrom('audit_log')
      .select(['action', 'details'])
      .where('action', '=', 'signature_used')
      .execute();
    expect(log).toHaveLength(1); // nur die fremde Verwendung
    expect(log[0]!.details).toMatchObject({ planId: plan.id, userId: annaId });

    // deaktivierte Person: nicht mehr verwendbar
    await db.updateTable('users').set({ active: false }).where('id', '=', annaId).execute();
    expect((await sig(ben)).statusCode).toBe(403);
    expect(
      (await req(app, ben, 'PUT', '/api/me/signature/shared', { shared: 'ja' })).statusCode,
    ).toBe(400);
  });

  it('Export-Datensatz mit Schnappschuss wird gespeichert und gelistet', async () => {
    const { app, ben, plan } = await scenario();
    const r = await req(app, ben, 'POST', `/api/plans/${plan.id}/exports`, {
      params: { pages: [{ paper: 'A3', scale: 500 }] },
      snapshot: content(2),
    });
    expect(r.statusCode).toBe(201);
    const list = (await req(app, ben, 'GET', `/api/plans/${plan.id}/exports`)).json().exports;
    expect(list).toHaveLength(1);
    expect(list[0].params.pages[0].paper).toBe('A3');
    expect(list[0]).not.toHaveProperty('snapshot');
    const bad = await req(app, ben, 'POST', `/api/plans/${plan.id}/exports`, {
      params: {},
      snapshot: { schemaVersion: 2 },
    });
    expect(bad.statusCode).toBe(400);
  });
});

describe('Vorlagen (M11)', () => {
  const data = (n = 1) => ({
    type: 'FeatureCollection',
    features: Array(n).fill({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: { kind: 'sign', signId: '250', sizeM: 6 },
    }),
  });
  it('alle sehen alle Vorlagen; löschen nur Ersteller/Admin; Inhalt wird geprüft', async () => {
    const { app, admin, anna, ben } = await scenario();
    const png = `data:image/png;base64,${PNG_BASE64}`;
    const created = await req(app, anna, 'POST', '/api/templates', {
      name: 'Vollsperrung B6',
      data: data(2),
      preview: png,
    });
    expect(
      (
        await req(app, anna, 'POST', '/api/templates', {
          name: 'x',
          data: data(1),
          preview: 'data:image/svg+xml;base64,PHN2Zz4=',
        })
      ).statusCode,
    ).toBe(400);
    expect(created.statusCode).toBe(201);
    const id = created.json().template.id;
    const list = (await req(app, ben, 'GET', '/api/templates')).json().templates;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Vollsperrung B6', created_by_name: expect.any(String) });
    expect(list[0].data.features).toHaveLength(2);
    expect(list[0].preview).toBe(png);
    expect((await req(app, ben, 'PATCH', `/api/templates/${id}`, { name: 'x' })).statusCode).toBe(
      403,
    );
    expect(
      (await req(app, anna, 'PATCH', `/api/templates/${id}`, { name: '  Sperre B6 neu ' }))
        .statusCode,
    ).toBe(200);
    expect((await req(app, ben, 'GET', '/api/templates')).json().templates[0].name).toBe(
      'Sperre B6 neu',
    );
    expect(
      (await req(app, anna, 'PATCH', `/api/templates/${id}`, { folder: ' Sperrungen ' }))
        .statusCode,
    ).toBe(200);
    expect((await req(app, ben, 'GET', '/api/templates')).json().templates[0]).toMatchObject({
      name: 'Sperre B6 neu',
      folder: 'Sperrungen',
    });
    expect((await req(app, anna, 'PATCH', `/api/templates/${id}`, {})).statusCode).toBe(400);
    await req(app, anna, 'PATCH', `/api/templates/${id}`, { folder: '' });
    expect((await req(app, ben, 'GET', '/api/templates')).json().templates[0].folder).toBeNull();
    expect((await req(app, ben, 'DELETE', `/api/templates/${id}`)).statusCode).toBe(403);
    expect((await req(app, admin, 'DELETE', `/api/templates/${id}`)).statusCode).toBe(200);
    const bad = await req(app, anna, 'POST', '/api/templates', {
      name: 'x',
      data: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', geometry: { type: 'Point' }, properties: { kind: 'script' } },
        ],
      },
    });
    expect(bad.statusCode).toBe(400);
    expect(
      (await req(app, anna, 'POST', '/api/templates', { name: 'leer', data: data(0) })).statusCode,
    ).toBe(400);
  });
});
