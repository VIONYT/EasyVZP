export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const csrfToken = () => document.cookie.match(/(?:^|; )easyvzp_csrf=([^;]*)/)?.[1] ?? '';

/** Aufruf der eigenen API (JSON oder Datei als Blob); schreibende Anfragen tragen das CSRF-Token. */
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const blob = body instanceof Blob;
  const res = await fetch(path, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': blob ? body.type : 'application/json' }),
      ...(method !== 'GET' && { 'x-csrf-token': csrfToken() }),
    },
    body: body === undefined ? undefined : blob ? body : JSON.stringify(body),
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : undefined;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'internal');
  return data as T;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  active: boolean;
  mustChangePassword: boolean;
  hasSignature?: boolean;
  /** nur von GET /api/me: andere dürfen die Unterschrift im Export verwenden */
  signatureShared?: boolean;
}

/** Liest eine Bilddatei als Data-URL (für Logo/Unterschrift). */
export const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
