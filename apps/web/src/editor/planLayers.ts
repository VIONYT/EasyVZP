import type { FeatureLike } from 'ol/Feature';
import i18n, { LANGUAGES } from '../i18n';

/** Ebene eines Plans (z. B. Bestand, Bauphase 1); Reihenfolge = Zeichenreihenfolge (erste unten). */
export interface PlanLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export const DEFAULT_LAYER: PlanLayer = {
  id: 'default',
  // in der Oberflächensprache; gespeicherte oder umbenannte Ebenen behalten ihren Namen
  get name() {
    return i18n.t('layers.default');
  },
  visible: true,
  locked: false,
};

/** Name der Standard-Ebene in allen Sprachen (gespeichert wird er in der Sprache dessen, der zuerst speicherte). */
const isDefaultName = (name: string) =>
  LANGUAGES.some((l) => i18n.getFixedT(l)('layers.default') === name);

/**
 * Ebenen aus dem Planinhalt; ältere Pläne ohne Ebenen haben genau die Standard-Ebene. Der unveränderte Name
 * der Standard-Ebene erscheint in der aktuellen Sprache, umbenannte Ebenen behalten ihren Namen.
 */
export const layersOf = (content: { layers?: PlanLayer[] }): PlanLayer[] =>
  content.layers?.length
    ? content.layers.map((l) =>
        l.id === DEFAULT_LAYER.id && isDefaultName(l.name) ? { ...l, name: DEFAULT_LAYER.name } : l,
      )
    : [DEFAULT_LAYER];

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
