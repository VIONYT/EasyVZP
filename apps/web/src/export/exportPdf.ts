import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import type Feature from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import { toLonLat } from 'ol/proj';
import { chunks, exportPage, niceLength, type Paper } from '@easyvzp/shared';
import { createBackgroundRenderer } from './renderBackground';
import { signById, signSvg } from '../catalog';
import { toUtm32 } from '../map/proj';
import type { Basemap } from '../map/layers';

export interface ExportInput {
  center: [number, number]; // EPSG:3857
  paper: Paper;
  landscape: boolean;
  scale: number;
  dpi: number;
  background: Basemap | 'blank';
  attribution: string;
  title: string;
  features: Feature[];
  onProgress?: (done: number, total: number) => void;
}

export async function exportPdf(input: ExportInput): Promise<Blob> {
  const { center, paper, landscape, scale, dpi, background, features } = input;
  const lat = toLonLat(center)[1]!;
  const page = exportPage({ paper, landscape, scale, dpi, centerLat: lat });
  const { frameMm: f } = page;
  const [W, H] = page.frame3857;
  const left = center[0] - W / 2;
  const top = center[1] + H / 2;
  const res = page.resolution3857;

  const pdf = new jsPDF({
    unit: 'mm',
    format: page.pageMm,
    orientation: landscape ? 'landscape' : 'portrait',
  });

  // 1) Hintergrund in Teilbildern (Raster)
  const [rw, rh] = page.renderPx;
  const parts = background === 'blank' ? [] : chunks(rw, rh);
  const renderer =
    background === 'blank' ? null : await createBackgroundRenderer(background, res, dpi);
  try {
    for (const [i, c] of parts.entries()) {
      input.onProgress?.(i, parts.length);
      const cx = left + (c.x + c.w / 2) * res;
      const cy = top - (c.y + c.h / 2) * res;
      const canvas = await renderer!.render([cx, cy], c.w, c.h);
      pdf.addImage(
        canvas.toDataURL('image/jpeg', 0.9),
        'JPEG',
        f.x + (c.x / rw) * f.w,
        f.y + (c.y / rh) * f.h,
        (c.w / rw) * f.w,
        (c.h / rh) * f.h,
      );
    }
  } finally {
    renderer?.dispose();
  }
  input.onProgress?.(1, 1);

  // 2) Elemente als Vektor, auf den Kartenrahmen zugeschnitten
  const toPaper = ([x, y]: number[]): [number, number] => [
    f.x + ((x! - left) / W) * f.w,
    f.y + ((top - y!) / H) * f.h,
  ];
  const mm = (groundM: number) => (groundM * 1000) / scale;

  pdf.saveGraphicsState();
  pdf.rect(f.x, f.y, f.w, f.h, null);
  pdf.clip();
  pdf.discardPath();
  for (const feature of features) {
    if (feature.get('kind') === 'line') {
      const pts = (feature.getGeometry() as LineString).getCoordinates().map(toPaper);
      const w = mm(feature.get('widthM') as number);
      const lines = pts.slice(1).map(([x, y], k) => [x - pts[k]![0], y - pts[k]![1]]);
      pdf.setLineCap('butt');
      pdf.setLineWidth(w);
      pdf.setDrawColor(255, 255, 255);
      pdf.lines(lines, pts[0]![0], pts[0]![1], [1, 1], 'S');
      pdf.setDrawColor(211, 47, 47);
      pdf.setLineDashPattern([mm(1.5), mm(1.5)], 0);
      pdf.lines(lines, pts[0]![0], pts[0]![1], [1, 1], 'S');
      pdf.setLineDashPattern([], 0);
    }
  }
  for (const feature of features) {
    if (feature.get('kind') !== 'sign') continue;
    const sign = signById(feature.get('signId') as string);
    if (!sign) continue;
    const [x, y] = toPaper((feature.getGeometry() as Point).getCoordinates());
    const size = mm(feature.get('sizeM') as number);
    const k = size / Math.max(sign.width, sign.height);
    const [w, h] = [sign.width * k, sign.height * k];
    await drawSvg(pdf, await signSvg(sign), x - w / 2, y - h / 2, w, h);
  }
  pdf.restoreGraphicsState();

  // 3) Rahmen, Nordpfeil, Quellenvermerk, Schriftfeld (alles Vektor/Text)
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.3);
  pdf.rect(f.x, f.y, f.w, f.h, 'S');
  drawNorthArrow(pdf, f.x + f.w - 12, f.y + 6);
  pdf.setFontSize(6);
  pdf.setFillColor(255, 255, 255);
  const attr = input.attribution;
  pdf.rect(f.x, f.y + f.h - 4, pdf.getTextWidth(attr) + 3, 4, 'F');
  pdf.setTextColor(60);
  pdf.text(attr, f.x + 1.5, f.y + f.h - 1.2);
  drawTitleBlock(pdf, input, f, center, scale);

  return pdf.output('blob');
}

async function drawSvg(pdf: jsPDF, svg: string, x: number, y: number, w: number, h: number) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-100000px;top:0';
  holder.innerHTML = svg;
  document.body.appendChild(holder);
  try {
    await pdf.svg(holder.querySelector('svg')!, { x, y, width: w, height: h });
  } finally {
    holder.remove();
  }
}

function drawNorthArrow(pdf: jsPDF, x: number, y: number) {
  pdf.setFillColor(255, 255, 255);
  pdf.circle(x + 4, y + 6, 6, 'F');
  pdf.setFillColor(20, 20, 20);
  pdf.triangle(x + 4, y + 1, x + 1.5, y + 9, x + 4, y + 7.5, 'F');
  pdf.setDrawColor(20);
  pdf.setLineWidth(0.2);
  pdf.triangle(x + 4, y + 1, x + 6.5, y + 9, x + 4, y + 7.5, 'S');
  pdf.setFontSize(7);
  pdf.setTextColor(20);
  pdf.text('N', x + 4, y + 12.5, { align: 'center' });
}

function drawTitleBlock(
  pdf: jsPDF,
  input: ExportInput,
  f: { x: number; y: number; w: number; h: number },
  center: [number, number],
  scale: number,
) {
  const bw = 90;
  const rowH = 8;
  const rows = 5;
  const bh = rows * rowH;
  const bx = f.x + f.w - bw - 4;
  const by = f.y + f.h - bh - 4;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.25);
  pdf.rect(bx, by, bw, bh, 'FD');
  for (let r = 1; r < rows; r++) pdf.line(bx, by + r * rowH, bx + bw, by + r * rowH);
  pdf.line(bx + bw / 2, by + rowH, bx + bw / 2, by + bh);

  const label = (t: string, x: number, y: number) => {
    pdf.setFontSize(5.5);
    pdf.setTextColor(110);
    pdf.text(t, x + 1.5, y + 2.5);
  };
  const value = (t: string, x: number, y: number, size = 8) => {
    pdf.setFontSize(size);
    pdf.setTextColor(0);
    pdf.text(t, x + 1.5, y + 6.3);
  };
  const [e, n] = toUtm32(center);
  const half = bw / 2;

  label('Plan', bx, by);
  value(input.title, bx, by, 9);
  label('Maßstab', bx, by + rowH);
  value(`1 : ${scale.toLocaleString('de-DE')}`, bx, by + rowH);
  label('Format', bx + half, by + rowH);
  value(`${input.paper} ${input.landscape ? 'quer' : 'hoch'}`, bx + half, by + rowH);
  label('Mitte (UTM 32, ETRS89)', bx, by + 2 * rowH);
  value(`E ${e.toLocaleString('de-DE')}`, bx, by + 2 * rowH, 7.5);
  label('', bx + half, by + 2 * rowH);
  value(`N ${n.toLocaleString('de-DE')}`, bx + half, by + 2 * rowH, 7.5);
  label('Datum', bx, by + 3 * rowH);
  value(new Date().toLocaleDateString('de-DE'), bx, by + 3 * rowH);
  label('Auflösung Hintergrund', bx + half, by + 3 * rowH);
  value(`${input.dpi} dpi`, bx + half, by + 3 * rowH);
  label('Maßstabsleiste', bx, by + 4 * rowH);
  drawScaleBar(pdf, bx + 1.5, by + 4 * rowH + 4.2, scale, bw - 6);
}

function drawScaleBar(pdf: jsPDF, x: number, y: number, scale: number, maxMm: number) {
  const lengthM = niceLength((maxMm * scale) / 1000);
  const lenMm = (lengthM * 1000) / scale;
  const seg = lenMm / 4;
  pdf.setLineWidth(0.15);
  for (let i = 0; i < 4; i++) {
    pdf.setFillColor(i % 2 ? 255 : 0, i % 2 ? 255 : 0, i % 2 ? 255 : 0);
    pdf.rect(x + i * seg, y, seg, 1.2, 'FD');
  }
  pdf.setFontSize(5.5);
  pdf.setTextColor(0);
  pdf.text('0', x, y + 3.6, { align: 'center' });
  pdf.text(`${lengthM / 2} m`, x + lenMm / 2, y + 3.6, { align: 'center' });
  pdf.text(`${lengthM} m`, x + lenMm, y + 3.6, { align: 'center' });
}
