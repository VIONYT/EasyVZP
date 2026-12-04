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
