import { describe, expect, it } from 'vitest';
import { PNG_BASE64, authed, createUser, login, setup, type Session } from './helpers.js';

const PNG = Buffer.from(PNG_BASE64, 'base64');

async function scenario() {
  const { db, app } = await setup();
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
  const putImage = (body: Buffer, type = 'image/png') =>
    app.inject({
      method: 'PUT',
      url: `/api/plans/${plan.id}/background-image`,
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
    await call(anna, 'DELETE', `/api/plans/${plan.id}/background-image`);
    expect((await call(anna, 'GET', `/api/plans/${plan.id}/background-image`)).statusCode).toBe(
      404,
    );
    expect((await call(null, 'GET', `/api/plans/${copy.id}/background-image`)).statusCode).toBe(
      401,
    );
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
