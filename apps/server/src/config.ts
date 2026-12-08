import { z } from 'zod';

// Compose übergibt nicht gesetzte Variablen als Leerstring → wie „nicht gesetzt“ behandeln
const opt = <T extends z.ZodType>(t: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), t.optional());

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
  TRUST_PROXY: z.stringbool().default(false),
  WEB_ROOT: opt(z.string()),
  CATALOG_DIR: opt(z.string()),
  NOMINATIM_URL: z.url().default('https://nominatim.openstreetmap.org'),
  NOMINATIM_EMAIL: opt(z.email()),
  TILE_CACHE_DIR: z.string().default('.tilecache'),
  TILE_UPSTREAM_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(4),
  EXPORT_DIR: z.string().default('.exports'),
  EXPORT_MAX_MB: z.coerce.number().int().min(1).max(2000).default(200),
  TILE_CACHE_MAX_GB: z.coerce.number().min(0).default(20),
  /** Mindestabstand der Zwischenstände im Versionsverlauf (0 = bei jedem Speichern) */
  PLAN_VERSION_MINUTES: z.coerce.number().min(0).max(1440).default(15),
  /** Protokolleinträge nach so vielen Tagen löschen (0 = nie); Anmeldungen enthalten IP-Adressen */
  AUDIT_RETENTION_DAYS: z.coerce.number().int().min(0).max(3650).default(365),
  /** IP-Adressen im Protokoll nach so vielen Tagen entfernen, Einträge bleiben (0 = nie) */
  AUDIT_IP_DAYS: z.coerce.number().int().min(0).max(3650).default(30),
  TILE_PREFETCH_MAX_TILES: z.coerce.number().int().min(0).max(500_000).default(20_000),
  ADMIN_EMAIL: opt(z.email()),
  ADMIN_INITIAL_PASSWORD: opt(z.string().min(12).max(200)),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Ungültige Konfiguration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
