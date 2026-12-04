import Feature, { type FeatureLike } from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import { toLonLat } from 'ol/proj';
import { Icon, Stroke, Style } from 'ol/style';
import { mercatorScaleX } from '@easyvzp/shared';
import { signById, signUrl } from '../catalog';

/** Bodenmeter → EPSG:3857-Einheiten an der Stelle des Features. */
function to3857(meters: number, feature: Feature): number {
  const g = feature.getGeometry() as Point | LineString;
  const lat = toLonLat(g.getFirstCoordinate())[1]!;
  return meters * mercatorScaleX(lat);
}

export function featureStyle(f: FeatureLike, resolution: number): Style[] {
  const feature = f as Feature;
  if (feature.get('kind') === 'sign') {
    const sign = signById(feature.get('signId') as string);
    if (!sign) return []; // Katalog noch nicht geladen oder Schild entfernt
    // sizeM = längere Seite in Metern; SVG-Größe in Pixeln aus dem Katalog
    const px = Math.max(sign.width, sign.height);
    return [
      new Style({
        image: new Icon({
          src: signUrl(sign),
          scale: to3857(feature.get('sizeM') as number, feature) / resolution / px,
        }),
      }),
    ];
  }
  const px = to3857(feature.get('widthM') as number, feature) / resolution;
  const dash = to3857(1.5, feature) / resolution;
  return [
    new Style({ stroke: new Stroke({ color: '#ffffff', width: px }) }),
    new Style({
      stroke: new Stroke({ color: '#d32f2f', width: px, lineDash: [dash, dash], lineCap: 'butt' }),
    }),
  ];
}
