/** Papierformate in mm (Hochformat: Breite × Höhe). */
export const PAPER_SIZES_MM = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
} as const;

export type Paper = keyof typeof PAPER_SIZES_MM;

/** Voreinstellung der Druckauflösung je Format (Research.md §1). */
export function defaultDpi(paper: Paper): number {
  return paper === 'A4' || paper === 'A3' ? 300 : paper === 'A2' ? 200 : 150;
}

export const PAGE_MARGIN_MM = 10;

export interface ExportPageInput {
  paper: Paper;
  landscape: boolean;
  /** Maßstabszahl N für 1:N */
  scale: number;
  dpi: number;
  /** Breitengrad der Bereichsmitte (für die Web-Mercator-Verzerrung) */
  centerLat: number;
}

export interface ExportPage {
  pageMm: [number, number];
  /** Kartenrahmen auf dem Papier (mm, Ursprung oben links) */
  frameMm: { x: number; y: number; w: number; h: number };
  /** Größe des Rahmens in echten Metern am Boden */
  frameGroundM: [number, number];
  /** Größe des Rahmens in EPSG:3857-Einheiten */
  frame3857: [number, number];
  /** Pixelgröße des Hintergrundbildes */
  px: [number, number];
  /** EPSG:3857-Einheiten pro Pixel beim Rendern (quadratische Pixel) */
  resolution3857: number;
  /**
   * Zu rendernde Pixel. Wegen der ungleichen Mercator-Streckung weicht die Zeilenzahl minimal von px[1]
   * ab; das Bild wird beim Einsetzen ins PDF auf die Rahmenhöhe gebracht.
   */
  renderPx: [number, number];
}

const E2 = 0.00669437999014; // WGS84: Exzentrizität²

/**
 * Web-Mercator (EPSG:3857) rechnet mit Kugelformeln auf WGS84-Koordinaten. Gegenüber echten Metern
 * auf dem Ellipsoid ist die Streckung in Ost-West- und Nord-Süd-Richtung verschieden (~0,25 % in
 * Deutschland). Für einen exakten Maßstab 1:N rechnen wir beide Richtungen getrennt.
 */
export function mercatorScaleX(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  return Math.sqrt(1 - E2 * Math.sin(phi) ** 2) / Math.cos(phi);
}

export function mercatorScaleY(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  return (1 - E2 * Math.sin(phi) ** 2) ** 1.5 / ((1 - E2) * Math.cos(phi));
}

export function exportPage({
  paper,
  landscape,
  scale,
  dpi,
  centerLat,
}: ExportPageInput): ExportPage {
  if (!Number.isFinite(scale) || scale < 50 || scale > 10000)
    throw new Error('Maßstab außerhalb 1:50 … 1:10000');
  const [a, b] = PAPER_SIZES_MM[paper];
  const pageMm: [number, number] = landscape ? [b, a] : [a, b];
  const frameMm = {
    x: PAGE_MARGIN_MM,
    y: PAGE_MARGIN_MM,
    w: pageMm[0] - 2 * PAGE_MARGIN_MM,
    h: pageMm[1] - 2 * PAGE_MARGIN_MM,
  };
  const frameGroundM: [number, number] = [(frameMm.w * scale) / 1000, (frameMm.h * scale) / 1000];
  const frame3857: [number, number] = [
    frameGroundM[0] * mercatorScaleX(centerLat),
    frameGroundM[1] * mercatorScaleY(centerLat),
  ];
  const px: [number, number] = [
    Math.round((frameMm.w / 25.4) * dpi),
    Math.round((frameMm.h / 25.4) * dpi),
  ];
  const resolution3857 = frame3857[0] / px[0];
  const renderPx: [number, number] = [px[0], Math.round(frame3857[1] / resolution3857)];
  return { pageMm, frameMm, frameGroundM, frame3857, px, resolution3857, renderPx };
}

/** Zerlegt ein Bild in Teilbilder von höchstens `max` × `max` Pixeln (Canvas-Grenzen der Browser). */
export function chunks(width: number, height: number, max = 2048) {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let y = 0; y < height; y += max) {
    for (let x = 0; x < width; x += max) {
      out.push({ x, y, w: Math.min(max, width - x), h: Math.min(max, height - y) });
    }
  }
  return out;
}

/** „Schöne“ Länge für die Maßstabsleiste (1, 2, 5 × 10^n Meter), höchstens `maxM`. */
export function niceLength(maxM: number): number {
  const p = 10 ** Math.floor(Math.log10(maxM));
  for (const m of [5, 2, 1]) if (m * p <= maxM) return m * p;
  return p;
}
