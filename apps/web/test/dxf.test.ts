import { describe, expect, it } from 'vitest';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import Polygon from 'ol/geom/Polygon';
import { fromLonLat } from 'ol/proj';
import {
  aci,
  dxfLayerName,
  hatchLines,
  planDxf,
  signShape,
  trapezoids,
  worldFile,
} from '../src/export/dxf';
import { initialOverlay, pixelToWorld } from '../src/map/overlay';
import { areaLook } from '../src/map/style';
import { utm32 } from '../src/map/proj';
import { toUtm32 } from '../src/map/proj';

const at = (dx: number, dy: number, lonLat = [9.8, 52.3]) => {
  const [x, y] = fromLonLat(lonLat);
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
/** Gruppen eines Elements ab dem n-ten Vorkommen von „0 / type“ */
const entity = (dxf: string, type: string, n = 0) => {
  const p = pairs(dxf);
  const starts = p.flatMap(([c, v], i) => (c === '0' && v === type ? [i] : []));
  const s = starts[n]!;
  const end = p.findIndex(([c], i) => i > s && c === '0');
  return Object.fromEntries(p.slice(s + 1, end));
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
        geometry: new LineString([at(0, 5), at(30, 5)]),
        kind: 'line',
        style: 'roadMarking',
        dashed: true,
        color: '#f2c200',
      }),
      new Feature({
        geometry: new Polygon([[at(0, 0), at(10, 0), at(10, 10), at(0, 10), at(0, 0)]]),
        kind: 'area',
        style: 'workArea',
        color: '#d32f2f',
      }),
      new Feature({ geometry: new Point(at(5, 5)), kind: 'text', text: 'Straße\nfrei' }),
    ],
    layers,
  );
  const p = pairs(dxf);
  const types = p.filter(([c]) => c === '0').map(([, v]) => v);

  it('R12-Aufbau: Tabellen, Blöcke, Elemente', () => {
    expect(p[3]).toEqual(['1', 'AC1009']);
    expect(types.at(-1)).toBe('EOF');
    expect(types.filter((t) => t === 'SECTION')).toHaveLength(4); // HEADER, TABLES, BLOCKS, ENTITIES
    expect(types.filter((t) => t === 'POLYLINE')).toHaveLength(4); // Absperrung (weiß + rot), Linie, Fläche
    expect(types.filter((t) => t === 'TEXT')).toHaveLength(3); // 250 im Block + zwei Zeilen
    expect(types.indexOf('BLOCK')).toBeLessThan(types.indexOf('INSERT'));
  });

  it('Schild als Block-Einfügung in UTM 32 mit Größe', () => {
    const [e, n] = toUtm32(at(0, 0) as [number, number]);
    const ins = entity(dxf, 'INSERT');
    expect(ins['2']).toBe('VZ_250');
    expect(Math.round(+ins['10']!)).toBe(e);
    expect(Math.round(+ins['20']!)).toBe(n);
    expect(ins['41']).toBe('2');
    expect(entity(dxf, 'BLOCK')).toMatchObject({ '2': 'VZ_250' });
    expect(entity(dxf, 'CIRCLE')).toMatchObject({ '40': '0.5', '62': '0' }); // Z 250 rund, VonBlock
  });

  it('Strichlinie als Linientyp, Schraffur als Linien, Umlaute, Layer', () => {
    expect(dxf).toContain('LTYPE\r\n2\r\nEVZP_3_6\r\n70\r\n0');
    expect(entity(dxf, 'POLYLINE', 2)['6']).toBe('EVZP_3_6');
    const hatch = types.filter((t) => t === 'LINE').length;
    // 10 × 10 Mercator-Einheiten = ca. 6,1 × 6,1 m: Diagonale 8,6 m, Abstand 1 m → 8–9 Linien
    expect(hatch).toBeGreaterThanOrEqual(8);
    expect(hatch).toBeLessThanOrEqual(9);
    expect(dxf).toContain('Stra\\U+00DFe');
    expect([...dxf].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    expect(dxf).toContain('2_BAUPHASE_1_SUED_\r\n70\r\n0\r\n62\r\n-7');
    // Absperrung rot-weiß: weiße Linie, darüber rot gestrichelt 1,5/1,5 m
    expect(entity(dxf, 'POLYLINE', 0)).toMatchObject({ '8': '2_BAUPHASE_1_SUED_', '62': '255' });
    expect(entity(dxf, 'POLYLINE', 1)).toMatchObject({
      '62': '1',
      '6': 'EVZP_1_5_1_5',
      '40': '0.8',
    });
  });

  it('Drehung mit Meridiankonvergenz: in Berlin weicht Gitternord ca. 3,5° ab', () => {
    const berlin = planDxf(
      [
        new Feature({
          geometry: new Point(at(0, 0, [13.4, 52.52])),
          kind: 'sign',
          signId: '205',
          sizeM: 2,
          rotation: 0,
        }),
      ],
      layers,
    );
    expect(+entity(berlin, 'INSERT')['50']!).toBeCloseTo(3.5, 0);
    expect(+entity(dxf, 'INSERT')['50']!).toBeCloseTo(0.6, 0); // Hannover, nahe am Mittelmeridian 9°
  });

  it('Schraffur, Formen, Farben, Namen', () => {
    // Quadrat 0..10: Linien liegen in der Fläche und laufen unter 45°
    const lines = hatchLines(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      2,
    );
    expect(lines.length).toBeGreaterThan(5);
    for (const [[x1, y1], [x2, y2]] of lines as number[][][]) {
      for (const v of [x1, y1, x2, y2]) expect(v!).toBeGreaterThanOrEqual(-1e-9);
      for (const v of [x1, y1, x2, y2]) expect(v!).toBeLessThanOrEqual(10 + 1e-9);
      expect(Math.abs(x2! - x1! - (y2! - y1!))).toBeLessThan(1e-9);
    }
    expect(signShape('unbekannt').shape).toBe('circle');
    expect(aci('#d32f2f')).toBe(1);
    expect(aci('#1c1c1c')).toBe(7);
    expect(aci('#f2c200')).toBe(2);
    expect(aci('kaputt')).toBe(7);
    expect(dxfLayerName('Ä'.repeat(40), 0)).toHaveLength(31);
  });
});

describe('Schildformen aus dem Katalog', () => {
  it('Füllregeln: gerade-ungerade lässt Löcher frei, nonzero füllt gleichsinnige Ringe', () => {
    const sq = (a: number, b: number) => [
      [a, a],
      [b, a],
      [b, b],
      [a, b],
    ];
    const area = (t: number[][][]) =>
      t.reduce(
        (s, [a, b, c, d]) => s + ((b![0]! - a![0]! + d![0]! - c![0]!) / 2) * (c![1]! - a![1]!),
        0,
      );
    expect(area(trapezoids([sq(0, 10), sq(4, 6)]))).toBeCloseTo(96); // Loch 2 × 2
    expect(area(trapezoids([sq(0, 10), sq(4, 6)], true))).toBeCloseTo(100); // gleiche Richtung
    expect(area(trapezoids([sq(0, 10), [...sq(4, 6)].reverse()], true))).toBeCloseTo(96);
  });

  it('Schildgrafik im Block: farbige Flächen und Linien statt Umriss', () => {
    const dxf = planDxf(
      [new Feature({ geometry: new Point(at(0, 0)), kind: 'sign', signId: '250', sizeM: 2 })],
      layers,
      new Map([
        [
          '250',
          [
            {
              kind: 'fill' as const,
              color: '#ffffff',
              rings: [
                [
                  [-0.5, -0.5],
                  [0.5, -0.5],
                  [0, 0.5],
                ],
              ],
            },
            {
              kind: 'stroke' as const,
              color: '#d32f2f',
              width: 0.05,
              rings: [
                [
                  [-0.5, 0],
                  [0.5, 0],
                ],
              ],
            },
          ],
        ],
      ]),
    );
    const block = dxf.slice(dxf.indexOf('BLOCK'), dxf.indexOf('ENDBLK'));
    expect(block).toContain('SOLID\r\n8\r\n0\r\n62\r\n255');
    expect(block).toContain('POLYLINE\r\n8\r\n0\r\n62\r\n1');
    expect(block).not.toContain('CIRCLE');
  });

  it('Farbfüllung als SOLID-Trapeze, die die Fläche genau abdecken', () => {
    // L-Form: 10 × 10 ohne das Viertel oben rechts = 75
    const ring = [
      [0, 0],
      [10, 0],
      [10, 5],
      [5, 5],
      [5, 10],
      [0, 10],
    ];
    const area = trapezoids([ring]).reduce(
      (sum, [a, b, c, d]) => sum + ((b![0]! - a![0]! + d![0]! - c![0]!) / 2) * (c![1]! - a![1]!),
      0,
    );
    expect(area).toBeCloseTo(75);
    const dxf = planDxf(
      [
        new Feature({
          geometry: new Polygon([[at(0, 0), at(10, 0), at(5, 10), at(0, 0)]]),
          kind: 'area',
          style: 'area',
          fill: 'solid',
          color: '#1565c0',
        }),
      ],
      layers,
    );
    expect(entity(dxf, 'SOLID')).toMatchObject({ '62': '5' });
    expect(Object.keys(entity(dxf, 'SOLID'))).toEqual(expect.arrayContaining(['13', '23']));
  });

  it('Gefahr Dreieck, Z 205 umgekehrt, Z 206 Achteck, Z 306 Raute, Vorschrift rund, sonst Rechteck', async () => {
    const { readFileSync } = await import('node:fs');
    const json = readFileSync(new URL('../../../catalog/catalog.json', import.meta.url), 'utf8');
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => JSON.parse(json),
    })) as unknown as typeof fetch;
    const { loadCatalog } = await import('../src/catalog');
    await loadCatalog();
    expect(signShape('101').shape).toBe('triangle');
    expect(signShape('205').shape).toBe('triangleDown');
    expect(signShape('206').shape).toBe('octagon');
    expect(signShape('306').shape).toBe('diamond');
    expect(signShape('250').shape).toBe('circle');
    const oneWay = signShape('220-20');
    expect(oneWay.shape).toBe('rect');
    expect(oneWay.w).toBe(1);
    expect(oneWay.h).toBeCloseTo(1 / 2.7, 1);
  });

  it('Zusatzzeichen als eigene Blöcke unter dem Schild, so breit wie das Schild', () => {
    const dxf = planDxf(
      [
        new Feature({
          geometry: new Point(at(0, 0)),
          kind: 'sign',
          signId: '250',
          sizeM: 2,
          subSigns: ['1020-30', 'gibtsnicht'],
        }),
      ],
      layers,
    );
    const [main, sub] = [entity(dxf, 'INSERT', 0), entity(dxf, 'INSERT', 1)];
    // unbekanntes Zeichen fehlt wie auf der Karte
    expect(dxf.split('\r\nINSERT\r\n')).toHaveLength(3);
    expect(sub['2']).toBe('VZ_1020-30');
    expect(sub['41']).toBe('2'); // Breite des Hauptschilds
    const { h } = signShape('1020-30');
    // unter dem Schild: halbe Schildhöhe + halbe Zusatzzeichenhöhe, gedreht um die Konvergenz
    const dist = Math.hypot(+sub['10']! - +main['10']!, +sub['20']! - +main['20']!);
    expect(dist).toBeCloseTo(1 + h, 2);
    expect(+sub['20']!).toBeLessThan(+main['20']!);
    expect(dxf).toContain('BLOCK\r\n8\r\n0\r\n2\r\nVZ_1020-30');
  });
});

describe('Flächen ohne Farbe/Füllung', () => {
  it('Arbeitsbereich wird wie auf der Karte rot schraffiert (gemeinsame Regel für Karte, PDF, DXF)', () => {
    expect(areaLook({ style: 'workArea' })).toEqual({ color: '#d32f2f', fill: 'hatch' });
    expect(areaLook({ style: 'area' })).toEqual({ color: '#1c1c1c', fill: 'none' });
    expect(areaLook({ style: 'workArea', color: '#1565c0', fill: 'solid' })).toEqual({
      color: '#1565c0',
      fill: 'solid',
    });
    const dxf = planDxf(
      [
        new Feature({
          geometry: new Polygon([[at(0, 0), at(10, 0), at(10, 10), at(0, 10), at(0, 0)]]),
          kind: 'area',
          style: 'workArea',
        }),
      ],
      layers,
    );
    expect(entity(dxf, 'POLYLINE')['62']).toBe('1');
    expect(entity(dxf, 'LINE')['62']).toBe('1');
  });
});

describe('Weltdatei des Lageplans', () => {
  it('bildet Pixel auf UTM 32 ab, auch gedreht; Abweichung unter einem drittel Pixel', () => {
    // 4000 × 3000 px, 400 Mercator-Einheiten breit (ca. 245 m in Hannover), um 30° gedreht
    const o = { ...initialOverlay(4000, 3000, at(0, 0), 400), rotation: Math.PI / 6 };
    const [a, d, b, e, c, f] = worldFile(o).trim().split('\r\n').map(Number);
    const affine = (col: number, row: number) => [
      a! * col + b! * row + c!,
      d! * col + e! * row + f!,
    ];
    for (const [col, row] of [
      [0, 0],
      [3999, 2999],
      [2000, 1500],
    ]) {
      const exact = utm32(pixelToWorld(o, [col! + 0.5, row! + 0.5]));
      const [x, y] = affine(col!, row!);
      expect(Math.hypot(x! - exact[0]!, y! - exact[1]!)).toBeLessThan(0.02); // Pixel ≈ 6 cm
    }
    // Pixelgröße ca. 245 m / 4000 px, gedreht: erste Zeile hat eine y-Komponente
    expect(Math.hypot(a!, d!)).toBeCloseTo(0.061, 2);
    expect(d!).toBeGreaterThan(0);
    expect(e!).toBeLessThan(0); // Zeilen laufen nach unten
  });
});
