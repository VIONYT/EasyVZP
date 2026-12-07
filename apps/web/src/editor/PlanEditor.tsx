import { useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  ColorInput,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Paper as Card,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import OlMap from 'ol/Map';
import View from 'ol/View';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import type LineString from 'ol/geom/LineString';
import GeoJSON from 'ol/format/GeoJSON';
import Translate from 'ol/interaction/Translate';
import SelectInteraction from 'ol/interaction/Select';
import Modify from 'ol/interaction/Modify';
import Snap from 'ol/interaction/Snap';
import type Draw from 'ol/interaction/Draw';
import Collection from 'ol/Collection';
import DragBox from 'ol/interaction/DragBox';
import { platformModifierKeyOnly, shiftKeyOnly, singleClick } from 'ol/events/condition';
import Polygon from 'ol/geom/Polygon';
import { fromLonLat, toLonLat } from 'ol/proj';
import { Fill, Stroke, Style, Text as TextStyle } from 'ol/style';
import 'ol/ol.css';
import { bearing, pointAt } from '@easyvzp/shared';
import { api, type User } from '../api';
import { createBackground, type Basemap } from '../map/layers';
import { featureStyle, selectedStyle } from '../map/style';
import { exportPdf, type Company } from '../export/exportPdf';
import {
  DEFAULT_SETTINGS,
  areaFrame,
  legendEntries,
  signOverview,
  overviewCsv,
  type ExportArea,
  type ExportSettings,
  type LegendOverrides,
  type PlanMeta,
} from '../export/model';
import { ExportPanel, type ExportDoc } from './ExportPanel';
import { usePlanSession, type SaveState } from './usePlanSession';
import { CatalogSidebar, SIGN_DRAG_TYPE } from './CatalogSidebar';
import { DEFAULT_SIGN_SIZE_M, loadCatalog, signById, type SignEntry } from '../catalog';
import '../map/proj';
import { blankSheet, sheetExtent } from '../map/sheet';
import { History } from './history';
import { recordUse } from './usage';
import { LayersPanel } from './LayersPanel';
import {
  DEFAULT_LAYER,
  editableIn,
  layerOf,
  layersOf,
  renderOrder,
  type PlanLayer,
} from './planLayers';
import { OverlayPanel } from './OverlayPanel';
import { ShareDialog } from './ShareDialog';
import { fileToImageBlob, loadImage } from './overlayFile';
import {
  calibrate,
  initialOverlay,
  overlayLayer,
  worldToPixel,
  type Overlay,
} from '../map/overlay';
import type BaseLayer from 'ol/layer/Base';
import { capturePreview, placeTemplate, templateById, toTemplateData } from './templates';
import { rotateGroup } from './shapes';
import { AddressSearch } from './AddressSearch';
import { PropertiesPanel } from './PropertiesPanel';
import {
  DRAW_TOOLS,
  TOOL_KEYS,
  createDraw,
  currentSegment,
  isDegenerate,
  newProps,
  type DrawControl,
  type DrawTool,
} from './tools';

interface PlanContent {
  schemaVersion: 1;
  view: { center: [number, number]; zoom: number; rotation: number };
  blankSize?: { widthM: number; lengthM: number };
  features: object;
  [key: string]: unknown;
}
interface LoadedPlan {
  id: string;
  name: string;
  project_name: string;
  background: 'map' | 'blank';
  status: string;
  version: number;
  responsible_user_id: string | null;
  content: PlanContent;
}

const geojson = new GeoJSON({ featureProjection: 'EPSG:3857' });

export function PlanEditor({ planId, user }: { planId: string; user: User }) {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<LoadedPlan | null | 'error'>(null);
  // App rendert den Editor mit key={planId}; ein Planwechsel startet daher mit leerem Zustand.
  useEffect(() => {
    api<{ plan: LoadedPlan }>(`/api/plans/${planId}`)
      .then((r) => setPlan(r.plan))
      .catch(() => setPlan('error'));
  }, [planId]);
  if (plan === 'error')
    return (
      <Center h="100%">
        <Text c="red">{t('editor.loadError')}</Text>
      </Center>
    );
  if (!plan)
    return (
      <Center h="100%">
        <Loader />
      </Center>
    );
  return <EditorView key={plan.id} plan={plan} user={user} />;
}

const STATE_COLOR: Record<SaveState, string> = {
  connecting: 'gray',
  saved: 'green',
  saving: 'blue',
  error: 'orange',
  conflict: 'red',
  readonly: 'gray',
};

function EditorView({ plan, user }: { plan: LoadedPlan; user: User }) {
  const { t } = useTranslation();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  const source = useRef(
    new VectorSource({ features: geojson.readFeatures(plan.content.features) }),
  );
  // Schnappschuss für Rückgängig: Elemente und Ebenen
  const serialize = (layers = layersRef.current) =>
    JSON.stringify({ f: geojson.writeFeaturesObject(source.current.getFeatures()), l: layers });
  const history = useRef<History | null>(null);
  const select = useRef(new SelectInteraction());
  const modifyFeatures = useRef(new Collection<Feature>());
  const dragBox = useRef(new DragBox());
  const syncSelectionRef = useRef<() => void>(() => undefined);
  const lastDrawEnd = useRef(0);
  // Tablet: Antippen ergänzt die Auswahl; 15°-Raster als Schalter; Katalog einklappbar
  const [tapMulti, setTapMulti] = useState(false);
  const tapMultiRef = useRef(false);
  const [grid, setGrid] = useState(false);
  const [catalogCollapsed, setCatalogCollapsed] = useState(() => window.innerWidth < 1100);
  const catalogWidth = useRef<number | null>(null);
  useEffect(() => {
    tapMultiRef.current = tapMulti;
  });
  const translate = useRef(new Translate({ layers: [] }));
  const areaSource = useRef(new VectorSource());
  const control = useRef<DrawControl>({ shift: false, grid: false, lockedAngle: null });
  const draw = useRef<Draw | null>(null);
  const sketch = useRef<Feature | null>(null);
  const [background, setBackground] = useState<Basemap>('basemap');
  const [doc, setDoc] = useState<ExportDoc>(() => ({
    exportAreas: (plan.content.exportAreas as ExportArea[] | undefined) ?? [],
    meta: (plan.content.meta as PlanMeta | undefined) ?? {},
    legend: (plan.content.legend as LegendOverrides | undefined) ?? {},
    exportSettings: {
      ...DEFAULT_SETTINGS,
      ...(plan.content.exportSettings as Partial<ExportSettings> | undefined),
    },
  }));
  const [exportOpen, setExportOpen] = useState(false);
  /** Bereiche eines früheren Exports, zum Vergleich auf der Karte (nicht gespeichert) */
  const [preview, setPreview] = useState<ExportArea[]>([]);
  // Lageplan (Bild/PDF) als Hintergrund
  const [overlay, setOverlay] = useState(plan.content.overlay as Overlay | undefined);
  const [overlayImg, setOverlayImg] = useState<HTMLImageElement | null>(null);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [overlayBusy, setOverlayBusy] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  /** Kalibrierung: Schritt 0–3 (Bildpunkt, Kartenpunkt, Bildpunkt, Kartenpunkt) */
  const [calib, setCalib] = useState<{
    step: number;
    pairs: { px?: number[]; world?: number[] }[];
  } | null>(null);
  const calibClickRef = useRef<(c: number[]) => void>(() => undefined);
  const calibRef = useRef(false);
  const overlayLayerRef = useRef<BaseLayer | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  // Ebenen (Bestand, Bauphasen …); Refs für Stil-/Filterfunktionen der Karte
  const [planLayers, setPlanLayers] = useState<PlanLayer[]>(() =>
    layersOf(plan.content as { layers?: PlanLayer[] }),
  );
  const [activeLayer, setActiveLayer] = useState(planLayers[0]!.id);
  const [layersOpen, setLayersOpen] = useState(false);
  const [panelsCollapsed, setPanelsCollapsed] = useState(false);
  const [layerCounts, setLayerCounts] = useState<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const f of (plan.content.features as { features: { properties?: { layer?: string } }[] })
      .features) {
      const id = planLayers.some((l) => l.id === f.properties?.layer)
        ? f.properties!.layer!
        : planLayers[0]!.id;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  });
  const layersRef = useRef(planLayers);
  const activeLayerRef = useRef(activeLayer);
  const featureLayerRef = useRef<VectorLayer | null>(null);
  useEffect(() => {
    layersRef.current = planLayers;
    activeLayerRef.current = activeLayer;
  });
  // Sichtbarkeit/Reihenfolge der Ebenen geändert → Elemente neu zeichnen
  useEffect(() => featureLayerRef.current?.changed(), [planLayers]);
  const [exportsRev, setExportsRev] = useState(0);
  /** Elemente, die gerade als Vorlage gespeichert werden (Dialog offen) */
  const [saveTemplate, setSaveTemplate] = useState<{
    features: Feature[];
    preview?: string;
  } | null>(null);
  /** Vorlage speichern: vorher ohne Auswahlrahmen ein Vorschaubild aufnehmen */
  const openSaveTemplate = async (features: Feature[]) => {
    choose(null);
    const preview = await capturePreview(mapRef.current!, features).catch(() => undefined);
    choose(features);
    setSaveTemplate({ features, preview });
  };
  const [templatesRev, setTemplatesRev] = useState(0);
  const [responsibleId, setResponsibleId] = useState(plan.responsible_user_id);
  const areaTranslate = useRef(new Translate({ layers: [] }));
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Feature[]>([]);
  const selected = selection.length === 1 ? selection[0]! : null;
  const [tool, setTool] = useState<DrawTool | null>(null);
  const [multi, setMulti] = useState(false);
  const [locked, setLocked] = useState(false);
  const [segment, setSegment] = useState({ lengthM: 10, angle: 0 });
  const [lineSign, setLineSign] = useState('605-10');
  const [allSigns, setAllSigns] = useState<SignEntry[]>([]);
  const lineSignRef = useRef(lineSign);
  /** Schilderlinie, die beim nächsten Zeichnen fortgesetzt wird („Fortsetzen“) */
  const continueRef = useRef<Feature | null>(null);
  const [rotation, setRotation] = useState(
    Math.round((plan.content.view.rotation * 180) / Math.PI),
  );
  const [undoable, setUndoable] = useState({ undo: false, redo: false });
  const syncHistory = () =>
    setUndoable({ undo: !!history.current?.canUndo, redo: !!history.current?.canRedo });

  const content = (): PlanContent => {
    const view = mapRef.current!.getView();
    return {
      ...plan.content,
      view: {
        center: toLonLat(view.getCenter()!) as [number, number],
        zoom: view.getZoom()!,
        rotation: view.getRotation(),
      },
      ...doc,
      ...(overlay && { overlay }),
      layers: planLayers,
      features: geojson.writeFeaturesObject(source.current.getFeatures()),
    };
  };
  const { lock, state, schedule, acquire, editable } = usePlanSession(
    plan.id,
    plan.version,
    content,
  );
  // Klick-Platzierung (Alternative zum Ziehen): gewähltes Schild per Klick auf die Karte setzen
  const [selectedSign, setSelectedSign] = useState<string | null>(null);
  const selectedRef = useRef(selectedSign);
  const editableRef = useRef(editable);
  const toolRef = useRef(tool);
  const multiRef = useRef(multi);
  useEffect(() => {
    selectedRef.current = selectedSign;
    editableRef.current = editable;
    toolRef.current = tool;
    multiRef.current = multi;
    lineSignRef.current = lineSign;
  }, [selectedSign, editable, tool, multi, lineSign]);

  /** Neue Elemente in die aktive Ebene legen (Standard-Ebene ohne Eintrag). */
  const toActiveLayer = (fs: Feature[]) => {
    const id = activeLayerRef.current;
    fs.forEach((f) => (id === DEFAULT_LAYER.id ? f.unset('layer') : f.set('layer', id)));
    return fs;
  };
  /** Ebenen ändern: neu zeichnen, nicht mehr bearbeitbare Elemente abwählen, speichern. */
  const updateLayers = (next: PlanLayer[]) => {
    setPlanLayers(next);
    if (!next.some((l) => l.id === activeLayer)) setActiveLayer(next[0]!.id);
    const still = selection.filter((f) => editableIn(next, f));
    if (still.length !== selection.length) choose(still);
    if (editable) commit(next); // Ebenen-Änderungen sind rückgängig machbar
  };
  /** Ebene löschen: ihre Elemente wandern in die erste verbleibende Ebene. */
  const deleteLayer = (id: string) => {
    const next = planLayers.filter((l) => l.id !== id);
    const target = next[0]!.id;
    source.current.getFeatures().forEach((f) => {
      if (layerOf(planLayers, f).id === id) f.set('layer', target);
    });
    updateLayers(next);
    commit();
  };

  /** Exportbereiche/Schriftfeld ändern; nur mit Sperre wird gespeichert (sonst nur lokal für den Export). */
  const updateDoc = (patch: Partial<ExportDoc>) => {
    setDoc((d) => ({ ...d, ...patch }));
    if (editable) schedule();
  };
  const updateDocRef = useRef(updateDoc);
  const docRef = useRef(doc);
  useEffect(() => {
    updateDocRef.current = updateDoc;
    docRef.current = doc;
  });

  /** Auswahl aus der Select-Interaktion übernehmen; Eckpunkte nur bei genau einem, nicht gesperrten Element. */
  const syncSelection = () => {
    const all = [...select.current.getFeatures().getArray()];
    modifyFeatures.current.clear();
    const one = all.length === 1 ? all[0]! : null;
    // Rechteck/Kreis behalten ihre Form: Maße im Panel statt Eckpunkte ziehen
    const shaped = ['rectangle', 'circle'].includes(one?.get('style'));
    if (one && !(one.getGeometry() instanceof Point) && !one.get('locked') && !shaped)
      modifyFeatures.current.push(one);
    setSelection(all);
  };
  const choose = (f: Feature | Feature[] | null) => {
    select.current.getFeatures().clear();
    for (const x of f ? [f].flat() : []) select.current.getFeatures().push(x);
    syncSelection();
  };

  /** Nach jeder abgeschlossenen Aktion: Schnappschuss für Rückgängig + Autosave. */
  const countLayers = () => {
    const counts: Record<string, number> = {};
    for (const f of source.current.getFeatures()) {
      const id = layerOf(layersRef.current, f).id;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    setLayerCounts(counts);
  };
  const commit = (layers?: PlanLayer[]) => {
    countLayers();
    syncSelection(); // z. B. nach Sperren/Entsperren
    history.current?.push(serialize(layers));
    syncHistory();
    schedule();
  };
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
    syncSelectionRef.current = syncSelection;
  });

  const restore = (state: string | null) => {
    if (state === null) return;
    choose(null);
    source.current.clear();
    const snap = JSON.parse(state) as { f: object; l: PlanLayer[] };
    source.current.addFeatures(geojson.readFeatures(snap.f));
    setPlanLayers(snap.l);
    if (!snap.l.some((l) => l.id === activeLayerRef.current)) setActiveLayer(snap.l[0]!.id);
    countLayers();
    syncHistory();
    schedule();
  };
  const undo = () => editable && restore(history.current!.undo());
  const redo = () => editable && restore(history.current!.redo());

  /** Löscht die ausgewählten Elemente; gesperrte bleiben stehen. */
  const remove = (fs: Feature[]) => {
    const deletable = fs.filter((f) => !f.get('locked'));
    if (!deletable.length) return;
    choose(null);
    deletable.forEach((f) => source.current.removeFeature(f));
    commit();
  };
  const duplicate = (fs: Feature[]) => {
    const d = 20 * mapRef.current!.getView().getResolution()!;
    const copies = fs.map((f) => {
      const copy = f.clone();
      copy.unset('locked');
      copy.getGeometry()!.translate(d, -d);
      return copy;
    });
    source.current.addFeatures(copies);
    choose(copies);
    commit();
  };
  const setLockedAll = (fs: Feature[], locked: boolean) => {
    fs.forEach((f) => (locked ? f.set('locked', true) : f.unset('locked')));
    commit();
  };

  useEffect(() => {
    history.current = new History(serialize());
    const featureLayer = new VectorLayer({
      source: source.current,
      // ausgeblendete Ebenen nicht zeichnen; Reihenfolge der Ebenen = Zeichenreihenfolge
      style: (f, res) => (layerOf(layersRef.current, f).visible ? featureStyle(f, res) : []),
      renderOrder: (a, b) => renderOrder(layersRef.current)(a, b),
    });
    featureLayerRef.current = featureLayer;
    select.current = new SelectInteraction({
      layers: [featureLayer],
      style: selectedStyle,
      hitTolerance: 6,
      filter: (f) => editableIn(layersRef.current, f),
      // Der letzte Klick einer Zeichnung kommt ~250 ms später noch als Einzelklick an → ignorieren
      condition: (e) => singleClick(e) && Date.now() - lastDrawEnd.current > 400,
      // Tablet: Schalter „Mehrfachauswahl“ ersetzt Shift + Klick; Tipp ins Leere hebt die Auswahl auf
      toggleCondition: (e) =>
        shiftKeyOnly(e) ||
        (tapMultiRef.current &&
          e.map.hasFeatureAtPixel(e.pixel, {
            layerFilter: (l) => l === featureLayer,
            hitTolerance: 6,
          })),
    });
    translate.current = new Translate({
      layers: [featureLayer],
      hitTolerance: 6,
      filter: (f) => !f.get('locked') && editableIn(layersRef.current, f),
    });
    // Rahmenauswahl mit Strg/Cmd + Ziehen; ergänzt die Auswahl (Shift+Klick schaltet einzelne um)
    dragBox.current = new DragBox({ condition: platformModifierKeyOnly });
    dragBox.current.on('boxend', () => {
      const box = dragBox.current.getGeometry();
      const sel = select.current.getFeatures();
      source.current.forEachFeatureIntersectingExtent(box.getExtent(), (f) => {
        if (!sel.getArray().includes(f) && editableIn(layersRef.current, f)) sel.push(f);
      });
      syncSelectionRef.current();
    });
    const modify = new Modify({ features: modifyFeatures.current, pixelTolerance: 8 });
    const areaLayer = new VectorLayer({
      source: areaSource.current,
      style: (f) => [
        new Style({
          stroke: new Stroke({
            color: f.get('preview') ? '#e8590c' : '#1971c2',
            width: 2,
            lineDash: [8, 6],
          }),
          fill: new Fill({
            color: f.get('preview') ? 'rgba(232,89,12,0.06)' : 'rgba(25,113,194,0.06)',
          }),
          text: new TextStyle({
            text: String(f.get('label')),
            font: 'bold 13px sans-serif',
            fill: new Fill({ color: f.get('preview') ? '#e8590c' : '#1971c2' }),
            backgroundFill: new Fill({ color: 'rgba(255,255,255,0.85)' }),
            padding: [2, 4, 2, 4],
          }),
        }),
      ],
    });
    areaTranslate.current = new Translate({
      layers: [areaLayer],
      hitTolerance: 4,
      filter: (f) => !f.get('preview'),
    });
    areaTranslate.current.on('translateend', (e) => {
      // neue Mitte = Mittelpunkt des verschobenen Rechtecks
      const f = e.features.item(0);
      const ring = (f.getGeometry() as Polygon).getCoordinates()[0]!;
      const c = [(ring[0]![0]! + ring[2]![0]!) / 2, (ring[0]![1]! + ring[2]![1]!) / 2];
      const areas = docRef.current.exportAreas.map((a) =>
        a.id === f.getId() ? { ...a, center: toLonLat(c) as [number, number] } : a,
      );
      updateDocRef.current({ exportAreas: areas });
    });
    const center = fromLonLat(plan.content.view.center);
    const layers = [
      ...(plan.background === 'map'
        ? [createBackground('basemap')]
        : [blankSheet(center, plan.content.blankSize!)]),
      featureLayer,
      areaLayer,
    ];
    const view = new View({
      center,
      zoom: plan.content.view.zoom,
      rotation: plan.content.view.rotation,
      maxZoom: 22,
    });
    const map = new OlMap({ target: mapEl.current!, layers, view });
    // Reihenfolge: zuletzt hinzugefügte Interaktion bekommt Ereignisse zuerst (Eckpunkte vor Verschieben)
    map.addInteraction(select.current);
    map.addInteraction(translate.current);
    map.addInteraction(dragBox.current);
    map.addInteraction(modify);
    map.addInteraction(areaTranslate.current);
    // Neuer Plan mit weißem Hintergrund: Blatt einpassen statt Deutschland-Übersicht
    if (plan.background === 'blank' && plan.version === 1) {
      view.fit(sheetExtent(center, plan.content.blankSize!), { padding: [40, 40, 40, 40] });
    }
    select.current.on('select', () => syncSelectionRef.current());
    // Mehrere ausgewählte Elemente gemeinsam verschieben: die übrigen um denselben Versatz mitziehen
    let group: Feature[] = [];
    let last: number[] = [];
    translate.current.on('translatestart', (e) => {
      const hit = e.features.item(0);
      const sel = select.current.getFeatures().getArray();
      group = sel.includes(hit) ? sel.filter((f) => f !== hit && !f.get('locked')) : [];
      last = e.coordinate;
    });
    translate.current.on('translating', (e) => {
      const [dx, dy] = [e.coordinate[0]! - last[0]!, e.coordinate[1]! - last[1]!];
      group.forEach((f) => f.getGeometry()!.translate(dx, dy));
      last = e.coordinate;
    });
    translate.current.on('translateend', () => commitRef.current());
    modify.on('modifyend', () => commitRef.current());
    view.on('change:rotation', () => setRotation(Math.round((view.getRotation() * 180) / Math.PI)));
    map.on('moveend', () => editableRef.current && schedule());
    map.on('singleclick', (e) => {
      if (calibRef.current) return calibClickRef.current(e.coordinate);
      if (!selectedRef.current || !editableRef.current || toolRef.current) return;
      const placed = toActiveLayer(
        place(source.current, selectedRef.current, e.coordinate, user.id),
      );
      choose(placed);
      if (placed.length) commitRef.current();
    });
    // Katalog laden; danach Schilder neu zeichnen (Stil braucht Größe und Datei aus dem Katalog)
    void loadCatalog().then((all) => {
      featureLayer.changed();
      setAllSigns(all);
    });
    mapRef.current = map;
    return () => map.setTarget(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Karte nur einmal je Plan aufbauen
  }, []);

  // Auswahl/Verschieben nur ohne aktives Zeichenwerkzeug; Verschieben nur mit Sperre
  useEffect(() => {
    const free = !tool && !selectedSign && !exportOpen && !calib;
    select.current.setActive(free);
    dragBox.current.setActive(free);
    translate.current.setActive(editable && free);
    areaTranslate.current.setActive(exportOpen);
    calibRef.current = !!calib;
  }, [editable, tool, selectedSign, exportOpen, calib]);

  // Lageplan-Bild laden (neu bei jedem Hochladen: rev)
  useEffect(() => {
    if (!overlay) return;
    let alive = true;
    loadImage(`/api/plans/${plan.id}/background-image?v=${overlay.rev}`).then(
      (img) => alive && setOverlayImg(img),
      () => alive && setOverlayError(t('overlay.loadError')),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuem Bild
  }, [overlay?.rev, plan.id]);
  // Schicht direkt über dem Hintergrund, bei jeder Änderung (Lage, Deckkraft) neu
  useEffect(() => {
    const layers = mapRef.current?.getLayers();
    if (!layers) return;
    if (overlayLayerRef.current) layers.remove(overlayLayerRef.current);
    overlayLayerRef.current = overlay && overlayImg ? overlayLayer(overlay, overlayImg) : null;
    if (overlayLayerRef.current) layers.insertAt(1, overlayLayerRef.current);
  }, [overlay, overlayImg]);

  const updateOverlay = (next: Overlay | undefined) => {
    setOverlay(next);
    if (editable) schedule();
  };
  const uploadOverlay = async (file: File) => {
    setOverlayError(null);
    setOverlayBusy(true);
    try {
      const blob = await fileToImageBlob(file);
      await api(`/api/plans/${plan.id}/background-image`, 'PUT', blob);
      const url = URL.createObjectURL(blob);
      const img = await loadImage(url);
      URL.revokeObjectURL(url);
      const v = mapRef.current!.getView();
      const ext = v.calculateExtent();
      updateOverlay(
        initialOverlay(
          img.naturalWidth,
          img.naturalHeight,
          v.getCenter()!,
          (ext[2]! - ext[0]!) * 0.7,
          (overlay?.rev ?? 0) + 1,
        ),
      );
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setOverlayError(
        t(
          code === 'type'
            ? 'overlay.badType'
            : code === 'too_large'
              ? 'overlay.tooLarge'
              : 'overlay.uploadError',
        ),
      );
    } finally {
      setOverlayBusy(false);
    }
  };
  const calibClick = (c: number[]) => {
    if (!calib || !overlay) return;
    const pairs = [...calib.pairs];
    const i = Math.floor(calib.step / 2);
    if (calib.step % 2 === 0) {
      const px = worldToPixel(overlay, c);
      if (px[0] < 0 || px[1] < 0 || px[0] > overlay.width || px[1] > overlay.height) return; // nicht auf dem Bild
      pairs[i] = { px };
    } else pairs[i] = { ...pairs[i], world: c };
    if (calib.step < 3) return setCalib({ step: calib.step + 1, pairs });
    setCalib(null);
    try {
      updateOverlay(calibrate(overlay, pairs as { px: number[]; world: number[] }[]));
    } catch {
      setOverlayError(t('overlay.tooClose'));
    }
  };
  useEffect(() => {
    calibClickRef.current = calibClick;
  });

  // Exportbereiche (nur bei offenem Export-Panel) als gedrehte Rechtecke auf der Karte
  useEffect(() => {
    areaSource.current.clear();
    if (!exportOpen) return;
    doc.exportAreas.forEach((a, i) => {
      try {
        const f = new Feature(new Polygon([areaFrame(a).ring]));
        f.setId(a.id);
        f.set('label', t('export.sheet', { n: i + 1 }));
        areaSource.current.addFeature(f);
      } catch {
        // ungültiger Maßstab: Bereich nicht zeichnen
      }
    });
    preview.forEach((a, i) => {
      const f = new Feature(new Polygon([areaFrame(a).ring]));
      f.setProperties({ preview: true, label: t('export.previousSheet', { n: i + 1 }) });
      areaSource.current.addFeature(f);
    });
  }, [doc.exportAreas, exportOpen, preview, t]);

  // Zeichen-Controller: Draw + Einrasten (Snap) für das gewählte Werkzeug
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tool || !editable) return;
    choose(null);
    const c = control.current;
    const d = createDraw(tool, source.current, c);
    const snap = new Snap({ source: source.current });
    const extending = continueRef.current;
    continueRef.current = null;
    const before = (extending?.getGeometry() as LineString | undefined)?.getCoordinates();
    d.on('drawstart', (e) => (sketch.current = e.feature));
    const restore = () => {
      if (extending && before && !source.current.hasFeature(extending)) {
        (extending.getGeometry() as LineString).setCoordinates(before);
        source.current.addFeature(extending);
      }
    };
    d.on('drawabort', () => {
      sketch.current = null;
      restore();
    });
    d.on('drawend', (e) => {
      lastDrawEnd.current = Date.now();
      sketch.current = null;
      c.lockedAngle = null;
      setLocked(false);
      if (e.feature !== extending) {
        e.feature.setProperties(
          newProps(tool, { text: t('tools.textDefault'), signId: lineSignRef.current }),
        );
        toActiveLayer([e.feature as Feature]);
      }
      // Das Feature landet direkt nach diesem Ereignis in der Quelle
      queueMicrotask(() => {
        if (isDegenerate(e.feature)) return source.current.removeFeature(e.feature);
        commitRef.current();
        if (tool === 'text' || !multiRef.current) {
          setTool(null);
          choose(e.feature);
        }
      });
    });
    map.addInteraction(d);
    map.addInteraction(snap);
    draw.current = d;
    if (extending && before) {
      // Draw fügt die Linie beim Abschluss selbst wieder in die Quelle ein
      source.current.removeFeature(extending);
      d.extend(extending as Feature<LineString>);
      // wie beim normalen Zeichnen: letzter Punkt = Mauszeiger (sonst setzt „Punkt setzen“ falsch an)
      (extending.getGeometry() as LineString).setCoordinates([...before, before.at(-1)!]);
    }
    return () => {
      map.removeInteraction(d);
      map.removeInteraction(snap);
      restore(); // Werkzeugwechsel mitten im Fortsetzen
      draw.current = null;
      sketch.current = null;
      c.lockedAngle = null;
      setLocked(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- choose/t sind stabil genug; nur bei Werkzeugwechsel neu aufbauen
  }, [tool, editable]);

  /**
   * Katalog ein-/ausklappen: die Karte wird breiter/schmaler. Damit der Plan nicht springt, bleibt der
   * rechte Kartenrand (der sich nicht bewegt) fest: die Mitte wandert um die halbe Breitenänderung.
   */
  const toggleCatalog = () => {
    catalogWidth.current = mapRef.current?.getSize()?.[0] ?? null;
    setCatalogCollapsed((c) => !c);
  };
  useEffect(() => {
    const map = mapRef.current;
    const before = catalogWidth.current;
    if (!map || before === null) return;
    catalogWidth.current = null;
    map.updateSize();
    const dw = map.getSize()![0]! - before; // > 0: Karte breiter geworden
    const view = map.getView();
    const k = (-dw / 2) * view.getResolution()!;
    const r = view.getRotation(); // Bildschirm-x zeigt in der Welt nach (cos r, sin r)
    view.adjustCenter([k * Math.cos(r), k * Math.sin(r)]);
  }, [catalogCollapsed]);
  const toggleGrid = () => {
    control.current.grid = !grid;
    setGrid(!grid);
  };
  const toggleLock = () => {
    const seg = currentSegment(sketch.current);
    if (control.current.lockedAngle !== null || !seg) control.current.lockedAngle = null;
    else control.current.lockedAngle = bearing(seg[0], seg[1]);
    setLocked(control.current.lockedAngle !== null);
  };
  const appendSegment = () => {
    const seg = currentSegment(sketch.current);
    if (!seg || !draw.current) return;
    const saved = control.current.lockedAngle;
    control.current.lockedAngle = null; // eingegebene Werte gelten exakt
    draw.current.appendCoordinates([pointAt(seg[0], segment.angle, segment.lengthM)]);
    control.current.lockedAngle = saved;
  };

  // Tastatur: Werkzeuge (Shift+Buchstabe), Fertig/Abbrechen, Löschen, Rückgängig
  useEffect(() => {
    const isInput = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement &&
      !!e.target.closest('input, textarea, select, [contenteditable="true"]');
    const down = (e: KeyboardEvent) => {
      control.current.shift = e.shiftKey;
      if (isInput(e)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        if (calib) setCalib(null);
        else if (sketch.current) draw.current?.abortDrawing();
        else if (tool) setTool(null);
        else if (selectedSign) setSelectedSign(null);
        else choose(null);
      } else if ((e.key === 'Enter' || e.key === ' ') && sketch.current) {
        e.preventDefault();
        draw.current?.finishDrawing();
      } else if (e.key === 'Backspace' && sketch.current) {
        e.preventDefault();
        draw.current?.removeLastPoint();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length && editable) {
        e.preventDefault();
        remove(selection);
      } else if (e.shiftKey && !mod && editable && TOOL_KEYS[e.key.toUpperCase()]) {
        setSelectedSign(null);
        setTool(TOOL_KEYS[e.key.toUpperCase()]!);
      }
    };
    const up = (e: KeyboardEvent) => (control.current.shift = e.shiftKey);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  useEffect(() => {
    if (plan.background === 'map')
      mapRef.current?.getLayers().setAt(0, createBackground(background));
  }, [background, plan.background]);

  const addArea = () => {
    const v = mapRef.current!.getView();
    const last = doc.exportAreas.at(-1);
    updateDoc({
      exportAreas: [
        ...doc.exportAreas,
        {
          id: crypto.randomUUID(),
          center: toLonLat(v.getCenter()!) as [number, number],
          paper: last?.paper ?? 'A3',
          landscape: last?.landscape ?? true,
          scale: last?.scale ?? 500,
          rotation: Math.round((v.getRotation() * 180) / Math.PI),
        },
      ],
    });
  };
  const showAreas = (areas: ExportArea[]) => {
    setPreview(areas);
    if (!areas.length) return;
    const all = areas.flatMap((a) => areaFrame(a).ring);
    mapRef.current!.getView().fit(new Polygon([all]).getExtent(), { padding: [40, 40, 40, 40] });
  };
  const showArea = (a: ExportArea) => {
    const v = mapRef.current!.getView();
    v.setRotation((a.rotation * Math.PI) / 180);
    v.fit(new Polygon([areaFrame(a).ring]), { padding: [40, 40, 40, 40] });
  };
  // Kacheln um den Plan im Hintergrund in den Server-Cache laden (Ergebnis egal, Server drosselt)
  const prefetch = () => {
    if (plan.background === 'map')
      void api(`/api/plans/${plan.id}/prefetch`, 'POST').catch(() => undefined);
  };
  useEffect(prefetch, []); // eslint-disable-line react-hooks/exhaustive-deps -- einmal je Plan

  const openExport = () => {
    if (!exportOpen) prefetch();
    setLayersOpen(false);
    setOverlayOpen(false);
    setCalib(null);
    setExportOpen((o) => !o);
    setPreview([]);
    setTool(null);
    setSelectedSign(null);
    choose(null);
    if (!exportOpen && doc.exportAreas.length === 0) addArea();
  };

  const legendFor = (features: Feature[]) => {
    const names = doc.legend.names ?? {};
    return legendEntries(features)
      .filter((e) => !doc.legend.hidden?.includes(e.key))
      .map((e) => ({ ...e, label: names[e.key]?.trim() || e.label }));
  };

  const runExport = async () => {
    setError(null);
    setProgress(0);
    try {
      // Ebenen: je Blatt die gewählten, sonst alle sichtbaren; Legende/Übersicht über alles Gedruckte
      const layerIds = (a: ExportArea) =>
        a.layers ?? planLayers.filter((l) => l.visible).map((l) => l.id);
      const all = source.current.getFeatures();
      const pageFeatures = (a: ExportArea) =>
        all.filter((f) => layerIds(a).includes(layerOf(planLayers, f).id));
      const printed = new Set(doc.exportAreas.flatMap(pageFeatures));
      const features = all.filter((f) => printed.has(f));
      const bg = plan.background === 'blank' ? 'blank' : background;
      const s = doc.exportSettings;
      const settings = await api<{ settings: Company; hasLogo: boolean }>('/api/settings');
      const logo = s.logo && settings.hasLogo ? await dataUrl('/api/settings/logo') : undefined;
      const signature =
        s.signature && responsibleId
          ? await dataUrl(`/api/users/${responsibleId}/signature`)
          : undefined;
      const names = await api<{ users: { id: string; name: string }[] }>('/api/users/names');
      const snapshot = content();
      const blob = await exportPdf({
        areas: doc.exportAreas,
        background: bg,
        overlay: overlay?.visible && overlayImg ? { overlay, img: overlayImg } : undefined,
        features,
        pageFeatures,
        settings: s,
        planName: plan.name,
        projectName: plan.project_name,
        meta: doc.meta,
        responsibleName: names.users.find((u) => u.id === responsibleId)?.name,
        company: settings.settings,
        logo,
        signature,
        legend: legendFor(features),
        pageLegend: (a) => legendFor(pageFeatures(a)),
        overview: signOverview(features),
        attribution: async (a) => {
          if (bg === 'blank') return '';
          const ring = areaFrame(a).ring.map((c) => toLonLat(c));
          const xs = ring.map((c) => c[0]!);
          const ys = ring.map((c) => c[1]!);
          const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(
            ',',
          );
          const attr = await api<{ basemap: string; dop: string[] }>(
            `/tiles/attribution?bbox=${bbox}`,
          );
          return bg === 'dop' ? attr.dop.join(' · ') : attr.basemap;
        },
        snapshot,
        onProgress: (d, n) => setProgress(Math.round((d / n) * 100)),
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${plan.name}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
      // Früherer Export: Parameter + Stand + PDF ablegen; der Download ist schon erledigt
      try {
        const r = await api<{ export: { id: string } }>(`/api/plans/${plan.id}/exports`, 'POST', {
          params: { areas: doc.exportAreas, settings: s, background: bg },
          snapshot,
        });
        await api(`/api/exports/${r.export.id}/pdf`, 'PUT', blob);
        setExportsRev((n) => n + 1);
      } catch {
        setError(t('export.saveFailed'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  const rotate = (deg: number) =>
    mapRef.current?.getView().setRotation((((deg % 360) + 360) % 360) * (Math.PI / 180));
  // Länge/Richtung, „Fertig“ usw. nur für Werkzeuge mit mehreren Punkten
  const isLineTool = !!tool && !['text', 'rectangle', 'circle', 'point'].includes(tool);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Group p="xs" gap="sm" wrap="wrap" style={{ borderBottom: '1px solid #dee2e6' }}>
        <Text fw={600}>
          {plan.project_name} / {plan.name}
        </Text>
        <Badge color={STATE_COLOR[state]} variant="light" role="status">
          {t(`editor.state.${state}`)}
        </Badge>
        <Button.Group>
          <Button
            size="xs"
            variant="default"
            disabled={!editable || !undoable.undo}
            onClick={undo}
            title="Strg+Z"
          >
            {t('editor.undo')}
          </Button>
          <Button
            size="xs"
            variant="default"
            disabled={!editable || !undoable.redo}
            onClick={redo}
            title="Strg+Y"
          >
            {t('editor.redo')}
          </Button>
        </Button.Group>
        {plan.background === 'map' && (
          <>
            <AddressSearch
              onPick={(lon, lat) => {
                const v = mapRef.current!.getView();
                v.setCenter(fromLonLat([lon, lat]));
                v.setZoom(Math.max(v.getZoom() ?? 0, 18));
              }}
            />
            <SegmentedControl
              size="xs"
              value={background}
              onChange={(v) => setBackground(v as Basemap)}
              data={[
                { value: 'basemap', label: t('prototype.basemap') },
                { value: 'dop', label: t('prototype.dop') },
              ]}
            />
          </>
        )}
        <Button
          size="xs"
          variant={exportOpen ? 'filled' : 'default'}
          aria-pressed={exportOpen}
          onClick={openExport}
        >
          {t('export.open')}
        </Button>
        <Button
          size="xs"
          variant={overlayOpen ? 'filled' : 'default'}
          aria-pressed={overlayOpen}
          onClick={() => {
            setOverlayOpen((o) => !o);
            setExportOpen(false);
            setLayersOpen(false);
            setCalib(null);
            setTool(null);
            setSelectedSign(null);
            choose(null);
          }}
        >
          {t('overlay.open')}
        </Button>
        <Button
          size="xs"
          variant={layersOpen ? 'filled' : 'default'}
          aria-pressed={layersOpen}
          onClick={() => {
            setLayersOpen((o) => !o);
            setExportOpen(false);
            setOverlayOpen(false);
            setCalib(null);
          }}
        >
          {t('layers.open', { name: planLayers.find((l) => l.id === activeLayer)?.name })}
        </Button>
        <Button size="xs" variant="default" onClick={() => setShareOpen(true)}>
          {t('share.open')}
        </Button>
      </Group>
      <Group
        px="xs"
        py={4}
        gap={4}
        wrap="wrap"
        style={{ borderBottom: '1px solid #dee2e6' }}
        role="toolbar"
        aria-label={t('tools.title')}
      >
        {DRAW_TOOLS.map((k) => (
          <Button
            key={k}
            size="compact-xs"
            variant={tool === k ? 'filled' : 'default'}
            disabled={!editable}
            aria-pressed={tool === k}
            title={`Shift+${Object.keys(TOOL_KEYS).find((key) => TOOL_KEYS[key] === k)}`}
            onClick={() => {
              setSelectedSign(null);
              setTool(tool === k ? null : k);
            }}
          >
            {t(`tools.${k}`)}
          </Button>
        ))}
        <Switch
          size="xs"
          ml="sm"
          label={t('tools.multi')}
          checked={multi}
          onChange={(e) => setMulti(e.currentTarget.checked)}
        />
        <Switch
          size="xs"
          ml="sm"
          label={t('tools.tapMulti')}
          checked={tapMulti}
          onChange={(e) => setTapMulti(e.currentTarget.checked)}
        />
        <Group gap={4} ml="auto" wrap="nowrap">
          <Text size="xs">{t('editor.rotation')}</Text>
          <ActionIcon
            size="sm"
            variant="default"
            aria-label={t('props.rotateLeft')}
            onClick={() => rotate(rotation - 15)}
          >
            ↺
          </ActionIcon>
          <NumberInput
            size="xs"
            w={70}
            aria-label={t('editor.rotation')}
            suffix="°"
            value={rotation}
            onChange={(v) => typeof v === 'number' && rotate(v)}
          />
          <ActionIcon
            size="sm"
            variant="default"
            aria-label={t('props.rotateRight')}
            onClick={() => rotate(rotation + 15)}
          >
            ↻
          </ActionIcon>
          <Button
            size="compact-xs"
            variant="subtle"
            disabled={rotation === 0}
            onClick={() => rotate(0)}
          >
            {t('editor.north')}
          </Button>
        </Group>
      </Group>
      {lock && !lock.mine && (
        <Alert color="yellow" py={6} radius={0}>
          <Group gap="sm">
            <Text size="sm">
              {lock.byName === user.name
                ? t('editor.lockedElsewhere')
                : lock.byName
                  ? t('editor.lockedBy', { name: lock.byName })
                  : t('editor.readOnly')}
            </Text>
            {!lock.byName && plan.status === 'active' && (
              <Button size="compact-xs" onClick={() => void acquire()}>
                {t('editor.edit')}
              </Button>
            )}
            {lock.byName && user.role === 'admin' && (
              <Button size="compact-xs" color="orange" onClick={() => void acquire(true)}>
                {t('editor.takeover')}
              </Button>
            )}
          </Group>
        </Alert>
      )}
      {state === 'conflict' && (
        <Alert color="red" py={6} radius={0}>
          <Group gap="sm">
            <Text size="sm">{t('editor.conflict')}</Text>
            <Button size="compact-xs" onClick={() => location.reload()}>
              {t('editor.reload')}
            </Button>
          </Group>
        </Alert>
      )}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative' }}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <div style={{ display: catalogCollapsed ? 'none' : 'flex' }}>
            <CatalogSidebar
              selected={selectedSign}
              userId={user.id}
              isAdmin={user.role === 'admin'}
              templatesRev={templatesRev}
              onSelect={(id) => {
                setTool(null);
                setSelectedSign(id);
              }}
              disabled={!editable}
            />
          </div>
          <ActionIcon
            variant="default"
            size="md"
            style={{ position: 'absolute', bottom: 16, left: '100%', marginLeft: 8, zIndex: 4 }}
            aria-label={t(catalogCollapsed ? 'catalog.expand' : 'catalog.collapse')}
            aria-expanded={!catalogCollapsed}
            onClick={toggleCatalog}
          >
            {catalogCollapsed ? '›' : '‹'}
          </ActionIcon>
        </div>
        <div style={{ flex: 1, position: 'relative' }}>
          <div
            ref={mapEl}
            style={{
              position: 'absolute',
              inset: 0,
              background: plan.background === 'blank' ? '#e9ecef' : undefined,
              cursor: (selectedSign || tool) && editable ? 'crosshair' : undefined,
            }}
            data-testid="map"
            onDragOver={(e) =>
              editable && e.dataTransfer.types.includes(SIGN_DRAG_TYPE) && e.preventDefault()
            }
            onDrop={(e) => {
              const id = e.dataTransfer.getData(SIGN_DRAG_TYPE);
              if (!id || !editable) return;
              e.preventDefault();
              const placed = toActiveLayer(
                place(
                  source.current,
                  id,
                  mapRef.current!.getEventCoordinate(e.nativeEvent),
                  user.id,
                ),
              );
              choose(placed);
              if (placed.length) commit();
            }}
          />
          {tool && (
            <Card
              shadow="sm"
              p="xs"
              withBorder
              style={{ position: 'absolute', top: 8, left: 52, maxWidth: 420 }} // neben den Zoom-Knöpfen
              data-testid="draw-hint"
            >
              <Text size="xs">
                {t(
                  tool === 'text'
                    ? 'tools.hintText'
                    : tool === 'rectangle'
                      ? 'tools.hintRect'
                      : tool === 'signLine'
                        ? 'tools.hintSignLine'
                        : 'tools.hint',
                )}
              </Text>
              {tool === 'signLine' && (
                <Select
                  size="xs"
                  mt={6}
                  label={t('tools.lineSign')}
                  searchable
                  allowDeselect={false}
                  value={lineSign}
                  data={allSigns.map((x) => ({ value: x.id, label: `${x.id} ${x.name}` }))}
                  onChange={(v) => v && setLineSign(v)}
                />
              )}
              {isLineTool && (
                <Group gap={4} mt={6} align="flex-end" wrap="nowrap">
                  <NumberInput
                    size="xs"
                    w={90}
                    label={t('tools.length')}
                    suffix=" m"
                    min={0.1}
                    decimalScale={2}
                    value={segment.lengthM}
                    onChange={(v) =>
                      typeof v === 'number' && setSegment({ ...segment, lengthM: v })
                    }
                  />
                  <NumberInput
                    size="xs"
                    w={80}
                    label={t('tools.angle')}
                    suffix="°"
                    min={0}
                    max={360}
                    value={segment.angle}
                    onChange={(v) => typeof v === 'number' && setSegment({ ...segment, angle: v })}
                  />
                  <Button size="xs" variant="default" onClick={appendSegment}>
                    {t('tools.addPoint')}
                  </Button>
                  <Button
                    size="xs"
                    variant={locked ? 'filled' : 'default'}
                    aria-pressed={locked}
                    onClick={toggleLock}
                  >
                    {t('tools.lockAngle')}
                  </Button>
                </Group>
              )}
              <Group gap={4} mt={6}>
                {isLineTool && (
                  <>
                    <Button size="xs" onClick={() => draw.current?.finishDrawing()}>
                      {t('tools.finish')}
                    </Button>
                    <Button
                      size="xs"
                      variant="default"
                      onClick={() => draw.current?.removeLastPoint()}
                    >
                      {t('tools.removePoint')}
                    </Button>
                  </>
                )}
                {isLineTool && (
                  <Button
                    size="xs"
                    variant={grid ? 'filled' : 'default'}
                    aria-pressed={grid}
                    onClick={toggleGrid}
                  >
                    {t('tools.grid')}
                  </Button>
                )}
                <Button
                  size="xs"
                  variant="subtle"
                  color="red"
                  onClick={() => (sketch.current ? draw.current?.abortDrawing() : setTool(null))}
                >
                  {t('common.cancel')}
                </Button>
              </Group>
            </Card>
          )}
          {selectedSign && editable && !tool && (
            <Card
              shadow="sm"
              p="xs"
              withBorder
              style={{ position: 'absolute', top: 8, left: 56, maxWidth: 380 }}
              data-testid="place-hint"
            >
              <Group gap="sm" wrap="nowrap">
                <Text size="xs">
                  {t('tools.placeHint', {
                    name: selectedSign.startsWith('tpl:')
                      ? templateById(selectedSign.slice(4))?.name
                      : (signById(selectedSign)?.name ?? selectedSign),
                  })}
                </Text>
                <Button size="xs" onClick={() => setSelectedSign(null)}>
                  {t('tools.done')}
                </Button>
              </Group>
            </Card>
          )}
        </div>
        {(layersOpen || overlayOpen || exportOpen || selection.length > 0) && (
          // Panels liegen über der Karte: die Karte behält ihre Größe und springt beim Auswählen nicht
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              zIndex: 3,
              display: 'flex',
              background: panelsCollapsed ? undefined : '#fff',
              boxShadow: panelsCollapsed ? undefined : '-2px 0 8px rgba(0,0,0,0.08)',
            }}
          >
            <ActionIcon
              variant="default"
              size="md"
              style={{ position: 'absolute', top: 8, left: -36 }}
              aria-label={t(panelsCollapsed ? 'editor.expandPanel' : 'editor.collapsePanel')}
              aria-expanded={!panelsCollapsed}
              onClick={() => setPanelsCollapsed((c) => !c)}
            >
              {panelsCollapsed ? '‹' : '›'}
            </ActionIcon>
            <div style={{ display: panelsCollapsed ? 'none' : 'flex', height: '100%' }}>
              {layersOpen && (
                <LayersPanel
                  layers={planLayers}
                  active={activeLayer}
                  counts={layerCounts}
                  editable={editable}
                  onActive={setActiveLayer}
                  onChange={updateLayers}
                  onDelete={deleteLayer}
                />
              )}
              {overlayOpen && (
                <OverlayPanel
                  overlay={overlay}
                  editable={editable}
                  busy={overlayBusy}
                  error={overlayError}
                  calibStep={calib?.step ?? null}
                  onUpload={(f) => void uploadOverlay(f)}
                  onChange={(patch) => overlay && updateOverlay({ ...overlay, ...patch })}
                  onCalibrate={() => {
                    setOverlayError(null);
                    setCalib({ step: 0, pairs: [] });
                  }}
                  onCancelCalibrate={() => setCalib(null)}
                  onRemove={() => {
                    void api(`/api/plans/${plan.id}/background-image`, 'DELETE');
                    setOverlayImg(null);
                    setCalib(null);
                    updateOverlay(undefined);
                  }}
                />
              )}
              {exportOpen && (
                <ExportPanel
                  doc={doc}
                  update={updateDoc}
                  editable={editable}
                  userName={user.name}
                  responsibleId={responsibleId}
                  onResponsible={(id) => {
                    setResponsibleId(id);
                    void api(`/api/plans/${plan.id}`, 'PATCH', { responsibleUserId: id });
                  }}
                  legendCandidates={() => legendEntries(source.current.getFeatures())}
                  onAddArea={addArea}
                  onShowArea={showArea}
                  user={user}
                  planId={plan.id}
                  exportsRev={exportsRev}
                  onShowAreas={showAreas}
                  layers={planLayers}
                  onCsv={() => {
                    const csv = overviewCsv(
                      signOverview(source.current.getFeatures()),
                      `${plan.project_name} – ${plan.name}`,
                    );
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(
                      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                    );
                    a.download = `${plan.name}-Schilderuebersicht.csv`;
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                  onExport={() => void runExport()}
                  progress={progress}
                  error={error}
                />
              )}
              {selected && !exportOpen && !overlayOpen && !layersOpen && (
                <PropertiesPanel
                  onContinue={() => {
                    continueRef.current = selected;
                    setTool('signLine');
                  }}
                  key={(selected as unknown as { ol_uid: string }).ol_uid}
                  feature={selected}
                  editable={editable}
                  onChange={() => commit()}
                  onDuplicate={() => duplicate([selected])}
                  onSaveTemplate={() => void openSaveTemplate([selected])}
                  layers={planLayers}
                  onDelete={() => remove([selected])}
                />
              )}
              {selection.length > 1 && !exportOpen && !overlayOpen && !layersOpen && (
                <Stack
                  gap="xs"
                  p="xs"
                  w={260}
                  style={{ borderLeft: '1px solid #dee2e6' }}
                  data-testid="properties"
                >
                  <Text fw={600}>{t('props.multi', { count: selection.length })}</Text>
                  <Text size="xs" c="dimmed">
                    {t('props.multiHint')}
                  </Text>
                  {editable && (
                    <MultiProps
                      features={selection}
                      layers={planLayers}
                      onChange={() => commit()}
                    />
                  )}
                  {editable && (
                    <Group gap={4}>
                      <Text size="xs">{t('props.rotateGroup')}</Text>
                      {[-15, 15].map((d) => (
                        <ActionIcon
                          key={d}
                          variant="default"
                          size="sm"
                          aria-label={t(d < 0 ? 'props.rotateGroupLeft' : 'props.rotateGroupRight')}
                          onClick={() => {
                            rotateGroup(
                              selection.filter((f) => !f.get('locked')),
                              d,
                            );
                            commit();
                          }}
                        >
                          {d < 0 ? '↺' : '↻'}
                        </ActionIcon>
                      ))}
                    </Group>
                  )}
                  {editable && (
                    <Group gap="xs">
                      <Button
                        size="compact-xs"
                        variant="default"
                        onClick={() => void openSaveTemplate(selection)}
                      >
                        {t('props.saveTemplate')}
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="default"
                        onClick={() => duplicate(selection)}
                      >
                        {t('props.duplicate')}
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="default"
                        onClick={() =>
                          setLockedAll(selection, !selection.every((f) => f.get('locked')))
                        }
                      >
                        {selection.every((f) => f.get('locked'))
                          ? t('props.unlockAll')
                          : t('props.lockAll')}
                      </Button>
                      <Button
                        size="compact-xs"
                        color="red"
                        variant="light"
                        onClick={() => remove(selection)}
                      >
                        {t('common.delete')}
                      </Button>
                    </Group>
                  )}
                </Stack>
              )}
            </div>
          </div>
        )}
      </div>
      {shareOpen && <ShareDialog planId={plan.id} onClose={() => setShareOpen(false)} />}
      {saveTemplate && (
        <SaveTemplateDialog
          features={saveTemplate.features}
          preview={saveTemplate.preview}
          onClose={() => setSaveTemplate(null)}
          onSaved={() => {
            setSaveTemplate(null);
            setTemplatesRev((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

/** Katalogeintrag setzen: Schild/Tafel oder Vorlage („tpl:<id>“, mehrere Elemente). */
function place(source: VectorSource, id: string, coordinate: number[], userId: string): Feature[] {
  if (!id.startsWith('tpl:')) return [addSign(source, id, coordinate, userId)];
  const tpl = templateById(id.slice(4));
  if (!tpl) return [];
  const features = placeTemplate(tpl.data, coordinate);
  source.addFeatures(features);
  return features;
}

function addSign(source: VectorSource, signId: string, coordinate: number[], userId: string) {
  recordUse(userId, signId);
  const f = new Feature({ geometry: new Point(coordinate) });
  f.setProperties({ kind: 'sign', signId, sizeM: DEFAULT_SIGN_SIZE_M });
  if (signById(signId)?.panel) f.set('text', 'Text'); // eigene Tafel
  source.addFeature(f);
  return f;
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

/** Ausgewählte Elemente unter einem Namen als Vorlage speichern (für alle in der Firma). */
function SaveTemplateDialog({
  features,
  preview,
  onClose,
  onSaved,
}: {
  features: Feature[];
  preview?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal opened onClose={onClose} title={t('props.saveTemplate')}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          api('/api/templates', 'POST', {
            name: name.trim(),
            data: toTemplateData(features),
            preview,
          }).then(onSaved, () => setError(t('errors.internal')));
        }}
      >
        <Stack>
          <Text size="sm">{t('props.templateHint', { count: features.length })}</Text>
          {preview && (
            <img
              src={preview}
              alt={t('props.templatePreview')}
              width={160}
              height={100}
              style={{ border: '1px solid #dee2e6' }}
            />
          )}
          <TextInput
            label={t('props.templateName')}
            required
            maxLength={100}
            data-autofocus
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          {error && (
            <Text c="red" size="sm" role="alert">
              {error}
            </Text>
          )}
          <Button type="submit" w="fit-content" disabled={!name.trim()}>
            {t('common.save')}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}

/** Gemeinsame Eigenschaften mehrerer Elemente: Größe aller Schilder, Farbe; gesperrte bleiben unverändert. */
function MultiProps({
  features,
  layers,
  onChange,
}: {
  features: Feature[];
  layers: PlanLayer[];
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const free = features.filter((f) => !f.get('locked'));
  const signs = free.filter((f) => ['sign', 'signLine'].includes(f.get('kind')));
  // Absperrungen haben feste Farben (rot/weiß)
  const colored = free.filter((f) => f.get('kind') !== 'sign' && f.get('style') !== 'barrier');
  const apply = (list: Feature[], key: string, value: unknown) => {
    list.forEach((f) => f.set(key, value));
    onChange();
  };
  const sizes = new Set(signs.map((f) => f.get('sizeM') as number));
  const colors = new Set(colored.map((f) => f.get('color') as string | undefined));
  return (
    <>
      {layers.length > 1 && (
        <Select
          size="xs"
          label={t('props.layer')}
          placeholder={t('props.mixed')}
          value={
            new Set(features.map((f) => layerOf(layers, f).id)).size === 1
              ? layerOf(layers, features[0]!).id
              : null
          }
          data={layers.map((l) => ({ value: l.id, label: l.name }))}
          onChange={(v) => v && apply(features, 'layer', v)}
        />
      )}
      {signs.length > 0 && (
        <NumberInput
          size="xs"
          label={t('props.allSizes', { count: signs.length })}
          min={0.5}
          max={50}
          step={0.5}
          suffix=" m"
          placeholder={t('props.mixed')}
          value={sizes.size === 1 ? [...sizes][0] : ''}
          onChange={(v) => typeof v === 'number' && v >= 0.5 && v <= 50 && apply(signs, 'sizeM', v)}
        />
      )}
      {colored.length > 0 && (
        <ColorInput
          size="xs"
          label={t('props.allColors', { count: colored.length })}
          format="hex"
          placeholder={t('props.mixed')}
          swatches={['#1c1c1c', '#d32f2f', '#f59f00', '#2f9e44', '#1971c2', '#ffffff']}
          value={colors.size === 1 ? ([...colors][0] ?? '') : ''}
          onChange={(v) => /^#[0-9a-f]{6}$/i.test(v) && apply(colored, 'color', v)}
        />
      )}
    </>
  );
}
