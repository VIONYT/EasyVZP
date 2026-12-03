import { describe, expect, it } from 'vitest';
import {
  chunks,
  defaultDpi,
  exportPage,
  mercatorScaleX,
  mercatorScaleY,
  niceLength,
} from '../src/paper.js';

describe('exportPage', () => {
  it('rechnet A4 quer 1:500 am Äquator (keine Mercator-Verzerrung)', () => {
    const p = exportPage({ paper: 'A4', landscape: true, scale: 500, dpi: 300, centerLat: 0 });
    expect(p.pageMm).toEqual([297, 210]);
    expect(p.frameMm).toEqual({ x: 10, y: 10, w: 277, h: 190 });
    expect(p.frameGroundM[0]).toBeCloseTo(138.5);
    expect(p.frame3857[0]).toBeCloseTo(138.5);
    expect(p.px).toEqual([3272, 2244]);
  });

  it('berücksichtigt die Mercator-Streckung getrennt nach Richtung (Laatzen, 52,27° N)', () => {
    const p = exportPage({ paper: 'A4', landscape: true, scale: 500, dpi: 300, centerLat: 52.27 });
    expect(p.frame3857[0] / p.frameGroundM[0]).toBeCloseTo(1.6307, 3);
    expect(p.frame3857[1] / p.frameGroundM[1]).toBeCloseTo(1.6348, 3);
    expect(p.renderPx[0]).toBe(p.px[0]);
    expect(p.renderPx[1]).toBe(
      Math.round((p.px[1] * mercatorScaleY(52.27)) / mercatorScaleX(52.27)),
    );
  });

  it('lehnt unsinnige Maßstäbe ab', () => {
    expect(() =>
      exportPage({ paper: 'A4', landscape: true, scale: 0, dpi: 300, centerLat: 52 }),
    ).toThrow();
  });
});

describe('mercatorScaleX/Y', () => {
  it('ist am Äquator 1 (x) bzw. 1/(1−e²) (y)', () => {
    expect(mercatorScaleX(0)).toBeCloseTo(1, 9);
    expect(mercatorScaleY(0)).toBeCloseTo(1 / (1 - 0.00669437999014), 9);
  });
});

describe('chunks', () => {
  it('deckt A0 bei 150 dpi lückenlos ab', () => {
    const p = exportPage({ paper: 'A0', landscape: false, scale: 500, dpi: 150, centerLat: 52 });
    const c = chunks(p.renderPx[0], p.renderPx[1]);
    expect(c.reduce((s, k) => s + k.w * k.h, 0)).toBe(p.renderPx[0] * p.renderPx[1]);
    expect(Math.max(...c.map((k) => Math.max(k.w, k.h)))).toBeLessThanOrEqual(2048);
  });
});

describe('defaultDpi / niceLength', () => {
  it('liefert die beschlossenen Werte', () => {
    expect([defaultDpi('A4'), defaultDpi('A2'), defaultDpi('A0')]).toEqual([300, 200, 150]);
  });
  it('wählt 1/2/5-Schritte', () => {
    expect([niceLength(37), niceLength(9.9), niceLength(120)]).toEqual([20, 5, 100]);
  });
});
