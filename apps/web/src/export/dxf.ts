import type Feature from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import { groundArea, placeAlongLine } from '@easyvzp/shared';
import { parseSub, signById } from '../catalog';
import { utm32 } from '../map/proj';
import { areaLook, dashMeters, type AreaProps } from '../map/style';
import { layerOf, type PlanLayer } from '../editor/planLayers';
import type { GraphicItem } from './signGraphic';
import { pixelToWorld, type Overlay } from '../map/overlay';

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
  [255, 255, 255, 255], // weiß (7 wäre auf weißem Papier schwarz)
];
export function aci(hex = '#1c1c1c'): number {
  const n = parseInt(hex.slice(1, 7), 16);
  if (Number.isNaN(n)) return 7;
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  const dist = (c: (typeof ACI)[number]) => (c[1] - r) ** 2 + (c[2] - g) ** 2 + (c[3] - b) ** 2;
  return ACI.reduce((best, c) => (dist(c) < dist(best) ? c : best))[0];
}

/** Text für DXF R12: nur ASCII; andere Zeichen als \U+XXXX (verstehen AutoCAD, BricsCAD, LibreCAD). */
const esc = (s: string) =>
  s.replace(
    /[^\x20-\x7e]/g,
    (c) => `\\U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`,
  );

/** Name für R12 (Layer, Block, Linientyp): A–Z, 0–9, $ - _ und höchstens 31 Zeichen. */
const dxfName = (name: string) =>
  name
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß/g, 'SS')
    .replace(/[^A-Z0-9$_-]+/g, '_')
    .slice(0, 31);
export const dxfLayerName = (name: string, index: number) => dxfName(`${index + 1}_${name}`);

type Shape = 'circle' | 'triangle' | 'triangleDown' | 'octagon' | 'diamond' | 'rect';
/**
 * Umriss eines Schilds aus Kategorie, Nummer und Seitenverhältnis (der Katalog kennt keine Form).
 * w/h: Breite/Höhe mit längerer Seite = 1.
 */
export function signShape(id: string): { shape: Shape; w: number; h: number } {
  const s = signById(id);
  const ratio = s ? s.width / s.height : 1;
  const [w, h] = ratio >= 1 ? [1, 1 / ratio] : [ratio, 1];
  const square = Math.abs(ratio - 1) < 0.05;
  const shape: Shape =
    id === '206'
      ? 'octagon'
      : id === '205'
        ? 'triangleDown'
        : id === '306' || id === '307'
          ? 'diamond'
          : id === '301' || s?.category === 'gefahr'
            ? 'triangle'
            : !s || id === '208' || (s.category === 'vorschrift' && square)
              ? 'circle'
              : 'rect';
  return { shape, w, h };
}

function outline({ shape, w, h }: ReturnType<typeof signShape>): number[][] {
  switch (shape) {
    case 'triangle':
      return [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [0, h / 2],
      ];
    case 'triangleDown':
      return [
        [-w / 2, h / 2],
        [w / 2, h / 2],
        [0, -h / 2],
      ];
    case 'diamond':
      return [
        [0, 0.5],
        [0.5, 0],
        [0, -0.5],
        [-0.5, 0],
      ];
    case 'octagon': {
      const r = 0.5 / Math.cos(Math.PI / 8); // Seite zu Seite = 1
      return Array.from({ length: 8 }, (_, k) => {
        const a = Math.PI / 8 + (k * Math.PI) / 4;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
    }
    default:
      return [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ];
  }
}

/**
 * Schraffur unter 45° als einzelne Linien (R12 kennt kein HATCH): Abtastlinien quer zur
 * Schraffurrichtung mit dem Ring schneiden und die Schnittpunkte paarweise verbinden.
 */
export function hatchLines(ring: number[][], spacing: number): number[][][] {
  const k = Math.SQRT1_2;
  const uv = ring.map(([x, y]) => [(x! + y!) * k, (y! - x!) * k] as const);
  const vs = uv.map((p) => p[1]);
  const out: number[][][] = [];
  for (let v = Math.ceil(Math.min(...vs) / spacing) * spacing; v < Math.max(...vs); v += spacing) {
    const us: number[] = [];
    uv.forEach(([u1, v1], i) => {
      const [u2, v2] = uv[(i + 1) % uv.length]!;
      if (v1 <= v !== v2 <= v) us.push(u1 + ((v - v1) / (v2 - v1)) * (u2 - u1));
    });
    us.sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i += 2)
      out.push([us[i]!, us[i + 1]!].map((u) => [(u - v) * k, (u + v) * k]));
  }
  return out;
}

/**
 * Fläche (ein oder mehrere Ringe) als Trapeze [unten links, unten rechts, oben links, oben rechts] für
 * SOLID (R12 kennt kein HATCH): Streifen zwischen den y-Werten der Ecken; darin schneiden sich die Kanten
 * nicht (bei einfachen Ringen). Füllregel gerade-ungerade oder `nonzero` wie in SVG.
 */
export function trapezoids(rings: number[][][], nonzero = false): number[][][] {
  const ys = [...new Set(rings.flat().map((p) => p[1]!))].sort((a, b) => a - b);
  const xAt = (a: number[], b: number[], y: number) =>
    a[0]! + ((y - a[1]!) / (b[1]! - a[1]!)) * (b[0]! - a[0]!);
  const out: number[][][] = [];
  for (let k = 0; k + 1 < ys.length; k++) {
    const [y0, y1] = [ys[k]!, ys[k + 1]!];
    const ym = (y0 + y1) / 2;
    // Schnitt: [x unten, x oben, Richtung]
    const cuts = rings
      .flatMap((ring) =>
        ring.flatMap((a, i) => {
          const b = ring[(i + 1) % ring.length]!;
          return a[1]! <= ym !== b[1]! <= ym
            ? [[xAt(a, b, y0), xAt(a, b, y1), b[1]! > a[1]! ? 1 : -1]]
            : [];
        }),
      )
      .sort((p, q) => p[0]! + p[1]! - q[0]! - q[1]!);
    let winding = 0;
    cuts.forEach((l, i) => {
      winding += nonzero ? l[2]! : 1;
      const r = cuts[i + 1];
      if (r && (nonzero ? winding !== 0 : winding % 2 === 1))
        out.push([
          [l[0]!, y0],
          [r[0]!, y0],
          [l[1]!, y1],
          [r[1]!, y1],
        ]);
    });
  }
  return out;
}

/** Winkel (Grad, im Uhrzeigersinn) von Gitternord (UTM) zu geographisch Nord an einem Punkt. */
function convergence(p: number[]): number {
  const [e0, n0] = utm32(p);
  const [e1, n1] = utm32([p[0]!, p[1]! + 100]);
  return (Math.atan2(e1! - e0!, n1! - n0!) * 180) / Math.PI;
}

/**
 * Plan als DXF (R12, ASCII) in UTM 32 / ETRS89 (Meter): je Planebene ein DXF-Layer, ausgeblendete
 * Ebenen ausgeschaltet. Linien/Flächen als Polylinien (Linienbreite = Strichbreite, gestrichelt als
 * Linientyp, Absperrung rot-weiß), Schraffuren als Einzellinien, Farbfüllung als SOLID-Trapeze,
 * Schilder und Zusatzzeichen als Block je Zeichen (Umriss + Nummer, Größe und Drehung am INSERT,
 * Meridiankonvergenz berücksichtigt), Texte als TEXT.
 */
export function planDxf(
  features: Feature[],
  layers: PlanLayer[],
  /** Schildgrafik je Zeichennummer (signGraphic); fehlt sie, enthält der Block nur Umriss und Nummer */
  graphics = new Map<string, GraphicItem[]>(),
): string {
  let out: (string | number)[] = [];
  /** Gruppencode/Wert-Paare anhängen: g(0, 'LINE', 8, 'LAYER', …) */
  const g = (...pairs: (string | number)[]) => {
    for (let i = 0; i < pairs.length; i += 2) {
      const v = pairs[i + 1]!;
      out.push(pairs[i]!, typeof v === 'number' ? +v.toFixed(4) : v);
    }
  };
  const names = new Map(layers.map((l, i) => [l.id, dxfLayerName(l.name, i)]));
  const blocks = new Map<string, string>(); // Zeichen → Blockname
  const ltypes = new Map<string, [number, number]>(); // Linientyp → Strich/Lücke (m)

  // 1) Elemente (Blöcke und Linientypen werden dabei gesammelt)
  g(0, 'SECTION', 2, 'ENTITIES');
  let layer = '0';
  let color = 7;
  const head = (type: string) => g(0, type, 8, layer, 62, color);
  const xy = (p: number[]) => {
    const [e, n] = utm32(p);
    g(10, e!, 20, n!);
  };
  const vertices = (pts: number[][], lay: string) => {
    for (const [e, n] of pts) g(0, 'VERTEX', 8, lay, 10, e!, 20, n!);
    g(0, 'SEQEND', 8, lay);
  };
  const poly = (coords: number[][], closed: boolean, widthM = 0, ltype?: string) => {
    head('POLYLINE');
    if (ltype) g(6, ltype);
    g(66, 1, 10, 0, 20, 0, 70, closed ? 1 : 0);
    if (widthM) g(40, widthM, 41, widthM);
    vertices(coords.map(utm32), layer);
  };
  /** Text mittig an [e, n] (UTM) */
  const text = ([e, n]: number[], s: string, h: number, rotation = 0) => {
    head('TEXT');
    // 72 = 4: mittig am Ausrichtungspunkt (11/21)
    g(10, e!, 20, n!, 40, h, 1, esc(s), 50, rotation, 72, 4, 11, e!, 21, n!);
  };
  const panelText = (t?: string) => t?.split('\n').join(' ');
  /** Block-Einfügung an [e, n] (UTM), `scale` = längere Seite in m, `label`: Text einer eigenen Tafel */
  const insert = (id: string, at: number[], scale: number, rot: number, label?: string) => {
    if (!blocks.has(id)) blocks.set(id, dxfName(`VZ_${id}`));
    head('INSERT');
    g(2, blocks.get(id)!, 10, at[0]!, 20, at[1]!, 41, scale, 42, scale, 50, rot);
    if (label) text(at, label, scale / 6, rot);
  };
  /** Schild mit Zusatzzeichen darunter (gleiche Breite, wie signStack in map/style.ts) */
  const sign = (
    p: number[],
    sizeM: number,
    id: string,
    rotation = 0,
    subs: string[] = [],
    inner?: string,
  ) => {
    const rot = -(rotation + convergence(p)); // DXF: gegen den Uhrzeigersinn, Gitternord
    const [e, n] = utm32(p);
    insert(id, [e!, n!], sizeM, rot, panelText(inner));
    const { w, h } = signShape(id);
    const r = (rot * Math.PI) / 180;
    const down = [Math.sin(r), -Math.cos(r)]; // „nach unten“ im gedrehten Schild
    const width = w * sizeM;
    let offset = (h * sizeM) / 2;
    for (const entry of subs) {
      const sub = parseSub(entry);
      if (!signById(sub.id)) continue; // wie auf der Karte
      const shape = signShape(sub.id);
      const sh = (width * shape.h) / shape.w;
      const d = offset + sh / 2;
      insert(
        sub.id,
        [e! + down[0]! * d, n! + down[1]! * d],
        Math.max(width, sh),
        rot,
        panelText(sub.text),
      );
      offset += sh;
    }
  };
  const ltypeOf = ([dash, gap]: [number, number]) => {
    const name = dxfName(`EVZP_${dash}_${gap}`.replace(/\./g, '_'));
    ltypes.set(name, [dash, gap]);
    return name;
  };

  for (const f of features) {
    const p = f.getProperties();
    layer = names.get(layerOf(layers, f).id) ?? '0';
    color = aci(p.style === 'barrier' ? '#ff0000' : p.color);
    const geom = f.getGeometry();
    switch (p.kind) {
      case 'sign': {
        sign((geom as Point).getCoordinates(), p.sizeM, p.signId, p.rotation, p.subSigns, p.text);
        break;
      }
      case 'signLine': {
        const coords = (geom as LineString).getCoordinates();
        if (p.showLine) poly(coords, false);
        // gleiche Position/Drehung wie auf der Karte (signLineSigns in map/style.ts)
        for (const { point, bearing } of placeAlongLine(coords, p.gapM))
          sign(point, p.sizeM, p.signId, bearing - 90 + (p.signRotation ?? 0));
        break;
      }
      case 'line': {
        const coords = (geom as LineString).getCoordinates();
        if (p.style === 'barrier') {
          // rot-weiß wie auf der Karte: weiße Linie, darüber rote Striche 1,5 m
          const width = p.widthM ?? 0.8;
          color = 255;
          poly(coords, false, width);
          color = 1;
          poly(coords, false, width, ltypeOf(dashMeters(p.style)));
          break;
        }
        const width = p.style === 'ruler' ? 0 : (p.widthM ?? 0);
        poly(coords, false, width, p.dashed ? ltypeOf(dashMeters(p.style)) : undefined);
        break;
      }
      case 'area': {
        const ring = (geom as Polygon).getCoordinates()[0]!.slice(0, -1);
        const { color: areaColor, fill } = areaLook(p as AreaProps);
        color = aci(areaColor); // Umriss, Schraffur und Füllung in der Farbe der Fläche
        poly(ring, true);
        if (fill === 'hatch') {
          // Abstand 1 m, bei großen Flächen weiter (höchstens ~200 Linien quer)
          const spacing = Math.max(1, Math.sqrt(groundArea(ring)) / 200);
          for (const [a, b] of hatchLines(ring.map(utm32), spacing)) {
            head('LINE');
            g(10, a![0]!, 20, a![1]!, 11, b![0]!, 21, b![1]!);
          }
        } else if (fill === 'solid') {
          // SOLID-Ecken in der Reihenfolge 1, 2, 4, 3
          for (const q of trapezoids([ring.map(utm32)])) {
            head('SOLID');
            q.forEach(([x, y], i) => g(10 + i, x!, 20 + i, y!));
          }
        }
        break;
      }
      case 'point': {
        head('CIRCLE');
        xy((geom as Point).getCoordinates());
        g(40, (p.sizeM ?? 0.8) / 2);
        break;
      }
      case 'text': {
        const h = p.sizeM ?? 1.5;
        const [e, n] = utm32((geom as Point).getCoordinates());
        String(p.text ?? '')
          .split('\n')
          .forEach((line, i) => line && text([e!, n! - i * h * 1.4], line, h));
        break;
      }
    }
  }
  const entities = out;

  // 2) Kopf, Tabellen und Blöcke
  out = [];
  g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009');
  g(9, '$DWGCODEPAGE', 3, 'ANSI_1252', 9, '$LTSCALE', 40, 1, 0, 'ENDSEC');
  g(0, 'SECTION', 2, 'TABLES');
  g(0, 'TABLE', 2, 'LTYPE', 70, ltypes.size + 1);
  g(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0);
  for (const [name, [dash, gap]] of ltypes)
    g(
      0,
      'LTYPE',
      2,
      name,
      70,
      0,
      3,
      `${dash} m / ${gap} m`,
      72,
      65,
      73,
      2,
      40,
      dash + gap,
      49,
      dash,
      49,
      -gap,
    );
  g(0, 'ENDTAB');
  g(0, 'TABLE', 2, 'LAYER', 70, layers.length);
  layers.forEach((l) => {
    g(0, 'LAYER', 2, names.get(l.id)!, 70, 0, 62, l.visible ? 7 : -7, 6, 'CONTINUOUS');
  });
  g(0, 'ENDTAB', 0, 'ENDSEC');
  g(0, 'SECTION', 2, 'BLOCKS');
  for (const [id, name] of blocks) {
    // Blockinhalt auf Layer 0, Farbe „VonBlock“: übernimmt Layer und Farbe des INSERT
    g(0, 'BLOCK', 8, '0', 2, name, 70, 0, 10, 0, 20, 0, 30, 0, 3, name);
    const graphic = graphics.get(id);
    if (graphic?.length) {
      // eigene Farben der Grafik statt „VonBlock“
      for (const item of graphic) {
        const c = aci(item.color);
        if (item.kind === 'fill')
          for (const q of trapezoids(item.rings, item.nonzero)) {
            g(0, 'SOLID', 8, '0', 62, c);
            q.forEach(([x, y], i) => g(10 + i, x!, 20 + i, y!));
          }
        else
          for (const ring of item.rings) {
            const [a, b] = [ring[0]!, ring.at(-1)!];
            const closed = Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) < 0.01;
            g(0, 'POLYLINE', 8, '0', 62, c, 66, 1, 10, 0, 20, 0, 70, closed ? 1 : 0);
            g(40, item.width!, 41, item.width!);
            vertices(closed ? ring.slice(0, -1) : ring, '0');
          }
      }
      g(0, 'ENDBLK', 8, '0');
      continue;
    }
    const shape = signShape(id);
    if (shape.shape === 'circle') g(0, 'CIRCLE', 8, '0', 62, 0, 10, 0, 20, 0, 40, 0.5);
    else {
      g(0, 'POLYLINE', 8, '0', 62, 0, 66, 1, 10, 0, 20, 0, 70, 1);
      vertices(outline(shape), '0');
    }
    if (!signById(id)?.panel)
      g(0, 'TEXT', 8, '0', 62, 0, 10, 0, 20, 0, 40, 0.18, 1, esc(id), 72, 4, 11, 0, 21, 0);
    g(0, 'ENDBLK', 8, '0');
  }
  g(0, 'ENDSEC');
  return [...out, ...entities, 0, 'ENDSEC', 0, 'EOF'].join('\r\n') + '\r\n';
}

/**
 * Weltdatei (.pgw/.jgw) des Lageplans in UTM 32: affine Abbildung Bildpixel → Meter, aus drei Bildecken
 * (Lageplan ist in EPSG:3857 eingepasst; bei 250 m Lageplan weicht die Mitte ca. 1 cm ab, weit unter einem Pixel).
 */
export function worldFile(o: Overlay): string {
  const at = (col: number, row: number) => utm32(pixelToWorld(o, [col + 0.5, row + 0.5]));
  const [w, h] = [Math.max(1, o.width - 1), Math.max(1, o.height - 1)];
  const [p0, p1, p2] = [at(0, 0), at(w, 0), at(0, h)];
  const lines = [
    (p1[0]! - p0[0]!) / w,
    (p1[1]! - p0[1]!) / w,
    (p2[0]! - p0[0]!) / h,
    (p2[1]! - p0[1]!) / h,
    p0[0]!,
    p0[1]!,
  ];
  return lines.map((v) => v.toFixed(6)).join('\r\n') + '\r\n';
}

/** Koordinatensystem ETRS89 / UTM 32N (EPSG:25832) als .prj neben Bild und Weltdatei (QGIS, GDAL). */
export const UTM32_PRJ =
  'PROJCS["ETRS_1989_UTM_Zone_32N",GEOGCS["GCS_ETRS_1989",DATUM["D_ETRS_1989",' +
  'SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],' +
  'PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],' +
  'PARAMETER["Central_Meridian",9.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],' +
  'UNIT["Meter",1.0]]';
