import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { audit } from '../src/db/index.js';
import { createUser, login, setup, testDb } from './helpers.js';

describe('Protokoll (Admin)', () => {
  it('nur für Admins; filtert nach Aktion, Person und Zeit; blättert seitenweise', async () => {
    const { db, app } = await setup();
    await createUser(db, 'chef@firma.de', 'admin');
    const { id: annaId } = await createUser(db, 'anna@firma.de');
    const chef = await login(app, 'chef@firma.de');
    const anna = await login(app, 'anna@firma.de'); // je ein „login“-Eintrag
    for (let i = 0; i < 120; i++) await audit(db, annaId, 'share_created', { n: i });
    await db
      .updateTable('audit_log')
      .set({ at: new Date('2026-01-15T12:00:00Z') })
      .where('action', '=', 'share_created')
      .where(({ ref }) => ref('details', '->>').key('n'), '=', '0')
      .execute();
    const get = (qs = '', s = chef) =>
      app.inject({ url: `/api/admin/audit${qs}`, headers: { cookie: s.cookie } });

    expect((await get('', anna)).statusCode).toBe(403);
    const first = (await get()).json();
    expect(first.entries).toHaveLength(100);
    expect(first.more).toBe(true);
    expect(first.actions).toEqual(['login', 'share_created']);
    expect(first.entries[0]).toMatchObject({
      action: 'share_created',
      actorName: expect.any(String),
    });
    const next = (await get(`?before=${first.entries.at(-1).id}`)).json();
    expect(next.entries).toHaveLength(22); // 122 insgesamt
    expect(next.more).toBe(false);

    const logins = (await get('?action=login')).json().entries;
    expect(logins).toHaveLength(2);
    expect((await get(`?actor=${annaId}&action=login`)).json().entries).toHaveLength(1);
    const jan = (await get('?from=2026-01-15T00:00:00.000Z&to=2026-01-16T00:00:00.000Z')).json()
      .entries;
    expect(jan.map((e: { details: unknown }) => e.details)).toEqual([{ n: 0 }]);
    expect((await get('?action=DROP%20TABLE')).statusCode).toBe(400);
    expect((await get('?from=gestern')).statusCode).toBe(400);
  });

  it('löscht Einträge nach der Aufbewahrungsfrist beim Start und protokolliert das', async () => {
    const db = await testDb();
    await audit(db, null, 'login', { ip: '203.0.113.7' });
    await audit(db, null, 'login', { ip: '203.0.113.8' });
    await db
      .updateTable('audit_log')
      .set({ at: new Date(Date.now() - 40 * 86_400_000) })
      .where(({ ref }) => ref('details', '->>').key('ip'), '=', '203.0.113.7')
      .execute();
    const app = buildApp({ db, logLevel: 'silent', auditRetentionDays: 30 });
    await app.ready();
    await expect
      .poll(async () => await db.selectFrom('audit_log').select(['action', 'details']).execute())
      .toEqual(
        expect.arrayContaining([
          { action: 'login', details: { ip: '203.0.113.8' } },
          { action: 'audit_pruned', details: { deleted: 1, olderThanDays: 30 } },
        ]),
      );
    expect(await db.selectFrom('audit_log').select('id').execute()).toHaveLength(2);
    await app.close();
  });

  it('entfernt IP-Adressen nach eigener, kürzerer Frist; die Einträge bleiben', async () => {
    const db = await testDb();
    await audit(db, null, 'login', { ip: '203.0.113.7' });
    await audit(db, null, 'login', { ip: '203.0.113.8' });
    await audit(db, null, 'share_created', { planId: 'x' });
    await db
      .updateTable('audit_log')
      .set({ at: new Date(Date.now() - 40 * 86_400_000) })
      .where(({ ref }) => ref('details', '->>').key('ip'), '<>', '203.0.113.8')
      .execute();
    const app = buildApp({ db, logLevel: 'silent', auditRetentionDays: 365, auditIpDays: 30 });
    await app.ready();
    await expect
      .poll(async () =>
        (await db.selectFrom('audit_log').select('details').orderBy('id').execute()).map(
          (r) => r.details,
        ),
      )
      .toEqual([{}, { ip: '203.0.113.8' }, { planId: 'x' }]);
    await app.close();
  });
});
