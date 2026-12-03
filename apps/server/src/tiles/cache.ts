import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const MAX_UPSTREAM_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 30_000;

/** Begrenzt gleichzeitige Anfragen je Anbieter. */
class Limiter {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

export interface Cached {
  body: Buffer;
  contentType: string;
}

/**
 * Datei-Cache für Kacheln und Stildaten im Volume.
 * shortcut: keine Größenbegrenzung/LRU-Bereinigung; kommt mit M8 (TILE_CACHE_MAX_GB).
 */
export class TileCache {
  private inflight = new Map<string, Promise<Cached>>();
  private limiters = new Map<string, Limiter>();

  constructor(
    private readonly dir: string,
    private readonly concurrency: number,
    private readonly userAgent: string,
  ) {}

  get(key: string, url: string, contentType: string): Promise<Cached> {
    const file = join(this.dir, key);
    const running = this.inflight.get(key);
    if (running) return running;
    const p = readFile(file)
      .then((body) => ({ body, contentType }))
      .catch(async () => {
        const body = await this.fetchUpstream(url, contentType);
        await mkdir(dirname(file), { recursive: true });
        const tmp = `${file}.${randomUUID()}.tmp`;
        await writeFile(tmp, body);
        await rename(tmp, file);
        return { body, contentType };
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private fetchUpstream(url: string, expectedType: string): Promise<Buffer> {
    const host = new URL(url).host;
    let limiter = this.limiters.get(host);
    if (!limiter) this.limiters.set(host, (limiter = new Limiter(this.concurrency)));
    return limiter.run(async () => {
      const res = await fetch(url, {
        headers: { 'User-Agent': this.userAgent },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new UpstreamError(res.status, host);
      // WMS-Dienste melden Fehler oft mit 200 + XML; nur echte Bilder cachen.
      if (
        expectedType.startsWith('image/') &&
        !res.headers.get('content-type')?.startsWith('image/')
      ) {
        throw new UpstreamError(502, host);
      }
      const len = Number(res.headers.get('content-length') ?? 0);
      if (len > MAX_UPSTREAM_BYTES) throw new UpstreamError(502, host);
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length > MAX_UPSTREAM_BYTES) throw new UpstreamError(502, host);
      return body;
    });
  }
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    host: string,
  ) {
    super(`Upstream ${host} antwortete ${status}`);
  }
}
