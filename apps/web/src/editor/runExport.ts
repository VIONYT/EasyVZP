import type Feature from 'ol/Feature';
import { toLonLat } from 'ol/proj';
import { api } from '../api';
import { exportPdf, type Company } from '../export/exportPdf';
import { areaFrame, legendEntries, signOverview, type ExportArea } from '../export/model';
import type { Basemap } from '../map/layers';
import type { Overlay } from '../map/overlay';
import type { ExportDoc } from './ExportPanel';
import { layerOf, type PlanLayer } from './planLayers';

export interface RunExportInput {
  plan: { id: string; name: string; project_name: string };
  doc: ExportDoc;
  background: Basemap | 'blank';
  /** sichtbarer Lageplan mit geladenem Bild */
  overlay?: { overlay: Overlay; img: HTMLImageElement };
  features: Feature[];
  layers: PlanLayer[];
  responsibleId: string | null;
  /** Planinhalt zum Zeitpunkt des Exports (Datensatz + Plan-JSON im PDF) */
  snapshot: unknown;
  onProgress: (percent: number) => void;
  onTileError?: () => void;
}

/** Legende mit abgewählten/umbenannten Einträgen aus dem Export-Panel. */
const legendFor = (doc: ExportDoc, features: Feature[]) => {
  const names = doc.legend.names ?? {};
  return legendEntries(features)
    .filter((e) => !doc.legend.hidden?.includes(e.key))
    .map((e) => ({ ...e, label: names[e.key]?.trim() || e.label }));
};

/**
 * PDF erzeugen, herunterladen und als „früheren Export“ (Parameter, Stand, PDF) ablegen.
 * Gibt false zurück, wenn nur das Ablegen scheiterte (der Download ist dann schon erfolgt).
 */
export async function runExport(i: RunExportInput): Promise<boolean> {
  // Ebenen: je Blatt die gewählten, sonst alle sichtbaren; Legende/Übersicht über alles Gedruckte
  const layerIds = (a: ExportArea) =>
    a.layers ?? i.layers.filter((l) => l.visible).map((l) => l.id);
  const all = i.features;
  const pageFeatures = (a: ExportArea) =>
    all.filter((f) => layerIds(a).includes(layerOf(i.layers, f).id));
  const printed = new Set(i.doc.exportAreas.flatMap(pageFeatures));
  const features = all.filter((f) => printed.has(f));
  const bg = i.background;
  const s = i.doc.exportSettings;
  const settings = await api<{ settings: Company; hasLogo: boolean }>('/api/settings');
  const logo = s.logo && settings.hasLogo ? await dataUrl('/api/settings/logo') : undefined;
  const signature =
    s.signature && i.responsibleId
      ? await dataUrl(`/api/users/${i.responsibleId}/signature`)
      : undefined;
  const names = await api<{ users: { id: string; name: string }[] }>('/api/users/names');
  const blob = await exportPdf({
    areas: i.doc.exportAreas,
    background: bg,
    overlay: i.overlay,
    features,
    pageFeatures,
    settings: s,
    planName: i.plan.name,
    projectName: i.plan.project_name,
    meta: i.doc.meta,
    responsibleName: names.users.find((u) => u.id === i.responsibleId)?.name,
    company: settings.settings,
    logo,
    signature,
    legend: legendFor(i.doc, features),
    pageLegend: (a) => legendFor(i.doc, pageFeatures(a)),
    overview: signOverview(features),
    attribution: async (a) => {
      if (bg === 'blank') return '';
      const ring = areaFrame(a).ring.map((c) => toLonLat(c));
      const xs = ring.map((c) => c[0]!);
      const ys = ring.map((c) => c[1]!);
      const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(',');
      const attr = await api<{ basemap: string; dop: string[] }>(`/tiles/attribution?bbox=${bbox}`);
      return bg === 'dop' ? attr.dop.join(' · ') : attr.basemap;
    },
    snapshot: i.snapshot,
    onProgress: (d, n) => i.onProgress(Math.round((d / n) * 100)),
    onTileError: i.onTileError,
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${i.plan.name}.pdf`;
  a.click();
  URL.revokeObjectURL(a.href);
  try {
    const r = await api<{ export: { id: string } }>(`/api/plans/${i.plan.id}/exports`, 'POST', {
      params: { areas: i.doc.exportAreas, settings: s, background: bg },
      snapshot: i.snapshot,
    });
    await api(`/api/exports/${r.export.id}/pdf`, 'PUT', blob);
    return true;
  } catch {
    return false;
  }
}

/** Bild vom eigenen Server als Data-URL (für jsPDF); fehlt es, wird es ausgelassen. */
async function dataUrl(url: string): Promise<string | undefined> {
  const r = await fetch(url);
  if (!r.ok) return undefined;
  const blob = await r.blob();
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => resolve(undefined);
    fr.readAsDataURL(blob);
  });
}
