// Aufruf im Container: docker compose exec app node apps/server/dist/reset-admin.js <E-Mail>
import { loadConfig } from './config.js';
import { createDb } from './db/index.js';
import { resetAdmin } from './auth/resetAdmin.js';

const email = process.argv[2];
if (!email) {
  console.error('Aufruf: node apps/server/dist/reset-admin.js <E-Mail>');
  process.exit(2);
}
const db = createDb(loadConfig().DATABASE_URL);
try {
  const password = await resetAdmin(db, email);
  console.log(`${email} ist jetzt aktiver Admin. Startpasswort (beim Login ändern): ${password}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
