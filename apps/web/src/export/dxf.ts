import type Feature from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import { placeAlongLine } from '@easyvzp/shared';
import { parseSub } from '../catalog';
import { utm32 } from '../map/proj';
import { layerOf, type PlanLayer } from '../editor/planLayers';

/** AutoCAD-Grundfarben (ACI) für die Zuordnung der Planfarben. */
const ACI: [number, number, number, number][] = [
  [1, 255, 0, 0],
  [2, 255, 255, 0],
  [3, 0, 255, 0],
  [4, 0, 255, 255],
  [5, 0, 0, 255],
  [6, 255, 0, 255],
  [7, 0, 0, 0], // schwarz/weiß je nach Hintergrund
  [8, 128, 128, 128],
  [30, 255, 127, 0],
];
export function aci(hex = '#1c1c1c'): number {
  const n = parseInt(hex.slice(1, 7), 16);
  if (Number.isNaN(n)) return 7;
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  let best = ACI[0]!;
  for (const c of ACI)
    if (
      (c[1] - r) ** 2 + (c[2] - g) ** 2 + (c[3] - b) ** 2 <
      (best[1] - r) ** 2 + (best[2] - g) ** 2 + (best[3] - b) ** 2
    )
      best = c;
  return best[0];
}

/** Text für DXF R12: nur ASCII; andere Zeichen als \U+XXXX (verstehen AutoCAD, BricsCAD, LibreCAD). */
const esc = (s: string) =>
  s.replace(
    /[^\x20-\x7e]/g,
    (c) => `\\U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`,
  );

/** Layername für R12: A–Z, 0–9, $ - _ und höchstens 31 Zeichen. */
export function dxfLayerName(name: string, index: number): string {
  const plain = name
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß/g, 'SS')
    .replace(/[^A-Z0-9$_-]+/g, '_');
  return `${index + 1}_${plain}`.slice(0, 31);
}

/**
 * Plan als DXF (R12, ASCII) in UTM 32 / ETRS89 (Meter): je Planebene ein DXF-Layer, ausgeblendete
 * Ebenen ausgeschaltet. Linien/Flächen als Polylinien (Linienbreite = Strichbreite), Schilder als Kreis
 * in Schildgröße mit Zeichennummer, Texte als TEXT.
 * shortcut: Drehwinkel ohne Meridiankonvergenz (bis ca. 3° im Osten Deutschlands) – bei Bedarf korrigieren.
 */
export function planDxf(features: Feature[], layers: PlanLayer[]): string {
  const out: (string | number)[] = [];
  /** Gruppencode/Wert-Paare anhängen: g(0, 'LINE', 8, 'LAYER', …) */
  const g = (...pairs: (string | number)[]) => {
    for (let i = 0; i < pairs.length; i += 2) {
      const v = pairs[i + 1]!;
      out.push(pairs[i]!, typeof v === 'number' ? +v.toFixed(4) : v);
    }
  };
  const names = new Map(layers.map((l, i) => [l.id, dxfLayerName(l.name, i)]));

  g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009');
  g(9, '$DWGCODEPAGE', 3, 'ANSI_1252', 0, 'ENDSEC');
  g(0, 'SECTION', 2, 'TABLES');
  g(0, 'TABLE', 2, 'LTYPE', 70, 1);
  g(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0);
  g(0, 'ENDTAB');
  g(0, 'TABLE', 2, 'LAYER', 70, layers.length);
  layers.forEach((l) => {
    g(0, 'LAYER', 2, names.get(l.id)!, 70, 0, 62, l.visible ? 7 : -7, 6, 'CONTINUOUS');
  });
  g(0, 'ENDTAB', 0, 'ENDSEC');

  g(0, 'SECTION', 2, 'ENTITIES');
  let layer = '0';
  let color = 7;
  const head = (type: string) => g(0, type, 8, layer, 62, color);
  const xy = (p: number[], code = 10) => {
    const [e, n] = utm32(p);
    g(code, e!, code + 10, n!);
  };
  const circle = (p: number[], r: number) => {
    head('CIRCLE');
    xy(p);
    g(40, r);
  };
  const poly = (coords: number[][], closed: boolean, widthM = 0) => {
    head('POLYLINE');
    g(66, 1, 10, 0, 20, 0, 70, closed ? 1 : 0);
    if (widthM) g(40, widthM, 41, widthM);
    for (const c of coords) {
      g(0, 'VERTEX', 8, layer);
      xy(c);
    }
    g(0, 'SEQEND', 8, layer);
  };
  const text = (p: number[], s: string, h: number, rotation = 0, dy = 0) => {
    const [e, n] = utm32(p);
    head('TEXT');
    // 72 = 4: mittig am Ausrichtungspunkt (11/21)
    g(10, e!, 20, n! - dy, 40, h, 1, esc(s), 50, -rotation, 72, 4, 11, e!, 21, n! - dy);
  };
  const sign = (p: number[], sizeM: number, labels: string[], rotation = 0) => {
    circle(p, sizeM / 2);
    labels.forEach((l, i) =>
      text(p, l, sizeM / 5, rotation, i === 0 ? 0 : sizeM / 2 + (i * sizeM) / 4),
    );
  };
  const signLabel = (id: string, panelText?: string) =>
    panelText ? panelText.split('\n').join(' ') : id;

  for (const f of features) {
    const p = f.getProperties();
    layer = names.get(layerOf(layers, f).id) ?? '0';
    color = aci(p.style === 'barrier' ? '#ff0000' : p.color);
    const geom = f.getGeometry();
    switch (p.kind) {
      case 'sign': {
        const subs = ((p.subSigns as string[] | undefined) ?? []).map((s) => {
          const { id, text } = parseSub(s);
          return signLabel(id, text);
        });
        sign(
          (geom as Point).getCoordinates(),
          p.sizeM,
          [signLabel(p.signId, p.text), ...subs],
          p.rotation,
        );
        break;
      }
      case 'signLine': {
        const coords = (geom as LineString).getCoordinates();
        if (p.showLine) poly(coords, false);
        // gleiche Position/Drehung wie auf der Karte (signLineSigns in map/style.ts)
        for (const { point, bearing } of placeAlongLine(coords, p.gapM))
          sign(point, p.sizeM, [p.signId], bearing - 90 + (p.signRotation ?? 0));
        break;
      }
      case 'line':
        poly(
          (geom as LineString).getCoordinates(),
          false,
          p.style === 'ruler' ? 0 : (p.widthM ?? 0),
        );
        break;
      case 'area':
        poly((geom as Polygon).getCoordinates()[0]!.slice(0, -1), true);
        break;
      case 'point':
        circle((geom as Point).getCoordinates(), (p.sizeM ?? 0.8) / 2);
        break;
      case 'text': {
        const h = p.sizeM ?? 1.5;
        String(p.text ?? '')
          .split('\n')
          .forEach(
            (line, i) => line && text((geom as Point).getCoordinates(), line, h, 0, i * h * 1.4),
          );
        break;
      }
    }
  }
  g(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
