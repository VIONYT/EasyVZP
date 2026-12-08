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
import sharp from 'sharp';
import type { TileJob } from './prefetch.js';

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
  private metaInflight = new Map<string, Promise<Map<string, Buffer>>>();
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

  /** Größe in Byte; null, solange unbekannt (ohne Grenze wird der Ordner nie durchlaufen) */
  size(): number | null {
    return this.total;
  }

  has(key: string): Promise<boolean> {
    return stat(join(this.dir, key)).then(
      () => true,
      () => false,
    );
  }

  get(key: string, url: string, contentType: string): Promise<Cached> {
    return this.load(key, contentType, async () => ({
      body: await this.fetchUpstream(url, contentType),
      store: true,
    }));
  }

  /** Kachel laden; Grenzkacheln werden aus den Bildern mehrerer Länder zusammengesetzt. */
  job(t: TileJob): Promise<Cached> {
    const meta = t.meta;
    if (meta)
      return this.load(t.key, t.type, async () => ({
        body: (await this.metaTiles(meta)).get(t.key)!,
        store: false, // schon von metaTiles gespeichert
      }));
    const layers = t.layers;
    if (!layers) return this.get(t.key, t.url, t.type);
    return this.load(t.key, t.type, async () => {
      const parts = await Promise.allSettled(layers.map((u) => this.fetchUpstream(u, 'image/png')));
      const ok = parts.flatMap((p) => (p.status === 'fulfilled' ? [p.value] : []));
      if (!ok.length) throw (parts[0] as PromiseRejectedResult).reason;
      const { width = 256, height = 256 } = await sharp(ok[0]).metadata();
      const body = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
        .composite(ok.map((input) => ({ input })))
        .jpeg({ quality: 85 })
        .toBuffer();
      // fehlte ein Land (Dienst gestört), nicht dauerhaft speichern: später neu versuchen
      return { body, store: ok.length === layers.length };
    });
  }

  private load(
    key: string,
    contentType: string,
    produce: () => Promise<{ body: Buffer; store: boolean }>,
  ): Promise<Cached> {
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
        const { body, store } = await produce();
        if (store) await this.write(key, body);
        return { body, contentType };
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  /** Atomar schreiben (temporäre Datei + Umbenennen) und die Cache-Größe fortschreiben. */
  private async write(key: string, body: Buffer) {
    const file = join(this.dir, key);
    await mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await writeFile(tmp, body);
    await rename(tmp, file);
    // Ordner nur durchlaufen, wenn die Grenze wirklich überschritten ist (großer Cache = Millionen Dateien)
    if (this.total !== null && (this.total += body.length) > this.maxBytes && this.maxBytes)
      void this.prune();
  }

  /**
   * Metakachel: ein großes WMS-Bild holen, in Kacheln zerschneiden und alle speichern. Gleichzeitige
   * Anfragen auf Kacheln derselben Metakachel teilen sich den Abruf.
   */
  private metaTiles(m: NonNullable<TileJob['meta']>): Promise<Map<string, Buffer>> {
    const running = this.metaInflight.get(m.key);
    if (running) return running;
    const p = (async () => {
      const img = await this.fetchUpstream(m.url, 'image/jpeg');
      const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
      const px = m.size / Math.sqrt(m.tiles.length);
      if (info.width !== m.size || info.height !== m.size)
        throw new UpstreamError(502, new URL(m.url).host);
      const out = new Map<string, Buffer>();
      for (const t of m.tiles) {
        const body = await sharp(data, { raw: info })
          .extract({ left: t.col * px, top: t.row * px, width: px, height: px })
          .jpeg({ quality: 88 })
          .toBuffer();
        out.set(t.key, body);
        if (!(await this.has(t.key))) await this.write(t.key, body);
      }
      return out;
    })().finally(() => this.metaInflight.delete(m.key));
    this.metaInflight.set(m.key, p);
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
