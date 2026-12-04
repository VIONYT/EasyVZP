import Feature, { type FeatureLike } from 'ol/Feature';
import type Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import { toLonLat } from 'ol/proj';
import { Icon, Stroke, Style } from 'ol/style';
import { mercatorScaleX } from '@easyvzp/shared';
import z250 from '../signs/z250.svg?raw';

export const SIGN_SVGS: Record<string, string> = { '250': z250 };
const SIGN_PX = 600; // Breite/Höhe der Schilder-SVGs (width/height-Attribut)

/** Bodenmeter → EPSG:3857-Einheiten an der Stelle des Features. */
function to3857(meters: number, feature: Feature): number {
  const g = feature.getGeometry() as Point | LineString;
  const lat = toLonLat(g.getFirstCoordinate())[1]!;
  return meters * mercatorScaleX(lat);
}

export function featureStyle(f: FeatureLike, resolution: number): Style[] {
  const feature = f as Feature;
  if (feature.get('kind') === 'sign') {
    const svg = SIGN_SVGS[feature.get('signId') as string]!;
    return [
      new Style({
        image: new Icon({
          src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
          scale: to3857(feature.get('sizeM') as number, feature) / resolution / SIGN_PX,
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
