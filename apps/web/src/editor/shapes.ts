import type Feature from 'ol/Feature';
import { createEmpty, extend, getCenter } from 'ol/extent';
import { bearing, groundArea, groundLength, pointAt } from '@easyvzp/shared';

type P = number[];
const mid = (pts: P[]) => [
  pts.reduce((s, p) => s + p[0]!, 0) / pts.length,
  pts.reduce((s, p) => s + p[1]!, 0) / pts.length,
];

/** Seitenlängen eines Rechtecks in echten Metern (erste Seite = Breite). */
export const rectSize = (ring: P[]) => ({
  widthM: groundLength([ring[0]!, ring[1]!]),
  lengthM: groundLength([ring[1]!, ring[2]!]),
});

/** Rechteck mit neuen Maßen um dieselbe Mitte, Ausrichtung bleibt. */
export function resizeRect(ring: P[], widthM: number, lengthM: number): P[] {
  const center = mid(ring.slice(0, 4));
  const u = bearing(ring[0]!, ring[1]!);
  const v = bearing(ring[1]!, ring[2]!);
  const c0 = pointAt(pointAt(center, u, -widthM / 2), v, -lengthM / 2);
  const c1 = pointAt(c0, u, widthM);
  const c2 = pointAt(c1, v, lengthM);
  const c3 = pointAt(c0, v, lengthM);
  return [c0, c1, c2, c3, c0];
}

/** Radius eines als Vieleck gespeicherten Kreises (aus der Fläche, echte Meter). */
export const circleRadius = (ring: P[]) => Math.sqrt(groundArea(ring.slice(0, -1)) / Math.PI);

/** Kreis als 64-Eck mit neuem Radius um dieselbe Mitte. */
export function resizeCircle(ring: P[], radiusM: number): P[] {
  const center = mid(ring.slice(0, -1));
  const pts = Array.from({ length: 64 }, (_, i) => pointAt(center, (i * 360) / 64, radiusM));
  return [...pts, pts[0]!];
}

/**
 * Mehrere Elemente gemeinsam um ihre Mitte drehen (Grad, im Uhrzeigersinn). Schilder drehen sich
 * mit; Schilder entlang einer Linie folgen der Linie ohnehin.
 * shortcut: Drehung in EPSG:3857 (lokal winkeltreu, Abweichung < 0,3 % in Deutschland), genügt für Pläne.
 */
export function rotateGroup(features: Feature[], deg: number) {
  const ext = createEmpty();
  features.forEach((f) => extend(ext, f.getGeometry()!.getExtent()));
  const center = getCenter(ext);
  for (const f of features) {
    f.getGeometry()!.rotate((-deg * Math.PI) / 180, center); // OL dreht gegen den Uhrzeigersinn
    if (f.get('kind') === 'sign')
      f.set(
        'rotation',
        (((((f.get('rotation') as number | undefined) ?? 0) + deg) % 360) + 360) % 360,
      );
  }
}
