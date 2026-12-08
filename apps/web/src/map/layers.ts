import TileLayer from 'ol/layer/Tile';
import XYZ from 'ol/source/XYZ';
import { MapboxVectorLayer } from 'ol-mapbox-style';
import type BaseLayer from 'ol/layer/Base';
import LayerGroup from 'ol/layer/Group';

const DOP_MIN_ZOOM = 13;

export type Basemap = 'basemap' | 'dop';

/** Alle Kartenquellen laufen über den eigenen Server (Research.md §1, Datenschutz). */
export function createBackground(
  kind: Basemap,
  overviewFallback = true,
  /** Luftbildkachel nicht ladbar (Landesdienst gestört) */
  onTileError?: () => void,
): BaseLayer {
  const basemap = () =>
    new MapboxVectorLayer({
      styleUrl: new URL('/tiles/basemap/style.json', location.origin).href,
    });
  if (kind === 'basemap') return basemap();
  const dop = new TileLayer({
    source: new XYZ({ url: '/tiles/dop/{z}/{x}/{y}.jpg', maxZoom: 20, crossOrigin: 'anonymous' }),
  });
  if (onTileError) dop.getSource()!.on('tileloaderror', onTileError);
  if (!overviewFallback) return dop;
  // Landesdienste liefern bei Übersichtszooms nichts Sinnvolles (U16) → darunter die Grundkarte zeigen
  dop.setMinZoom(DOP_MIN_ZOOM);
  const base = basemap();
  base.setMaxZoom(DOP_MIN_ZOOM);
  return new LayerGroup({ layers: [base, dop] });
}
