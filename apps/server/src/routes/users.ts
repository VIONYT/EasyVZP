import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import {
  HttpError,
  email,
  name,
  parse,
  password,
  publicUser,
  requireAdmin,
  requireUser,
} from '../http.js';
import { hashPassword, temporaryPassword } from '../auth/password.js';
import { deleteUserSessions } from '../auth/session.js';
import { imageType } from '../images.js';

const role = z.enum(['user', 'admin']);
const createBody = z.object({ email, name, role, password: password.optional() });
const patchBody = z.object({
  name: name.optional(),
  role: role.optional(),
  active: z.boolean().optional(),
  resetPassword: z.literal(true).optional(),
});
const idParam = z.object({ id: z.uuid() });

const columns = [
  'id',
  'email',
  'name',
  'role',
  'active',
  'must_change_password',
  'signature',
] as const;

export async function userRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/users', async (req) => {
    requireAdmin(req);
    const users = await db.selectFrom('users').select(columns).orderBy('name').execute();
    return { users: users.map(publicUser) };
  });

  app.post('/api/users', async (req, reply) => {
    const admin = requireAdmin(req);
    const body = parse(createBody, req.body);
    const initial = body.password ?? temporaryPassword();
    const created = await db
      .insertInto('users')
      .values({
        email: body.email,
        name: body.name,
        role: body.role,
        password_hash: await hashPassword(initial),
        must_change_password: true,
      })
      .onConflict((oc) => oc.column('email').doNothing())
      .returning(columns)
      .executeTakeFirst();
    if (!created) throw new HttpError(409, 'email_taken');
    await audit(db, admin.id, 'user_created', { userId: created.id, role: body.role });
    // Startpasswort nur einmal zurückgeben (nie speichern oder loggen).
    return reply
      .code(201)
      .send({ user: publicUser(created), ...(!body.password && { initialPassword: initial }) });
  });

  app.patch('/api/users/:id', async (req) => {
    const admin = requireAdmin(req);
    const { id } = parse(idParam, req.params);
    const body = parse(patchBody, req.body);
    if (id === admin.id && (body.role === 'user' || body.active === false))
      throw new HttpError(400, 'self_lockout');

    // serializable: zwei Admins können sich nicht gleichzeitig gegenseitig die Rechte entziehen
    return db
      .transaction()
      .setIsolationLevel('serializable')
      .execute(async (tx) => {
        const user = await tx
          .selectFrom('users')
          .select(columns)
          .where('id', '=', id)
          .forUpdate()
          .executeTakeFirst();
        if (!user) throw new HttpError(404, 'not_found');
        const tempPassword = body.resetPassword ? temporaryPassword() : undefined;
        const updated = await tx
          .updateTable('users')
          .set({
            ...(body.name !== undefined && { name: body.name }),
            ...(body.role !== undefined && { role: body.role }),
            ...(body.active !== undefined && { active: body.active }),
            ...(tempPassword && {
              password_hash: await hashPassword(tempPassword),
              must_change_password: true,
            }),
            updated_at: new Date(),
          })
          .where('id', '=', id)
          .returning(columns)
          .executeTakeFirstOrThrow();
        const { count } = await tx
          .selectFrom('users')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('role', '=', 'admin')
          .where('active', '=', true)
          .executeTakeFirstOrThrow();
        if (Number(count) === 0) throw new HttpError(400, 'last_admin');
        if (body.active === false || tempPassword) await deleteUserSessions(tx, id);
        await audit(tx, admin.id, 'user_updated', {
          userId: id,
          ...body,
          ...(tempPassword && { resetPassword: true }),
        });
        return {
          user: publicUser(updated),
          ...(tempPassword && { initialPassword: tempPassword }),
        };
      });
  });

  // Auswahl „Verantwortliche Person“: aktive Nutzer mit Name, ohne E-Mail (für alle Nutzer sichtbar)
  app.get('/api/users/names', async (req) => {
    requireUser(req);
    const users = await db
      .selectFrom('users')
      .select(['id', 'name', sql<boolean>`signature is not null`.as('hasSignature')])
      .where('active', '=', true)
      .orderBy('name')
      .execute();
    return { users };
  });

  // Unterschrift eines Nutzers (für das Schriftfeld; jeder angemeldete Nutzer darf sie sehen).
  app.get('/api/users/:id/signature', async (req, reply) => {
    requireUser(req);
    const { id } = parse(idParam, req.params);
    const row = await db
      .selectFrom('users')
      .select('signature')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row?.signature) throw new HttpError(404, 'not_found');
    return reply
      .header('Cache-Control', 'private, no-cache')
      .type(imageType(row.signature)!)
      .send(row.signature);
  });
}
