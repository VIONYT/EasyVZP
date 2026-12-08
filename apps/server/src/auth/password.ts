import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

// Argon2id nach OWASP; der Salt wird je Hash zufällig erzeugt und im Hash-String gespeichert.
const OPTIONS = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;

export const hashPassword = (password: string) => argon2.hash(password, OPTIONS);

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export const needsRehash = (hash: string) => argon2.needsRehash(hash, OPTIONS);

/** Gleiche Rechenzeit bei unbekannter E-Mail, damit sich Konten nicht über die Antwortzeit erraten lassen. */
let dummy: Promise<string> | undefined;
export async function burnTime(password: string) {
  dummy ??= hashPassword(randomBytes(16).toString('hex'));
  await verifyPassword(await dummy, password);
}

/** Einmal-Passwort für neue Konten und Zurücksetzen (wird nur einmal angezeigt). */
export const temporaryPassword = () => randomBytes(12).toString('base64url');
