import { describe, expect, it } from 'vitest';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import Polygon from 'ol/geom/Polygon';
import { fromLonLat } from 'ol/proj';
import { aci, dxfLayerName, planDxf } from '../src/export/dxf';
import { toUtm32 } from '../src/map/proj';

const at = (dx: number, dy: number) => {
  const [x, y] = fromLonLat([9.8, 52.3]);
  return [x! + dx, y! + dy];
};
const layers = [
  { id: 'default', name: 'Standard', visible: true, locked: false },
  { id: 'p1', name: 'Bauphase 1 (Süd)', visible: false, locked: false },
];

/** DXF als Liste [Gruppencode, Wert] */
const pairs = (dxf: string) => {
  const l = dxf.trimEnd().split('\r\n');
  return Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i]!, l[2 * i + 1]!] as const);
};

describe('DXF-Export', () => {
  const dxf = planDxf(
    [
      new Feature({ geometry: new Point(at(0, 0)), kind: 'sign', signId: '250', sizeM: 2 }),
      new Feature({
        geometry: new LineString([at(0, 0), at(30, 0)]),
        kind: 'line',
        style: 'barrier',
        widthM: 0.8,
        layer: 'p1',
      }),
      new Feature({
        geometry: new Polygon([[at(0, 0), at(10, 0), at(10, 10), at(0, 0)]]),
        kind: 'area',
        style: 'area',
        color: '#0000ff',
      }),
      new Feature({ geometry: new Point(at(5, 5)), kind: 'text', text: 'Straße\nfrei' }),
    ],
    layers,
  );
  const p = pairs(dxf);
  const entities = p.filter(([c]) => c === '0').map(([, v]) => v);

  it('R12-Aufbau mit Layern und Elementen', () => {
    expect(dxf.split('\r\n').length % 2).toBe(1); // Paare + abschließender Zeilenumbruch
    expect(p[3]).toEqual(['1', 'AC1009']);
    expect(entities.at(-1)).toBe('EOF');
    expect(entities.filter((e) => e === 'POLYLINE')).toHaveLength(2);
    expect(entities.filter((e) => e === 'VERTEX')).toHaveLength(2 + 3); // Polygon ohne Schlusspunkt
    expect(entities.filter((e) => e === 'TEXT')).toHaveLength(3); // 250 + zwei Zeilen
    expect(entities).toContain('CIRCLE');
  });

  it('Koordinaten in UTM 32, Umlaute escaped, ausgeblendete Ebene ausgeschaltet', () => {
    const [e, n] = toUtm32(at(0, 0) as [number, number]);
    const circle = p.findIndex(([c, v]) => c === '0' && v === 'CIRCLE');
    expect(Math.round(+p.find(([c], i) => i > circle && c === '10')![1])).toBe(e);
    expect(Math.round(+p.find(([c], i) => i > circle && c === '20')![1])).toBe(n);
    expect(dxf).toContain('Stra\\U+00DFe');
    expect([...dxf].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    expect(dxf).toContain('2_BAUPHASE_1_SUED_\r\n70\r\n0\r\n62\r\n-7');
    // Absperrung rot (ACI 1) mit 0,8 m Breite auf Layer der Bauphase
    expect(dxf).toContain('POLYLINE\r\n8\r\n2_BAUPHASE_1_SUED_\r\n62\r\n1\r\n66\r\n1');
    expect(dxf).toContain('40\r\n0.8\r\n41\r\n0.8');
  });

  it('Farben und Layernamen', () => {
    expect(aci('#d32f2f')).toBe(1);
    expect(aci('#1c1c1c')).toBe(7);
    expect(aci('#f2c200')).toBe(2);
    expect(aci('kaputt')).toBe(7);
    expect(dxfLayerName('Ä'.repeat(40), 0)).toHaveLength(31);
  });
});
