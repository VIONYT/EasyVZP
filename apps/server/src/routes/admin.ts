import { sweepExportFiles } from './exports.js';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { parse, requireAdmin } from '../http.js';
import { statusFields } from './projects.js';

/** Protokolleinträge älter als `days` Tage löschen; die Löschung selbst wird protokolliert. */
export async function pruneAudit(db: Db, days: number): Promise<number> {
  const r = await db
    .deleteFrom('audit_log')
    .where('at', '<', new Date(Date.now() - days * 86_400_000))
    .executeTakeFirst();
  const deleted = Number(r.numDeletedRows);
  if (deleted) await audit(db, null, 'audit_pruned', { deleted, olderThanDays: days });
  return deleted;
}

/** IP-Adressen aus Protokolleinträgen älter als `days` Tage entfernen; die Einträge selbst bleiben. */
export async function stripAuditIps(db: Db, days: number): Promise<number> {
  const r = await db
    .updateTable('audit_log')
    .set({ details: sql`details - 'ip'` })
    .where(sql<boolean>`details ? 'ip'`)
    .where('at', '<', new Date(Date.now() - days * 86_400_000))
    .executeTakeFirst();
  return Number(r.numUpdatedRows);
}

export async function adminRoutes(
  app: FastifyInstance,
  {
    db,
    exportDir,
    auditRetentionDays = 0,
    auditIpDays = 0,
  }: { db: Db; exportDir?: string; auditRetentionDays?: number; auditIpDays?: number },
) {
  if (auditRetentionDays > 0 || auditIpDays > 0) {
    const run = async () => {
      try {
        const removed = auditRetentionDays > 0 ? await pruneAudit(db, auditRetentionDays) : 0;
        const ips = auditIpDays > 0 ? await stripAuditIps(db, auditIpDays) : 0;
        if (removed || ips) app.log.info({ removed, ips }, 'Protokoll bereinigt');
      } catch (err) {
        app.log.warn({ err }, 'Protokoll-Bereinigung fehlgeschlagen');
      }
    };
    app.addHook('onReady', async () => void run());
    const timer = setInterval(() => void run(), 86_400_000).unref();
    app.addHook('onClose', async () => clearInterval(timer));
  }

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

  // Protokoll (audit_log), neueste zuerst, seitenweise über `before` (id des letzten Eintrags)
  const auditQuery = z.object({
    action: z
      .string()
      .regex(/^[a-z_]{1,40}$/)
      .optional(),
    actor: z.uuid().optional(),
    // Zeitpunkte (ISO), der Browser rechnet Tagesgrenzen in seiner Zeitzone; `to` ausschließlich
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    before: z.coerce.number().int().positive().optional(),
  });
  app.get('/api/admin/audit', async (req) => {
    requireAdmin(req);
    const q = parse(auditQuery, req.query);
    const PAGE = 100;
    let query = db
      .selectFrom('audit_log')
      .leftJoin('users', 'users.id', 'audit_log.actor_id')
      .select([
        'audit_log.id',
        'audit_log.at',
        'audit_log.action',
        'audit_log.actor_id as actorId',
        'users.name as actorName',
        'audit_log.details',
      ])
      .orderBy('audit_log.id', 'desc')
      .limit(PAGE + 1);
    if (q.action) query = query.where('audit_log.action', '=', q.action);
    if (q.actor) query = query.where('audit_log.actor_id', '=', q.actor);
    if (q.from) query = query.where('audit_log.at', '>=', new Date(q.from));
    if (q.to) query = query.where('audit_log.at', '<', new Date(q.to));
    if (q.before) query = query.where('audit_log.id', '<', String(q.before));
    const rows = await query.execute();
    const actions = await db
      .selectFrom('audit_log')
      .select('action')
      .distinct()
      .orderBy('action')
      .execute();
    return {
      entries: rows.slice(0, PAGE).map((r) => ({ ...r, id: Number(r.id) })),
      more: rows.length > PAGE,
      actions: actions.map((a) => a.action),
      retentionDays: auditRetentionDays,
      ipDays: auditIpDays,
    };
  });

  // Speicherplatz: Datenbank (je Bereich) und Export-PDFs; den Kachel-Cache meldet /api/admin/storage/tiles
  app.get('/api/admin/storage', async (req) => {
    requireAdmin(req);
    const size = (table: string) => sql<string>`pg_total_relation_size(${table}::regclass)`;
    const row = await db
      .selectNoFrom([
        sql<string>`pg_database_size(current_database())`.as('database'),
        size('plans').as('plans'),
        size('plan_versions').as('versions'),
        size('plan_images').as('images'),
        size('exports').as('exports'),
        sql<string>`(select count(*) from plans)`.as('planCount'),
        sql<string>`(select count(*) from plan_versions)`.as('versionCount'),
        sql<string>`(select count(*) from exports where pdf_size is not null)`.as('pdfCount'),
        sql<string>`(select coalesce(sum(pdf_size), 0) from exports)`.as('pdfBytes'),
      ])
      .executeTakeFirstOrThrow();
    // Postgres liefert bigint als Text
    return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
  });

  // Versionsverlauf ausdünnen: Zwischenstände älter als N Tage löschen (der aktuelle Planinhalt bleibt)
  app.post('/api/admin/versions/prune', async (req) => {
    const admin = requireAdmin(req);
    const { olderThanDays } = parse(
      z.object({ olderThanDays: z.number().int().min(1).max(3650) }),
      req.body,
    );
    const res = await db
      .deleteFrom('plan_versions')
      .where('created_at', '<', sql<Date>`now() - make_interval(days => ${olderThanDays})`)
      .executeTakeFirst();
    const deleted = Number(res.numDeletedRows);
    await audit(db, admin.id, 'versions_pruned', { olderThanDays, deleted });
    return { deleted };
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
