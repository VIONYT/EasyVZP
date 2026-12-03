/** Feste Liste der Kartenquellen – der Browser kann keine eigenen URLs übergeben (kein offener Proxy). */

export const BASEMAP = {
  style: 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_col.json',
  tiles: 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/tiles/v2/bm_web_de_3857',
  sprite: 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/sprites/v2/bm_web_col_sprite',
  fonts: 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/fonts/v2',
  maxZoom: 15,
  attribution: '© basemap.de / BKG (2026)',
};

export interface DopSource {
  name: string;
  url: string;
  layer: string;
  attribution: string;
}

/** Luftbild-Dienste (DOP20) je Bundesland-Schlüssel. Weitere Länder: Research.md §4. */
export const DOP: Record<string, DopSource> = {
  '03': {
    name: 'Niedersachsen',
    url: 'https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms',
    layer: 'ni_dop20',
    attribution: '© LGLN (2026) CC BY 4.0',
  },
  '09': {
    name: 'Bayern',
    url: 'https://geoservices.bayern.de/od/wms/dop/v1/dop20',
    layer: 'by_dop20c',
    attribution: '© Bayerische Vermessungsverwaltung (2026) CC BY 4.0',
  },
};

export const DOP_MAX_ZOOM = 20;
export const DOP_TILE_PX = 256;

export function dopGetMapUrl(src: DopSource, bbox: [number, number, number, number]): string {
  const q = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: src.layer,
    STYLES: '',
    CRS: 'EPSG:3857',
    BBOX: bbox.join(','),
    WIDTH: String(DOP_TILE_PX),
    HEIGHT: String(DOP_TILE_PX),
    FORMAT: 'image/jpeg',
  });
  return `${src.url}?${q}`;
}
