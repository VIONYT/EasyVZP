import { mercatorScaleX, mercatorScaleY } from './paper.js';

const R = 6378137;

/** Breitengrad zu einer EPSG:3857-Nordkoordinate. */
export const latFromY = (y: number) =>
  (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI);

type P = number[];

/** Strecke in echten Metern (Ellipsoid, x/y getrennt korrigiert; genau für Pläne bis einige km). */
export function segmentLength(a: P, b: P): number {
  const lat = latFromY((a[1]! + b[1]!) / 2);
  return Math.hypot((b[0]! - a[0]!) / mercatorScaleX(lat), (b[1]! - a[1]!) / mercatorScaleY(lat));
}

export function groundLength(coords: P[]): number {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) sum += segmentLength(coords[i - 1]!, coords[i]!);
  return sum;
}

/** Fläche eines Rings (EPSG:3857) in m² (Gaußsche Trapezformel in lokalen Metern). */
export function groundArea(ring: P[]): number {
  const lat = latFromY(ring.reduce((s, p) => s + p[1]!, 0) / ring.length);
  const [kx, ky] = [mercatorScaleX(lat), mercatorScaleY(lat)];
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    a += (p[0]! / kx) * (q[1]! / ky) - (q[0]! / kx) * (p[1]! / ky);
  }
  return Math.abs(a) / 2;
}

/** Richtungswinkel von a nach b in Grad (in echten Metern): 0 = Nord, im Uhrzeigersinn. */
export function bearing(a: P, b: P): number {
  const lat = latFromY((a[1]! + b[1]!) / 2);
  const dx = (b[0]! - a[0]!) / mercatorScaleX(lat);
  const dy = (b[1]! - a[1]!) / mercatorScaleY(lat);
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Punkt in Richtung `bearingDeg` (0 = Nord, Uhrzeigersinn) in `meters` echter Entfernung. */
export function pointAt(from: P, bearingDeg: number, meters: number): [number, number] {
  const lat = latFromY(from[1]!);
  const b = (bearingDeg * Math.PI) / 180;
  return [
    from[0]! + Math.sin(b) * meters * mercatorScaleX(lat),
    from[1]! + Math.cos(b) * meters * mercatorScaleY(lat),
  ];
}

/** Endpunkt so drehen, dass die Richtung auf ein Vielfaches von `stepDeg` fällt (Länge bleibt). */
export function snapToAngle(from: P, to: P, stepDeg = 15): [number, number] {
  const snapped = Math.round(bearing(from, to) / stepDeg) * stepDeg;
  return pointAt(from, snapped, segmentLength(from, to));
}

const fixed = (v: number, digits: number, locale: string) =>
  v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const formatMeters = (m: number, locale = 'de-DE') =>
  m >= 1000 ? `${fixed(m / 1000, 2, locale)} km` : `${fixed(m, m < 10 ? 2 : 1, locale)} m`;
export const formatArea = (m2: number, locale = 'de-DE') =>
  `${fixed(m2, m2 < 100 ? 1 : 0, locale)} m²`;

export interface AlongPosition {
  /** Position in EPSG:3857 */
  point: [number, number];
  /** Richtung der Linie an dieser Stelle (0 = Nord, Uhrzeigersinn) */
  bearing: number;
}

/**
 * Positionen im Abstand `gapM` (echte Meter, entlang der Linie gemessen) ab dem Startpunkt.
 * Ecken werden mitgezählt: der Rest eines Segments geht ins nächste über. Der Endpunkt kommt dazu,
 * wenn der letzte Abstand mindestens die Hälfte von `gapM` beträgt (sonst stünden zwei Schilder zu dicht).
 */
export function placeAlongLine(coords: P[], gapM: number, max = 5000): AlongPosition[] {
  const out: AlongPosition[] = [];
  if (coords.length < 2 || !(gapM > 0)) return out;
  let next = 0; // Abstand bis zur nächsten Position, gemessen ab Segmentanfang
  let lastBearing = 0;
  let sinceLast = 0;
  for (let i = 1; i < coords.length && out.length < max; i++) {
    const [a, b] = [coords[i - 1]!, coords[i]!];
    const len = segmentLength(a, b);
    if (len === 0) continue;
    lastBearing = bearing(a, b);
    while (next <= len + 1e-9 && out.length < max) {
      const t = next / len;
      out.push({
        point: [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t],
        bearing: lastBearing,
      });
      next += gapM;
    }
    next -= len;
    sinceLast = gapM - next;
  }
  const end = coords[coords.length - 1]!;
  if (out.length && out.length < max && sinceLast >= gapM / 2 && sinceLast < gapM - 1e-6) {
    out.push({ point: [end[0]!, end[1]!], bearing: lastBearing });
  }
  return out;
}
