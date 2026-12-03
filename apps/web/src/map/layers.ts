import TileLayer from 'ol/layer/Tile';
import XYZ from 'ol/source/XYZ';
import { MapboxVectorLayer } from 'ol-mapbox-style';
import type BaseLayer from 'ol/layer/Base';

export type Basemap = 'basemap' | 'dop';

/** Alle Kartenquellen laufen über den eigenen Server (Research.md §1, Datenschutz). */
export function createBackground(kind: Basemap): BaseLayer {
  if (kind === 'dop') {
    return new TileLayer({
      source: new XYZ({ url: '/tiles/dop/{z}/{x}/{y}.jpg', maxZoom: 20, crossOrigin: 'anonymous' }),
    });
  }
  return new MapboxVectorLayer({
    styleUrl: new URL('/tiles/basemap/style.json', location.origin).href,
  });
}
