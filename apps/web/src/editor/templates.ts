import type Feature from 'ol/Feature';
import GeoJSON from 'ol/format/GeoJSON';
import { createEmpty, extend, getCenter } from 'ol/extent';
import type OlMap from 'ol/Map';
import { latFromY, mercatorScaleX, mercatorScaleY } from '@easyvzp/shared';
import { api } from '../api';

export interface Template {
  id: string;
  name: string;
  created_by: string | null;
  created_by_name: string | null;
  preview?: string | null;
  /** Ordner im Katalog; leer = ohne Ordner */
  folder?: string | null;
  data: { type: 'FeatureCollection'; features: object[] };
}

const plain = new GeoJSON(); // ohne Projektion: Koordinaten bleiben Meter-Versätze
const byId = new Map<string, Template>();

export async function loadTemplates(): Promise<Template[]> {
  const { templates } = await api<{ templates: Template[] }>('/api/templates');
  byId.clear();
  for (const t of templates) byId.set(t.id, t);
  return templates;
}
export const templateById = (id: string) => byId.get(id);
/** Vorhandene Ordner (für die Auswahl beim Speichern) */
export const templateFolders = () =>
  [...new Set([...byId.values()].map((t) => t.folder).filter((f): f is string => !!f))].sort(
    (a, b) => a.localeCompare(b),
  );
/** Katalog-Reihenfolge: erst ohne Ordner, dann nach Ordner; innerhalb nach Name (vom Server). */
export const byFolder = (list: Template[]) =>
  [...list].sort((a, b) => (a.folder ?? '').localeCompare(b.folder ?? ''));

/**
 * Elemente → Vorlage: Koordinaten als echte Meter relativ zur Mitte der Auswahl, damit die
 * Vorlage an jedem Ort (jeder Breite) maßstäblich gleich eingesetzt wird.
 */
export function toTemplateData(features: Feature[]) {
  const ext = createEmpty();
  features.forEach((f) => extend(ext, f.getGeometry()!.getExtent()));
  const [ax, ay] = getCenter(ext) as [number, number];
  const lat = latFromY(ay);
  const [kx, ky] = [mercatorScaleX(lat), mercatorScaleY(lat)];
  const copies = features.map((f) => {
    const c = f.clone();
    c.unset('locked');
    c.getGeometry()!.applyTransform((input, output, stride = 2) => {
      for (let i = 0; i < input.length; i += stride) {
        output![i] = (input[i]! - ax) / kx;
        output![i + 1] = (input[i + 1]! - ay) / ky;
      }
      return output!;
    });
    return c;
  });
  return plain.writeFeaturesObject(copies) as Template['data'];
}

/** Vorlage am Punkt `at` (EPSG:3857) einsetzen: neue Elemente mit absoluten Koordinaten. */
export function placeTemplate(data: Template['data'], at: number[]): Feature[] {
  const lat = latFromY(at[1]!);
  const [kx, ky] = [mercatorScaleX(lat), mercatorScaleY(lat)];
  const features = plain.readFeatures(data);
  for (const f of features)
    f.getGeometry()!.applyTransform((input, output, stride = 2) => {
      for (let i = 0; i < input.length; i += stride) {
        output![i] = at[0]! + input[i]! * kx;
        output![i + 1] = at[1]! + input[i + 1]! * ky;
      }
      return output!;
    });
  return features as Feature[];
}

/**
 * Vorschaubild einer Vorlage: Kartenausschnitt um die Elemente (wie gerade angezeigt) als kleines PNG.
 * Alle Kacheln/Grafiken kommen vom eigenen Server; scheitert es trotzdem, gibt es kein Vorschaubild.
 */
export async function capturePreview(map: OlMap, features: Feature[], w = 160, h = 100) {
  const ext = createEmpty();
  features.forEach((f) => extend(ext, f.getGeometry()!.getExtent()));
  const px = [
    [ext[0], ext[1]],
    [ext[2], ext[1]],
    [ext[2], ext[3]],
    [ext[0], ext[3]],
  ].map((c) => map.getPixelFromCoordinate(c as number[]));
  const [sw, sh] = map.getSize()!;
  const pad = 24;
  const x0 = Math.max(0, Math.min(...px.map((p) => p[0]!)) - pad);
  const y0 = Math.max(0, Math.min(...px.map((p) => p[1]!)) - pad);
  const x1 = Math.min(sw!, Math.max(...px.map((p) => p[0]!)) + pad);
  const y1 = Math.min(sh!, Math.max(...px.map((p) => p[1]!)) + pad);
  if (x1 - x0 < 4 || y1 - y0 < 4) return undefined; // nicht im sichtbaren Ausschnitt
  await new Promise<void>((r) => {
    map.once('rendercomplete', () => r());
    map.render();
  });
  // Ebenen-Canvases wie im OpenLayers-Exportbeispiel zusammensetzen (in CSS-Pixeln)
  const full = document.createElement('canvas');
  full.width = sw!;
  full.height = sh!;
  const ctx = full.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw!, sh!);
  const canvases = map
    .getViewport()!
    .querySelectorAll<HTMLCanvasElement>('.ol-layer canvas, canvas.ol-layer');
  canvases.forEach((c) => {
    if (!c.width) return;
    const opacity = (c.parentElement as HTMLElement | null)?.style.opacity || c.style.opacity;
    ctx.globalAlpha = opacity ? Number(opacity) : 1;
    const m = /^matrix\(([^(]*)\)$/.exec(c.style.transform);
    const t = m ? m[1]!.split(',').map(Number) : [sw! / c.width, 0, 0, sh! / c.height, 0, 0];
    ctx.setTransform(t[0]!, t[1]!, t[2]!, t[3]!, t[4]!, t[5]!);
    ctx.drawImage(c, 0, 0);
  });
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const o = out.getContext('2d')!;
  o.fillStyle = '#ffffff';
  o.fillRect(0, 0, w, h);
  const k = Math.min(w / (x1 - x0), h / (y1 - y0));
  const [dw, dh] = [(x1 - x0) * k, (y1 - y0) * k];
  o.drawImage(full, x0, y0, x1 - x0, y1 - y0, (w - dw) / 2, (h - dh) / 2, dw, dh);
  try {
    return out.toDataURL('image/png');
  } catch {
    return undefined;
  }
}
