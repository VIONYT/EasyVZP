import type Feature from 'ol/Feature';
import type LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import { fromLonLat } from 'ol/proj';
import { exportPage, groundArea, groundLength, placeAlongLine, type Paper } from '@easyvzp/shared';
import { parseSub, signById } from '../catalog';
import i18n, { locale } from '../i18n';

/** Exportbereich = eine PDF-Seite (Umsetzungsplan §5.2 `exportAreas`). */
export interface ExportArea {
  id: string;
  center: [number, number]; // WGS84
  paper: Paper;
  landscape: boolean;
  scale: number;
  /** Drehung in Grad wie die Kartendrehung (0 = Norden oben) */
  rotation: number;
  /** gedruckte Ebenen (IDs); fehlt = alle sichtbaren */
  layers?: string[];
}

export interface Revision {
  index: string;
  date: string;
  text: string;
  author: string;
}

/** Angaben für das Schriftfeld (Umsetzungsplan §5.2 `meta`). */
export interface PlanMeta {
  client?: string;
  address?: string;
  periodFrom?: string;
  periodTo?: string;
  description?: string;
  drawingDate?: string;
  version?: string;
  revisions?: Revision[];
}

export interface ExportSettings {
  legend: boolean;
  overview: boolean;
  logo: boolean;
  signature: boolean;
  /** Auflösung; leer = Voreinstellung je Papierformat */
  dpi?: number;
}
export const DEFAULT_SETTINGS: ExportSettings = {
  legend: true,
  overview: true,
  logo: true,
  signature: true,
};

/** Legende: abgewählte Einträge und eigene Bezeichnungen, je Schlüssel. */
export interface LegendOverrides {
  hidden?: string[];
  names?: Record<string, string>;
}

/** Mittelpunkt (EPSG:3857), Größe und Ecken eines Bereichs. */
export function areaFrame(a: ExportArea) {
  const center = fromLonLat(a.center) as [number, number];
  const page = exportPage({
    paper: a.paper,
    landscape: a.landscape,
    scale: a.scale,
    dpi: 96,
    centerLat: a.center[1],
  });
  const [w, h] = page.frame3857;
  const r = (a.rotation * Math.PI) / 180;
  // Bildschirm-x/-y (nach oben) der gedrehten Karte als Weltvektoren (OL: Drehung positiv = Uhrzeigersinn)
  const ex = [Math.cos(r), Math.sin(r)];
  const ey = [-Math.sin(r), Math.cos(r)];
  const corner = (sx: number, sy: number) => [
    center[0] + ex[0]! * sx * (w / 2) + ey[0]! * sy * (h / 2),
    center[1] + ex[1]! * sx * (w / 2) + ey[1]! * sy * (h / 2),
  ];
  return {
    center,
    w,
    h,
    rotationRad: r,
    ring: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)],
  };
}

export interface LegendEntry {
  key: string;
  label: string;
  signId?: string;
  /** Text einer eigenen Tafel */
  text?: string;
  line?: { style: string; color: string };
  area?: { fill: string; color: string };
  point?: { color: string };
}

const oneLine = (text = '') => text.split('\n').join(' ').trim() || i18n.t('pdf.board');

const lineLabel = (style: string) => i18n.t(`pdf.line.${style}`, { defaultValue: style });
const areaLabel = (style: string) => i18n.t(`pdf.area.${style}`, { defaultValue: style });

/** Verwendete Schilder (inkl. Zusatzzeichen und Schilderlinien), Linien- und Flächenarten. */
export function legendEntries(features: Feature[]): LegendEntry[] {
  const out = new Map<string, LegendEntry>();
  const sign = (id: string, text?: string) => {
    const s = signById(id);
    // eigene Tafeln: je Text ein Eintrag, Bezeichnung = Text
    if (s?.panel) {
      const key = `sign:${id}:${text ?? ''}`;
      if (!out.has(key)) out.set(key, { key, signId: id, text, label: oneLine(text) });
      return;
    }
    if (!out.has(`sign:${id}`))
      out.set(`sign:${id}`, { key: `sign:${id}`, signId: id, label: s ? `${s.id} ${s.name}` : id });
  };
  for (const f of features) {
    const p = f.getProperties();
    if (p.kind === 'sign') {
      sign(p.signId, p.text);
      (p.subSigns as string[] | undefined)?.forEach((e) => {
        const { id, text } = parseSub(e);
        sign(id, text);
      });
    } else if (p.kind === 'signLine') sign(p.signId);
    else if (p.kind === 'line' && p.style !== 'ruler') {
      const key = `line:${p.style}:${p.color ?? ''}`;
      if (!out.has(key))
        out.set(key, {
          key,
          label: lineLabel(p.style),
          line: { style: p.style, color: p.color ?? '#1c1c1c' },
        });
    } else if (p.kind === 'area') {
      const key = `area:${p.style}:${p.fill ?? 'none'}:${p.color ?? ''}`;
      if (!out.has(key))
        out.set(key, {
          key,
          label: areaLabel(p.style),
          area: { fill: p.fill ?? 'none', color: p.color ?? '#1c1c1c' },
        });
    } else if (p.kind === 'point') {
      const key = `point:${p.color ?? ''}`;
      if (!out.has(key))
        out.set(key, { key, label: i18n.t('pdf.point'), point: { color: p.color ?? '#d32f2f' } });
    }
  }
  return [...out.values()].sort(
    (a, b) => Number(!a.signId) - Number(!b.signId) || a.label.localeCompare(b.label, locale()),
  );
}

export interface OverviewRow {
  signId?: string;
  amount: number;
  unit: string;
  text?: string;
  label: string;
  quantity: string;
  count: number;
}

/** Schilderübersicht: Schilder mit Stückzahl, Linien mit Länge, Flächen mit m². */
export function signOverview(features: Feature[]): OverviewRow[] {
  const signs = new Map<string, number>();
  const add = (id: string, n = 1) => signs.set(id, (signs.get(id) ?? 0) + n);
  const lengths = new Map<string, number>();
  const areas = new Map<string, number>();
  for (const f of features) {
    const p = f.getProperties();
    if (p.kind === 'sign') {
      // eigene Tafeln je Text getrennt zählen (Schlüssel „id|Text“; Nummern enthalten kein „|“)
      add(signById(p.signId)?.panel ? `${p.signId}|${p.text ?? ''}` : p.signId);
      (p.subSigns as string[] | undefined)?.forEach((e) => add(e)); // „id|Text“ = Schlüssel eigener Tafeln
    } else if (p.kind === 'signLine') {
      add(
        p.signId,
        placeAlongLine((f.getGeometry() as LineString).getCoordinates(), p.gapM).length,
      );
    } else if (p.kind === 'line' && p.style !== 'ruler' && p.style !== 'arrow') {
      const l = lineLabel(p.style);
      lengths.set(
        l,
        (lengths.get(l) ?? 0) + groundLength((f.getGeometry() as LineString).getCoordinates()),
      );
    } else if (p.kind === 'area' && p.style === 'workArea') {
      const ring = (f.getGeometry() as Polygon).getCoordinates()[0]!;
      const l = areaLabel('workArea');
      areas.set(l, (areas.get(l) ?? 0) + groundArea(ring.slice(0, -1)));
    }
  }
  const num = (v: number) => v.toLocaleString(locale(), { maximumFractionDigits: 1 });
  const pcs = i18n.t('pdf.pieces');
  return [
    ...[...signs]
      .sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true }))
      .map(([key, n]) => {
        const [id, text] = key.split(/\|(.*)/s) as [string, string | undefined];
        const s = signById(id);
        return {
          signId: id,
          text,
          label: s?.panel ? `${s.name}: ${oneLine(text)}` : s ? `${id} – ${s.name}` : id,
          quantity: i18n.t('pdf.piecesCount', { count: n }),
          count: n,
          amount: n,
          unit: pcs,
        };
      }),
    ...[...lengths].map(([l, m]) => ({
      label: l,
      quantity: `${num(m)} m`,
      count: 0,
      amount: m,
      unit: 'm',
    })),
    ...[...areas].map(([l, m]) => ({
      label: l,
      quantity: `${num(m)} m²`,
      count: 0,
      amount: m,
      unit: 'm²',
    })),
  ];
}

/**
 * Schilderübersicht als CSV für Excel: UTF-8 mit BOM; deutsch Semikolon + Dezimalkomma,
 * englisch Komma + Dezimalpunkt (wie Excel es je Sprache erwartet).
 * Zellen, die mit = + - @ beginnen, werden entschärft (keine Formeln aus Planinhalten).
 */
export function overviewCsv(rows: OverviewRow[], title: string): string {
  const num = (v: number) =>
    v.toLocaleString(locale(), { maximumFractionDigits: 1, useGrouping: false });
  const t = (k: string) => i18n.t(`pdf.${k}`);
  return csv([
    [title],
    [t('csvSign'), t('csvName'), t('csvQuantity'), t('csvUnit')],
    ...rows.map((r) => [r.signId ?? '', r.label, num(r.amount), r.unit]),
  ]);
}

/** Zeilen als CSV für Excel (Trenner, BOM und Formel-Entschärfung wie bei overviewCsv). */
export function csv(lines: string[][]): string {
  const sep = locale() === 'de-DE' ? ';' : ',';
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return safe.includes(sep) || /["\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '\uFEFF' + lines.map((l) => l.map(cell).join(sep)).join('\r\n') + '\r\n';
}
