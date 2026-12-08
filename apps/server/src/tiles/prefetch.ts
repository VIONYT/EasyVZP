import { BASEMAP, DOP, DOP_MAX_ZOOM, dopGetMapUrl } from './sources.js';
import { landsNear, tileBounds3857 } from './geo.js';
import type { TileCache } from './cache.js';

export interface TileJob {
  key: string;
  url: string;
  type: string;
  /** Grenzkachel: transparente Bilder mehrerer Länder, unten zuerst, werden zusammengesetzt */
  layers?: string[];
}

/** Bis zu dieser Entfernung von einer Landesgrenze (VG2500, grob) werden beide Länder abgefragt. */
const BORDER_M = 1500;

export const basemapTile = (z: number, x: number, y: number): TileJob => ({
  key: `basemap/${z}/${x}/${y}.pbf`,
  url: `${BASEMAP.tiles}/${z}/${x}/${y}.pbf`,
  type: 'application/x-protobuf',
});

/**
 * Luftbild-Kachel; null außerhalb Deutschlands. Nahe einer Landesgrenze werden die Dienste aller
 * beteiligten Länder als transparentes PNG abgefragt und übereinandergelegt (Hauptland oben).
 */
export function dopTile(z: number, x: number, y: number): TileJob | null {
  const bbox = tileBounds3857(z, x, y);
  const codes = landsNear(bbox, BORDER_M).filter((c) => DOP[c]);
  if (!codes.length) return null;
  if (codes.length === 1)
    return {
      key: `dop/${codes[0]}/${z}/${x}/${y}.jpg`,
      url: dopGetMapUrl(DOP[codes[0]!]!, bbox),
      type: 'image/jpeg',
    };
  const layers = [...codes].reverse().map((c) => dopGetMapUrl(DOP[c]!, bbox, true));
  return {
    key: `dop/${codes.join('-')}/${z}/${x}/${y}.jpg`,
    url: layers.at(-1)!,
    type: 'image/jpeg',
    layers,
  };
}

/** Kachelbereich (x/y von-bis) einer Zoomstufe für eine WGS84-Box. */
export function tileRange(z: number, [w, s, e, n]: number[]) {
  const n2 = 2 ** z;
  const tx = (lon: number) => Math.min(n2 - 1, Math.max(0, Math.floor(((lon + 180) / 360) * n2)));
  const ty = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return Math.min(
      n2 - 1,
      Math.max(0, Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n2)),
    );
  };
  return { x0: tx(w!), x1: tx(e!), y0: ty(n!), y1: ty(s!) };
}

const count = (r: ReturnType<typeof tileRange>) => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);

/** Box um alle Koordinaten des Plans (Features + Exportbereiche) plus Puffer in Metern. */
export function planBounds(content: unknown, bufferM = 1000): number[] | null {
  const pts: number[][] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) {
      if (v.length >= 2 && typeof v[0] === 'number' && typeof v[1] === 'number')
        pts.push(v as number[]);
      else v.forEach(walk);
    }
  };
  const c = content as {
    features?: { features?: { geometry?: { coordinates?: unknown } }[] };
    exportAreas?: { center?: unknown }[];
  };
  c.features?.features?.forEach((f) => walk(f.geometry?.coordinates));
  c.exportAreas?.forEach((a) => walk(a.center));
  const valid = pts.filter(([lon, lat]) => Math.abs(lon!) <= 180 && Math.abs(lat!) <= 85);
  if (!valid.length) return null;
  const lons = valid.map((p) => p[0]!);
  const lats = valid.map((p) => p[1]!);
  const mid = ((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180);
  const dLat = bufferM / 111_320;
  const dLon = bufferM / (111_320 * Math.cos(mid));
  return [
    Math.min(...lons) - dLon,
    Math.min(...lats) - dLat,
    Math.max(...lons) + dLon,
    Math.max(...lats) + dLat,
  ];
}

/**
 * Kachelliste: von kleinen zu großen Zoomstufen, ganze Stufen nur solange die Obergrenze reicht.
 * Grundkarte bis zu ihrer höchsten Stufe, Luftbild ab z13 bis z19 (Druck 1:500 bei 300 dpi).
 */
export function prefetchTiles(bounds: number[], maxTiles: number): TileJob[] {
  const levels: { z: number; make: (z: number, x: number, y: number) => TileJob | null }[] = [];
  for (let z = 10; z <= BASEMAP.maxZoom; z++) levels.push({ z, make: basemapTile });
  for (let z = 13; z <= Math.min(19, DOP_MAX_ZOOM); z++) levels.push({ z, make: dopTile });
  levels.sort((a, b) => a.z - b.z);
  const out: TileJob[] = [];
  for (const { z, make } of levels) {
    const r = tileRange(z, bounds);
    if (out.length + count(r) > maxTiles) break;
    for (let x = r.x0; x <= r.x1; x++)
      for (let y = r.y0; y <= r.y1; y++) {
        const t = make(z, x, y);
        if (t) out.push(t);
      }
  }
  return out;
}

/**
 * Hintergrund-Warteschlange: ein Plan nach dem anderen, eine Kachel nach der anderen
 * (interaktive Anfragen nutzen die übrigen Plätze des Limiters je Anbieter).
 */
export class Prefetcher {
  private queue: { id: string; tiles: TileJob[] }[] = [];
  private running = false;
  private active = new Set<string>();

  constructor(
    private readonly cache: TileCache,
    private readonly log: {
      warn: (o: object, m: string) => void;
      info: (o: object, m: string) => void;
    },
  ) {}

  /** false, wenn für diesen Plan schon ein Auftrag läuft oder wartet. */
  enqueue(id: string, tiles: TileJob[]): boolean {
    if (this.active.has(id)) return false;
    this.active.add(id);
    this.queue.push({ id, tiles });
    void this.run();
    return true;
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      for (let job = this.queue.shift(); job; job = this.queue.shift()) {
        let loaded = 0;
        let failed = 0;
        for (const t of job.tiles) {
          if (await this.cache.has(t.key)) continue;
          await this.cache.job(t).then(
            () => loaded++,
            () => failed++,
          );
        }
        this.active.delete(job.id);
        this.log.info(
          { plan: job.id, loaded, failed, tiles: job.tiles.length },
          'Vorab-Laden fertig',
        );
      }
    } finally {
      this.running = false;
    }
  }
}
