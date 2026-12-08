import { describe, expect, it } from 'vitest';
import { fromLonLat } from 'ol/proj';
import { bearing, pointAt, segmentLength } from '@easyvzp/shared';
import { constrain } from '../src/editor/tools';
import { History } from '../src/editor/history';

const a = fromLonLat([9.73, 52.37]);
const b = fromLonLat([9.7303, 52.3702]); // ca. 30° von Nord

describe('Zeichen-Controller', () => {
  it('Shift rastet auf 15°, Länge bleibt', () => {
    const p = constrain(a, b, { shift: true, grid: false, lockedAngle: null });
    const deg = bearing(a, p);
    expect(Math.abs(deg - Math.round(deg / 15) * 15)).toBeLessThan(1e-5);
    expect(segmentLength(a, p)).toBeCloseTo(segmentLength(a, b), 3); // mm genau
  });
  it('Winkelsperre projiziert auf die Richtung', () => {
    const p = constrain(a, b, { shift: false, grid: false, lockedAngle: 90 });
    expect(bearing(a, p)).toBeCloseTo(90, 6);
    const d = ((bearing(a, b) - 90) * Math.PI) / 180;
    expect(segmentLength(a, p)).toBeCloseTo(segmentLength(a, b) * Math.cos(d), 4);
  });
  it('15°-Raster per Schalter wie Shift', () => {
    const p = constrain(a, b, { shift: false, grid: true, lockedAngle: null });
    const deg = bearing(a, p);
    expect(Math.abs(deg - Math.round(deg / 15) * 15)).toBeLessThan(1e-5);
  });
  it('ohne Shift/Sperre unverändert', () => {
    expect(constrain(a, b, { shift: false, grid: false, lockedAngle: null })).toBe(b);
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

describe('Vorlagen', () => {
  it('Meter-Versätze: an anderer Breite eingesetzt bleiben Längen in echten Metern gleich', async () => {
    const { default: Feature } = await import('ol/Feature');
    const { default: LineString } = await import('ol/geom/LineString');
    const { default: Point } = await import('ol/geom/Point');
    const { toTemplateData, placeTemplate } = await import('../src/editor/templates');
    const a = fromLonLat([9.73, 52.37]);
    const line = new Feature({
      geometry: new LineString([a, pointAt(a, 90, 40)]),
      kind: 'line',
      style: 'barrier',
      locked: true,
    });
    const sign = new Feature({
      geometry: new Point(pointAt(a, 0, 10)),
      kind: 'sign',
      signId: '250',
      sizeM: 6,
    });
    const data = toTemplateData([line, sign]);
    expect(data.features).toHaveLength(2);
    const at = fromLonLat([11.5, 48.1]); // München statt Hannover
    const [l2, s2] = placeTemplate(data, at);
    const c = (l2!.getGeometry() as InstanceType<typeof LineString>).getCoordinates();
    expect(segmentLength(c[0]!, c[1]!)).toBeCloseTo(40, 2);
    expect(bearing(c[0]!, c[1]!)).toBeCloseTo(90, 3);
    expect(s2!.get('signId')).toBe('250');
    expect(l2!.get('locked')).toBeUndefined(); // Sperre wird nicht übernommen
  });
});

describe('Formstabile Rechtecke und Kreise', () => {
  it('Rechteck: neue Maße um dieselbe Mitte, Ausrichtung bleibt', async () => {
    const { rectSize, resizeRect } = await import('../src/editor/shapes');
    const o = fromLonLat([9.8, 52.3]);
    const c1 = pointAt(o, 30, 20);
    const c2 = pointAt(c1, 120, 10);
    const c3 = pointAt(o, 120, 10);
    const ring = [o, c1, c2, c3, o];
    expect(rectSize(ring).widthM).toBeCloseTo(20, 3);
    const r = resizeRect(ring, 8, 4);
    expect(rectSize(r).widthM).toBeCloseTo(8, 3);
    expect(rectSize(r).lengthM).toBeCloseTo(4, 3);
    expect(bearing(r[0]!, r[1]!)).toBeCloseTo(30, 3);
    const center = (pts: number[][]) =>
      pts.slice(0, 4).reduce((s, p) => [s[0]! + p[0]! / 4, s[1]! + p[1]! / 4], [0, 0]);
    expect(segmentLength(center(ring), center(r))).toBeLessThan(0.01);
  });
  it('Kreis: Radius in echten Metern', async () => {
    const { circleRadius, resizeCircle } = await import('../src/editor/shapes');
    const o = fromLonLat([9.8, 52.3]);
    const ring = resizeCircle([o, o, o], 12);
    expect(circleRadius(ring)).toBeCloseTo(12, 1); // 64-Eck: Fläche minimal kleiner als Kreis
    expect(segmentLength(o, ring[0]!)).toBeCloseTo(12, 3);
  });
});

describe('Ebenen', () => {
  it('Zuordnung, Auswählbarkeit und Zeichenreihenfolge', async () => {
    const { default: Feature } = await import('ol/Feature');
    const { DEFAULT_LAYER, editableIn, layerOf, layersOf, renderOrder } =
      await import('../src/editor/planLayers');
    expect(layersOf({})).toEqual([DEFAULT_LAYER]);
    const layers = [
      { id: 'a', name: 'Bestand', visible: true, locked: true },
      { id: 'b', name: 'Bauphase 1', visible: true, locked: false },
      { id: 'c', name: 'Bauphase 2', visible: false, locked: false },
    ];
    const fa = new Feature({ layer: 'a' });
    const fb = new Feature({ layer: 'b' });
    const fc = new Feature({ layer: 'c' });
    const none = new Feature({});
    const gone = new Feature({ layer: 'geloescht' });
    expect(layerOf(layers, none).id).toBe('a');
    expect(layerOf(layers, gone).id).toBe('a');
    expect([fa, fb, fc].map((f) => editableIn(layers, f))).toEqual([false, true, false]);
    expect([fc, fb, fa].sort(renderOrder(layers)).map((f) => f.get('layer'))).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('Gruppe drehen', () => {
  it('dreht Lage und Schilder im Uhrzeigersinn um die gemeinsame Mitte', async () => {
    const { default: Feature } = await import('ol/Feature');
    const { default: Point } = await import('ol/geom/Point');
    const { rotateGroup } = await import('../src/editor/shapes');
    const a = new Feature({ geometry: new Point([0, 10]), kind: 'sign', rotation: 350 });
    const b = new Feature({ geometry: new Point([0, -10]), kind: 'text' });
    rotateGroup([a, b], 90);
    const pa = (a.getGeometry() as InstanceType<typeof Point>).getCoordinates();
    expect(pa[0]).toBeCloseTo(10, 9); // Norden → Osten
    expect(pa[1]).toBeCloseTo(0, 9);
    expect(a.get('rotation')).toBe(80);
    expect(b.get('rotation')).toBeUndefined();
  });
});

describe('Sprache: Standard-Ebene und Stückzahlen', () => {
  it('unveränderter Standardname erscheint in der aktuellen Sprache, umbenannte Ebenen bleiben', async () => {
    const { default: i18n } = await import('../src/i18n');
    const { layersOf } = await import('../src/editor/planLayers');
    const stored = {
      layers: [
        { id: 'default', name: 'Standard', visible: true, locked: false }, // deutsch gespeichert
        { id: 'p1', name: 'Bauphase 1', visible: true, locked: false },
      ],
    };
    await i18n.changeLanguage('en');
    try {
      expect(layersOf(stored).map((l) => l.name)).toEqual(['Default', 'Bauphase 1']);
      expect(layersOf({}).map((l) => l.name)).toEqual(['Default']);
      const renamed = {
        layers: [{ id: 'default', name: 'Bestand', visible: true, locked: false }],
      };
      expect(layersOf(renamed)[0]!.name).toBe('Bestand');
      expect(i18n.t('pdf.piecesCount', { count: 1 })).toBe('1 pc.');
      expect(i18n.t('pdf.piecesCount', { count: 3 })).toBe('3 pcs.');
    } finally {
      await i18n.changeLanguage('de');
    }
    expect(layersOf(stored)[0]!.name).toBe('Standard');
  });
});

describe('Ausrichten, Verteilen, Suche im Plan', () => {
  const pts = async (coords: number[][]) => {
    const { default: Feature } = await import('ol/Feature');
    const { default: Point } = await import('ol/geom/Point');
    return coords.map((c) => new Feature({ geometry: new Point(c), kind: 'sign', signId: '250' }));
  };
  const xy = (f: { getGeometry: () => unknown }) =>
    (f.getGeometry() as { getCoordinates: () => number[] })
      .getCoordinates()
      .map((v) => Math.round(v * 1000) / 1000);

  it('links ausrichten und waagrecht verteilen, ohne Kartendrehung', async () => {
    const { arrange } = await import('../src/editor/shapes');
    const f = await pts([
      [10, 0],
      [0, 5],
      [40, 9],
    ]);
    arrange(f, 'left', 0);
    expect(f.map(xy)).toEqual([
      [0, 0],
      [0, 5],
      [0, 9],
    ]);
    const g = await pts([
      [0, 0],
      [7, 1],
      [30, 2],
    ]);
    arrange(g, 'distributeX', 0);
    expect(g.map(xy)).toEqual([
      [0, 0],
      [15, 1],
      [30, 2],
    ]); // y bleibt
  });

  it('bei 90° gedrehter Karte wirkt „oben“ entlang der gedrehten Achse', async () => {
    const { arrange } = await import('../src/editor/shapes');
    // Drehung +90°: Bildschirm-oben zeigt in der Welt nach −x
    const f = await pts([
      [0, 0],
      [5, 3],
    ]);
    arrange(f, 'top', Math.PI / 2);
    expect(f.map(xy)).toEqual([
      [0, 0],
      [0, 3],
    ]);
  });

  it('findet Schilder über Nummer, Namen und Zusatzzeichen', async () => {
    const { searchPlan } = await import('../src/editor/planSearch');
    const { default: Feature } = await import('ol/Feature');
    const { default: Point } = await import('ol/geom/Point');
    const a = new Feature({
      geometry: new Point([0, 0]),
      kind: 'sign',
      signId: '123',
      subSigns: ['1004-30'],
    });
    const b = new Feature({ geometry: new Point([1, 1]), kind: 'text', text: 'Zufahrt frei' });
    expect(searchPlan([a, b], '123').map((r) => r.feature)).toEqual([a]);
    expect(searchPlan([a, b], '1004')).toHaveLength(1);
    expect(searchPlan([a, b], 'zufahrt FREI').map((r) => r.feature)).toEqual([b]);
    expect(searchPlan([a, b], '  ')).toEqual([]);
  });
});
