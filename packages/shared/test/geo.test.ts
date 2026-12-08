import { describe, expect, it } from 'vitest';
import {
  bearing,
  formatArea,
  formatMeters,
  groundArea,
  groundLength,
  latFromY,
  placeAlongLine,
  pointAt,
  segmentLength,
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
    expect(formatMeters(1530, 'en-GB')).toBe('1.53 km');
  });
});

describe('placeAlongLine', () => {
  const o = fromLonLatTest(9.8, 52.3);
  it('Leitbaken alle 10 m um eine Ecke: Abstand entlang der Linie, Richtung je Segment', () => {
    const corner = pointAt(o, 90, 15);
    const end = pointAt(corner, 0, 15);
    const pos = placeAlongLine([o, corner, end], 10);
    // 0, 10 (Ost), 20 = 5 m nach der Ecke (Nord), 30 = Ende
    expect(pos).toHaveLength(4);
    expect(pos.map((p) => Math.round(p.bearing))).toEqual([90, 90, 0, 0]);
    expect(segmentLength(o, pos[1]!.point)).toBeCloseTo(10, 3);
    expect(segmentLength(corner, pos[2]!.point)).toBeCloseTo(5, 3);
    expect(segmentLength(end, pos[3]!.point)).toBeCloseTo(0, 6);
  });
  it('kurzer Rest am Ende bekommt kein zusätzliches Schild', () => {
    const pos = placeAlongLine([o, pointAt(o, 0, 23)], 10);
    expect(pos).toHaveLength(3); // 0, 10, 20 – Rest 3 m < 5 m
  });
  it('Rest ab halbem Abstand: Endpunkt wird besetzt', () => {
    expect(placeAlongLine([o, pointAt(o, 0, 26)], 10)).toHaveLength(4);
  });
  it('ungültige Eingaben', () => {
    expect(placeAlongLine([o], 10)).toEqual([]);
    expect(placeAlongLine([o, pointAt(o, 0, 5)], 0)).toEqual([]);
    expect(placeAlongLine([o, pointAt(o, 0, 1000)], 1, 50)).toHaveLength(50);
  });
});

function fromLonLatTest(lon: number, lat: number): [number, number] {
  const R = 6378137;
  return [(lon * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
}
