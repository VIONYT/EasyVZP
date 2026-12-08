import { sql, type Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';

// Migrationen im Code (nicht als Dateien), damit sie im gebauten Image sicher enthalten sind.
export const migrations: Record<string, Migration> = {
  '001_accounts': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('users')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('email', 'text', (c) => c.notNull().unique())
        .addColumn('name', 'text', (c) => c.notNull())
        .addColumn('role', 'text', (c) => c.notNull().check(sql`role in ('user', 'admin')`))
        .addColumn('password_hash', 'text', (c) => c.notNull())
        .addColumn('must_change_password', 'boolean', (c) => c.notNull().defaultTo(false))
        .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
        .addColumn('signature', 'bytea')
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();

      await db.schema
        .createTable('sessions')
        .addColumn('id', 'text', (c) => c.primaryKey())
        .addColumn('user_id', 'uuid', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('csrf', 'text', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('last_seen_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema.createIndex('sessions_user_id').on('sessions').column('user_id').execute();

      await db.schema
        .createTable('settings')
        .addColumn('id', 'integer', (c) =>
          c
            .primaryKey()
            .defaultTo(1)
            .check(sql`id = 1`),
        )
        .addColumn('data', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
        .addColumn('logo', 'bytea')
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await sql`insert into settings (id) values (1)`.execute(db);

      await db.schema
        .createTable('audit_log')
        .addColumn('id', 'bigserial', (c) => c.primaryKey())
        .addColumn('at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('actor_id', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('action', 'text', (c) => c.notNull())
        .addColumn('details', 'jsonb', (c) => c.notNull())
        .execute();
    },
  },
  '002_projects_plans': {
    async up(db: Kysely<unknown>) {
      const status = sql`status in ('active', 'archived', 'deleted')`;
      await db.schema
        .createTable('projects')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('name', 'text', (c) => c.notNull())
        .addColumn('status', 'text', (c) => c.notNull().defaultTo('active').check(status))
        .addColumn('created_by', 'uuid', (c) => c.notNull().references('users.id'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('deleted_at', 'timestamptz')
        .execute();

      await db.schema
        .createTable('plans')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('project_id', 'uuid', (c) =>
          c.notNull().references('projects.id').onDelete('cascade'),
        )
        .addColumn('name', 'text', (c) => c.notNull())
        .addColumn('background', 'text', (c) =>
          c.notNull().check(sql`background in ('map', 'blank')`),
        )
        .addColumn('content', 'jsonb', (c) => c.notNull())
        .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
        .addColumn('responsible_user_id', 'uuid', (c) =>
          c.references('users.id').onDelete('set null'),
        )
        .addColumn('status', 'text', (c) => c.notNull().defaultTo('active').check(status))
        .addColumn('locked_by', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('lock_expires_at', 'timestamptz')
        .addColumn('created_by', 'uuid', (c) => c.notNull().references('users.id'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('deleted_at', 'timestamptz')
        .execute();
      await db.schema.createIndex('plans_project_id').on('plans').column('project_id').execute();
    },
  },
  '003_lock_token': {
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('plans').addColumn('lock_token', 'text').execute();
    },
  },
  // Export-Datensätze: Parameter + Plan-Stand zum Zeitpunkt des Exports (PDF selbst wird nicht gespeichert)
  '004_exports': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('exports')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('plan_id', 'uuid', (c) => c.notNull().references('plans.id').onDelete('cascade'))
        .addColumn('created_by', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('params', 'jsonb', (c) => c.notNull())
        .addColumn('snapshot', 'jsonb', (c) => c.notNull())
        .execute();
      await db.schema.createIndex('exports_plan_id').on('exports').column('plan_id').execute();
    },
  },
  // Favoriten im Schilderkatalog je Nutzer (Liste von Zeichen-Nummern)
  '005_favorites': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .alterTable('users')
        .addColumn('favorites', 'jsonb', (c) => c.notNull().defaultTo(sql`'[]'::jsonb`))
        .execute();
    },
  },
  // Frühere Exporte: Größe der gespeicherten PDF-Datei (null = kein PDF hochgeladen)
  '006_export_pdf': {
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('exports').addColumn('pdf_size', 'integer').execute();
    },
  },
  // Vorlagen (Schilderkombinationen, Textvorlagen): firmenweit geteilt
  '007_templates': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('templates')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('name', 'text', (c) => c.notNull())
        .addColumn('created_by', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('data', 'jsonb', (c) => c.notNull())
        .execute();
    },
  },
  // Lageplan als Hintergrundbild je Plan und Lese-Links ohne Konto
  '008_images_shares': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('plan_images')
        .addColumn('plan_id', 'uuid', (c) =>
          c.primaryKey().references('plans.id').onDelete('cascade'),
        )
        .addColumn('data', 'bytea', (c) => c.notNull())
        .addColumn('mime', 'text', (c) => c.notNull())
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema
        .createTable('share_links')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('token_hash', 'text', (c) => c.notNull().unique())
        .addColumn('plan_id', 'uuid', (c) => c.notNull().references('plans.id').onDelete('cascade'))
        .addColumn('created_by', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('expires_at', 'timestamptz', (c) => c.notNull())
        .execute();
    },
  },
  // Vorschaubild der Vorlagen (PNG als Data-URL, im Browser erzeugt)
  '009_template_preview': {
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('templates').addColumn('preview', 'text').execute();
    },
  },
  // Vorlagen-Ordner (frei benannt; leer = ohne Ordner)
  '010_template_folder': {
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('templates').addColumn('folder', 'text').execute();
    },
  },
  // Versionsverlauf: Zwischenstände eines Plans (beim Speichern höchstens alle paar Minuten)
  '011_plan_versions': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('plan_versions')
        .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
        .addColumn('plan_id', 'uuid', (c) => c.notNull().references('plans.id').onDelete('cascade'))
        .addColumn('content', 'jsonb', (c) => c.notNull())
        // Zeitpunkt, zu dem dieser Stand gespeichert war
        .addColumn('content_at', 'timestamptz', (c) => c.notNull())
        // wer weitergearbeitet hat (der Stand entstand in dieser Bearbeitung oder davor)
        .addColumn('user_id', 'uuid', (c) => c.references('users.id').onDelete('set null'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema
        .createIndex('plan_versions_plan')
        .on('plan_versions')
        .columns(['plan_id', 'created_at'])
        .execute();
    },
  },
  // Unterschrift nur mit Freigabe für Exporte anderer (Standard: nur selbst)
  '012_signature_shared': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .alterTable('users')
        .addColumn('signature_shared', 'boolean', (c) => c.notNull().defaultTo(false))
        .execute();
    },
  },
};
