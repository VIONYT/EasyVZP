import Draw, { createBox, createRegularPolygon } from 'ol/interaction/Draw';
import type { GeometryFunction } from 'ol/interaction/Draw';
import LineString from 'ol/geom/LineString';
import Polygon from 'ol/geom/Polygon';
import type VectorSource from 'ol/source/Vector';
import type Feature from 'ol/Feature';
import { never, primaryAction } from 'ol/events/condition';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import { bearing, pointAt, segmentLength, snapToAngle } from '@easyvzp/shared';

export const DRAW_TOOLS = [
  'line',
  'barrier',
  'guardrail',
  'roadMarking',
  'arrow',
  'ruler',
  'area',
  'workArea',
  'rectangle',
  'circle',
  'point',
  'text',
  'signLine',
] as const;
export type DrawTool = (typeof DRAW_TOOLS)[number];

/** Tastenkürzel (mit Shift) je Werkzeug. */
export const TOOL_KEYS: Record<string, DrawTool> = {
  L: 'line',
  B: 'barrier',
  G: 'guardrail',
  Y: 'roadMarking',
  K: 'circle',
  O: 'point',
  P: 'arrow',
  M: 'ruler',
  F: 'area',
  W: 'workArea',
  R: 'rectangle',
  T: 'text',
  S: 'signLine',
};

/** Voreinstellungen eines neu gezeichneten Elements. */
export function newProps(
  tool: DrawTool,
  { text = '', signId = '605-10' }: { text?: string; signId?: string } = {},
): Record<string, unknown> {
  switch (tool) {
    case 'line':
      return { kind: 'line', style: 'line', color: '#1c1c1c', widthM: 0.3 };
    case 'barrier':
      return { kind: 'line', style: 'barrier', widthM: 0.8 };
    case 'guardrail':
      return { kind: 'line', style: 'guardrail', color: '#5c6670', widthM: 0.5 };
    case 'roadMarking':
      // gelbe Baustellenmarkierung, Leitlinie 3 m Strich / 6 m Lücke
      return { kind: 'line', style: 'roadMarking', color: '#f2c200', widthM: 0.15, dashed: true };
    case 'circle':
      return { kind: 'area', style: 'circle', color: '#1c1c1c', fill: 'none', widthM: 0.15 };
    case 'point':
      return { kind: 'point', color: '#d32f2f', sizeM: 0.8 };
    case 'arrow':
      return { kind: 'line', style: 'arrow', color: '#1c1c1c', widthM: 0.3 };
    case 'ruler':
      return { kind: 'line', style: 'ruler', color: '#111111', widthM: 0.1, showLength: true };
    case 'area':
      return { kind: 'area', style: 'area', color: '#1c1c1c', fill: 'none', widthM: 0.15 };
    case 'workArea':
      return { kind: 'area', style: 'workArea', color: '#d32f2f', fill: 'hatch', widthM: 0.15 };
    case 'rectangle':
      return {
        kind: 'area',
        style: 'rectangle',
        color: '#1c1c1c',
        fill: 'none',
        widthM: 0.15,
        showSideLengths: true,
      };
    case 'text':
      return { kind: 'text', text, sizeM: 1.5, color: '#111111', background: true, border: true };
    case 'signLine':
      return { kind: 'signLine', signId, sizeM: 3, gapM: 10, showLine: false, color: '#1c1c1c' };
  }
}

/** Gemeinsamer Zustand des Zeichen-Controllers (von der UI gesetzt, von der Geometriefunktion gelesen). */
export interface DrawControl {
  shift: boolean;
  /** 15°-Raster dauerhaft an (Schalter, z. B. auf dem Tablet ohne Shift-Taste) */
  grid: boolean;
  /** gesperrter Richtungswinkel in Grad (0 = Nord) oder null */
  lockedAngle: number | null;
}

/** Endpunkt eines Segments: Winkelsperre (Projektion auf die Richtung) oder Shift = 15°-Raster. */
export function constrain(from: number[], to: number[], c: DrawControl): number[] {
  if (c.lockedAngle !== null) {
    const diff = ((bearing(from, to) - c.lockedAngle) * Math.PI) / 180;
    return pointAt(from, c.lockedAngle, Math.max(0, segmentLength(from, to) * Math.cos(diff)));
  }
  return c.shift || c.grid ? snapToAngle(from, to) : to;
}

/** Aktuelles Segment der laufenden Zeichnung: [letzter fester Punkt, Mauszeiger]. */
export function currentSegment(sketch: Feature | null): [number[], number[]] | null {
  const g = sketch?.getGeometry();
  if (g instanceof LineString) {
    const c = g.getCoordinates();
    return c.length >= 2 ? [c[c.length - 2]!, c[c.length - 1]!] : null;
  }
  if (g instanceof Polygon) {
    const r = g.getCoordinates()[0]!; // [...feste Punkte, Mauszeiger, Startpunkt]
    return r.length >= 3 ? [r[r.length - 3]!, r[r.length - 2]!] : null;
  }
  return null;
}

export function createDraw(tool: DrawTool, source: VectorSource, c: DrawControl): Draw {
  // Shift gehört zum 15°-Raster → Klicks mit Shift zulassen (OL ignoriert sonst alle Sondertasten)
  const condition = (e: MapBrowserEvent) =>
    primaryAction(e) &&
    !e.originalEvent.altKey &&
    !e.originalEvent.ctrlKey &&
    !e.originalEvent.metaKey;
  const common = { source, condition, freehandCondition: never, stopClick: true };
  if (tool === 'text' || tool === 'point') return new Draw({ ...common, type: 'Point' });
  if (tool === 'circle')
    return new Draw({ ...common, type: 'Circle', geometryFunction: createRegularPolygon(64) });
  if (tool === 'rectangle')
    return new Draw({ ...common, type: 'Circle', geometryFunction: createBox() });
  const isArea = tool === 'area' || tool === 'workArea';
  // Den beweglichen Punkt direkt in den Skizzenkoordinaten einschränken, damit der gesetzte Punkt passt.
  const geometryFunction: GeometryFunction = (coords, geom) => {
    const pts = (isArea ? (coords as number[][][])[0]! : (coords as number[][])) ?? [];
    if (pts.length >= 2)
      pts[pts.length - 1] = constrain(pts[pts.length - 2]!, pts[pts.length - 1]!, c);
    if (isArea) {
      const ring = [...pts, pts[0]!];
      if (geom) (geom as Polygon).setCoordinates([ring]);
      else geom = new Polygon([ring]);
    } else if (geom) (geom as LineString).setCoordinates(pts);
    else geom = new LineString(pts);
    return geom;
  };
  return new Draw({ ...common, type: isArea ? 'Polygon' : 'LineString', geometryFunction });
}

/** Zu wenige Punkte (z. B. Enter direkt nach dem ersten Klick) → Zeichnung verwerfen. */
export function isDegenerate(f: Feature): boolean {
  const g = f.getGeometry();
  const distinct = (pts: number[][]) => new Set(pts.map((p) => `${p[0]},${p[1]}`)).size;
  if (g instanceof LineString) return distinct(g.getCoordinates()) < 2;
  if (g instanceof Polygon) return distinct(g.getCoordinates()[0]!) < 3;
  return false;
}
