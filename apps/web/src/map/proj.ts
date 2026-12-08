import proj4 from 'proj4';
import { register } from 'ol/proj/proj4';

proj4.defs(
  'EPSG:25832',
  '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
);
register(proj4);

/** EPSG:3857 → UTM 32 (ETRS89) in Metern. */
export const utm32 = (p: number[]) => proj4('EPSG:3857', 'EPSG:25832', p.slice(0, 2)) as number[];

/** EPSG:3857 → UTM 32 (ETRS89), gerundet auf Meter. */
export function toUtm32(p: [number, number]): [number, number] {
  const [e, n] = utm32(p);
  return [Math.round(e!), Math.round(n!)];
}
