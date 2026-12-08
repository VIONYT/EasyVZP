import Feature from 'ol/Feature';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { fromExtent } from 'ol/geom/Polygon';
import { toLonLat } from 'ol/proj';
import { Fill, Stroke, Style } from 'ol/style';
import { mercatorScaleX, mercatorScaleY } from '@easyvzp/shared';

/** Weißer Hintergrund: maßstäbliches Blatt (Breite × Länge in Metern) um die Planmitte. */
export function sheetExtent(center: number[], size: { widthM: number; lengthM: number }) {
  const lat = toLonLat(center)[1]!;
  const w = (size.widthM * mercatorScaleX(lat)) / 2;
  const h = (size.lengthM * mercatorScaleY(lat)) / 2;
  return [center[0]! - w, center[1]! - h, center[0]! + w, center[1]! + h];
}

export function blankSheet(center: number[], size: { widthM: number; lengthM: number }) {
  return new VectorLayer({
    source: new VectorSource({ features: [new Feature(fromExtent(sheetExtent(center, size)))] }),
    style: new Style({
      fill: new Fill({ color: '#ffffff' }),
      stroke: new Stroke({ color: '#adb5bd', width: 1 }),
    }),
  });
}
