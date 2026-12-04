import { describe, expect, it } from 'vitest';
import {
  bearing,
  formatArea,
  formatMeters,
  groundArea,
  groundLength,
  latFromY,
  pointAt,
  snapToAngle,
} from '../src/geo.js';

const Y52 = 6800000; // ≈ 52,0° N

describe('Geometrie in echten Metern', () => {
  it('latFromY ist die Umkehrung von Web-Mercator', () => {
    expect(latFromY(0)).toBeCloseTo(0, 9);
    expect(latFromY(Y52)).toBeCloseTo(52.0, 1);
  });

  it('pointAt und groundLength passen zusammen (alle Richtungen)', () => {
    const a = [1000000, Y52];
    for (const b of [0, 45, 90, 135, 200, 315]) {
      const p = pointAt(a, b, 20.8);
      expect(groundLength([a, p])).toBeCloseTo(20.8, 3); // < 1 mm
      expect(bearing(a, p)).toBeCloseTo(b, 3);
    }
  });

  it('Rechteck 10 × 5 m hat 50 m²', () => {
    const a = [1000000, Y52];
    const b = pointAt(a, 90, 10);
    const c = pointAt(b, 0, 5);
    const d = pointAt(a, 0, 5);
    expect(groundArea([a, b, c, d])).toBeCloseTo(50, 3);
  });

  it('rastet auf 15°-Schritte ein und behält die Länge', () => {
    const a = [1000000, Y52];
    const raw = pointAt(a, 52, 30);
    const s = snapToAngle(a, raw);
    expect(bearing(a, s)).toBeCloseTo(45, 3);
    expect(groundLength([a, s])).toBeCloseTo(30, 3);
  });

  it('formatiert deutsch', () => {
    expect(formatMeters(20.8)).toBe('20,8 m');
    expect(formatMeters(4.84)).toBe('4,84 m');
    expect(formatMeters(1530)).toBe('1,53 km');
    expect(formatArea(47.99)).toBe('48,0 m²');
  });
});
