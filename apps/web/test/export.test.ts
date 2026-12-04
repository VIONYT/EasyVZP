import { describe, expect, it } from 'vitest';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import { fromLonLat } from 'ol/proj';
import { pointAt, segmentLength } from '@easyvzp/shared';
import { areaFrame, legendEntries, signOverview, type ExportArea } from '../src/export/model';

const area: ExportArea = {
  id: 'a',
  center: [9.8, 52.3],
  paper: 'A4',
  landscape: true,
  scale: 500,
  rotation: 0,
};

describe('Exportbereich', () => {
  it('ungedreht: Rahmen 277 × 190 mm bei 1:500 = 138,5 × 95 m am Boden', () => {
    const { ring } = areaFrame(area);
    expect(segmentLength(ring[0]!, ring[1]!)).toBeCloseTo(138.5, 1);
    expect(segmentLength(ring[1]!, ring[2]!)).toBeCloseTo(95, 1);
    expect(ring[1]![1]).toBeCloseTo(ring[0]![1]!, 6); // Unterkante waagrecht
  });
  it('Drehung 90° (Uhrzeigersinn): Papier-x zeigt nach Norden', () => {
    const { ring } = areaFrame({ ...area, rotation: 90 });
    expect(Math.abs(ring[1]![0]! - ring[0]![0]!)).toBeLessThan(1e-6);
    expect(ring[1]![1]!).toBeGreaterThan(ring[0]![1]!);
  });
});

describe('Legende und Schilderübersicht', () => {
  const o = fromLonLat([9.8, 52.3]);
  const sign = new Feature({
    geometry: new Point(o),
    kind: 'sign',
    signId: '250',
    sizeM: 6,
    subSigns: ['1020-30'],
  });
  const sign2 = new Feature({ geometry: new Point(o), kind: 'sign', signId: '250', sizeM: 6 });
  const baken = new Feature({
    geometry: new LineString([o, pointAt(o, 90, 30)]),
    kind: 'signLine',
    signId: '605-10',
    sizeM: 3,
    gapM: 10,
  });
  const barrier = new Feature({
    geometry: new LineString([o, pointAt(o, 0, 12.5)]),
    kind: 'line',
    style: 'barrier',
    widthM: 0.8,
  });
  const features = [sign, sign2, baken, barrier];

  it('zählt Schilder, Zusatzzeichen und Schilderlinien; Absperrung in Metern', () => {
    const rows = signOverview(features);
    const q = Object.fromEntries(rows.map((r) => [r.signId ?? r.label, r.quantity]));
    expect(q).toEqual({
      '250': '2 Stk.',
      '1020-30': '1 Stk.',
      '605-10': '4 Stk.',
      Absperrung: '12,5 m',
    });
  });
  it('Legende: jedes Zeichen einmal, Schilder vor Linien', () => {
    const keys = legendEntries(features).map((e) => e.key);
    expect(keys.slice(0, 3).sort()).toEqual(['sign:1020-30', 'sign:250', 'sign:605-10']);
    expect(keys[3]).toMatch(/^line:barrier/);
  });
});
