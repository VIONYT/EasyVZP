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
  /** [minLon, minLat, maxLon, maxLat] zum schnellen Aussortieren */
  box?: number[];
}

const laender: Land[] = (
  JSON.parse(readFileSync(new URL('../../data/laender.json', import.meta.url), 'utf8')) as Land[]
).map((l) => {
  const pts = l.polygons.flat(2);
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return {
    ...l,
    box: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
  };
});

/**
 * Bundesland-Schlüssel (01–16) für eine Koordinate, sonst undefined.
 * shortcut: VG2500 ist stark generalisiert; nahe Landesgrenzen kann eine Kachel dem Nachbarland
 * zugeordnet werden (dann fehlt dort das Luftbild). Upgrade: VG250 oder zwei WMS-Bilder kombinieren.
 */
export function landAt(lon: number, lat: number): string | undefined {
  return laender.find(
    ({ box: b, polygons }) =>
      lon >= b![0]! &&
      lat >= b![1]! &&
      lon <= b![2]! &&
      lat <= b![3]! &&
      inMultiPolygon([lon, lat], polygons),
  )?.code;
}

/** Rasterweite der Stichproben (Grad, ca. 350–550 m): Nachbarkacheln teilen sich die Punkte. */
const GRID = 0.005;
const memo = new Map<string, string | undefined>();
function landAtGrid(i: number, j: number): string | undefined {
  const key = `${i},${j}`;
  if (!memo.has(key)) {
    if (memo.size > 500_000) memo.clear(); // shortcut: grobe Obergrenze statt LRU, reicht für den Speicher
    memo.set(key, landAt(i * GRID, j * GRID));
  }
  return memo.get(key);
}

/**
 * Länder in einer Kachel (EPSG:3857) und bis `marginM` Meter daneben – der Puffer fängt die grobe
 * VG2500-Grenze ab. Stichproben auf festem Raster; zuerst das Land mit dem größten Anteil an der Kachel.
 */
export function landsNear(
  [minX, minY, maxX, maxY]: [number, number, number, number],
  marginM: number,
): string[] {
  const [w, s] = toLonLat(minX, minY);
  const [e, n] = toLonLat(maxX, maxY);
  const dLat = marginM / 111_320;
  const dLon = dLat / Math.cos((((s + n) / 2) * Math.PI) / 180);
  const hits = new Map<string, number>();
  for (let i = Math.floor((w - dLon) / GRID); i <= Math.ceil((e + dLon) / GRID); i++)
    for (let j = Math.floor((s - dLat) / GRID); j <= Math.ceil((n + dLat) / GRID); j++) {
      const code = landAtGrid(i, j);
      const inside = i * GRID >= w && i * GRID <= e && j * GRID >= s && j * GRID <= n;
      if (code) hits.set(code, (hits.get(code) ?? 0) + (inside ? 100 : 1));
    }
  // Mittelpunkt entscheidet das Hauptland (kleine Kacheln enthalten keinen Rasterpunkt)
  const center = landAt((w + e) / 2, (s + n) / 2);
  if (center) hits.set(center, (hits.get(center) ?? 0) + 1_000_000);
  return [...hits].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
