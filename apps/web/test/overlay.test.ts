import { describe, expect, it } from 'vitest';
import { calibrate, initialOverlay, pixelToWorld, worldToPixel } from '../src/map/overlay';

describe('Lageplan kalibrieren', () => {
  const o = initialOverlay(2000, 1000, [1_000_000, 6_800_000], 400);
  it('Pixel ↔ Karte sind zueinander invers (auch gedreht)', () => {
    const r = { ...o, rotation: 0.7, scale: 0.13 };
    const w = pixelToWorld(r, [123, 456]);
    const [px, py] = worldToPixel(r, w);
    expect(px).toBeCloseTo(123, 6);
    expect(py).toBeCloseTo(456, 6);
  });
  it('zwei Passpunkte bestimmen Maßstab, Drehung und Lage', () => {
    // Soll: Bild 90° gegen den Uhrzeigersinn gedreht, 0,05 m/px, Pixel (0,0) liegt bei (10, 20)
    const truth = { ...o, rotation: Math.PI / 2, scale: 0.05, center: [0, 0] as [number, number] };
    const shift = pixelToWorld(truth, [0, 0]);
    const target = { ...truth, center: [10 - shift[0], 20 - shift[1]] as [number, number] };
    const pairs = [
      { px: [100, 100], world: pixelToWorld(target, [100, 100]) },
      { px: [1900, 800], world: pixelToWorld(target, [1900, 800]) },
    ];
    const c = calibrate(o, pairs);
    expect(c.scale).toBeCloseTo(0.05, 9);
    expect(c.rotation).toBeCloseTo(Math.PI / 2, 9);
    const p = pixelToWorld(c, [0, 0]);
    expect(p[0]).toBeCloseTo(10, 6);
    expect(p[1]).toBeCloseTo(20, 6);
    expect(() => calibrate(o, [pairs[0]!, pairs[0]!])).toThrow(/zu dicht/);
  });
});
