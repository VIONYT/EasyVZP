import {
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  unlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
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
 * Datei-Cache für Kacheln und Stildaten im Volume, mit Größengrenze (LRU über die Änderungszeit:
 * jeder Treffer setzt sie neu, die ältesten Dateien werden zuerst gelöscht).
 */
export class TileCache {
  private inflight = new Map<string, Promise<Cached>>();
  private limiters = new Map<string, Limiter>();
  /** Gesamtgröße in Byte; bekannt nach dem ersten Durchlauf, danach beim Schreiben fortgeschrieben */
  private total: number | null = null;
  private pruning: Promise<number> | null = null;

  constructor(
    private readonly dir: string,
    private readonly concurrency: number,
    private readonly userAgent: string,
    /** Obergrenze in Byte; 0 = unbegrenzt */
    private readonly maxBytes = 0,
  ) {}

  has(key: string): Promise<boolean> {
    return stat(join(this.dir, key)).then(
      () => true,
      () => false,
    );
  }

  get(key: string, url: string, contentType: string): Promise<Cached> {
    const file = join(this.dir, key);
    const running = this.inflight.get(key);
    if (running) return running;
    const p = readFile(file)
      .then((body) => {
        const now = new Date();
        void utimes(file, now, now).catch(() => undefined); // „zuletzt benutzt“ für LRU
        return { body, contentType };
      })
      .catch(async () => {
        const body = await this.fetchUpstream(url, contentType);
        await mkdir(dirname(file), { recursive: true });
        const tmp = `${file}.${randomUUID()}.tmp`;
        await writeFile(tmp, body);
        await rename(tmp, file);
        // Ordner nur durchlaufen, wenn die Grenze wirklich überschritten ist (großer Cache = Millionen Dateien)
        if (this.total !== null && (this.total += body.length) > this.maxBytes && this.maxBytes)
          void this.prune();
        return { body, contentType };
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  /** Löscht die am längsten unbenutzten Dateien, bis der Cache unter 90 % der Grenze liegt. */
  prune(): Promise<number> {
    if (!this.maxBytes) return Promise.resolve(0);
    this.pruning ??= (async () => {
      const files: { path: string; size: number; used: number }[] = [];
      const walk = async (d: string) => {
        for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
          const p = join(d, e.name);
          if (e.isDirectory()) await walk(p);
          else if (e.isFile()) {
            const st = await stat(p).catch(() => null);
            if (st) files.push({ path: p, size: st.size, used: st.mtimeMs });
          }
        }
      };
      await walk(this.dir);
      let total = files.reduce((n, f) => n + f.size, 0);
      this.total = total;
      if (total <= this.maxBytes) return 0;
      files.sort((a, b) => a.used - b.used);
      let removed = 0;
      for (const f of files) {
        if (total <= this.maxBytes * 0.9) break;
        await unlink(f.path).catch(() => undefined);
        total -= f.size;
        removed++;
      }
      this.total = total;
      return removed;
    })().finally(() => (this.pruning = null));
    return this.pruning;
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
