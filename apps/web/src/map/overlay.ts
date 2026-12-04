import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { Icon, Style } from 'ol/style';

/**
 * Lageplan (Bild) über der Karte: Ähnlichkeitstransformation Bildpixel → EPSG:3857
 * (Mitte, Maßstab, Drehung), bestimmt aus zwei Passpunkten.
 */
export interface Overlay {
  width: number;
  height: number;
  center: [number, number];
  /** EPSG:3857-Einheiten je Bildpixel */
  scale: number;
  /** Drehung des Bildes gegen den Uhrzeigersinn (Bogenmaß) */
  rotation: number;
  opacity: number;
  visible: boolean;
  /** wird bei neuem Bild erhöht (Cache-Umgehung) */
  rev: number;
}

type P = [number, number];
// Pixel (y nach unten) → zentrierte Bildkoordinaten (y nach oben)
const centered = (o: Overlay, [px, py]: number[]): P => [px! - o.width / 2, o.height / 2 - py!];

export function pixelToWorld(o: Overlay, px: number[]): P {
  const [u, v] = centered(o, px);
  const [c, s] = [Math.cos(o.rotation), Math.sin(o.rotation)];
  return [o.center[0] + o.scale * (u * c - v * s), o.center[1] + o.scale * (u * s + v * c)];
}

export function worldToPixel(o: Overlay, [x, y]: number[]): P {
  const [dx, dy] = [(x! - o.center[0]) / o.scale, (y! - o.center[1]) / o.scale];
  const [c, s] = [Math.cos(o.rotation), Math.sin(o.rotation)];
  const [u, v] = [dx * c + dy * s, -dx * s + dy * c];
  return [u + o.width / 2, o.height / 2 - v];
}

/** Neues Bild: in der Kartenmitte, so breit wie `widthWorld`, ungedreht, halbtransparent. */
export function initialOverlay(
  width: number,
  height: number,
  center: number[],
  widthWorld: number,
  rev = 1,
): Overlay {
  return {
    width,
    height,
    center: [center[0]!, center[1]!],
    scale: widthWorld / width,
    rotation: 0,
    opacity: 0.6,
    visible: true,
    rev,
  };
}

/** Zwei Passpunkte (Bildpixel ↔ Kartenpunkt) → neue Lage des Bildes. */
export function calibrate(o: Overlay, pairs: { px: number[]; world: number[] }[]): Overlay {
  const [a, b] = pairs as [(typeof pairs)[0], (typeof pairs)[0]];
  const [u1, u2] = [centered(o, a.px), centered(o, b.px)];
  const du = [u2[0] - u1[0], u2[1] - u1[1]];
  const dw = [b.world[0]! - a.world[0]!, b.world[1]! - a.world[1]!];
  const lu = Math.hypot(du[0]!, du[1]!);
  if (lu < 1 || Math.hypot(dw[0]!, dw[1]!) === 0)
    throw new Error('Passpunkte liegen zu dicht beieinander');
  const scale = Math.hypot(dw[0]!, dw[1]!) / lu;
  const rotation = Math.atan2(dw[1]!, dw[0]!) - Math.atan2(du[1]!, du[0]!);
  const [c, s] = [Math.cos(rotation), Math.sin(rotation)];
  const center: P = [
    a.world[0]! - scale * (u1[0] * c - u1[1] * s),
    a.world[1]! - scale * (u1[0] * s + u1[1] * c),
  ];
  return { ...o, center, scale, rotation };
}

/** Kartenschicht mit dem (bereits geladenen) Bild; folgt Zoom und Kartendrehung. */
export function overlayLayer(o: Overlay, img: HTMLImageElement) {
  const feature = new Feature(new Point(o.center));
  return new VectorLayer({
    source: new VectorSource({ features: [feature] }),
    visible: o.visible,
    style: (_f, resolution) =>
      new Style({
        image: new Icon({
          img,
          size: [o.width, o.height],
          scale: o.scale / resolution,
          rotation: -o.rotation, // Icon dreht im Uhrzeigersinn
          rotateWithView: true,
          opacity: o.opacity,
        }),
      }),
  });
}
