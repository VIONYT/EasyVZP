import { describe, expect, it } from 'vitest';
import { fromLonLat } from 'ol/proj';
import { bearing, segmentLength } from '@easyvzp/shared';
import { constrain } from '../src/editor/tools';
import { History } from '../src/editor/history';

const a = fromLonLat([9.73, 52.37]);
const b = fromLonLat([9.7303, 52.3702]); // ca. 30° von Nord

describe('Zeichen-Controller', () => {
  it('Shift rastet auf 15°, Länge bleibt', () => {
    const p = constrain(a, b, { shift: true, lockedAngle: null });
    const deg = bearing(a, p);
    expect(Math.abs(deg - Math.round(deg / 15) * 15)).toBeLessThan(1e-5);
    expect(segmentLength(a, p)).toBeCloseTo(segmentLength(a, b), 3); // mm genau
  });
  it('Winkelsperre projiziert auf die Richtung', () => {
    const p = constrain(a, b, { shift: false, lockedAngle: 90 });
    expect(bearing(a, p)).toBeCloseTo(90, 6);
    const d = ((bearing(a, b) - 90) * Math.PI) / 180;
    expect(segmentLength(a, p)).toBeCloseTo(segmentLength(a, b) * Math.cos(d), 4);
  });
  it('ohne Shift/Sperre unverändert', () => {
    expect(constrain(a, b, { shift: false, lockedAngle: null })).toBe(b);
  });
});

describe('Rückgängig/Wiederholen', () => {
  it('Stapel mit Verwerfen der Zukunft', () => {
    const h = new History('0');
    h.push('1');
    h.push('2');
    expect(h.undo()).toBe('1');
    expect(h.undo()).toBe('0');
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBe('1');
    h.push('3');
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe('1');
  });
});

describe('Häufig verwendet', () => {
  it('zählt je Nutzer und sortiert nach Häufigkeit', async () => {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as Storage;
    const { recordUse, topUsed } = await import('../src/editor/usage');
    ['250', '605-10', '605-10', '123', '605-10', '250'].forEach((id) => recordUse('anna', id));
    recordUse('ben', '101');
    expect(topUsed('anna')).toEqual(['605-10', '250', '123']);
    expect(topUsed('anna', 1)).toEqual(['605-10']);
    expect(topUsed('ben')).toEqual(['101']);
  });
});
