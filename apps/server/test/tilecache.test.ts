import { describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readdir, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { TileCache } from '../src/tiles/cache.js';
import { planBounds, prefetchTiles, tileRange } from '../src/tiles/prefetch.js';

describe('Kachel-Cache LRU', () => {
  it('löscht die am längsten unbenutzten Dateien bis unter 90 % der Grenze', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiles-'));
    await mkdir(join(dir, 'a/1'), { recursive: true });
    for (let i = 0; i < 10; i++) {
      const f = join(dir, 'a/1', `${i}.pbf`);
      await writeFile(f, Buffer.alloc(100));
      const t = new Date(Date.UTC(2026, 0, 1, 0, i)); // 0 = ältester Zugriff
      await utimes(f, t, t);
    }
    const cache = new TileCache(dir, 1, 'test', 500);
    expect(await cache.prune()).toBe(6); // 1000 B → höchstens 450 B
    expect((await readdir(join(dir, 'a/1'))).sort()).toEqual(['6.pbf', '7.pbf', '8.pbf', '9.pbf']);
    expect(await new TileCache(dir, 1, 'test', 0).prune()).toBe(0); // 0 = unbegrenzt
  });

  it('fortgeschriebene Größe: bereinigt erst, wenn neue Kacheln die Grenze überschreiten', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiles-'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(new Uint8Array(100), {
        headers: { 'content-type': 'application/x-protobuf' },
      })) as typeof fetch;
    try {
      const cache = new TileCache(dir, 1, 'test', 500);
      expect(await cache.prune()).toBe(0); // erster Durchlauf: leer, Größe bekannt
      for (let i = 0; i < 5; i++)
        await cache.get(`b/${i}.pbf`, `https://example.invalid/${i}`, 'application/x-protobuf');
      expect(await readdir(join(dir, 'b'))).toHaveLength(5); // 500 B: noch nicht über der Grenze
      await cache.get('b/5.pbf', 'https://example.invalid/5', 'application/x-protobuf'); // 600 B
      await new Promise((r) => setTimeout(r, 50));
      expect((await readdir(join(dir, 'b'))).length).toBeLessThanOrEqual(4); // ≤ 90 % = 450 B
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('Vorab-Laden', () => {
  const content = {
    features: {
      features: [
        { geometry: { type: 'Point', coordinates: [9.81, 52.3] } },
        {
          geometry: {
            type: 'LineString',
            coordinates: [
              [9.8, 52.29],
              [9.82, 52.31],
            ],
          },
        },
      ],
    },
    exportAreas: [{ center: [9.815, 52.305] }],
  };
  it('Ausdehnung aller Koordinaten plus 1 km', () => {
    const [w, s, e, n] = planBounds(content)!;
    expect(s).toBeCloseTo(52.29 - 1000 / 111_320, 6);
    expect(n).toBeCloseTo(52.31 + 1000 / 111_320, 6);
    expect(e! - 9.82).toBeCloseTo(9.8 - w!, 9);
    expect(planBounds({ features: { features: [] } })).toBeNull();
  });
  it('Obergrenze: nur ganze Zoomstufen, von klein nach groß', () => {
    const b = planBounds(content)!;
    const all = prefetchTiles(b, 1_000_000);
    expect(all.some((t) => t.key.startsWith('dop/03/19/'))).toBe(true); // Niedersachsen, z19
    const few = prefetchTiles(b, 200);
    expect(few.length).toBeLessThanOrEqual(200);
    const zooms = new Set(few.map((t) => Number(t.key.split('/').at(-3))));
    expect(Math.max(...zooms)).toBeLessThan(19);
    const r = tileRange(0, b);
    expect(r).toEqual({ x0: 0, x1: 0, y0: 0, y1: 0 });
  });
});

describe('Grenzkacheln zusammensetzen', () => {
  /** 4×4-PNG: ganz blau bzw. links rot, rechts durchsichtig */
  const png = (half: boolean) => {
    const px = Buffer.alloc(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      const left = i % 4 < 2;
      px.set(half ? (left ? [255, 0, 0, 255] : [0, 0, 0, 0]) : [0, 0, 255, 255], i * 4);
    }
    return sharp(px, { raw: { width: 4, height: 4, channels: 4 } })
      .png()
      .toBuffer();
  };
  const pixel = async (jpg: Buffer, x: number) => {
    const { data } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
    return [...data.subarray((4 + x) * 3, (4 + x) * 3 + 3)]; // Zeile 1
  };

  it('legt die Länder übereinander (unten zuerst) und speichert nur vollständige Kacheln', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiles-'));
    const [blue, red] = [await png(false), await png(true)];
    const realFetch = globalThis.fetch;
    let broken = false;
    globalThis.fetch = (async (url: string) => {
      if (url.includes('b.invalid') && broken) return new Response('x', { status: 500 });
      return new Response(url.includes('a.invalid') ? blue : red, {
        headers: { 'content-type': 'image/png' },
      });
    }) as typeof fetch;
    try {
      const cache = new TileCache(dir, 2, 'test');
      const job = {
        key: 'dop/09-08/1/0/0.jpg',
        url: '',
        type: 'image/jpeg',
        layers: ['https://a.invalid/', 'https://b.invalid/'],
      };
      const r = await cache.job(job);
      expect(r.contentType).toBe('image/jpeg');
      const [lr, , lb] = await pixel(r.body, 0);
      const [rr, , rb] = await pixel(r.body, 3);
      expect(lr).toBeGreaterThan(200); // links oben: rot
      expect(lb).toBeLessThan(60);
      expect(rb).toBeGreaterThan(200); // rechts: blau scheint durch
      expect(rr).toBeLessThan(60);
      expect(await cache.has(job.key)).toBe(true);

      // ein Land gestört: Bild trotzdem liefern, aber nicht dauerhaft speichern
      broken = true;
      const other = { ...job, key: 'dop/09-08/1/0/1.jpg' };
      const p = await cache.job(other);
      const [r2, , b2] = await pixel(p.body, 0);
      expect(b2).toBeGreaterThan(200); // nur das untere Land da: links jetzt blau
      expect(r2).toBeLessThan(60);
      expect(await cache.has(other.key)).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('Luftbild-Metakacheln', () => {
  /** 1024er-Bild: jede 256er-Kachel eigene Farbe (Rot = Spalte, Grün = Zeile) */
  const metaImage = (size = 1024) => {
    const px = Buffer.alloc(size * size * 3);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        px.set([Math.floor(x / 256) * 80, Math.floor(y / 256) * 80, 0], (y * size + x) * 3);
    return sharp(px, { raw: { width: size, height: size, channels: 3 } })
      .jpeg()
      .toBuffer();
  };
  const meta = {
    key: 'dop/03/19/meta-0-0',
    url: 'https://meta.invalid/wms',
    size: 1024,
    tiles: Array.from({ length: 16 }, (_, i) => ({
      key: `dop/03/19/${i % 4}/${Math.floor(i / 4)}.jpg`,
      col: i % 4,
      row: Math.floor(i / 4),
    })),
  };
  const job = (col: number, row: number) => ({
    key: `dop/03/19/${col}/${row}.jpg`,
    url: 'https://single.invalid/',
    type: 'image/jpeg',
    meta,
  });

  it('ein Abruf für gleichzeitige Kacheln, alle 16 Kacheln gespeichert, richtiger Ausschnitt', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiles-'));
    const img = await metaImage();
    const realFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(url);
      return new Response(img, { headers: { 'content-type': 'image/jpeg' } });
    }) as typeof fetch;
    try {
      const cache = new TileCache(dir, 4, 'test');
      const [a, b] = await Promise.all([cache.job(job(2, 1)), cache.job(job(0, 3))]);
      expect(urls).toEqual(['https://meta.invalid/wms']);
      const color = async (jpg: Buffer) => {
        const { data } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
        return [data[(128 * 256 + 128) * 3]!, data[(128 * 256 + 128) * 3 + 1]!]; // Mitte
      };
      const [r1, g1] = await color(a.body);
      expect(Math.abs(r1 - 160)).toBeLessThan(12); // Spalte 2
      expect(Math.abs(g1 - 80)).toBeLessThan(12); // Zeile 1
      const [r2, g2] = await color(b.body);
      expect(r2).toBeLessThan(12); // Spalte 0
      expect(Math.abs(g2 - 240)).toBeLessThan(12); // Zeile 3
      for (const t of meta.tiles) expect(await cache.has(t.key)).toBe(true);
      await cache.job(job(3, 3)); // aus dem Cache, kein neuer Abruf
      expect(urls).toHaveLength(1);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('falsche Bildgröße vom Dienst: Fehler, nichts gespeichert', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiles-'));
    const img = await metaImage(512);
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(img, { headers: { 'content-type': 'image/jpeg' } })) as typeof fetch;
    try {
      const cache = new TileCache(dir, 4, 'test');
      await expect(cache.job(job(0, 0))).rejects.toThrow();
      expect(await cache.has(job(0, 0).key)).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
