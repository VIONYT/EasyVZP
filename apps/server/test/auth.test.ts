import { describe, expect, it } from 'vitest';
import { PASSWORD, PNG_BASE64, authed, createUser, login, sessionFrom, setup } from './helpers.js';
import { ensureAdmin } from '../src/auth/bootstrap.js';
import { RateLimiter } from '../src/auth/rateLimit.js';
import { resetAdmin } from '../src/auth/resetAdmin.js';

describe('Login und Session', () => {
  it('meldet an, setzt sichere Cookies und speichert nur den Hash des Tokens', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'Anna@Firma.de', password: PASSWORD },
    });
    expect(res.statusCode).toBe(200);
    const session = res.cookies.find((c) => c.name === 'easyvzp_session')!;
    expect(session.httpOnly).toBe(true);
    expect(session.sameSite).toBe('Lax');
    expect(res.cookies.find((c) => c.name === 'easyvzp_csrf')!.httpOnly).toBeFalsy();
    const stored = await db.selectFrom('sessions').select('id').execute();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.id).not.toBe(session.value);

    const me = await app.inject({
      url: '/api/auth/me',
      headers: { cookie: sessionFrom(res).cookie },
    });
    expect(me.json().user.email).toBe('anna@firma.de');
  });

  it('antwortet bei falschem Passwort und unbekannter E-Mail gleich', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const wrong = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'anna@firma.de', password: 'falsch-falsch-falsch' },
    });
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'niemand@firma.de', password: 'falsch-falsch-falsch' },
    });
    expect([wrong.statusCode, unknown.statusCode]).toEqual([401, 401]);
    expect(wrong.json()).toEqual(unknown.json());
  });

  it('drosselt wiederholte Fehlversuche je Konto und IP', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const attempt = () =>
      app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'anna@firma.de', password: 'falsch-falsch-falsch' },
      });
    for (let i = 0; i < 5; i++) expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(429);
    expect((await attempt()).statusCode).toBe(429);
    // Protokoll: jeder Fehlversuch, die Drosselung nur einmal je Minute; ohne Person, nie das Passwort
    const log = await db
      .selectFrom('audit_log')
      .select(['action', 'actor_id', 'details'])
      .orderBy('id')
      .execute();
    expect(log.map((e) => e.action)).toEqual([...Array(5).fill('login_failed'), 'login_throttled']);
    expect(log[0]).toMatchObject({
      actor_id: null,
      details: { email: 'anna@firma.de', reason: 'wrong_password', ip: expect.any(String) },
    });
    expect(JSON.stringify(log)).not.toContain('falsch');
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      remoteAddress: '198.51.100.9',
      payload: { email: 'niemand@firma.de', password: 'egal-egal-egal' },
    });
    expect(unknown.statusCode).toBe(401);
    const last = await db
      .selectFrom('audit_log')
      .select('details')
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    expect(last.details).toEqual({
      email: 'niemand@firma.de',
      ip: '198.51.100.9',
      reason: 'unknown_account',
    });
    // Fremde Fehlversuche sperren die echte Person (andere IP) nicht aus
    const real = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      remoteAddress: '203.0.113.7',
      payload: { email: 'anna@firma.de', password: PASSWORD },
    });
    expect(real.statusCode).toBe(200);
  });

  it('verlangt das CSRF-Token bei schreibenden Anfragen', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const s = await login(app, 'anna@firma.de');
    const without = await app.inject({
      method: 'PATCH',
      url: '/api/me',
      headers: { cookie: s.cookie },
      payload: { name: 'A' },
    });
    expect(without.statusCode).toBe(403);
    expect(without.json().error).toBe('csrf');
    const wrong = await app.inject({
      method: 'PATCH',
      url: '/api/me',
      headers: { cookie: s.cookie, 'x-csrf-token': 'x'.repeat(43) },
      payload: { name: 'A' },
    });
    expect(wrong.statusCode).toBe(403);
    const ok = await app.inject({
      method: 'PATCH',
      url: '/api/me',
      headers: authed(s),
      payload: { name: 'Anna B.' },
    });
    expect(ok.statusCode).toBe(200);
  });

  it('meldet ab und macht das Token ungültig', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const s = await login(app, 'anna@firma.de');
    expect(
      (await app.inject({ method: 'POST', url: '/api/auth/logout', headers: authed(s) }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: s.cookie } })).statusCode,
    ).toBe(401);
  });
});

describe('Startpasswort und Passwortwechsel', () => {
  it('drosselt falsche aktuelle Passwörter beim Ändern (fremde Sitzung rät nicht durch)', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const s = await login(app, 'anna@firma.de');
    const change = (current: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/password',
        headers: authed(s),
        payload: { current, next: 'ganz-neues-passwort-1' },
      });
    for (let i = 0; i < 5; i++) expect((await change('falsch-geraten-' + i)).statusCode).toBe(400);
    // auch das richtige Passwort hilft erst nach Ablauf der Sperre
    expect((await change(PASSWORD)).statusCode).toBe(429);
    const failed = await db
      .selectFrom('audit_log')
      .select('action')
      .where('action', '=', 'password_change_failed')
      .execute();
    expect(failed).toHaveLength(5);
    // eigener Zähler: der Login derselben Person (gleiche IP) bleibt möglich
    const relogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'anna@firma.de', password: PASSWORD },
    });
    expect(relogin.statusCode).toBe(200);
  });

  it('sperrt alles außer Passwortwechsel, bis das Startpasswort geändert ist', async () => {
    const { db, app } = await setup();
    await createUser(db, 'neu@firma.de', 'user', { must_change_password: true });
    const s = await login(app, 'neu@firma.de');
    expect(
      (await app.inject({ url: '/api/settings', headers: { cookie: s.cookie } })).json().error,
    ).toBe('password_change_required');
    const tooShort = await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      headers: authed(s),
      payload: { current: PASSWORD, next: 'kurz' },
    });
    expect(tooShort.statusCode).toBe(400);
    const ok = await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      headers: authed(s),
      payload: { current: PASSWORD, next: 'ein-neues-langes-passwort' },
    });
    expect(ok.statusCode).toBe(200);
    expect(
      (await app.inject({ url: '/api/settings', headers: { cookie: s.cookie } })).statusCode,
    ).toBe(200);
  });

  it('beendet andere Sessions beim Passwortwechsel und speichert Argon2id', async () => {
    const { db, app } = await setup();
    const { id } = await createUser(db, 'anna@firma.de');
    const a = await login(app, 'anna@firma.de');
    const b = await login(app, 'anna@firma.de');
    await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      headers: authed(a),
      payload: { current: PASSWORD, next: 'ein-neues-langes-passwort' },
    });
    expect(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: a.cookie } })).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: b.cookie } })).statusCode,
    ).toBe(401);
    const { password_hash } = await db
      .selectFrom('users')
      .select('password_hash')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(password_hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  });
});

describe('Nutzerverwaltung', () => {
  it('ist nur für Admins', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const s = await login(app, 'anna@firma.de');
    expect(
      (await app.inject({ url: '/api/users', headers: { cookie: s.cookie } })).statusCode,
    ).toBe(403);
    expect((await app.inject({ url: '/api/users' })).statusCode).toBe(401);
  });

  it('legt Nutzer mit einmaligem Startpasswort an und protokolliert es', async () => {
    const { db, app } = await setup();
    await createUser(db, 'chef@firma.de', 'admin');
    const s = await login(app, 'chef@firma.de');
    const res = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: authed(s),
      payload: { email: 'Neu@Firma.de', name: 'Neu', role: 'user' },
    });
    expect(res.statusCode).toBe(201);
    const { initialPassword, user } = res.json();
    expect(user.mustChangePassword).toBe(true);
    expect(initialPassword).toHaveLength(16);
    await login(app, 'neu@firma.de', initialPassword);
    const dup = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: authed(s),
      payload: { email: 'neu@firma.de', name: 'X', role: 'user' },
    });
    expect(dup.statusCode).toBe(409);
    const log = await db.selectFrom('audit_log').select('action').execute();
    expect(log.map((l) => l.action)).toContain('user_created');
  });

  it('beendet Sessions beim Deaktivieren und schützt den letzten Admin', async () => {
    const { db, app } = await setup();
    const admin = await createUser(db, 'chef@firma.de', 'admin');
    const { id } = await createUser(db, 'anna@firma.de');
    const s = await login(app, 'chef@firma.de');
    const anna = await login(app, 'anna@firma.de');
    const off = await app.inject({
      method: 'PATCH',
      url: `/api/users/${id}`,
      headers: authed(s),
      payload: { active: false },
    });
    expect(off.statusCode).toBe(200);
    expect(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: anna.cookie } })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { email: 'anna@firma.de', password: PASSWORD },
        })
      ).statusCode,
    ).toBe(401);
    const self = await app.inject({
      method: 'PATCH',
      url: `/api/users/${admin.id}`,
      headers: authed(s),
      payload: { role: 'user' },
    });
    expect(self.json().error).toBe('self_lockout');
  });

  it('setzt Passwörter zurück (neues Startpasswort, alte Sessions ungültig)', async () => {
    const { db, app } = await setup();
    await createUser(db, 'chef@firma.de', 'admin');
    const { id } = await createUser(db, 'anna@firma.de');
    const s = await login(app, 'chef@firma.de');
    const anna = await login(app, 'anna@firma.de');
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/users/${id}`,
      headers: authed(s),
      payload: { resetPassword: true },
    });
    expect(res.json().user.mustChangePassword).toBe(true);
    expect(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: anna.cookie } })).statusCode,
    ).toBe(401);
    await login(app, 'anna@firma.de', res.json().initialPassword);
  });
});

describe('Unterschrift und Firmendaten', () => {
  it('nimmt nur echte PNG/JPEG-Bilder als Unterschrift an', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    const s = await login(app, 'anna@firma.de');
    const put = (data: string) =>
      app.inject({
        method: 'PUT',
        url: '/api/me/signature',
        headers: authed(s),
        payload: { data },
      });
    expect((await put(Buffer.from('<svg onload=alert(1)>').toString('base64'))).json().error).toBe(
      'image_type',
    );
    expect((await put(Buffer.alloc(600 * 1024, 1).toString('base64'))).statusCode).toBe(400);
    expect((await put(`data:image/png;base64,${PNG_BASE64}`)).statusCode).toBe(200);
    const img = await app.inject({
      url: '/api/me/signature',
      headers: { cookie: s.cookie },
    });
    expect(img.headers['content-type']).toBe('image/png');
    expect(
      (await app.inject({ url: '/api/me', headers: { cookie: s.cookie } })).json().user
        .hasSignature,
    ).toBe(true);
  });

  it('Firmendaten: alle lesen, nur Admins schreiben (mit Protokoll)', async () => {
    const { db, app } = await setup();
    await createUser(db, 'chef@firma.de', 'admin');
    await createUser(db, 'anna@firma.de');
    const admin = await login(app, 'chef@firma.de');
    const anna = await login(app, 'anna@firma.de');
    const payload = {
      companyName: 'Muster Verkehrssicherung GmbH',
      email: 'info@muster.de',
      startAddress: 'Hannover',
      startCenter: [9.73, 52.37],
      signSizeM: 4,
    };
    expect(
      (await app.inject({ method: 'PUT', url: '/api/settings', headers: authed(anna), payload }))
        .statusCode,
    ).toBe(403);
    expect(
      (await app.inject({ method: 'PUT', url: '/api/settings', headers: authed(admin), payload }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: '/api/settings', headers: { cookie: anna.cookie } })).json()
        .settings,
    ).toEqual(payload);
    const bad = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: authed(admin),
      payload: { email: 'kein' },
    });
    expect(bad.statusCode).toBe(400);
    for (const wrong of [{ signSizeM: 0 }, { startCenter: [9.7] }, { startCenter: [200, 52] }])
      expect(
        (
          await app.inject({
            method: 'PUT',
            url: '/api/settings',
            headers: authed(admin),
            payload: wrong,
          })
        ).statusCode,
      ).toBe(400);
    expect(
      (await db.selectFrom('audit_log').select('action').execute()).map((l) => l.action),
    ).toContain('settings_updated');
  });
});

describe('Erster Admin', () => {
  it('wird nur angelegt, wenn es noch keine Nutzer gibt', async () => {
    const { db, app } = await setup();
    await ensureAdmin(db, app.log, 'admin@firma.de', 'start-passwort-123');
    await ensureAdmin(db, app.log, 'zweiter@firma.de', 'start-passwort-123');
    const users = await db
      .selectFrom('users')
      .select(['email', 'role', 'must_change_password'])
      .execute();
    expect(users).toEqual([{ email: 'admin@firma.de', role: 'admin', must_change_password: true }]);
  });
});

describe('RateLimiter', () => {
  it('lässt nach Ablauf des Fensters wieder zu', () => {
    const l = new RateLimiter(2, 1000);
    expect([l.hit('a', 0), l.hit('a', 10), l.hit('a', 20)]).toEqual([true, true, false]);
    expect(l.hit('a', 1015)).toBe(true);
  });
});

describe('Notfall-Zugang (reset-admin)', () => {
  it('macht ein gesperrtes Konto zum Admin mit Startpasswort und beendet alte Sitzungen', async () => {
    const { db, app } = await setup();
    await createUser(db, 'chef@firma.de', 'user');
    const old = await login(app, 'chef@firma.de');
    await db.updateTable('users').set({ active: false }).execute();
    const password = await resetAdmin(db, 'Chef@Firma.de ');
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: authed(old) });
    expect(me.statusCode).toBe(401);
    const s = await login(app, 'chef@firma.de', password);
    const user = (
      await app.inject({ method: 'GET', url: '/api/auth/me', headers: authed(s) })
    ).json().user;
    expect(user).toMatchObject({ role: 'admin', mustChangePassword: true });
    await expect(resetAdmin(db, 'niemand@firma.de')).rejects.toThrow(/Kein Konto/);
  });
});

describe('Favoriten', () => {
  it('speichert je Nutzer eine bereinigte Liste und prüft die Nummern', async () => {
    const { db, app } = await setup();
    await createUser(db, 'anna@firma.de');
    await createUser(db, 'ben@firma.de');
    const anna = await login(app, 'anna@firma.de');
    const ben = await login(app, 'ben@firma.de');
    const put = (s: typeof anna, favorites: unknown) =>
      app.inject({
        method: 'PUT',
        url: '/api/me/favorites',
        headers: authed(s),
        payload: { favorites },
      });
    expect((await put(anna, ['605-10', '250', '605-10'])).json().favorites).toEqual([
      '605-10',
      '250',
    ]);
    expect((await put(anna, ['<script>'])).statusCode).toBe(400);
    const get = (s: typeof anna) =>
      app
        .inject({ method: 'GET', url: '/api/me/favorites', headers: authed(s) })
        .then((r) => r.json().favorites);
    expect(await get(anna)).toEqual(['605-10', '250']);
    expect(await get(ben)).toEqual([]);
  });
});
