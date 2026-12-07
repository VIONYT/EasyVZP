import type { FeatureLike } from 'ol/Feature';

/** Ebene eines Plans (z. B. Bestand, Bauphase 1); Reihenfolge = Zeichenreihenfolge (erste unten). */
export interface PlanLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export const DEFAULT_LAYER: PlanLayer = {
  id: 'default',
  name: 'Standard',
  visible: true,
  locked: false,
};

/** Ebenen aus dem Planinhalt; ältere Pläne ohne Ebenen haben genau die Standard-Ebene. */
export const layersOf = (content: { layers?: PlanLayer[] }): PlanLayer[] =>
  content.layers?.length ? content.layers : [DEFAULT_LAYER];

/** Ebene eines Elements; ohne oder mit unbekannter Ebene → erste Ebene. */
export function layerOf(layers: PlanLayer[], f: FeatureLike): PlanLayer {
  const id = f.get('layer') as string | undefined;
  return layers.find((l) => l.id === id) ?? layers[0]!;
}

/** Element auswählbar/bearbeitbar? (Ebene sichtbar und nicht gesperrt) */
export const editableIn = (layers: PlanLayer[], f: FeatureLike) => {
  const l = layerOf(layers, f);
  return l.visible && !l.locked;
};

/** Zeichenreihenfolge: nach Ebene, innerhalb der Ebene unverändert. */
export const renderOrder = (layers: PlanLayer[]) => (a: FeatureLike, b: FeatureLike) =>
  layers.indexOf(layerOf(layers, a)) - layers.indexOf(layerOf(layers, b));
