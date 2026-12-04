import { sweepExportFiles } from './exports.js';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { parse, requireAdmin } from '../http.js';
import { statusFields } from './projects.js';

export async function adminRoutes(
  app: FastifyInstance,
  { db, exportDir }: { db: Db; exportDir?: string },
) {
  // Alle Projekte mit letzter Aktivität (Projekt oder einer seiner Pläne) für die Bereinigung.
  app.get('/api/admin/projects', async (req) => {
    requireAdmin(req);
    const rows = await db
      .selectFrom('projects')
      .innerJoin('users', 'users.id', 'projects.created_by')
      .leftJoin('plans', 'plans.project_id', 'projects.id')
      .select([
        'projects.id',
        'projects.name',
        'projects.status',
        'users.name as created_by_name',
        (eb) => eb.fn.count<string>('plans.id').as('plan_count'),
        sql<Date>`greatest(projects.updated_at, max(plans.updated_at))`.as('last_activity'),
      ])
      .groupBy(['projects.id', 'users.name'])
      .orderBy('last_activity')
      .execute();
    return {
      projects: rows.map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        createdByName: r.created_by_name,
        planCount: Number(r.plan_count),
        lastActivity: r.last_activity,
      })),
    };
  });

  app.post('/api/admin/cleanup', async (req) => {
    const admin = requireAdmin(req);
    const body = parse(
      z.object({
        projectIds: z.array(z.uuid()).min(1).max(1000),
        action: z.enum(['archive', 'delete']),
      }),
      req.body,
    );
    const status = body.action === 'archive' ? 'archived' : 'deleted';
    const res = await db
      .updateTable('projects')
      .set({ ...statusFields(status), updated_at: new Date() })
      .where('id', 'in', body.projectIds)
      .executeTakeFirst();
    await audit(db, admin.id, 'cleanup', { action: body.action, count: body.projectIds.length });
    return { updated: Number(res.numUpdatedRows) };
  });

  // Papierkorb endgültig leeren: gelöschte Projekte (mit allen Plänen) und gelöschte Einzelpläne.
  app.post('/api/admin/trash/empty', async (req) => {
    const admin = requireAdmin(req);
    const result = await db.transaction().execute(async (tx) => {
      const plans = await tx.deleteFrom('plans').where('status', '=', 'deleted').executeTakeFirst();
      const projects = await tx
        .deleteFrom('projects')
        .where('status', '=', 'deleted')
        .executeTakeFirst();
      return { plans: Number(plans.numDeletedRows), projects: Number(projects.numDeletedRows) };
    });
    await audit(db, admin.id, 'trash_emptied', result);
    // Export-PDFs der gelöschten Pläne (Datensätze sind per Fremdschlüssel mitgelöscht)
    if (exportDir) await sweepExportFiles(db, exportDir);
    return result;
  });
}
