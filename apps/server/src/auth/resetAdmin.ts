import type { Db } from '../db/index.js';
import { audit } from '../db/index.js';
import { hashPassword, temporaryPassword } from './password.js';
import { deleteUserSessions } from './session.js';

/**
 * Notfall-Zugang: macht ein bestehendes Konto zum aktiven Admin mit neuem Startpasswort
 * (muss beim Login geändert werden). Nur per Kommando im Container erreichbar, nicht über HTTP.
 */
export async function resetAdmin(db: Db, email: string): Promise<string> {
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  return db.transaction().execute(async (tx) => {
    const user = await tx
      .updateTable('users')
      .set({
        role: 'admin',
        active: true,
        password_hash: hash,
        must_change_password: true,
        updated_at: new Date(),
      })
      .where('email', '=', email.trim().toLowerCase())
      .returning('id')
      .executeTakeFirst();
    if (!user) throw new Error(`Kein Konto mit der E-Mail ${email}`);
    await deleteUserSessions(tx, user.id);
    await audit(tx, null, 'admin_reset_cli', { userId: user.id });
    return password;
  });
}
