import type Feature from 'ol/Feature';
import { parseSub, signById, signSvg } from '../catalog';

/** Ein Bestandteil der Schildgrafik in Blockeinheiten (längere Seite = 1, Mitte = 0, y nach oben). */
export interface GraphicItem {
  kind: 'fill' | 'stroke';
  color: string; // #rrggbb
  rings: number[][][];
  nonzero?: boolean;
  width?: number;
}

const GRID = 300; // y-Raster der Füllungen: höchstens so viele SOLID-Streifen je Fläche

const hex = (rgb: string) => {
  const m = rgb.startsWith('rgb') ? rgb.match(/\d+(\.\d+)?/g) : null;
  return m && m.length >= 3
    ? '#' +
        m
          .slice(0, 3)
          .map((v) => Math.round(+v).toString(16).padStart(2, '0'))
          .join('')
    : undefined;
};

/**
 * Schilder-SVG in Flächen und Linien zerlegen, in Malreihenfolge. Braucht den Browser: Pfade werden über
 * getPointAtLength abgetastet, Transformationen und CSS über getScreenCTM/getComputedStyle aufgelöst.
 * Nicht übernommen: Clip-Pfade, Masken, Verläufe, <use> und <text>.
 */
export function signGraphic(svgText: string): GraphicItem[] {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svg = doc.documentElement as unknown as SVGSVGElement;
  if (svg.nodeName !== 'svg') return [];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;opacity:0;pointer-events:none';
  host.append(document.importNode(svg, true));
  document.body.append(host);
  try {
    const root = host.firstElementChild as SVGSVGElement;
    const vb = root.viewBox.baseVal;
    const [W, H] =
      vb && vb.width
        ? [vb.width, vb.height]
        : [root.width.baseVal.value, root.height.baseVal.value];
    if (!W || !H) return [];
    const [x0, y0] = vb && vb.width ? [vb.x, vb.y] : [0, 0];
    root.setAttribute('width', String(W)); // 1 px = 1 Nutzereinheit
    root.setAttribute('height', String(H));
    const k = 1 / Math.max(W, H);
    const step = Math.max(W, H) / 150; // ca. 4 mm bei 60 cm: genug für CAD, getPointAtLength ist langsam
    const rootInv = root.getScreenCTM()!.inverse();
    const items: GraphicItem[] = [];
    const shapes = root.querySelectorAll<SVGGeometryElement>(
      'path, rect, circle, ellipse, polygon, polyline, line',
    );
    for (const el of shapes) {
      if (el.closest('defs, clipPath, mask, symbol, pattern, marker, [display="none"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const m = rootInv.multiply(el.getScreenCTM()!);
      const len = el.getTotalLength();
      if (!(len > 0)) continue;
      // Abtasten; ein Sprung größer als der Schritt ist ein neuer Teilpfad (moveto)
      const rings: number[][][] = [];
      let ring: number[][] = [];
      let prev: DOMPoint | undefined;
      const n = Math.max(8, Math.ceil(len / step));
      for (let i = 0; i <= n; i++) {
        const p = el.getPointAtLength((len * i) / n);
        if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > (len / n) * 1.01 + 1e-6) {
          if (ring.length > 1) rings.push(ring);
          ring = [];
        }
        prev = p;
        const q = p.matrixTransform(m);
        ring.push([(q.x - x0 - W / 2) * k, (H / 2 - (q.y - y0)) * k]);
      }
      if (ring.length > 1) rings.push(ring);
      // Teile ganz außerhalb des Schilds (im SVG weggeschnitten) weglassen
      const [hw, hh] = [(W * k) / 2 + 1e-3, (H * k) / 2 + 1e-3];
      const inside = rings.filter((r) =>
        r.some(([x, y]) => Math.abs(x!) < hw && Math.abs(y!) < hh),
      );
      if (!inside.length) continue;
      const fill = cs.fill !== 'none' && +cs.fillOpacity > 0 ? hex(cs.fill) : undefined;
      if (fill)
        items.push({
          kind: 'fill',
          color: fill,
          nonzero: cs.fillRule !== 'evenodd',
          rings: inside.map((r) => r.map(([x, y]) => [x!, Math.round(y! * GRID) / GRID])),
        });
      const stroke = cs.stroke !== 'none' && +cs.strokeOpacity > 0 ? hex(cs.stroke) : undefined;
      const width = parseFloat(cs.strokeWidth) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) * k;
      if (stroke && width > 0) items.push({ kind: 'stroke', color: stroke, width, rings: inside });
    }
    return items;
  } finally {
    host.remove();
  }
}

const cache = new Map<string, GraphicItem[]>(); // Abtasten dauert je Schild bis ~1 s

/** Grafiken aller im Plan verwendeten Katalogschilder (eigene Tafeln behalten Umriss und Text). */
export async function signGraphics(features: Feature[]): Promise<Map<string, GraphicItem[]>> {
  const ids = new Set<string>();
  for (const f of features) {
    const p = f.getProperties();
    if (p.kind !== 'sign' && p.kind !== 'signLine') continue;
    ids.add(p.signId);
    for (const s of (p.subSigns as string[] | undefined) ?? []) ids.add(parseSub(s).id);
  }
  const out = new Map<string, GraphicItem[]>();
  for (const id of ids) {
    const sign = signById(id);
    if (!sign || sign.panel) continue;
    try {
      if (!cache.has(id)) cache.set(id, signGraphic(await signSvg(sign)));
      out.set(id, cache.get(id)!);
    } catch {
      // Grafik nicht ladbar: Block mit Umriss und Nummer
    }
  }
  return out;
}
