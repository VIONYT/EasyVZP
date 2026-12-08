import { describe, expect, it } from 'vitest';
import {
  inMultiPolygon,
  isValidTile,
  landAt,
  landsNear,
  tileBounds3857,
  toLonLat,
} from '../src/tiles/geo.js';
import { dopTile, tileRange } from '../src/tiles/prefetch.js';

describe('tileBounds3857', () => {
  it('z0 deckt die ganze Welt ab', () => {
    const [minX, minY, maxX, maxY] = tileBounds3857(0, 0, 0);
    expect(minX).toBeCloseTo(-20037508.34, 1);
    expect(maxY).toBeCloseTo(20037508.34, 1);
    expect(maxX).toBeCloseTo(-minX, 1);
    expect(minY).toBeCloseTo(-maxY, 1);
  });

  it('Kachelmitte liegt in der richtigen Region (Laatzen, z17)', () => {
    // z17-Kachel um 9,847 E / 52,274 N
    const b = tileBounds3857(17, 69121, 43132);
    const [lon, lat] = toLonLat((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
    expect(lon).toBeCloseTo(9.85, 1);
    expect(lat).toBeCloseTo(52.27, 1);
  });
});

describe('isValidTile', () => {
  it('prüft Zoom und Bereich', () => {
    expect(isValidTile(3, 7, 7, 20)).toBe(true);
    expect(isValidTile(3, 8, 0, 20)).toBe(false);
    expect(isValidTile(21, 0, 0, 20)).toBe(false);
    expect(isValidTile(1.5, 0, 0, 20)).toBe(false);
    expect(isValidTile(NaN, 0, 0, 20)).toBe(false);
  });
});

describe('inMultiPolygon', () => {
  const square = [
    [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  ] as [number, number][][][];
  it('innen, außen und im Loch', () => {
    expect(inMultiPolygon([1, 1], square)).toBe(true);
    expect(inMultiPolygon([11, 1], square)).toBe(false);
    expect(inMultiPolygon([5, 5], square)).toBe(false);
  });
});

describe('landAt', () => {
  it('ordnet Orte dem richtigen Bundesland zu', () => {
    expect(landAt(9.847, 52.274)).toBe('03'); // Laatzen, Niedersachsen
    expect(landAt(11.576, 48.137)).toBe('09'); // München, Bayern
    expect(landAt(6.958, 50.938)).toBe('05'); // Köln, NRW
    expect(landAt(13.405, 52.52)).toBe('11'); // Berlin
    expect(landAt(4.9, 52.37)).toBeUndefined(); // Amsterdam
  });
});

describe('Luftbild an Landesgrenzen', () => {
  /** z17-Kachel an einem Ort */
  const tile = (lon: number, lat: number) => {
    const r = tileRange(17, [lon, lat, lon, lat]);
    return [17, r.x0, r.y0] as const;
  };
  it('mitten im Land: ein Dienst, JPEG wie bisher', () => {
    const t = dopTile(...tile(9.847, 52.274))!; // Laatzen
    expect(landsNear(tileBounds3857(...tile(9.847, 52.274)), 1500)).toEqual(['03']);
    expect(t.key).toMatch(/^dop\/03\/17\//);
    expect(t.layers).toBeUndefined();
    expect(t.url).toContain('FORMAT=image%2Fjpeg');
    // ganze 4×4-Gruppe in Niedersachsen → Metakachel (1024 px) mit dieser Kachel darin
    expect(t.meta!.url).toContain('WIDTH=1024');
    expect(t.meta!.tiles).toHaveLength(16);
    expect(t.meta!.tiles.map((x) => x.key)).toContain(t.key);
  });
  it('an der Grenze: beide Länder als transparentes PNG, Hauptland oben', () => {
    // Ulm (BW) direkt an der Donau, gegenüber Neu-Ulm (BY)
    const near = landsNear(tileBounds3857(...tile(9.99, 48.395)), 1500);
    expect(near).toEqual(expect.arrayContaining(['08', '09']));
    const t = dopTile(...tile(9.99, 48.395))!;
    expect(t.layers).toHaveLength(near.length);
    expect(t.meta).toBeUndefined(); // Grenzkacheln weiter einzeln zusammensetzen
    expect(
      t.layers!.every((u) => u.includes('FORMAT=image%2Fpng') && u.includes('TRANSPARENT=TRUE')),
    ).toBe(true);
    expect(t.layers!.at(-1)).toContain(near[0] === '08' ? 'lgl-bw' : 'bayern'); // oben = Hauptland
    expect(t.key).toBe(
      `dop/${near.join('-')}/17/${tile(9.99, 48.395)[1]}/${tile(9.99, 48.395)[2]}.jpg`,
    );
  });
  it('außerhalb Deutschlands: keine Kachel', () => {
    expect(dopTile(...tile(4.9, 52.37))).toBeNull(); // Amsterdam
  });
});
