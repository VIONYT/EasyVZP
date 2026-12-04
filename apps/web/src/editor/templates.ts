import type Feature from 'ol/Feature';
import GeoJSON from 'ol/format/GeoJSON';
import { getCenter } from 'ol/extent';
import { createEmpty, extend } from 'ol/extent';
import { latFromY, mercatorScaleX, mercatorScaleY } from '@easyvzp/shared';
import { api } from '../api';

export interface Template {
  id: string;
  name: string;
  created_by: string | null;
  created_by_name: string | null;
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
