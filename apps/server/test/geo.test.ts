import { describe, expect, it } from 'vitest';
import { inMultiPolygon, isValidTile, landAt, tileBounds3857, toLonLat } from '../src/tiles/geo.js';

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
