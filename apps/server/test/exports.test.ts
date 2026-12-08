import { describe, expect, it } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { asciiName, fileDate } from '../src/routes/exports.js';
import { authed, createUser, login, testDb, type Session } from './helpers.js';

const PDF = Buffer.from('%PDF-1.3\n%test\n%%EOF\n');
const content = {
  schemaVersion: 1,
  features: { type: 'FeatureCollection', features: [] },
};

async function scenario() {
  const db = await testDb();
  const dir = await mkdtemp(join(tmpdir(), 'exports-'));
  const app = buildApp({ db, logLevel: 'silent', exports: { dir, maxBytes: 1024 * 1024 } });
  await app.ready();
  await createUser(db, 'chef@firma.de', 'admin');
  await createUser(db, 'anna@firma.de');
  await createUser(db, 'ben@firma.de');
  const [admin, anna, ben] = await Promise.all(
    ['chef', 'anna', 'ben'].map((n) => login(app, `${n}@firma.de`)),
  );
  const call = (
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
  const project = (await call(anna!, 'POST', '/api/projects', { name: 'P' })).json().project;
  const plan = (
    await call(anna!, 'POST', '/api/plans', {
      projectId: project.id,
      name: 'Sperrung B6',
      background: 'blank',
      blankSize: { widthM: 50, lengthM: 50 },
    })
  ).json().plan;
  const newExport = async (s: Session) =>
    (
      await call(s, 'POST', `/api/plans/${plan.id}/exports`, {
        params: { areas: [] },
        snapshot: content,
      })
    ).json().export.id as string;
  const upload = (s: Session, id: string, body: Buffer) =>
    app.inject({
      method: 'PUT',
      url: `/api/exports/${id}/pdf`,
      headers: { ...authed(s), 'content-type': 'application/pdf' },
      payload: body,
    });
  return { app, dir, admin: admin!, anna: anna!, ben: ben!, plan, call, newExport, upload };
}

describe('Frühere Exporte', () => {
  it('PDF hochladen (nur Ersteller, nur einmal, nur PDF), herunterladen, auflisten', async () => {
    const { anna, ben, plan, call, newExport, upload, dir } = await scenario();
    const id = await newExport(anna);
    expect((await upload(ben, id, PDF)).statusCode).toBe(403);
    expect((await upload(anna, id, Buffer.from('<html>'))).statusCode).toBe(400);
    expect((await upload(anna, id, PDF)).statusCode).toBe(200);
    expect((await upload(anna, id, PDF)).statusCode).toBe(409);
    expect(await readdir(dir)).toEqual([`${id}.pdf`]);

    const dl = await call(ben, 'GET', `/api/exports/${id}/pdf`);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
    expect(dl.headers['content-disposition']).toMatch(
      /^attachment; filename="Sperrung B6-\d{4}-\d\d-\d\d\.pdf"$/,
    );
    expect(dl.rawPayload.equals(PDF)).toBe(true);

    const list = (await call(ben, 'GET', `/api/plans/${plan.id}/exports`)).json().exports;
    expect(list[0]).toMatchObject({ id, pdf_size: PDF.length });

    // Datei fehlt (nur DB zurückgespielt) → 404 statt Serverfehler
    await rm(join(dir, `${id}.pdf`));
    expect((await call(ben, 'GET', `/api/exports/${id}/pdf`)).statusCode).toBe(404);
  });

  it('Löschen nur Ersteller/Admin; Papierkorb leeren entfernt die Dateien', async () => {
    const { admin, anna, ben, plan, call, newExport, upload, dir } = await scenario();
    const a = await newExport(anna);
    const b = await newExport(anna);
    await upload(anna, a, PDF);
    await upload(anna, b, PDF);
    expect((await call(ben, 'DELETE', `/api/exports/${a}`)).statusCode).toBe(403);
    expect((await call(admin, 'DELETE', `/api/exports/${a}`)).statusCode).toBe(200);
    expect(await readdir(dir)).toEqual([`${b}.pdf`]);
    await call(anna, 'PATCH', `/api/plans/${plan.id}`, { status: 'deleted' });
    await call(admin, 'POST', '/api/admin/trash/empty');
    expect(await readdir(dir)).toEqual([]);
  });
});

describe('asciiName', () => {
  it('Umlaute umschreiben, Steuer- und Sonderzeichen ersetzen', () => {
    expect(asciiName('Sperrung Brücke/Süd "B6"')).toBe('Sperrung Bruecke_Sued _B6_');
    expect(asciiName('\r\n')).toBe('_');
    expect(asciiName('   ')).toBe('export');
  });
});

describe('Plan aus früherem Export wiederherstellen', () => {
  it('legt einen neuen Plan mit dem damaligen Stand an; der aktuelle bleibt unverändert', async () => {
    const { anna, ben, plan, call, newExport } = await scenario();
    const id = await newExport(anna); // Schnappschuss: leere FeatureCollection
    const r = await call(ben, 'POST', `/api/exports/${id}/restore`);
    expect(r.statusCode).toBe(201);
    const restored = r.json().plan;
    expect(restored.name).toMatch(/^Sperrung B6 \(Stand \d\d?\.\d\d?\.\d{4}\)$/);
    expect(restored.id).not.toBe(plan.id);
    const got = (await call(ben, 'GET', `/api/plans/${restored.id}`)).json().plan;
    expect(got.content).toEqual(content);
    expect(
      (await call(ben, 'POST', `/api/exports/00000000-0000-4000-8000-000000000000/restore`))
        .statusCode,
    ).toBe(404);
  });
});

describe('fileDate', () => {
  it('Datum in deutscher Zeit: 00:30 Uhr am 1. März ist nicht der 28. Februar', () => {
    expect(fileDate(new Date('2027-02-28T23:30:00Z'))).toBe('2027-03-01'); // 00:30 MEZ
    expect(fileDate(new Date('2027-07-01T21:59:00Z'))).toBe('2027-07-01'); // 23:59 MESZ
  });
});
