import { useEffect, useRef, useState, type RefObject } from 'react';
import type Feature from 'ol/Feature';
import type VectorLayer from 'ol/layer/Vector';
import type VectorSource from 'ol/source/Vector';
import { DEFAULT_LAYER, layerOf, layersOf, type PlanLayer } from './planLayers';

const tally = (layers: PlanLayer[], features: Feature[]) => {
  const counts: Record<string, number> = {};
  for (const f of features) {
    const id = layerOf(layers, f).id;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
};

/**
 * Ebenen eines Plans: Liste, aktive Ebene, Elementzahl je Ebene.
 * Die Refs lesen Stil-/Filterfunktionen der Karte, die nicht bei jedem Rendern neu entstehen.
 */
export function usePlanLayers(content: { layers?: PlanLayer[] }, source: RefObject<VectorSource>) {
  const [layers, setLayers] = useState(() => layersOf(content));
  const [active, setActive] = useState(layers[0]!.id);
  const [counts, setCounts] = useState(() => tally(layers, source.current.getFeatures()));
  const layersRef = useRef(layers);
  const activeRef = useRef(active);
  const featureLayerRef = useRef<VectorLayer | null>(null);
  useEffect(() => {
    layersRef.current = layers;
    activeRef.current = active;
  });
  // Sichtbarkeit/Reihenfolge geändert → Elemente neu zeichnen
  useEffect(() => featureLayerRef.current?.changed(), [layers]);

  return {
    layers,
    active,
    setActive,
    counts,
    layersRef,
    featureLayerRef,
    /** Ebenenliste ersetzen; fehlt die aktive Ebene danach, wird die erste aktiv. */
    replace: (next: PlanLayer[]) => {
      setLayers(next);
      if (!next.some((l) => l.id === activeRef.current)) setActive(next[0]!.id);
    },
    /** Neue Elemente in die aktive Ebene legen (Standard-Ebene ohne Eintrag). */
    toActive: (fs: Feature[]) => {
      const id = activeRef.current;
      fs.forEach((f) => (id === DEFAULT_LAYER.id ? f.unset('layer') : f.set('layer', id)));
      return fs;
    },
    recount: () => setCounts(tally(layersRef.current, source.current.getFeatures())),
  };
}
