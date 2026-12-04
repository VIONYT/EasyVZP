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
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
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
    data: Generated<Record<string, string>>;
    logo: Buffer | null;
    updated_at: Generated<Date>;
  };
  audit_log: {
    id: Generated<string>;
    at: Generated<Date>;
    actor_id: string | null;
    action: string;
    details: Record<string, unknown>;
  };
}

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
