import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import type Feature from 'ol/Feature';
import { chunks, defaultDpi, exportPage, niceLength } from '@easyvzp/shared';
import { createBackgroundRenderer } from './renderBackground';
import { drawFeatures } from './drawFeatures';
import { fitText } from './fitText';
import {
  areaFrame,
  type ExportArea,
  type ExportSettings,
  type LegendEntry,
  type PlanMeta,
  type OverviewRow,
} from './model';
import { signById, signSvg } from '../catalog';
import { toUtm32 } from '../map/proj';
import { overlayLayer, type Overlay } from '../map/overlay';
import type { Basemap } from '../map/layers';
import i18n, { locale } from '../i18n';

const t = (k: string, o: Record<string, unknown> = {}) => i18n.t(`pdf.${k}`, o);

export interface Company {
  companyName?: string;
  vatId?: string;
  approvalNumber?: string;
  email?: string;
  startAddress?: string;
  /** Startort neuer Kartenpläne [Länge, Breite] */
  startCenter?: [number, number];
  /** Beschreibung im Schriftfeld, wenn der Plan keine eigene hat */
  defaultDescription?: string;
  /** Größe neu gesetzter Schilder (Meter) */
  signSizeM?: number;
}

export interface ExportJob {
  /** Luftbildkachel fehlte (Landesdienst gestört); das PDF hat dort eine weiße Fläche */
  onTileError?: () => void;
  areas: ExportArea[];
  background: Basemap | 'blank';
  /** kalibrierter Lageplan (sichtbar), wird mit dem Hintergrund gerastert */
  overlay?: { overlay: Overlay; img: HTMLImageElement };
  features: Feature[];
  /** Elemente eines Blatts (Ebenenauswahl); ohne = alle `features` */
  pageFeatures?: (area: ExportArea) => Feature[];
  /** Legende je Blatt (nur dort gedruckte Zeichen); ohne = `legend` */
  pageLegend?: (area: ExportArea) => LegendEntry[];
  settings: ExportSettings;
  planName: string;
  projectName: string;
  meta: PlanMeta;
  responsibleName?: string;
  company: Company;
  /** Bilder als Data-URL (PNG/JPEG) */
  logo?: string;
  signature?: string;
  legend: LegendEntry[];
  overview: OverviewRow[];
  attribution: (area: ExportArea) => Promise<string>;
  /** wird als XMP-Metadaten eingebettet (Plan-JSON) */
  snapshot: unknown;
  onProgress?: (done: number, total: number) => void;
}

type Box = { x: number; y: number; w: number; h: number };
const DATE: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };
const fmtDate = (d?: string) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(locale(), DATE) : '';

export async function exportPdf(job: ExportJob): Promise<Blob> {
  if (job.areas.length === 0) throw new Error(i18n.t('prototype.noArea'));
  let pdf: jsPDF | undefined;
  const pages = job.areas.length + (job.settings.overview && job.overview.length ? 1 : 0);
  const images = {
    logo: job.settings.logo && job.logo ? await imageSize(job.logo) : null,
    signature: job.settings.signature && job.signature ? await imageSize(job.signature) : null,
  };
  for (const [index, area] of job.areas.entries()) {
    const dpi = job.settings.dpi ?? defaultDpi(area.paper);
    const page = exportPage({ ...area, dpi, centerLat: area.center[1] });
    const orientation = area.landscape ? 'landscape' : 'portrait';
    if (!pdf) pdf = new jsPDF({ unit: 'mm', format: page.pageMm, orientation, compress: true });
    else pdf.addPage(page.pageMm, orientation);
    await drawMapPage(pdf, job, area, page, index, pages, images, (d, n) =>
      job.onProgress?.(index * 100 + (d / n) * 100, job.areas.length * 100),
    );
  }
  if (pages > job.areas.length) {
    pdf!.addPage('a4', 'portrait');
    await drawOverview(pdf!, job, pages);
  }
  pdf!.setProperties({
    title: job.planName,
    subject: `${job.projectName} – ${t('subject')}`,
    creator: 'EasyVZP',
  });
  // Plan-JSON für späteres Wiederöffnen/Nachvollziehen (XMP, von jsPDF XML-maskiert)
  pdf!.addMetadata(JSON.stringify(job.snapshot), 'urn:easyvzp:plan:1');
  return pdf!.output('blob');
}

async function drawMapPage(
  pdf: jsPDF,
  job: ExportJob,
  area: ExportArea,
  page: ReturnType<typeof exportPage>,
  index: number,
  pages: number,
  images: { logo: Img | null; signature: Img | null },
  progress: (d: number, n: number) => void,
) {
  const { frameMm: f } = page;
  const { center, w: W, h: H, rotationRad: r } = areaFrame(area);
  const res = page.resolution3857;
  const [cos, sin] = [Math.cos(r), Math.sin(r)];

  // 1) Hintergrund in Teilbildern (Raster), gedreht wie der Bereich
  const [rw, rh] = page.renderPx;
  const raster = job.background !== 'blank' || !!job.overlay;
  const parts = raster ? chunks(rw, rh) : [];
  const renderer = raster
    ? await createBackgroundRenderer(
        job.background,
        res,
        job.settings.dpi ?? defaultDpi(area.paper),
        r,
        job.overlay && overlayLayer(job.overlay.overlay, job.overlay.img),
        job.onTileError,
      )
    : null;
  try {
    for (const [i, c] of parts.entries()) {
      progress(i, parts.length);
      const ux = (c.x + c.w / 2 - rw / 2) * res;
      const uy = (rh / 2 - c.y - c.h / 2) * res;
      const canvas = await renderer!.render(
        [center[0] + ux * cos - uy * sin, center[1] + ux * sin + uy * cos],
        c.w,
        c.h,
      );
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
  progress(1, 1);

  // 2) Elemente als Vektor, auf den Kartenrahmen zugeschnitten
  const toPaper = ([x, y]: number[]): [number, number] => {
    const [dx, dy] = [x! - center[0], y! - center[1]];
    const u = dx * cos + dy * sin;
    const v = -dx * sin + dy * cos;
    return [f.x + f.w / 2 + (u / W) * f.w, f.y + f.h / 2 - (v / H) * f.h];
  };
  pdf.saveGraphicsState();
  pdf.rect(f.x, f.y, f.w, f.h, null);
  pdf.clip();
  pdf.discardPath();
  await drawFeatures(pdf, job.pageFeatures?.(area) ?? job.features, {
    toPaper,
    mm: (m) => (m * 1000) / area.scale,
    mm3857: (d) => (d / W) * f.w,
    rotationDeg: area.rotation,
  });
  pdf.restoreGraphicsState();

  // 3) Rahmen, Nordpfeil, Quellenvermerk, Schriftfeld und Legende
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.3);
  pdf.setLineDashPattern([], 0);
  pdf.rect(f.x, f.y, f.w, f.h, 'S');
  drawNorthArrow(pdf, f.x + f.w - 10, f.y + 10, area.rotation);
  const attr = await job.attribution(area);
  if (attr) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(f.x, f.y + f.h - 4, pdf.getTextWidth(attr) + 3, 4, 'F');
    pdf.setTextColor(60);
    pdf.text(attr, f.x + 1.5, f.y + f.h - 1.2);
  }
  const tb = drawTitleBlock(pdf, job, area, f, toUtm32(center), index, pages, images);
  const legend = job.pageLegend?.(area) ?? job.legend;
  if (job.settings.legend && legend.length) await drawLegend(pdf, legend, tb, f);
}

function drawNorthArrow(pdf: jsPDF, cx: number, cy: number, rotationDeg: number) {
  const t = (rotationDeg * Math.PI) / 180;
  const p = (x: number, y: number): [number, number] => [
    cx + x * Math.cos(t) - y * Math.sin(t),
    cy + x * Math.sin(t) + y * Math.cos(t),
  ];
  pdf.setFillColor(255, 255, 255);
  pdf.circle(cx, cy, 6.5, 'F');
  const [top, left, right, mid] = [p(0, -5), p(-2.5, 3), p(2.5, 3), p(0, 1.5)];
  pdf.setFillColor(20, 20, 20);
  pdf.triangle(...top, ...left, ...mid, 'F');
  pdf.setDrawColor(20);
  pdf.setLineWidth(0.2);
  pdf.triangle(...top, ...right, ...mid, 'S');
  const n = p(0, -6.8);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.5);
  pdf.setTextColor(20);
  pdf.text('N', n[0], n[1], { align: 'center', baseline: 'middle' });
}

type Img = { url: string; w: number; h: number };
function imageSize(url: string): Promise<Img> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve({ url, w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = () => reject(new Error(i18n.t('export.errImage')));
    i.src = url;
  });
}
function placeImage(pdf: jsPDF, img: Img, b: Box) {
  const k = Math.min(b.w / img.w, b.h / img.h);
  const [w, h] = [img.w * k, img.h * k];
  pdf.addImage(
    img.url,
    img.url.startsWith('data:image/png') ? 'PNG' : 'JPEG',
    b.x + (b.w - w) / 2,
    b.y + (b.h - h) / 2,
    w,
    h,
  );
}

/** Feld mit kleiner Überschrift und Wert (eine Zeile, zu lange Werte werden gekürzt). */
/** Zelle mit Beschriftung; der Wert wird eingepasst (kleiner, umbrochen, notfalls mit „…“). */
function cell(pdf: jsPDF, b: Box, label: string, value: string, size = 8) {
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.setTextColor(110);
  pdf.text(label, b.x + 1.2, b.y + 2.3);
  pdf.setFont('helvetica', size >= 8.5 ? 'bold' : 'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(0);
  const fit = fitText(pdf, value || '–', b.w - 2.4, b.h - 3.2, size);
  fit.lines.forEach((l, i) => pdf.text(l, b.x + 1.2, b.y + 2.8 + (i + 1) * fit.lineH));
}

const TB_W = 120;

/** Schriftfeld unten rechts; gibt seinen Rahmen zurück (für die Legende darüber). */
function drawTitleBlock(
  pdf: jsPDF,
  job: ExportJob,
  area: ExportArea,
  f: Box,
  [e, n]: number[],
  index: number,
  pages: number,
  images: { logo: Img | null; signature: Img | null },
): Box {
  const m = job.meta;
  const revs = (m.revisions ?? []).slice(-3);
  const ROW = 9;
  const REV = 4.2;
  const headH = 15;
  const revH = revs.length ? REV * (revs.length + 1) : 0;
  const respH = 14;
  const h = headH + ROW * 5 + revH + respH;
  const b: Box = { x: f.x + f.w - TB_W - 3, y: f.y + f.h - h - 3, w: TB_W, h };
  const half = TB_W / 2;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.25);
  pdf.rect(b.x, b.y, b.w, b.h, 'FD');
  let y = b.y;
  const hline = (yy: number) => pdf.line(b.x, yy, b.x + b.w, yy);

  // Firmenkopf
  const c = job.company;
  let tx = b.x + 1.5;
  if (images.logo) {
    placeImage(pdf, images.logo, { x: b.x + 1.5, y: y + 1.5, w: 28, h: headH - 3 });
    tx = b.x + 32;
  }
  pdf.setTextColor(0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text(c.companyName || '', tx, y + 4.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(6.5);
  const firm = [
    c.email,
    c.vatId && `${t('vatId')} ${c.vatId}`,
    c.approvalNumber && `${t('approval')} ${c.approvalNumber}`,
  ].filter(Boolean) as string[];
  firm.forEach((l, i) => pdf.text(l, tx, y + 8 + i * 2.8));
  y += headH;
  hline(y);

  const row = (l1: string, v1: string, l2: string, v2: string, s1 = 8, s2 = 8) => {
    cell(pdf, { x: b.x, y, w: half, h: ROW }, l1, v1, s1);
    cell(pdf, { x: b.x + half, y, w: half, h: ROW }, l2, v2, s2);
    pdf.line(b.x + half, y, b.x + half, y + ROW);
    y += ROW;
    hline(y);
  };
  row(t('plan'), job.planName, t('project'), job.projectName, 9, 8);
  row(t('address'), m.address ?? '', t('client'), m.client ?? '');
  const period =
    m.periodFrom || m.periodTo ? `${fmtDate(m.periodFrom)} – ${fmtDate(m.periodTo)}` : '';
  row(
    t('period'),
    period,
    t('description'),
    m.description || job.company.defaultDescription || '',
    8,
    6,
  );
  row(
    t('scaleFormat'),
    `1 : ${area.scale.toLocaleString(locale())}   ${area.paper} ${t(area.landscape ? 'landscape' : 'portrait')}`,
    t('centre'),
    `E ${e!.toLocaleString(locale())}  N ${n!.toLocaleString(locale())}`,
    8,
    7.5,
  );
  // Maßstabsleiste | Datum, Version, Blatt
  cell(pdf, { x: b.x, y, w: half, h: ROW }, t('scaleBar'), ' ');
  drawScaleBar(pdf, b.x + 1.5, y + 4.2, area.scale, half - 8);
  cell(
    pdf,
    { x: b.x + half, y, w: half, h: ROW },
    t('dateVersionSheet'),
    `${fmtDate(m.drawingDate) || new Date().toLocaleDateString(locale(), DATE)} · ${m.version || '1'} · ${index + 1}/${pages}`,
    7.5,
  );
  pdf.line(b.x + half, y, b.x + half, y + ROW);
  y += ROW;
  hline(y);

  if (revs.length) {
    const cols = [0, 10, 28, 95, TB_W];
    pdf.setFontSize(5.5);
    pdf.setTextColor(110);
    [t('rev'), t('revDate'), t('revText'), t('revName')].forEach((t, i) =>
      pdf.text(t, b.x + cols[i]! + 1.2, y + 3),
    );
    pdf.setTextColor(0);
    pdf.setFontSize(6.5);
    revs.forEach((r, k) => {
      const ry = y + REV * (k + 2) - 1.2;
      const fit = (t: string, w: number) => (pdf.splitTextToSize(t, w - 2) as string[])[0] ?? '';
      [r.index, fmtDate(r.date), r.text, r.author].forEach((t, i) =>
        pdf.text(fit(t, cols[i + 1]! - cols[i]!), b.x + cols[i]! + 1.2, ry),
      );
    });
    y += revH;
    hline(y);
  }

  cell(pdf, { x: b.x, y, w: half, h: respH }, t('responsible'), job.responsibleName ?? '');
  pdf.setFontSize(5.5);
  pdf.setTextColor(110);
  pdf.text(t('signature'), b.x + half + 1.2, y + 2.3);
  if (images.signature)
    placeImage(pdf, images.signature, { x: b.x + half + 2, y: y + 3, w: half - 4, h: respH - 4 });
  pdf.line(b.x + half, y, b.x + half, y + respH);
  return b;
}

function drawScaleBar(pdf: jsPDF, x: number, y: number, scale: number, maxMm: number) {
  const lengthM = niceLength((maxMm * scale) / 1000);
  const lenMm = (lengthM * 1000) / scale;
  const seg = lenMm / 4;
  pdf.setLineWidth(0.15);
  pdf.setDrawColor(0);
  for (let i = 0; i < 4; i++) {
    pdf.setFillColor(i % 2 ? '#ffffff' : '#000000');
    pdf.rect(x + i * seg, y, seg, 1.2, 'FD');
  }
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.setTextColor(0);
  pdf.text('0', x, y + 3.6, { align: 'center' });
  pdf.text(`${lengthM / 2} m`, x + lenMm / 2, y + 3.6, { align: 'center' });
  pdf.text(`${lengthM} m`, x + lenMm, y + 3.6, { align: 'center' });
}

/** Legende über dem Schriftfeld: Symbol + Bezeichnung, bei Bedarf zweispaltig. */
async function drawLegend(pdf: jsPDF, entries: LegendEntry[], tb: Box, f: Box) {
  const ROW = 5.5;
  const room = Math.floor((tb.y - f.y - 20) / ROW) - 1;
  if (room < 1) return;
  const cols = entries.length > room ? 2 : entries.length > 8 ? 2 : 1;
  const rows = Math.min(room, Math.ceil(entries.length / cols));
  const shown = entries.slice(0, rows * cols);
  const h = 5 + rows * ROW + 1;
  const b: Box = { x: tb.x, y: tb.y - h - 2, w: tb.w, h };
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.25);
  pdf.rect(b.x, b.y, b.w, b.h, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.setTextColor(0);
  pdf.text(
    entries.length > shown.length
      ? t('legendPartial', { shown: shown.length, total: entries.length })
      : t('legend'),
    b.x + 1.5,
    b.y + 3.5,
  );
  const colW = b.w / cols;
  for (const [i, e] of shown.entries()) {
    const x = b.x + Math.floor(i / rows) * colW + 1.5;
    const y = b.y + 5 + (i % rows) * ROW;
    const sym: Box = { x, y: y + 0.4, w: 7, h: ROW - 0.8 };
    if (e.signId) {
      const s = signById(e.signId);
      if (s) {
        const k = Math.min(sym.w / s.width, sym.h / s.height);
        await pdf.svg(svgElement(await signSvg(s, e.text)), {
          x: sym.x + (sym.w - s.width * k) / 2,
          y: sym.y + (sym.h - s.height * k) / 2,
          width: s.width * k,
          height: s.height * k,
        });
      }
    } else if (e.line) {
      const my = sym.y + sym.h / 2;
      pdf.setLineWidth(1);
      if (e.line.style === 'barrier') {
        pdf.setDrawColor('#ffffff');
        pdf.line(sym.x, my, sym.x + sym.w, my);
        pdf.setDrawColor('#d32f2f');
        pdf.setLineDashPattern([1, 1], 0);
      } else pdf.setDrawColor(e.line.color);
      if (e.line.style === 'roadMarking') pdf.setLineDashPattern([2, 1.5], 0);
      pdf.line(sym.x, my, sym.x + sym.w, my);
      pdf.setLineDashPattern([], 0);
      if (e.line.style === 'guardrail') {
        pdf.setLineWidth(0.3);
        pdf.setDrawColor('#ffffff');
        pdf.line(sym.x, my, sym.x + sym.w, my);
      }
    } else if (e.point) {
      pdf.setFillColor(e.point.color);
      pdf.circle(sym.x + sym.w / 2, sym.y + sym.h / 2, 1.4, 'F');
    } else if (e.area) {
      pdf.setLineWidth(0.3);
      pdf.setDrawColor(e.area.color);
      if (e.area.fill === 'hatch')
        for (let d = 0; d < sym.w; d += 1.2)
          pdf.line(
            sym.x + d,
            sym.y + sym.h,
            sym.x + Math.min(sym.w, d + sym.h),
            sym.y + Math.max(0, sym.h - (sym.w - d)),
          );
      pdf.rect(sym.x, sym.y, sym.w, sym.h, 'S');
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(0);
    const label = (pdf.splitTextToSize(e.label, colW - 12) as string[])[0] ?? '';
    pdf.text(label, x + 9, y + ROW / 2 + 0.9);
  }
}

function svgElement(svg: string): SVGSVGElement {
  // svg2pdf braucht ein im DOM hängendes Element nicht zwingend; geparst reicht
  return new DOMParser().parseFromString(svg, 'image/svg+xml')
    .documentElement as unknown as SVGSVGElement;
}

/** Letzte Seite: Schilderübersicht als Tabelle (A4 hoch). */
async function drawOverview(pdf: jsPDF, job: ExportJob, pages: number) {
  const x = 15;
  let y = 20;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(0);
  pdf.text(t('overview'), x, y);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`${job.projectName} – ${job.planName}`, x, y + 6);
  y += 14;
  const cols = [x, x + 18, x + 150, 195];
  const head = () => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.text(t('image'), cols[0]! + 1, y + 4);
    pdf.text(t('element'), cols[1]! + 1, y + 4);
    pdf.text(t('quantity'), cols[3]! - 1, y + 4, { align: 'right' });
    pdf.setLineWidth(0.3);
    pdf.line(x, y + 6, 195, y + 6);
    y += 7;
  };
  head();
  for (const r of job.overview) {
    const rh = r.signId ? 12 : 7;
    if (y + rh > 280) {
      pdf.addPage('a4', 'portrait');
      y = 20;
      head();
    }
    const s = r.signId ? signById(r.signId) : undefined;
    if (s) {
      const k = Math.min(14 / s.width, 10 / s.height);
      await pdf.svg(svgElement(await signSvg(s, r.text)), {
        x: cols[0]! + 1 + (14 - s.width * k) / 2,
        y: y + 1 + (10 - s.height * k) / 2,
        width: s.width * k,
        height: s.height * k,
      });
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.text(
      (pdf.splitTextToSize(r.label, 125) as string[])[0] ?? '',
      cols[1]! + 1,
      y + rh / 2 + 1,
    );
    pdf.text(r.quantity, cols[3]! - 1, y + rh / 2 + 1, { align: 'right' });
    pdf.setLineWidth(0.1);
    pdf.setDrawColor(180);
    pdf.line(x, y + rh, 195, y + rh);
    pdf.setDrawColor(0);
    y += rh;
  }
  pdf.setFontSize(7);
  pdf.setTextColor(110);
  pdf.text(t('appendix', { n: pages - 1 }), x, 290);
}
