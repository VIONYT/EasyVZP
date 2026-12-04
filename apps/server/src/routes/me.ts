import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { name, parse, publicUser, requireUser } from '../http.js';
import { decodeImage } from '../images.js';

export async function meRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.patch('/api/me', async (req) => {
    const user = requireUser(req);
    const body = parse(z.object({ name }), req.body);
    const updated = await db
      .updateTable('users')
      .set({ name: body.name, updated_at: new Date() })
      .where('id', '=', user.id)
      .returning(['id', 'email', 'name', 'role', 'active', 'must_change_password'])
      .executeTakeFirstOrThrow();
    return { user: publicUser(updated) };
  });

  // Unterschrift als PNG/JPEG (gezeichnet im Browser oder hochgeladen)
  app.put('/api/me/signature', async (req) => {
    const user = requireUser(req);
    const { data } = parse(z.object({ data: z.string().max(800_000) }), req.body);
    await db
      .updateTable('users')
      .set({ signature: decodeImage(data) })
      .where('id', '=', user.id)
      .execute();
    return { ok: true };
  });

  app.delete('/api/me/signature', async (req) => {
    const user = requireUser(req);
    await db.updateTable('users').set({ signature: null }).where('id', '=', user.id).execute();
    return { ok: true };
  });

  // Favoriten im Schilderkatalog (nur Zeichen-Nummern, z. B. „605-10“)
  app.get('/api/me/favorites', async (req) => {
    const user = requireUser(req);
    const row = await db
      .selectFrom('users')
      .select('favorites')
      .where('id', '=', user.id)
      .executeTakeFirstOrThrow();
    return { favorites: row.favorites };
  });

  app.put('/api/me/favorites', async (req) => {
    const user = requireUser(req);
    const { favorites } = parse(
      z.object({ favorites: z.array(z.string().regex(/^[\w.-]{1,40}$/)).max(300) }),
      req.body,
    );
    const unique = [...new Set(favorites)];
    await db
      .updateTable('users')
      // pg würde ein JS-Array als Postgres-Array senden → für jsonb als Text übergeben
      .set({ favorites: JSON.stringify(unique) as unknown as string[] })
      .where('id', '=', user.id)
      .execute();
    return { favorites: unique };
  });

  app.get('/api/me', async (req) => {
    const user = requireUser(req);
    const row = await db
      .selectFrom('users')
      .select('signature')
      .where('id', '=', user.id)
      .executeTakeFirstOrThrow();
    return { user: publicUser({ ...user, signature: row.signature }) };
  });
}
