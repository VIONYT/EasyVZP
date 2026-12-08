import { beforeAll, describe, expect, it } from 'vitest';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import { fromLonLat } from 'ol/proj';
import { pointAt, segmentLength } from '@easyvzp/shared';
import { areaFrame, legendEntries, signOverview, type ExportArea } from '../src/export/model';
import i18n from '../src/i18n';

beforeAll(() => i18n.changeLanguage('de')); // Node meldet meist „en-US“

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

describe('Schilderübersicht als CSV', () => {
  it('Semikolon, Dezimalkomma, BOM, Formeln entschärft, Anführungszeichen maskiert', async () => {
    const { overviewCsv } = await import('../src/export/model');
    const csv = overviewCsv(
      [
        {
          signId: '250',
          label: '250 – Verbot',
          quantity: '2 Stk.',
          count: 2,
          amount: 2,
          unit: 'Stk.',
        },
        { label: 'Absperrung', quantity: '12,5 m', count: 0, amount: 12.5, unit: 'm' },
        {
          signId: 'tafel-gelb',
          label: '=HYPERLINK("x")',
          quantity: '1 Stk.',
          count: 1,
          amount: 1,
          unit: 'Stk.',
        },
      ],
      'Projekt; Plan',
    );
    expect(csv.startsWith('\uFEFF"Projekt; Plan"\r\n')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[1]).toBe('Zeichen;Bezeichnung;Menge;Einheit');
    expect(lines[2]).toBe('250;250 – Verbot;2;Stk.');
    expect(lines[3]).toBe(';Absperrung;12,5;m');
    expect(lines[4]).toBe('tafel-gelb;"\'=HYPERLINK(""x"")";1;Stk.');
  });
  it('csv: Zeilenumbrüche in Zellen werden eingeschlossen, Kommas nicht (deutsch)', async () => {
    const { csv } = await import('../src/export/model');
    expect(csv([['a\nb', 'x, y', '-1']])).toBe('\uFEFF"a\nb";x, y;\'-1\r\n');
  });
  it('englisch: Komma, Dezimalpunkt, englische Kopfzeile', async () => {
    const { overviewCsv } = await import('../src/export/model');
    await i18n.changeLanguage('en');
    try {
      const csv = overviewCsv(
        [{ label: 'Barrier, red', quantity: '', count: 0, amount: 1234.5, unit: 'm' }],
        'P',
      );
      expect(csv.slice(1).trim().split('\r\n')).toEqual([
        'P',
        'Sign,Name,Quantity,Unit',
        ',"Barrier, red",1234.5,m',
      ]);
    } finally {
      await i18n.changeLanguage('de');
    }
  });
});

describe('Zusatzzeichen mit eigenem Text', () => {
  it('erscheint in Legende und Übersicht mit seinem Text', async () => {
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ signs: [] }),
    })) as unknown as typeof fetch;
    const { loadCatalog, parseSub } = await import('../src/catalog');
    await loadCatalog(); // registriert die eigenen Tafeln
    expect(parseSub('tafel-weiss|Anlieger frei | bis 18 Uhr')).toEqual({
      id: 'tafel-weiss',
      text: 'Anlieger frei | bis 18 Uhr',
    });
    expect(parseSub('1020-30')).toEqual({ id: '1020-30' });
    const o = fromLonLat([9.8, 52.3]);
    const f = new Feature({
      geometry: new Point(o),
      kind: 'sign',
      signId: '250',
      sizeM: 6,
      subSigns: ['tafel-weiss|Bus frei'],
    });
    const rows = signOverview([f, f.clone()]);
    expect(rows.find((r) => r.signId === 'tafel-weiss')).toMatchObject({
      label: 'Tafel weiß, eigener Text: Bus frei',
      amount: 2,
    });
    expect(legendEntries([f]).find((e) => e.signId === 'tafel-weiss')).toMatchObject({
      label: 'Bus frei',
      text: 'Bus frei',
    });
  });
});
