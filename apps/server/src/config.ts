import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
  TRUST_PROXY: z.stringbool().default(false),
  WEB_ROOT: z.string().optional(),
  TILE_CACHE_DIR: z.string().default('.tilecache'),
  TILE_UPSTREAM_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(4),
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
