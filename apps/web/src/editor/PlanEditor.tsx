import { useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Autocomplete,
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
import GeoJSON from 'ol/format/GeoJSON';
import Translate from 'ol/interaction/Translate';
import SelectInteraction from 'ol/interaction/Select';
import Modify from 'ol/interaction/Modify';
import Collection from 'ol/Collection';
import DragBox from 'ol/interaction/DragBox';
import DragPan from 'ol/interaction/DragPan';
import { platformModifierKeyOnly, shiftKeyOnly, singleClick } from 'ol/events/condition';
import Polygon from 'ol/geom/Polygon';
import { fromLonLat, toLonLat } from 'ol/proj';
import { Fill, Stroke, Style, Text as TextStyle } from 'ol/style';
import 'ol/ol.css';
import { api, type User } from '../api';
import { download } from '../format';
import { createBackground, type Basemap } from '../map/layers';
import { featureStyle, selectedStyle } from '../map/style';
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
import { useOverlay } from './useOverlay';
import { runExport } from './runExport';
import type { Company } from '../export/exportPdf';
import { planDxf, UTM32_PRJ, worldFile } from '../export/dxf';
import { apiErrorText } from '../pages/useError';
import { strToU8, zipSync } from 'fflate';
import { signGraphics } from '../export/signGraphic';
import { recordUse } from './usage';
import { LayersPanel } from './LayersPanel';
import { usePlanLayers } from './usePlanLayers';
import { useDrawTool } from './useDrawTool';
import { editableIn, layerOf, renderOrder, type PlanLayer } from './planLayers';
import { OverlayPanel } from './OverlayPanel';
import { ShareDialog } from './ShareDialog';
import type { Overlay } from '../map/overlay';
import {
  capturePreview,
  placeTemplate,
  templateById,
  templateFolders,
  toTemplateData,
  type Template,
} from './templates';
import { arrange, rotateGroup, type Arrange } from './shapes';
import { PlanSearch } from './PlanSearch';
import { ShortcutsDialog } from './ShortcutsDialog';
import { VersionsDialog } from './VersionsDialog';
import { AddressSearch } from './AddressSearch';
import { PropertiesPanel } from './PropertiesPanel';
import { DRAW_TOOLS, TOOL_KEYS } from './tools';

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
  stale: 'orange',
  readonly: 'gray',
};

/** Schlüssel der Zwischenablage für Elemente (je Browser, planübergreifend). */
const CLIPBOARD = 'easyvzp.clipboard';
/** „Katalog-Eintrag“ für das Einfügen per Antippen (wie ein Schild setzen) */
const CLIP_ID = 'clip:';

/** Inhalt der Zwischenablage, falls gültig. */
function readClipboard(): Template['data'] | null {
  try {
    const data = JSON.parse(localStorage.getItem(CLIPBOARD) ?? 'null') as Template['data'] | null;
    return data?.type === 'FeatureCollection' &&
      Array.isArray(data.features) &&
      data.features.length
      ? data
      : null;
  } catch {
    return null;
  }
}

/** Lageplan-Bild wie gespeichert (PNG/JPEG); undefined, wenn es sich nicht laden lässt. */
async function overlayFile(planId: string, rev: number) {
  const r = await fetch(`/api/plans/${planId}/background-image?v=${rev}`);
  if (!r.ok) return undefined;
  const bytes = new Uint8Array(await r.arrayBuffer());
  return { bytes, png: bytes[0] === 0x89 }; // PNG beginnt mit 0x89 'PNG', sonst JPEG
}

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
  // Tablet: Antippen ergänzt die Auswahl; 15°-Raster als Schalter; Katalog einklappbar
  const [tapMulti, setTapMulti] = useState(false);
  const tapMultiRef = useRef(false);
  const [catalogCollapsed, setCatalogCollapsed] = useState(() => window.innerWidth < 1100);
  const catalogWidth = useRef<number | null>(null);
  useEffect(() => {
    tapMultiRef.current = tapMulti;
  });
  const translate = useRef(new Translate({ layers: [] }));
  const areaSource = useRef(new VectorSource());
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
  const [overlayOpen, setOverlayOpen] = useState(false);
  // Speichern kommt erst aus usePlanSession (weiter unten); der Hook ruft es über diesen Ref
  const saveOverlay = useRef<() => void>(() => undefined);
  // Sperr-Token dieses Editor-Fensters (Speichern und Lageplan ändern nur mit diesem Token)
  const [lockToken] = useState(() => crypto.randomUUID());
  const {
    overlay,
    overlayImg,
    overlayBusy,
    overlayError,
    setOverlayError,
    calib,
    setCalib,
    calibRef,
    calibClickRef,
    updateOverlay,
    uploadOverlay,
    removeOverlay,
  } = useOverlay({
    planId: plan.id,
    lockToken,
    initial: plan.content.overlay as Overlay | undefined,
    mapRef,
    onChange: () => saveOverlay.current(),
  });
  const [shareOpen, setShareOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  // Zwischenablage vorhanden? (auch aus einem anderen Tab)
  const [hasClip, setHasClip] = useState(() => !!readClipboard());
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === CLIPBOARD && setHasClip(!!readClipboard());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  // Touch: Rahmenauswahl per Ziehen statt Kartenverschieben (einmalig, danach wieder verschieben)
  const [boxMode, setBoxMode] = useState(false);
  const boxModeRef = useRef(false);
  useEffect(() => {
    boxModeRef.current = boxMode;
    mapRef.current?.getInteractions().forEach((i) => i instanceof DragPan && i.setActive(!boxMode));
  }, [boxMode]);
  // Ebenen (Bestand, Bauphasen …)
  const {
    layers: planLayers,
    active: activeLayer,
    setActive: setActiveLayer,
    counts: layerCounts,
    layersRef,
    featureLayerRef,
    replace: replaceLayers,
    toActive: toActiveLayer,
    recount: countLayers,
  } = usePlanLayers(plan.content as { layers?: PlanLayer[] }, source);
  const [layersOpen, setLayersOpen] = useState(false);
  const [panelsCollapsed, setPanelsCollapsed] = useState(false);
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
  /** Hintergrund, bei dem Luftbildkacheln nicht luden (Landesdienst gestört) */
  const [tileError, setTileError] = useState<Basemap | null>(null);
  const [selection, setSelection] = useState<Feature[]>([]);
  const selected = selection.length === 1 ? selection[0]! : null;
  const [allSigns, setAllSigns] = useState<SignEntry[]>([]);
  // Firmenweite Standard-Schildergröße (Firmendaten), sonst 6 m
  const signSize = useRef(DEFAULT_SIGN_SIZE_M);
  useEffect(() => {
    void api<{ settings: Company }>('/api/settings')
      .then(({ settings }) => (signSize.current = settings.signSizeM ?? DEFAULT_SIGN_SIZE_M))
      .catch(() => undefined);
  }, []);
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
      overlay, // auch „undefined“ setzen: sonst bliebe ein entfernter Lageplan aus plan.content stehen
      layers: planLayers,
      features: geojson.writeFeaturesObject(source.current.getFeatures()),
    };
  };
  const { lock, state, schedule, acquire, editable, restoreVersion } = usePlanSession(
    plan.id,
    plan.version,
    content,
    lockToken,
  );
  // Klick-Platzierung (Alternative zum Ziehen): gewähltes Schild per Klick auf die Karte setzen
  const [selectedSign, setSelectedSign] = useState<string | null>(null);
  const selectedRef = useRef(selectedSign);
  const editableRef = useRef(editable);
  useEffect(() => {
    selectedRef.current = selectedSign;
    editableRef.current = editable;
  }, [selectedSign, editable]);

  /** Ebenen ändern: neu zeichnen, nicht mehr bearbeitbare Elemente abwählen, speichern. */
  const updateLayers = (next: PlanLayer[]) => {
    replaceLayers(next);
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
    saveOverlay.current = () => editable && schedule();
    syncSelectionRef.current = syncSelection;
  });

  const {
    tool,
    setTool,
    toolRef,
    multi,
    setMulti,
    locked,
    grid,
    segment,
    setSegment,
    lineSign,
    setLineSign,
    control,
    draw,
    sketch,
    continueRef,
    lastDrawEnd,
    toggleGrid,
    toggleLock,
    appendSegment,
  } = useDrawTool(mapRef, source, editable, {
    onStart: () => choose(null),
    onEnd: (f, isNew, done) => {
      if (isNew) toActiveLayer([f]);
      commitRef.current();
      if (done) choose(f);
    },
  });

  const restore = (state: string | null) => {
    if (state === null) return;
    choose(null);
    source.current.clear();
    const snap = JSON.parse(state) as { f: object; l: PlanLayer[] };
    source.current.addFeatures(geojson.readFeatures(snap.f));
    replaceLayers(snap.l);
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
  /** Zwischenablage im Browser (localStorage): Abstände in Metern wie bei Vorlagen – auch zwischen Plänen. */
  const copy = (fs: Feature[]) => {
    localStorage.setItem(CLIPBOARD, JSON.stringify(toTemplateData(fs)));
    setHasClip(true);
  };
  /** Strg+V: in der Kartenmitte einfügen (per Knopf: an der angetippten Stelle, siehe place) */
  const paste = () => {
    const data = readClipboard();
    if (!data) return;
    const placed = toActiveLayer(placeTemplate(data, mapRef.current!.getView().getCenter()!));
    source.current.addFeatures(placed);
    choose(placed);
    commit();
  };
  const arrangeSelection = (mode: Arrange) => {
    arrange(
      selection.filter((f) => !f.get('locked')),
      mode,
      mapRef.current!.getView().getRotation(),
    );
    commit();
  };
  /** Katalog-Eintrag (Schild, Vorlage) an einer Kartenstelle ablegen – Maus und Finger. */
  const dropAt = (id: string, coordinate: number[]) => {
    const placed = toActiveLayer(place(source.current, id, coordinate, user.id, signSize.current));
    choose(placed);
    if (placed.length) commit();
  };
  /** Treffer der Suche im Plan auswählen und anzeigen. */
  const showFeature = (f: Feature) => {
    choose(f);
    mapRef.current!.getView().fit(f.getGeometry()!.getExtent(), {
      maxZoom: 20,
      padding: [80, 80, 80, 80],
      duration: 300,
    });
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
    dragBox.current = new DragBox({
      condition: (e) => boxModeRef.current || platformModifierKeyOnly(e),
    });
    dragBox.current.on('boxend', () => {
      setBoxMode(false);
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
        place(source.current, selectedRef.current, e.coordinate, user.id, signSize.current),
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
  }, [editable, tool, selectedSign, exportOpen, calib]);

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

  // Tastatur: Werkzeuge (Shift+Buchstabe), Fertig/Abbrechen, Löschen, Rückgängig
  useEffect(() => {
    const isInput = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement &&
      !!e.target.closest('input, textarea, select, [contenteditable="true"]');
    const down = (e: KeyboardEvent) => {
      control.current.shift = e.shiftKey;
      if (isInput(e)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === '?') {
        setShortcutsOpen(true);
      } else if (mod && e.key.toLowerCase() === 'c' && selection.length) {
        e.preventDefault();
        copy(selection);
      } else if (mod && e.key.toLowerCase() === 'v' && editable) {
        e.preventDefault();
        paste();
      } else if (mod && e.key.toLowerCase() === 'z') {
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
      mapRef.current?.getLayers().setAt(
        0,
        createBackground(background, true, () => setTileError(background)),
      );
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

  const startExport = async () => {
    setError(null);
    setProgress(0);
    let missing = false;
    try {
      const stored = await runExport({
        plan,
        doc,
        background: plan.background === 'blank' ? 'blank' : background,
        overlay: overlay?.visible && overlayImg ? { overlay, img: overlayImg } : undefined,
        features: source.current.getFeatures(),
        layers: planLayers,
        responsibleId,
        snapshot: content(),
        onProgress: setProgress,
        onTileError: () => (missing = true),
      });
      if (stored) setExportsRev((n) => n + 1);
      const problems = [!stored && t('export.saveFailed'), missing && t('export.missingTiles')];
      setError(problems.filter(Boolean).join(' ') || null);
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
        <PlanSearch features={() => source.current.getFeatures()} onPick={showFeature} />
        <ActionIcon
          variant="default"
          aria-label={t('keys.title')}
          title={t('keys.title')}
          onClick={() => setShortcutsOpen(true)}
        >
          ?
        </ActionIcon>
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
        <Button size="xs" variant="default" onClick={() => setVersionsOpen(true)}>
          {t('versions.open')}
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
        <Button
          size="compact-xs"
          ml="sm"
          variant={boxMode ? 'filled' : 'default'}
          aria-pressed={boxMode}
          title={t('tools.boxSelectHint')}
          onClick={() => setBoxMode((b) => !b)}
        >
          {t('tools.boxSelect')}
        </Button>
        <Button
          size="compact-xs"
          variant={selectedSign === CLIP_ID ? 'filled' : 'default'}
          disabled={!editable || !hasClip}
          title={t('tools.pasteHint')}
          onClick={() => {
            setTool(null);
            setSelectedSign(selectedSign === CLIP_ID ? null : CLIP_ID);
          }}
        >
          {t('tools.paste')}
        </Button>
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
      {tileError === 'dop' && background === 'dop' && (
        <Alert
          color="yellow"
          py={6}
          radius={0}
          withCloseButton
          onClose={() => setTileError(null)}
          data-testid="tile-error"
        >
          <Group gap="sm">
            <Text size="sm">{t('editor.tileError')}</Text>
            <Button size="compact-xs" variant="default" onClick={() => setBackground('basemap')}>
              {t('editor.toBasemap')}
            </Button>
          </Group>
        </Alert>
      )}
      {(state === 'conflict' || state === 'stale') && (
        <Alert color="red" py={6} radius={0}>
          <Group gap="sm">
            <Text size="sm">{t(state === 'stale' ? 'editor.stale' : 'editor.conflict')}</Text>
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
              onTouchDrop={(id, clientX, clientY) => {
                // nur, wenn der Finger über der Karte losgelassen wurde
                const el = document.elementFromPoint(clientX, clientY);
                if (!editable || !el || !mapEl.current?.contains(el)) return;
                const map = mapRef.current!;
                dropAt(id, map.getCoordinateFromPixel(map.getEventPixel({ clientX, clientY })));
              }}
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
              dropAt(id, mapRef.current!.getEventCoordinate(e.nativeEvent));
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
                    name:
                      selectedSign === CLIP_ID
                        ? t('tools.clipboard')
                        : selectedSign.startsWith('tpl:')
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
                  onRemove={removeOverlay}
                />
              )}
              {exportOpen && (
                <ExportPanel
                  doc={doc}
                  update={updateDoc}
                  editable={editable}
                  userName={user.name}
                  responsibleId={responsibleId}
                  onResponsible={(id) =>
                    // erst nach dem Speichern übernehmen: der Export holt die Unterschrift vom Server
                    // (gespeicherte Person) – Name und Unterschrift müssen zusammenpassen
                    void api(`/api/plans/${plan.id}`, 'PATCH', { responsibleUserId: id }).then(
                      () => setResponsibleId(id),
                      (e: unknown) => setError(apiErrorText(e)),
                    )
                  }
                  legendCandidates={() => legendEntries(source.current.getFeatures())}
                  onAddArea={addArea}
                  onShowArea={showArea}
                  user={user}
                  planId={plan.id}
                  exportsRev={exportsRev}
                  onShowAreas={showAreas}
                  layers={planLayers}
                  onCsv={() =>
                    download(
                      overviewCsv(
                        signOverview(source.current.getFeatures()),
                        `${plan.project_name} – ${plan.name}`,
                      ),
                      'text/csv;charset=utf-8',
                      `${plan.name}-${t('export.csvFile')}.csv`,
                    )
                  }
                  dxfZip={!!overlay}
                  onDxf={async () => {
                    try {
                      const features = source.current.getFeatures();
                      const dxf = planDxf(features, planLayers, await signGraphics(features));
                      const image = overlay && (await overlayFile(plan.id, overlay.rev));
                      if (!overlay || !image) {
                        download(dxf, 'application/dxf', `${plan.name}.dxf`);
                        return;
                      }
                      // Lageplan dazu: R12 kennt keine Bilder → ZIP mit Bild, Weltdatei und .prj
                      const base = plan.name.replace(/[/\\:*?"<>|]/g, '_');
                      const [ext, world] = image.png ? ['png', 'pgw'] : ['jpg', 'jgw'];
                      const zip = zipSync({
                        [`${base}.dxf`]: strToU8(dxf),
                        [`${base}-lageplan.${ext}`]: image.bytes,
                        [`${base}-lageplan.${world}`]: strToU8(worldFile(overlay)),
                        [`${base}-lageplan.prj`]: strToU8(UTM32_PRJ),
                      });
                      download(zip, 'application/zip', `${plan.name}.zip`);
                    } catch (e) {
                      setError(apiErrorText(e));
                    }
                  }}
                  onExport={() => void startExport()}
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
                  onCopy={() => copy([selected])}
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
                    <Group gap={4}>
                      <Text size="xs">{t('props.arrange')}</Text>
                      {(
                        [
                          ['left', '⇤'],
                          ['centerX', '↔'],
                          ['right', '⇥'],
                          ['top', '⤒'],
                          ['centerY', '↕'],
                          ['bottom', '⤓'],
                          ...(selection.length > 2
                            ? ([
                                ['distributeX', '⋯'],
                                ['distributeY', '⋮'],
                              ] as const)
                            : []),
                        ] as const
                      ).map(([mode, icon]) => (
                        <ActionIcon
                          key={mode}
                          variant="default"
                          size="sm"
                          aria-label={t(`props.arrangeMode.${mode}`)}
                          title={t(`props.arrangeMode.${mode}`)}
                          onClick={() => arrangeSelection(mode)}
                        >
                          {icon}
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
                      <Button size="compact-xs" variant="default" onClick={() => copy(selection)}>
                        {t('props.copy')}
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
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {versionsOpen && (
        <VersionsDialog
          planId={plan.id}
          editable={editable}
          onRestore={restoreVersion}
          onClose={() => setVersionsOpen(false)}
        />
      )}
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
function place(
  source: VectorSource,
  id: string,
  coordinate: number[],
  userId: string,
  sizeM: number,
): Feature[] {
  if (id === CLIP_ID) {
    const data = readClipboard();
    if (!data) return [];
    const pasted = placeTemplate(data, coordinate);
    source.addFeatures(pasted);
    return pasted;
  }
  if (!id.startsWith('tpl:')) return [addSign(source, id, coordinate, userId, sizeM)];
  const tpl = templateById(id.slice(4));
  if (!tpl) return [];
  const features = placeTemplate(tpl.data, coordinate);
  source.addFeatures(features);
  return features;
}

function addSign(
  source: VectorSource,
  signId: string,
  coordinate: number[],
  userId: string,
  sizeM: number,
) {
  recordUse(userId, signId);
  const f = new Feature({ geometry: new Point(coordinate) });
  f.setProperties({ kind: 'sign', signId, sizeM });
  if (signById(signId)?.panel) f.set('text', 'Text'); // eigene Tafel
  source.addFeature(f);
  return f;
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
  const [folder, setFolder] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal opened onClose={onClose} title={t('props.saveTemplate')}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          api('/api/templates', 'POST', {
            name: name.trim(),
            folder: folder.trim(),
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
          <Autocomplete
            label={t('props.templateFolder')}
            maxLength={100}
            data={templateFolders()}
            value={folder}
            onChange={setFolder}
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
