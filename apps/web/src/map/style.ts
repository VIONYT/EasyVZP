import type Feature from 'ol/Feature';
import type { FeatureLike } from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import { Circle as CircleStyle, Fill, Icon, RegularShape, Stroke, Style, Text } from 'ol/style';
import {
  formatArea,
  formatMeters,
  groundArea,
  groundLength,
  latFromY,
  mercatorScaleX,
  placeAlongLine,
} from '@easyvzp/shared';
import { parseSub, signById, signUrl, type SignEntry } from '../catalog';
import { locale } from '../i18n';

/** Eigenschaften der Elemente im Plan (Research.md / Umsetzungsplan §5.3). */
export interface SignProps {
  kind: 'sign';
  signId: string;
  sizeM: number;
  rotation?: number; // Grad, im Uhrzeigersinn
  mirrored?: boolean;
  crossedOut?: boolean;
  subSigns?: string[];
  label?: string;
  /** Text einer eigenen Tafel (Zeilen mit \n) */
  text?: string;
}
/** Schilder entlang einer Linie (M6): ein Schild alle `gapM` Meter, ausgerichtet an der Linie. */
export interface SignLineProps {
  kind: 'signLine';
  signId: string;
  sizeM: number;
  gapM: number;
  /** zusätzliche Drehung gegenüber der Linienrichtung (Grad) */
  signRotation?: number;
  showLine?: boolean;
  color?: string;
}

/** Einzelschilder einer Schilderlinie; bei Linie nach Osten steht das Schild aufrecht. */
export function signLineSigns(
  p: SignLineProps,
  coords: number[][],
): { props: SignProps; center: number[] }[] {
  return placeAlongLine(coords, p.gapM).map(({ point, bearing }) => ({
    center: point,
    props: {
      kind: 'sign',
      signId: p.signId,
      sizeM: p.sizeM,
      rotation: (((bearing - 90 + (p.signRotation ?? 0)) % 360) + 360) % 360,
    },
  }));
}

export type LineStyleName = 'line' | 'barrier' | 'guardrail' | 'roadMarking' | 'arrow' | 'ruler';
export interface LineProps {
  kind: 'line';
  style: LineStyleName;
  color?: string;
  widthM?: number;
  dashed?: boolean;
  showLength?: boolean;
}
export interface AreaProps {
  kind: 'area';
  style: 'area' | 'workArea' | 'rectangle' | 'circle';
  color?: string;
  fill?: 'none' | 'solid' | 'hatch';
  widthM?: number;
  showSideLengths?: boolean;
  showArea?: boolean;
}
export interface PointProps {
  kind: 'point';
  color?: string;
  sizeM?: number;
  label?: string;
}
/** Farbe und Füllung einer Fläche (Karte, PDF, DXF); Arbeitsbereich ohne Angaben: rot schraffiert. */
export const areaLook = (p: Pick<AreaProps, 'style' | 'color' | 'fill'>) => ({
  color: p.color ?? (p.style === 'workArea' ? '#d32f2f' : '#1c1c1c'),
  fill: p.fill ?? (p.style === 'workArea' ? 'hatch' : 'none'),
});

/** Strich/Lücke gestrichelter Linien in Metern (Fahrbahnmarkierung als Leitlinie 3/6 m). */
export const dashMeters = (style?: string): [number, number] =>
  style === 'roadMarking' ? [3, 6] : [1.5, 1.5];

export interface TextProps {
  kind: 'text';
  text: string;
  sizeM?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  background?: boolean;
  border?: boolean;
}

const CROSS_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><path d="M8 8 92 92M92 8 8 92" stroke="#fff" stroke-width="16" stroke-linecap="round"/><path d="M8 8 92 92M92 8 8 92" stroke="#d32f2f" stroke-width="9" stroke-linecap="round"/></svg>',
  );

const hatchCache = new Map<string, CanvasPattern>();
/** Schraffur (45°) als Canvas-Muster je Farbe. */
export function hatch(color: string): CanvasPattern {
  let p = hatchCache.get(color);
  if (!p) {
    const c = document.createElement('canvas');
    c.width = c.height = 10;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(10, 0);
    ctx.moveTo(-5, 5);
    ctx.lineTo(5, -5);
    ctx.moveTo(5, 15);
    ctx.lineTo(15, 5);
    ctx.stroke();
    p = ctx.createPattern(c, 'repeat')!;
    hatchCache.set(color, p);
  }
  return p;
}

const label = (text: string, extra: Partial<ConstructorParameters<typeof Text>[0]> = {}) =>
  new Text({
    text,
    font: '600 12px sans-serif',
    fill: new Fill({ color: '#111' }),
    backgroundFill: new Fill({ color: 'rgba(255,255,255,0.9)' }),
    padding: [1, 3, 1, 3],
    overflow: true,
    ...extra,
  });

/** Maße eines Schildes in EPSG:3857-Einheiten (längere Seite = sizeM Meter). */
export function signSize3857(sign: SignEntry, sizeM: number, lat: number) {
  const k = (sizeM * mercatorScaleX(lat)) / Math.max(sign.width, sign.height);
  return { w: sign.width * k, h: sign.height * k };
}

/**
 * Lage von Hauptschild und gestapelten Zusatzzeichen (gleiche Breite wie das Hauptschild, darunter).
 * Liefert Mittelpunkt, Breite und Höhe je Zeichen in EPSG:3857.
 */
export function signStack(p: SignProps, center: number[]) {
  const main = signById(p.signId);
  if (!main) return [];
  const lat = latFromY(center[1]!);
  const { w, h } = signSize3857(main, p.sizeM, lat);
  const r = ((p.rotation ?? 0) * Math.PI) / 180;
  const down = [-Math.sin(r), -Math.cos(r)]; // „nach unten“ im gedrehten Schild
  const out = [{ sign: main, center, w, h, text: p.text }];
  let offset = h / 2;
  for (const entry of p.subSigns ?? []) {
    const { id, text } = parseSub(entry);
    const sub = signById(id);
    if (!sub) continue;
    const sh = (w * sub.height) / sub.width;
    const d = offset + sh / 2;
    out.push({
      sign: sub,
      center: [center[0]! + down[0]! * d, center[1]! + down[1]! * d],
      w,
      h: sh,
      text,
    });
    offset += sh;
  }
  return out;
}

function signStyles(p: SignProps, center: number[], resolution: number): Style[] {
  const stack = signStack(p, center);
  if (stack.length === 0) return []; // Katalog noch nicht geladen
  const rotation = ((p.rotation ?? 0) * Math.PI) / 180;
  const styles = stack.map(({ sign, center: c, w, h, text }) => {
    const s = Math.max(w, h) / resolution / Math.max(sign.width, sign.height);
    return new Style({
      geometry: new Point(c),
      image: new Icon({
        src: signUrl(sign, text),
        scale: [p.mirrored ? -s : s, s],
        rotation,
        rotateWithView: true,
      }),
    });
  });
  const main = stack[0]!;
  if (p.crossedOut) {
    styles.push(
      new Style({
        image: new Icon({
          src: CROSS_SVG,
          scale: Math.max(main.w, main.h) / resolution / 100,
          rotation,
          rotateWithView: true,
        }),
      }),
    );
  }
  if (p.label) {
    const last = stack[stack.length - 1]!;
    styles.push(
      new Style({
        geometry: new Point(last.center),
        text: label(p.label, { offsetY: last.h / 2 / resolution + 10 }),
      }),
    );
  }
  return styles;
}

const px = (meters: number, lat: number, resolution: number) =>
  (meters * mercatorScaleX(lat)) / resolution;

function lineStyles(p: LineProps, g: LineString, resolution: number): Style[] {
  const coords = g.getCoordinates();
  const lat = latFromY(coords[0]![1]!);
  const color = p.color ?? (p.style === 'ruler' ? '#111111' : '#1c1c1c');
  const width = Math.max(1.5, px(p.widthM ?? (p.style === 'barrier' ? 0.8 : 0.3), lat, resolution));
  const styles: Style[] = [];
  if (p.style === 'barrier') {
    const dash = px(1.5, lat, resolution);
    styles.push(
      new Style({ stroke: new Stroke({ color: '#ffffff', width }) }),
      new Style({
        stroke: new Stroke({ color: '#d32f2f', width, lineDash: [dash, dash], lineCap: 'butt' }),
      }),
    );
  } else {
    const dash = dashMeters(p.style).map((m) => px(m, lat, resolution));
    styles.push(
      new Style({
        stroke: new Stroke({
          color,
          width,
          lineDash: p.dashed ? dash : undefined,
          lineCap: 'butt',
        }),
      }),
    );
    // Schutzplanke: heller Mittelstreifen, damit sie sich von einer Linie unterscheidet
    if (p.style === 'guardrail')
      styles.push(
        new Style({ stroke: new Stroke({ color: '#ffffff', width: Math.max(1, width / 3) }) }),
      );
  }
  if (p.style === 'arrow' && coords.length > 1) {
    const [a, b] = [coords[coords.length - 2]!, coords[coords.length - 1]!];
    styles.push(
      new Style({
        geometry: new Point(b),
        image: new RegularShape({
          points: 3,
          radius: Math.max(7, width * 2.5),
          fill: new Fill({ color }),
          rotation: Math.atan2(b[0]! - a[0]!, b[1]! - a[1]!),
          rotateWithView: true,
        }),
      }),
    );
  }
  if (p.style === 'ruler' && coords.length > 1) {
    // Endstriche quer zur Messrichtung
    const tick = 6 * resolution;
    for (const [a, b] of [
      [coords[0]!, coords[1]!],
      [coords[coords.length - 1]!, coords[coords.length - 2]!],
    ] as const) {
      const len = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) || 1;
      const n = [(-(b[1]! - a[1]!) / len) * tick, ((b[0]! - a[0]!) / len) * tick];
      styles.push(
        new Style({
          geometry: new LineString([
            [a[0]! - n[0]!, a[1]! - n[1]!],
            [a[0]! + n[0]!, a[1]! + n[1]!],
          ]),
          stroke: new Stroke({ color, width: 2 }),
        }),
      );
    }
  }
  if (p.style === 'ruler' || p.showLength) {
    styles.push(
      new Style({
        geometry: new Point(g.getCoordinateAt(0.5)),
        text: label(formatMeters(groundLength(coords), locale())),
      }),
    );
  }
  return styles;
}

function areaStyles(p: AreaProps, g: Polygon, resolution: number): Style[] {
  const ring = g.getCoordinates()[0]!;
  const lat = latFromY(ring[0]![1]!);
  const { color, fill: fillMode } = areaLook(p);
  const styles = [
    new Style({
      stroke: new Stroke({ color, width: Math.max(1.5, px(p.widthM ?? 0.15, lat, resolution)) }),
      fill:
        fillMode === 'hatch'
          ? new Fill({ color: hatch(color) })
          : fillMode === 'solid'
            ? new Fill({ color: `${color}55` })
            : new Fill({ color: 'rgba(0,0,0,0)' }), // unsichtbare Füllung, damit Klicks in die Fläche treffen
    }),
  ];
  if (p.showSideLengths) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [a, b] = [ring[i]!, ring[i + 1]!];
      styles.push(
        new Style({
          geometry: new Point([(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2]),
          text: label(formatMeters(groundLength([a, b]), locale())),
        }),
      );
    }
  }
  if (p.showArea)
    styles.push(
      new Style({
        geometry: g.getInteriorPoint(),
        text: label(formatArea(groundArea(ring.slice(0, -1)), locale())),
      }),
    );
  return styles;
}

function textStyles(p: TextProps, g: Point, resolution: number): Style[] {
  const lat = latFromY(g.getCoordinates()[1]!);
  const size = Math.max(6, px(p.sizeM ?? 1.5, lat, resolution));
  return [
    new Style({
      text: new Text({
        text: p.text,
        font: `${p.italic ? 'italic ' : ''}${p.bold ? 'bold ' : ''}${size}px sans-serif`,
        fill: new Fill({ color: p.color ?? '#111111' }),
        backgroundFill: p.background === false ? undefined : new Fill({ color: '#ffffff' }),
        backgroundStroke:
          p.border === false ? undefined : new Stroke({ color: '#111111', width: 1 }),
        padding: [2, 4, 2, 4],
        overflow: true,
      }),
    }),
  ];
}

export function featureStyle(f: FeatureLike, resolution: number): Style[] {
  const feature = f as Feature;
  const p = feature.getProperties();
  const g = feature.getGeometry()!;
  switch (p.kind) {
    case 'sign':
      return signStyles(p as SignProps, (g as Point).getCoordinates(), resolution);
    case 'line':
      return lineStyles(p as LineProps, g as LineString, resolution);
    case 'area':
      return areaStyles(p as AreaProps, g as Polygon, resolution);
    case 'text':
      return textStyles(p as TextProps, g as Point, resolution);
    case 'point': {
      const pp = p as PointProps;
      const c = (g as Point).getCoordinates();
      const r = Math.max(4, px((pp.sizeM ?? 0.8) / 2, latFromY(c[1]!), resolution));
      return [
        new Style({
          image: new CircleStyle({
            radius: r,
            fill: new Fill({ color: pp.color ?? '#d32f2f' }),
            stroke: new Stroke({ color: '#ffffff', width: 1.5 }),
          }),
          text: pp.label ? label(pp.label, { offsetY: r + 10 }) : undefined,
        }),
      ];
    }
    case 'signLine': {
      const sl = p as SignLineProps;
      const coords = (g as LineString).getCoordinates();
      const line = sl.showLine
        ? [
            new Style({
              stroke: new Stroke({ color: sl.color ?? '#1c1c1c', width: 1.5, lineDash: [6, 4] }),
            }),
          ]
        : // unsichtbare Linie, damit sie anklickbar bleibt
          [new Style({ stroke: new Stroke({ color: 'rgba(0,0,0,0.01)', width: 8 }) })];
      return [
        ...line,
        ...signLineSigns(sl, coords).flatMap((x) => signStyles(x.props, x.center, resolution)),
      ];
    }
    default:
      return [];
  }
}

const HIGHLIGHT = new Stroke({ color: '#1c7ed6', width: 2, lineDash: [6, 4] });
/** Darstellung ausgewählter Elemente: normaler Stil + gestrichelter blauer Rahmen. */
export function selectedStyle(f: FeatureLike, resolution: number): Style[] {
  const base = featureStyle(f, resolution);
  const g = (f as Feature).getGeometry()!;
  if (g instanceof Point) {
    const p = (f as Feature).getProperties();
    const stack = p.kind === 'sign' ? signStack(p as SignProps, g.getCoordinates()) : [];
    const radius = stack.length
      ? Math.max(...stack.map((s) => Math.max(s.w, s.h))) / resolution / 2 + 6
      : 14;
    return [
      ...base,
      new Style({
        image: new RegularShape({
          points: 4,
          radius: radius * Math.SQRT2,
          angle: Math.PI / 4,
          stroke: HIGHLIGHT,
        }),
      }),
    ];
  }
  return [...base, new Style({ stroke: HIGHLIGHT })];
}
