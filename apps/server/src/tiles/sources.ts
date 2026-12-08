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

/**
 * Luftbild-Dienste (DOP) je Bundesland-Schlüssel; alle per GetCapabilities/GetMap in EPSG:3857 geprüft
 * (2026-12-04). Quellenvermerk nach Lizenz des jeweiligen Landes.
 */
export const DOP: Record<string, DopSource> = {
  '01': {
    name: 'Schleswig-Holstein',
    url: 'https://dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD',
    layer: 'sh_dop20_rgb',
    attribution: '© GeoBasis-DE/LVermGeo SH (2026), CC BY 4.0',
  },
  '02': {
    name: 'Hamburg',
    url: 'https://geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt',
    layer: 'wms_dop_zeitreihe_unbelaubt',
    attribution: '© Freie und Hansestadt Hamburg, LGV (2026), dl-de/by-2-0',
  },
  '03': {
    name: 'Niedersachsen',
    url: 'https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms',
    layer: 'ni_dop20',
    attribution: '© LGLN (2026), CC BY 4.0',
  },
  '04': {
    name: 'Bremen',
    url: 'https://geodienste.bremen.de/wms_dop_lb',
    layer: 'dop10_2025_HB,dop10_2025_BHV',
    attribution: '© Landesamt GeoInformation Bremen (2026), CC BY 4.0',
  },
  '05': {
    name: 'Nordrhein-Westfalen',
    url: 'https://www.wms.nrw.de/geobasis/wms_nw_dop',
    layer: 'nw_dop_rgb',
    attribution: '© GeoBasis-DE / Geobasis NRW (2026), dl-de/zero-2-0',
  },
  '06': {
    name: 'Hessen',
    url: 'https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows',
    layer: 'he_dop_rgb',
    attribution:
      '© Hessische Verwaltung für Bodenmanagement und Geoinformation (2026), dl-de/zero-2-0',
  },
  '07': {
    name: 'Rheinland-Pfalz',
    url: 'https://geo4.service24.rlp.de/wms/rp_dop20.fcgi',
    layer: 'rp_dop20',
    attribution: '© GeoBasis-DE / LVermGeoRP (2026), dl-de/by-2-0',
  },
  '08': {
    name: 'Baden-Württemberg',
    url: 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C',
    layer: 'IMAGES_DOP_20_RGB',
    attribution: '© LGL-BW, www.lgl-bw.de (2026), dl-de/by-2-0',
  },
  '09': {
    name: 'Bayern',
    url: 'https://geoservices.bayern.de/od/wms/dop/v1/dop20',
    layer: 'by_dop20c',
    attribution: '© Bayerische Vermessungsverwaltung (2026), CC BY 4.0',
  },
  '10': {
    name: 'Saarland',
    url: 'https://geoportal.saarland.de/freewms/truedop',
    layer: 'sl_dop20_rgb',
    attribution: '© GeoBasis DE/LVGL-SL (2026), dl-de/by-2-0',
  },
  '11': {
    name: 'Berlin',
    url: 'https://gdi.berlin.de/services/wms/dop_2025_fruehjahr',
    layer: 'dop_2025',
    attribution: '© Geoportal Berlin (2026), dl-de/zero-2-0',
  },
  '12': {
    name: 'Brandenburg',
    url: 'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms',
    layer: 'bebb_dop20c',
    attribution: '© GeoBasis-DE/LGB (2026), dl-de/by-2-0',
  },
  '13': {
    name: 'Mecklenburg-Vorpommern',
    url: 'https://www.geodaten-mv.de/dienste/adv_dop',
    layer: 'mv_dop',
    attribution: '© GeoBasis-DE/M-V (2026), CC BY 4.0',
  },
  '14': {
    name: 'Sachsen',
    url: 'https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest',
    layer: 'sn_dop_020',
    attribution: '© GeoSN (2026), dl-de/by-2-0',
  },
  '15': {
    name: 'Sachsen-Anhalt',
    url: 'https://www.geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest',
    layer: 'lsa_lvermgeo_dop20_2',
    attribution: '© GeoBasis-DE / LVermGeo ST (2026), dl-de/by-2-0',
  },
  '16': {
    name: 'Thüringen',
    url: 'https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP20',
    layer: 'th_dop',
    attribution: '© GDI-Th (2026), CC BY 4.0',
  },
};

export const DOP_MAX_ZOOM = 20;
export const DOP_TILE_PX = 256;

export function dopGetMapUrl(
  src: DopSource,
  bbox: [number, number, number, number],
  /** PNG mit Transparenz außerhalb des Landes (für Grenzkacheln), sonst JPEG */
  png = false,
  /** Bildgröße in Pixeln (Metakacheln: mehrere Kacheln in einem Bild) */
  px = DOP_TILE_PX,
): string {
  const q = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: src.layer,
    STYLES: '',
    CRS: 'EPSG:3857',
    BBOX: bbox.join(','),
    WIDTH: String(px),
    HEIGHT: String(px),
    FORMAT: png ? 'image/png' : 'image/jpeg',
    ...(png && { TRANSPARENT: 'TRUE' }),
  });
  return `${src.url}?${q}`;
}
