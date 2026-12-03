import { readFileSync } from 'node:fs';

const R = 6378137;
const HALF = Math.PI * R;

/** Grenzen einer XYZ-Kachel in EPSG:3857: [minX, minY, maxX, maxY]. */
export function tileBounds3857(z: number, x: number, y: number): [number, number, number, number] {
  const size = (2 * HALF) / 2 ** z;
  const minX = -HALF + x * size;
  const maxY = HALF - y * size;
  return [minX, maxY - size, minX + size, maxY];
}

export function toLonLat(x: number, y: number): [number, number] {
  const lon = (x / R) * (180 / Math.PI);
  const lat = (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI);
  return [lon, lat];
}

export function isValidTile(z: number, x: number, y: number, maxZoom: number): boolean {
  const n = 2 ** z;
  return (
    [z, x, y].every(Number.isInteger) &&
    z >= 0 &&
    z <= maxZoom &&
    x >= 0 &&
    x < n &&
    y >= 0 &&
    y < n
  );
}

type Ring = [number, number][];
type MultiPolygon = Ring[][];

function inRing([px, py]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inMultiPolygon(p: [number, number], mp: MultiPolygon): boolean {
  return mp.some(
    ([outer, ...holes]) => !!outer && inRing(p, outer) && !holes.some((h) => inRing(p, h)),
  );
}

interface Land {
  code: string;
  name: string;
  polygons: MultiPolygon;
}

const laender: Land[] = JSON.parse(
  readFileSync(new URL('../../data/laender.json', import.meta.url), 'utf8'),
) as Land[];

/**
 * Bundesland-Schlüssel (01–16) für eine Koordinate, sonst undefined.
 * shortcut: VG2500 ist stark generalisiert; nahe Landesgrenzen kann eine Kachel dem Nachbarland
 * zugeordnet werden (dann fehlt dort das Luftbild). Upgrade: VG250 oder zwei WMS-Bilder kombinieren.
 */
export function landAt(lon: number, lat: number): string | undefined {
  return laender.find((l) => inMultiPolygon([lon, lat], l.polygons))?.code;
}
