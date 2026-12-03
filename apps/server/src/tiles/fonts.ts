import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';

const require = createRequire(import.meta.url);
// Schriften der Grundkarte (OFL-1.1) – lokal ausgeliefert statt von einem CDN (Datenschutz).
const FAMILIES: Record<string, string> = {
  roboto: dirname(require.resolve('@fontsource/roboto/package.json')),
  'noto-sans': dirname(require.resolve('@fontsource/noto-sans/package.json')),
};
const TYPES: Record<string, string> = { css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };

export async function fontRoutes(app: FastifyInstance) {
  const serve = async (family: string, file: string, sub: string) => {
    const dir = FAMILIES[family];
    const ext = /^[\w-]+\.(css|woff2|woff)$/.exec(file)?.[1];
    if (!dir || !ext) return undefined;
    return { body: await readFile(join(dir, sub, file)).catch(() => undefined), type: TYPES[ext]! };
  };
  const reply = async (
    r: Awaited<ReturnType<typeof serve>>,
    res: import('fastify').FastifyReply,
  ) =>
    r?.body
      ? res.header('Cache-Control', 'public, max-age=31536000, immutable').type(r.type).send(r.body)
      : res.code(404).send({ error: 'not_found' });

  app.get<{ Params: { family: string; file: string } }>('/fonts/:family/:file', async (req, res) =>
    reply(await serve(req.params.family, req.params.file, ''), res),
  );
  app.get<{ Params: { family: string; file: string } }>(
    '/fonts/:family/files/:file',
    async (req, res) => reply(await serve(req.params.family, req.params.file, 'files'), res),
  );
}
