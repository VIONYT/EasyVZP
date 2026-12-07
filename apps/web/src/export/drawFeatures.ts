import { GState, type jsPDF } from 'jspdf';
import type Feature from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import { formatArea, formatMeters, groundArea, groundLength } from '@easyvzp/shared';
import { signSvg } from '../catalog';
import {
  signLineSigns,
  signStack,
  type SignLineProps,
  type AreaProps,
  type LineProps,
  type SignProps,
  type TextProps,
  type PointProps,
  dashMeters,
} from '../map/style';
import { locale } from '../i18n';

export interface Frame {
  /** EPSG:3857 → Papier-mm */
  toPaper: (c: number[]) => [number, number];
  /** Bodenmeter → Papier-mm */
  mm: (groundM: number) => number;
  /** EPSG:3857-Länge → Papier-mm */
  mm3857: (d: number) => number;
  /** Drehung der Seite gegenüber Norden (Grad, Uhrzeigersinn) */
  rotationDeg: number;
}

const PT_PER_MM = 72 / 25.4;
const LABEL_MM = 2.5;

function path(pdf: jsPDF, pts: [number, number][], closed: boolean, style: 'S' | 'F' | null) {
  const d = pts.slice(1).map(([x, y], k) => [x - pts[k]![0], y - pts[k]![1]]);
  pdf.lines(d, pts[0]![0], pts[0]![1], [1, 1], style, closed);
}

function label(pdf: jsPDF, text: string, [x, y]: [number, number], sizeMm = LABEL_MM) {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(sizeMm * PT_PER_MM);
  const w = pdf.getTextWidth(text) + 1.2;
  pdf.setFillColor(255, 255, 255);
  pdf.rect(x - w / 2, y - sizeMm * 0.6, w, sizeMm * 1.2, 'F');
  pdf.setTextColor(17);
  pdf.text(text, x, y, { align: 'center', baseline: 'middle' });
}

function drawLine(pdf: jsPDF, p: LineProps, coords: number[][], f: Frame) {
  const pts = coords.map(f.toPaper);
  const w = Math.max(0.2, f.mm(p.widthM ?? (p.style === 'barrier' ? 0.8 : 0.3)));
  const color = p.color ?? '#1c1c1c';
  const dash = f.mm(1.5);
  pdf.setLineWidth(w);
  pdf.setLineCap('butt');
  if (p.style === 'barrier') {
    pdf.setDrawColor('#ffffff');
    path(pdf, pts, false, 'S');
    pdf.setDrawColor('#d32f2f');
    pdf.setLineDashPattern([dash, dash], 0);
    path(pdf, pts, false, 'S');
  } else {
    pdf.setDrawColor(color);
    if (p.dashed) pdf.setLineDashPattern(dashMeters(p.style).map(f.mm), 0);
    path(pdf, pts, false, 'S');
    if (p.style === 'guardrail') {
      pdf.setLineDashPattern([], 0);
      pdf.setDrawColor('#ffffff');
      pdf.setLineWidth(w / 3);
      path(pdf, pts, false, 'S');
    }
  }
  pdf.setLineDashPattern([], 0);
  const n = pts.length;
  if (p.style === 'arrow' && n > 1) {
    const [a, b] = [pts[n - 2]!, pts[n - 1]!];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const s = Math.max(1.5, w * 2.5);
    pdf.setFillColor(color);
    pdf.triangle(
      b[0] + ux * s,
      b[1] + uy * s,
      b[0] - uy * s * 0.8,
      b[1] + ux * s * 0.8,
      b[0] + uy * s * 0.8,
      b[1] - ux * s * 0.8,
      'F',
    );
  }
  if (p.style === 'ruler' && n > 1) {
    pdf.setLineWidth(0.3);
    pdf.setDrawColor(color);
    for (const [a, b] of [
      [pts[0]!, pts[1]!],
      [pts[n - 1]!, pts[n - 2]!],
    ] as const) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [(-(b[1] - a[1]) / len) * 1.5, ((b[0] - a[0]) / len) * 1.5];
      pdf.line(a[0] - nx, a[1] - ny, a[0] + nx, a[1] + ny);
    }
  }
  if (p.style === 'ruler' || p.showLength) {
    // Mitte entlang der Linie
    const total = groundLength(coords);
    let rest = total / 2;
    for (let i = 1; i < coords.length; i++) {
      const seg = groundLength([coords[i - 1]!, coords[i]!]);
      if (rest <= seg || i === coords.length - 1) {
        const t = seg ? rest / seg : 0;
        const [a, b] = [pts[i - 1]!, pts[i]!];
        label(pdf, formatMeters(total, locale()), [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
        ]);
        break;
      }
      rest -= seg;
    }
  }
}

function drawArea(pdf: jsPDF, p: AreaProps, ring: number[][], f: Frame) {
  const pts = ring.slice(0, -1).map(f.toPaper);
  const color = p.color ?? '#1c1c1c';
  const fill = p.fill ?? 'none';
  if (fill === 'solid') {
    pdf.saveGraphicsState();
    pdf.setGState(new GState({ opacity: 0.33 }));
    pdf.setFillColor(color);
    path(pdf, pts, true, 'F');
    pdf.restoreGraphicsState();
  } else if (fill === 'hatch') {
    pdf.saveGraphicsState();
    path(pdf, pts, true, null);
    pdf.clip();
    pdf.discardPath();
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    pdf.setDrawColor(color);
    pdf.setLineWidth(0.2);
    for (let d = x0 - (y1 - y0); d < x1; d += 2) pdf.line(d, y1, d + (y1 - y0), y0);
    pdf.restoreGraphicsState();
  }
  pdf.setDrawColor(color);
  pdf.setLineWidth(Math.max(0.2, f.mm(p.widthM ?? 0.15)));
  path(pdf, pts, true, 'S');
  if (p.showSideLengths) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [a, b] = [pts[i]!, pts[(i + 1) % pts.length]!];
      label(pdf, formatMeters(groundLength([ring[i]!, ring[i + 1]!]), locale()), [
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
      ]);
    }
  }
  if (p.showArea) {
    const c: [number, number] = [
      pts.reduce((s, q) => s + q[0], 0) / pts.length,
      pts.reduce((s, q) => s + q[1], 0) / pts.length,
    ];
    label(pdf, formatArea(groundArea(ring.slice(0, -1)), locale()), c);
  }
}

function drawText(pdf: jsPDF, p: TextProps, at: [number, number], f: Frame) {
  const size = f.mm(p.sizeM ?? 1.5);
  pdf.setFont(
    'helvetica',
    p.bold && p.italic ? 'bolditalic' : p.bold ? 'bold' : p.italic ? 'italic' : 'normal',
  );
  pdf.setFontSize(size * PT_PER_MM);
  const lines = p.text.split('\n');
  const w = Math.max(...lines.map((l) => pdf.getTextWidth(l))) + size * 0.6;
  const h = lines.length * size * 1.2 + size * 0.3;
  const [x, y] = [at[0] - w / 2, at[1] - h / 2];
  pdf.setLineWidth(0.2);
  pdf.setFillColor('#ffffff');
  pdf.setDrawColor('#111111');
  const style =
    p.background !== false ? (p.border !== false ? 'FD' : 'F') : p.border !== false ? 'S' : null;
  if (style) pdf.rect(x, y, w, h, style);
  pdf.setTextColor(p.color ?? '#111111');
  lines.forEach((l, i) =>
    pdf.text(l, at[0], y + size * 0.15 + (i + 0.5) * size * 1.2, {
      align: 'center',
      baseline: 'middle',
    }),
  );
}

/** Schild als Vektor: SVG in ein gedrehtes/gespiegeltes Hüll-SVG einbetten (svg2pdf kennt Transformationen). */
async function drawSign(pdf: jsPDF, p: SignProps, center: number[], f: Frame) {
  const stack = signStack(p, center);
  const rot = (p.rotation ?? 0) + f.rotationDeg;
  for (const { sign, center: c, w, h, text } of stack) {
    const [x, y] = f.toPaper(c);
    const [wm, hm] = [f.mm3857(w), f.mm3857(h)];
    await drawSvg(pdf, await signSvg(sign, text), x, y, wm, hm, rot, !!p.mirrored);
  }
  const main = stack[0];
  if (!main) return;
  const [cx, cy] = f.toPaper(main.center);
  const r = (Math.max(f.mm3857(main.w), f.mm3857(main.h)) / 2) * 0.92;
  if (p.crossedOut) {
    pdf.setLineCap('round');
    for (const [color, width] of [
      ['#ffffff', r * 0.32],
      ['#d32f2f', r * 0.18],
    ] as const) {
      pdf.setDrawColor(color);
      pdf.setLineWidth(width);
      for (const a of [45, 135]) {
        const t = ((a + rot) * Math.PI) / 180;
        pdf.line(
          cx - Math.cos(t) * r,
          cy - Math.sin(t) * r,
          cx + Math.cos(t) * r,
          cy + Math.sin(t) * r,
        );
      }
    }
    pdf.setLineCap('butt');
  }
  if (p.label) {
    const last = stack[stack.length - 1]!;
    const [lx, ly] = f.toPaper(last.center);
    label(pdf, p.label, [lx, ly + Math.max(f.mm3857(last.w), f.mm3857(last.h)) / 2 + 2.5]);
  }
}

async function drawSvg(
  pdf: jsPDF,
  svg: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  rotation: number,
  mirrored: boolean,
) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-100000px;top:0';
  holder.innerHTML = svg;
  document.body.appendChild(holder);
  try {
    const inner = holder.querySelector('svg')!;
    if (!rotation && !mirrored) {
      await pdf.svg(inner, { x: cx - w / 2, y: cy - h / 2, width: w, height: h });
      return;
    }
    // Hülle in mm-Einheiten; inneres SVG auf die Schildgröße setzen und transformieren
    const d = Math.hypot(w, h);
    const NS = 'http://www.w3.org/2000/svg';
    const outer = document.createElementNS(NS, 'svg');
    outer.setAttribute('viewBox', `0 0 ${d} ${d}`);
    outer.setAttribute('width', String(d));
    outer.setAttribute('height', String(d));
    const g = document.createElementNS(NS, 'g');
    g.setAttribute(
      'transform',
      `translate(${d / 2} ${d / 2}) rotate(${rotation}) scale(${mirrored ? -1 : 1} 1) translate(${-w / 2} ${-h / 2})`,
    );
    inner.setAttribute('width', String(w));
    inner.setAttribute('height', String(h));
    g.appendChild(inner);
    outer.appendChild(g);
    holder.appendChild(outer);
    await pdf.svg(outer, { x: cx - d / 2, y: cy - d / 2, width: d, height: d });
  } finally {
    holder.remove();
  }
}

/** Alle Elemente in Zeichenreihenfolge: Flächen, Linien, Schilder, Texte. */
export async function drawFeatures(pdf: jsPDF, features: Feature[], f: Frame) {
  const of = (k: string) => features.filter((x) => x.get('kind') === k);
  for (const x of of('area'))
    drawArea(
      pdf,
      x.getProperties() as AreaProps,
      (x.getGeometry() as Polygon).getCoordinates()[0]!,
      f,
    );
  for (const x of of('line'))
    drawLine(
      pdf,
      x.getProperties() as LineProps,
      (x.getGeometry() as LineString).getCoordinates(),
      f,
    );
  for (const x of of('signLine')) {
    const p = x.getProperties() as SignLineProps;
    const coords = (x.getGeometry() as LineString).getCoordinates();
    if (p.showLine) {
      pdf.setDrawColor(p.color ?? '#1c1c1c');
      pdf.setLineWidth(0.25);
      pdf.setLineDashPattern([1.5, 1], 0);
      path(pdf, coords.map(f.toPaper), false, 'S');
      pdf.setLineDashPattern([], 0);
    }
    for (const s of signLineSigns(p, coords)) await drawSign(pdf, s.props, s.center, f);
  }
  for (const x of of('point')) {
    const p = x.getProperties() as PointProps;
    const c = f.toPaper((x.getGeometry() as Point).getCoordinates());
    const r = Math.max(0.6, f.mm((p.sizeM ?? 0.8) / 2));
    pdf.setFillColor(p.color ?? '#d32f2f');
    pdf.setDrawColor('#ffffff');
    pdf.setLineWidth(0.2);
    pdf.circle(c[0], c[1], r, 'FD');
    if (p.label) label(pdf, p.label, [c[0], c[1] + r + 2]);
  }
  for (const x of of('sign'))
    await drawSign(
      pdf,
      x.getProperties() as SignProps,
      (x.getGeometry() as Point).getCoordinates(),
      f,
    );
  for (const x of of('text'))
    drawText(
      pdf,
      x.getProperties() as TextProps,
      f.toPaper((x.getGeometry() as Point).getCoordinates()),
      f,
    );
  pdf.setFont('helvetica', 'normal');
}
