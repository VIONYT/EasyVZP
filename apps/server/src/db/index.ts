import pg from 'pg';
import { Kysely, PostgresDialect, type Generated } from 'kysely';
import { Migrator } from 'kysely/migration';
import { migrations } from './migrations.js';

export interface DB {
  users: {
    id: Generated<string>;
    email: string;
    name: string;
    role: 'user' | 'admin';
    password_hash: string;
    must_change_password: Generated<boolean>;
    active: Generated<boolean>;
    signature: Buffer | null;
    /** andere dürfen die Unterschrift in Plänen verwenden, für die diese Person verantwortlich ist */
    signature_shared: Generated<boolean>;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
    favorites: Generated<string[]>;
  };
  sessions: {
    id: string; // SHA-256 des Tokens, nie das Token selbst
    user_id: string;
    csrf: string;
    created_at: Generated<Date>;
    last_seen_at: Generated<Date>;
  };
  settings: {
    id: Generated<number>;
    data: Generated<Record<string, unknown>>;
    logo: Buffer | null;
    updated_at: Generated<Date>;
  };
  projects: {
    id: Generated<string>;
    name: string;
    status: Generated<Status>;
    created_by: string;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
    deleted_at: Date | null;
  };
  plans: {
    id: Generated<string>;
    project_id: string;
    name: string;
    background: 'map' | 'blank';
    content: Record<string, unknown>;
    version: Generated<number>;
    responsible_user_id: string | null;
    status: Generated<Status>;
    locked_by: string | null;
    lock_token: string | null; // je Editor-Instanz (Fenster/Tab)
    lock_expires_at: Date | null;
    created_by: string;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
    deleted_at: Date | null;
  };
  exports: {
    id: Generated<string>;
    plan_id: string;
    created_by: string | null;
    created_at: Generated<Date>;
    params: Record<string, unknown>;
    snapshot: Record<string, unknown>;
    pdf_size: number | null;
  };
  templates: {
    id: Generated<string>;
    name: string;
    created_by: string | null;
    created_at: Generated<Date>;
    data: Record<string, unknown>;
    preview: string | null;
    folder: string | null;
  };
  plan_versions: {
    id: Generated<string>;
    plan_id: string;
    content: Record<string, unknown>;
    content_at: Date;
    user_id: string | null;
    created_at: Generated<Date>;
  };
  plan_images: {
    plan_id: string;
    data: Buffer;
    mime: string;
    updated_at: Generated<Date>;
  };
  share_links: {
    id: Generated<string>;
    token_hash: string; // SHA-256 des Tokens, das Token selbst wird nicht gespeichert
    plan_id: string;
    created_by: string | null;
    created_at: Generated<Date>;
    expires_at: Date;
  };
  audit_log: {
    id: Generated<string>;
    at: Generated<Date>;
    actor_id: string | null;
    action: string;
    details: Record<string, unknown>;
  };
}

export type Status = 'active' | 'archived' | 'deleted';
export type Db = Kysely<DB>;

export function createDb(connectionString: string): Db {
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString }) }),
  });
}

/** Führt ausstehende Migrationen aus (Kysely sperrt dabei per Lock-Tabelle, nur ein Prozess migriert). */
export async function migrate(db: Db) {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error;
  return results ?? [];
}

export const audit = (
  db: Db,
  actorId: string | null,
  action: string,
  details: Record<string, unknown> = {},
) => db.insertInto('audit_log').values({ actor_id: actorId, action, details }).execute();
