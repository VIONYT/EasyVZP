import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit, type Db } from '../db/index.js';
import { HttpError, parse, requireAdmin, requireUser } from '../http.js';
import { decodeImage, imageType } from '../images.js';

const text = (max: number) => z.string().trim().max(max).optional();
// Firmendaten und Voreinstellungen (Research.md §1); eine Zeile für die ganze Instanz.
const settingsBody = z.object({
  companyName: text(200),
  vatId: text(50),
  approvalNumber: text(100),
  email: z.union([z.literal(''), z.email().max(254)]).optional(),
  startAddress: text(200),
  /** Startort neuer Kartenpläne [Länge, Breite], aus der Adresssuche */
  startCenter: z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)]).optional(),
  defaultDescription: text(2000),
  /** Größe neu gesetzter Schilder (längere Seite, Meter) */
  signSizeM: z.number().min(0.5).max(20).optional(),
});

export async function settingsRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/settings', async (req) => {
    requireUser(req);
    const row = await db.selectFrom('settings').select(['data', 'logo']).executeTakeFirstOrThrow();
    return { settings: row.data, hasLogo: row.logo !== null };
  });

  app.put('/api/settings', async (req) => {
    const admin = requireAdmin(req);
    const data = parse(settingsBody, req.body);
    await db.updateTable('settings').set({ data, updated_at: new Date() }).execute();
    await audit(db, admin.id, 'settings_updated', { fields: Object.keys(data) });
    return { settings: data };
  });

  app.put('/api/settings/logo', async (req) => {
    const admin = requireAdmin(req);
    const { data } = parse(z.object({ data: z.string().max(800_000) }), req.body);
    await db
      .updateTable('settings')
      .set({ logo: decodeImage(data), updated_at: new Date() })
      .execute();
    await audit(db, admin.id, 'logo_updated');
    return { ok: true };
  });

  app.delete('/api/settings/logo', async (req) => {
    const admin = requireAdmin(req);
    await db.updateTable('settings').set({ logo: null, updated_at: new Date() }).execute();
    await audit(db, admin.id, 'logo_removed');
    return { ok: true };
  });

  app.get('/api/settings/logo', async (req, reply) => {
    requireUser(req);
    const row = await db.selectFrom('settings').select('logo').executeTakeFirstOrThrow();
    if (!row.logo) throw new HttpError(404, 'not_found');
    return reply
      .header('Cache-Control', 'private, no-cache')
      .type(imageType(row.logo)!)
      .send(row.logo);
  });
}
