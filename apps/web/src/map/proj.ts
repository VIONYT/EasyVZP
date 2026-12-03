import proj4 from 'proj4';
import { register } from 'ol/proj/proj4';

proj4.defs(
  'EPSG:25832',
  '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
);
register(proj4);

/** EPSG:3857 → UTM 32 (ETRS89), gerundet auf Meter. */
export function toUtm32([x, y]: [number, number]): [number, number] {
  const [e, n] = proj4('EPSG:3857', 'EPSG:25832', [x, y]);
  return [Math.round(e!), Math.round(n!)];
}
