import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit, type Db, type Status } from '../db/index.js';
import { HttpError, name, parse, requireUser } from '../http.js';

const status = z.enum(['active', 'archived', 'deleted']);
export const idParam = z.object({ id: z.uuid() });

/** Status setzen; gelöschte Elemente bekommen einen Zeitstempel (Papierkorb). */
export const statusFields = (s: Status) => ({
  status: s,
  deleted_at: s === 'deleted' ? new Date() : null,
});

export async function projectRoutes(app: FastifyInstance, { db }: { db: Db }) {
  /**
   * Übersicht für eine Ansicht (aktiv, Archiv, Papierkorb). Ein Projekt erscheint in der Ansicht seines
   * eigenen Status (mit seinen Plänen) oder – wenn es aktiv ist – mit nur den Plänen dieses Status.
   * shortcut: lädt alle Zeilen und filtert im Speicher; reicht für eine Firma, bei sehr vielen Plänen paginieren.
   */
  app.get('/api/projects', async (req) => {
    requireUser(req);
    const { status: view } = parse(z.object({ status: status.default('active') }), req.query);
    const projects = await db
      .selectFrom('projects')
      .innerJoin('users', 'users.id', 'projects.created_by')
      .select([
        'projects.id',
        'projects.name',
        'projects.status',
        'projects.updated_at',
        'users.name as created_by_name',
      ])
      .orderBy('projects.name')
      .execute();
    const plans = await db
      .selectFrom('plans')
      .innerJoin('users as c', 'c.id', 'plans.created_by')
      .leftJoin('users as l', 'l.id', 'plans.locked_by')
      .select([
        'plans.id',
        'plans.project_id',
        'plans.name',
        'plans.status',
        'plans.background',
        'plans.updated_at',
        'c.name as created_by_name',
        'l.name as locked_by_name',
        'plans.lock_expires_at',
      ])
      .orderBy('plans.name')
      .execute();
    const now = Date.now();
    return {
      projects: projects
        .map((p) => {
          const own = plans.filter((pl) => pl.project_id === p.id);
          const shown =
            p.status === view
              ? own.filter((pl) =>
                  view === 'active'
                    ? pl.status === 'active'
                    : pl.status !== 'deleted' || view === 'deleted',
                )
              : p.status === 'active'
                ? own.filter((pl) => pl.status === view)
                : [];
          if (p.status !== view && shown.length === 0) return null;
          return {
            id: p.id,
            name: p.name,
            status: p.status,
            createdByName: p.created_by_name,
            updatedAt: p.updated_at,
            plans: shown.map((pl) => ({
              id: pl.id,
              name: pl.name,
              status: pl.status,
              background: pl.background,
              updatedAt: pl.updated_at,
              createdByName: pl.created_by_name,
              lockedByName:
                pl.lock_expires_at && pl.lock_expires_at.getTime() > now ? pl.locked_by_name : null,
            })),
          };
        })
        .filter((p) => p !== null),
    };
  });

  app.post('/api/projects', async (req, reply) => {
    const user = requireUser(req);
    const body = parse(z.object({ name }), req.body);
    const project = await db
      .insertInto('projects')
      .values({ name: body.name, created_by: user.id })
      .returning(['id', 'name', 'status'])
      .executeTakeFirstOrThrow();
    return reply.code(201).send({ project });
  });

  app.patch('/api/projects/:id', async (req) => {
    const user = requireUser(req);
    const { id } = parse(idParam, req.params);
    const body = parse(z.object({ name: name.optional(), status: status.optional() }), req.body);
    const project = await db
      .updateTable('projects')
      .set({
        ...(body.name !== undefined && { name: body.name }),
        ...(body.status !== undefined && statusFields(body.status)),
        updated_at: new Date(),
      })
      .where('id', '=', id)
      .returning(['id', 'name', 'status'])
      .executeTakeFirst();
    if (!project) throw new HttpError(404, 'not_found');
    if (body.status)
      await audit(db, user.id, 'project_status', { projectId: id, status: body.status });
    return { project };
  });
}
