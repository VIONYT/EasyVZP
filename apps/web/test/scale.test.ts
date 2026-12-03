import { describe, expect, it } from 'vitest';
import proj4 from 'proj4';
import { exportPage } from '@easyvzp/shared';

proj4.defs(
  'EPSG:25832',
  '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
);

// Unabhängige Prüfung des Maßstabs: Die Breite des Exportrahmens (berechnet in Web-Mercator)
// wird in UTM 32 – einem metrischen System – nachgemessen und muss den Bodenmetern entsprechen.
describe('Maßstab des Exportrahmens', () => {
  for (const [ort, lon, lat] of [
    ['Laatzen', 9.847, 52.274],
    ['München', 11.576, 48.137],
    ['Flensburg', 9.437, 54.793],
  ] as const) {
    it(`stimmt in ${ort} auf 0,02 % (Breite und Höhe)`, () => {
      const p = exportPage({ paper: 'A3', landscape: true, scale: 500, dpi: 300, centerLat: lat });
      const [cx, cy] = proj4('EPSG:4326', 'EPSG:3857', [lon, lat]) as [number, number];
      const utm = (x: number, y: number) =>
        proj4('EPSG:3857', 'EPSG:25832', [x, y]) as [number, number];
      // UTM-Strecken durch den UTM-Maßstabsfaktor k(E) teilen → echte Meter auf dem Ellipsoid
      const groundDist = (a: [number, number], b: [number, number]) => {
        const e = (a[0] + b[0]) / 2 - 500000;
        const k = 0.9996 * (1 + (e * e) / (2 * 6381000 ** 2));
        return Math.hypot(b[0] - a[0], b[1] - a[1]) / k;
      };
      const [w, h] = p.frame3857;
      const width = groundDist(utm(cx - w / 2, cy), utm(cx + w / 2, cy));
      const height = groundDist(utm(cx, cy - h / 2), utm(cx, cy + h / 2));
      expect(Math.abs(width / p.frameGroundM[0] - 1)).toBeLessThan(0.0002);
      expect(Math.abs(height / p.frameGroundM[1] - 1)).toBeLessThan(0.0002);
    });
  }
});
