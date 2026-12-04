import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { DB } from './db/index.js';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) throw new HttpError(400, 'invalid', z.flattenError(r.error).fieldErrors);
  return r.data;
}

export type User = Pick<DB['users'], 'email' | 'name' | 'role'> & {
  id: string;
  must_change_password: boolean;
  active: boolean;
};

declare module 'fastify' {
  interface FastifyRequest {
    user?: User;
    sessionId?: string;
    csrf?: string;
  }
}

export function requireUser(req: FastifyRequest): User {
  if (!req.user) throw new HttpError(401, 'unauthenticated');
  return req.user;
}

export function requireAdmin(req: FastifyRequest): User {
  const user = requireUser(req);
  if (user.role !== 'admin') throw new HttpError(403, 'forbidden');
  return user;
}

export const email = z
  .email()
  .max(254)
  .transform((e) => e.toLowerCase());
export const password = z.string().min(12).max(200);
export const name = z.string().trim().min(1).max(100);

/** Öffentliche Sicht auf einen Nutzer (ohne Hash und Unterschrift). */
export const publicUser = (u: User & { signature?: Buffer | null }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  active: u.active,
  mustChangePassword: u.must_change_password,
  ...(u.signature !== undefined && { hasSignature: u.signature !== null }),
});
