import { useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  NumberInput,
  Paper as Card,
  Progress,
  SegmentedControl,
  Select,
  Switch,
  Text,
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
import { fromExtent } from 'ol/geom/Polygon';
import { fromLonLat, toLonLat } from 'ol/proj';
import { Fill, Stroke, Style } from 'ol/style';
import 'ol/ol.css';
import {
  PAPER_SIZES_MM,
  defaultDpi,
  exportPage,
  mercatorScaleX,
  mercatorScaleY,
  bearing,
  pointAt,
  type Paper,
} from '@easyvzp/shared';
import { api, type User } from '../api';
import { createBackground, type Basemap } from '../map/layers';
import { featureStyle, selectedStyle } from '../map/style';
import { exportPdf } from '../export/exportPdf';
import { usePlanSession, type SaveState } from './usePlanSession';
import { CatalogSidebar, SIGN_DRAG_TYPE } from './CatalogSidebar';
import { DEFAULT_SIGN_SIZE_M, loadCatalog, type SignEntry } from '../catalog';
import '../map/proj';
import { History } from './history';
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
  const serialize = () => JSON.stringify(geojson.writeFeaturesObject(source.current.getFeatures()));
  const history = useRef<History | null>(null);
  const select = useRef(new SelectInteraction());
  const modifyFeatures = useRef(new Collection<Feature>());
  const translate = useRef(new Translate({ layers: [] }));
  const areaSource = useRef(new VectorSource());
  const control = useRef<DrawControl>({ shift: false, lockedAngle: null });
  const draw = useRef<Draw | null>(null);
  const sketch = useRef<Feature | null>(null);
  const [background, setBackground] = useState<Basemap>('basemap');
  const [paper, setPaper] = useState<Paper>('A4');
  const [landscape, setLandscape] = useState(true);
  const [scale, setScale] = useState<number>(500);
  const [dpi, setDpi] = useState<number>(defaultDpi('A4'));
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Feature | null>(null);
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

  /** Nach jeder abgeschlossenen Aktion: Schnappschuss für Rückgängig + Autosave. */
  const commit = () => {
    history.current?.push(serialize());
    syncHistory();
    schedule();
  };
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  const choose = (f: Feature | null) => {
    select.current.getFeatures().clear();
    if (f) select.current.getFeatures().push(f);
    modifyFeatures.current.clear();
    if (f && !(f.getGeometry() instanceof Point)) modifyFeatures.current.push(f);
    setSelected(f);
  };

  const restore = (state: string | null) => {
    if (state === null) return;
    choose(null);
    source.current.clear();
    source.current.addFeatures(geojson.readFeatures(JSON.parse(state)));
    syncHistory();
    schedule();
  };
  const undo = () => editable && restore(history.current!.undo());
  const redo = () => editable && restore(history.current!.redo());

  const remove = (f: Feature) => {
    choose(null);
    source.current.removeFeature(f);
    commit();
  };
  const duplicate = (f: Feature) => {
    const copy = f.clone();
    const d = 20 * mapRef.current!.getView().getResolution()!;
    copy.getGeometry()!.translate(d, -d);
    source.current.addFeature(copy);
    choose(copy);
    commit();
  };

  useEffect(() => {
    history.current = new History(serialize());
    const featureLayer = new VectorLayer({ source: source.current, style: featureStyle });
    select.current = new SelectInteraction({
      layers: [featureLayer],
      style: selectedStyle,
      hitTolerance: 6,
    });
    translate.current = new Translate({ layers: [featureLayer], hitTolerance: 6 });
    const modify = new Modify({ features: modifyFeatures.current, pixelTolerance: 8 });
    const center = fromLonLat(plan.content.view.center);
    const layers = [
      ...(plan.background === 'map'
        ? [createBackground('basemap')]
        : [blankSheet(center, plan.content.blankSize!)]),
      featureLayer,
      new VectorLayer({
        source: areaSource.current,
        style: new Style({
          stroke: new Stroke({ color: '#1971c2', width: 2, lineDash: [8, 6] }),
          fill: new Fill({ color: 'rgba(25,113,194,0.06)' }),
        }),
      }),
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
    map.addInteraction(modify);
    // Neuer Plan mit weißem Hintergrund: Blatt einpassen statt Deutschland-Übersicht
    if (plan.background === 'blank' && plan.version === 1) {
      view.fit(sheetExtent(center, plan.content.blankSize!), { padding: [40, 40, 40, 40] });
    }
    select.current.on('select', () => {
      const f = select.current.getFeatures().item(0) ?? null;
      choose(f);
    });
    translate.current.on('translateend', () => commitRef.current());
    modify.on('modifyend', () => commitRef.current());
    view.on('change:rotation', () => setRotation(Math.round((view.getRotation() * 180) / Math.PI)));
    map.on('moveend', () => editableRef.current && schedule());
    map.on('singleclick', (e) => {
      if (!selectedRef.current || !editableRef.current || toolRef.current) return;
      choose(addSign(source.current, selectedRef.current, e.coordinate));
      commitRef.current();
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
    select.current.setActive(!tool && !selectedSign);
    translate.current.setActive(editable && !tool && !selectedSign);
  }, [editable, tool, selectedSign]);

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
      sketch.current = null;
      c.lockedAngle = null;
      setLocked(false);
      if (e.feature !== extending)
        e.feature.setProperties(
          newProps(tool, { text: t('tools.textDefault'), signId: lineSignRef.current }),
        );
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
        if (sketch.current) draw.current?.abortDrawing();
        else if (tool) setTool(null);
        else if (selectedSign) setSelectedSign(null);
        else choose(null);
      } else if ((e.key === 'Enter' || e.key === ' ') && sketch.current) {
        e.preventDefault();
        draw.current?.finishDrawing();
      } else if (e.key === 'Backspace' && sketch.current) {
        e.preventDefault();
        draw.current?.removeLastPoint();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected && editable) {
        e.preventDefault();
        remove(selected);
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

  // Exportbereich als Rechteck um die Kartenmitte anzeigen
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const update = () => {
      const c = map.getView().getCenter() as [number, number];
      try {
        const p = exportPage({ paper, landscape, scale, dpi, centerLat: toLonLat(c)[1]! });
        const [w, h] = p.frame3857;
        areaSource.current.clear();
        areaSource.current.addFeature(
          new Feature(fromExtent([c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2])),
        );
      } catch {
        areaSource.current.clear();
      }
    };
    update();
    map.on('moveend', update);
    return () => map.un('moveend', update);
  }, [paper, landscape, scale, dpi]);

  const runExport = async () => {
    setError(null);
    setProgress(0);
    try {
      const map = mapRef.current!;
      const center = map.getView().getCenter() as [number, number];
      const area = areaSource.current.getFeatures()[0]?.getGeometry()?.getExtent();
      if (!area) throw new Error(t('prototype.noArea'));
      const bbox = [...toLonLat(area.slice(0, 2)), ...toLonLat(area.slice(2))].join(',');
      const attr = await api<{ basemap: string; dop: string[] }>(`/tiles/attribution?bbox=${bbox}`);
      const bg = plan.background === 'blank' ? 'blank' : background;
      const blob = await exportPdf({
        center,
        paper,
        landscape,
        scale,
        dpi,
        background: bg,
        attribution: bg === 'dop' ? attr.dop.join(' · ') : bg === 'basemap' ? attr.basemap : '',
        title: plan.name,
        features: source.current.getFeatures(),
        onProgress: (d, n) => setProgress(Math.round((d / n) * 100)),
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${plan.name}-${paper}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  const rotate = (deg: number) =>
    mapRef.current?.getView().setRotation((((deg % 360) + 360) % 360) * (Math.PI / 180));
  const isLineTool = tool && tool !== 'text' && tool !== 'rectangle';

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
        <Select
          aria-label={t('prototype.paper')}
          w={80}
          size="xs"
          value={paper}
          allowDeselect={false}
          data={Object.keys(PAPER_SIZES_MM)}
          onChange={(v) => {
            const p = (v ?? 'A4') as Paper;
            setPaper(p);
            setDpi(defaultDpi(p));
          }}
        />
        <Switch
          size="xs"
          label={t('prototype.landscape')}
          checked={landscape}
          onChange={(e) => setLandscape(e.currentTarget.checked)}
        />
        <NumberInput
          size="xs"
          aria-label={t('prototype.scale')}
          leftSection="1:"
          w={100}
          min={50}
          max={10000}
          value={scale}
          onChange={(v) => setScale(Number(v) || 0)}
        />
        <NumberInput
          size="xs"
          aria-label={t('prototype.dpi')}
          rightSection="dpi"
          w={90}
          min={72}
          max={600}
          value={dpi}
          onChange={(v) => setDpi(Number(v) || 0)}
        />
        <Button size="xs" onClick={runExport} loading={progress !== null}>
          {t('prototype.export')}
        </Button>
        {progress !== null && (
          <Progress value={progress} w={100} aria-label={t('prototype.progress')} />
        )}
        {error && (
          <Text c="red" size="sm" role="alert">
            {error}
          </Text>
        )}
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
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <CatalogSidebar
          selected={selectedSign}
          onSelect={(id) => {
            setTool(null);
            setSelectedSign(id);
          }}
          disabled={!editable}
        />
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
              choose(
                addSign(source.current, id, mapRef.current!.getEventCoordinate(e.nativeEvent)),
              );
              commit();
            }}
          />
          {tool && (
            <Card
              shadow="sm"
              p="xs"
              withBorder
              style={{ position: 'absolute', top: 8, left: 8, maxWidth: 420 }}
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
            </Card>
          )}
        </div>
        {selected && (
          <PropertiesPanel
            onContinue={() => {
              continueRef.current = selected;
              setTool('signLine');
            }}
            key={(selected as unknown as { ol_uid: string }).ol_uid}
            feature={selected}
            editable={editable}
            onChange={commit}
            onDuplicate={() => duplicate(selected)}
            onDelete={() => remove(selected)}
          />
        )}
      </div>
    </div>
  );
}

function addSign(source: VectorSource, signId: string, coordinate: number[]) {
  const f = new Feature({ geometry: new Point(coordinate) });
  f.setProperties({ kind: 'sign', signId, sizeM: DEFAULT_SIGN_SIZE_M });
  source.addFeature(f);
  return f;
}

/** Weißer Hintergrund: maßstäbliches Blatt (Breite × Länge in Metern) um die Planmitte. */
function sheetExtent(center: number[], size: { widthM: number; lengthM: number }) {
  const lat = toLonLat(center)[1]!;
  const w = (size.widthM * mercatorScaleX(lat)) / 2;
  const h = (size.lengthM * mercatorScaleY(lat)) / 2;
  return [center[0]! - w, center[1]! - h, center[0]! + w, center[1]! + h];
}

function blankSheet(center: number[], size: { widthM: number; lengthM: number }) {
  return new VectorLayer({
    source: new VectorSource({ features: [new Feature(fromExtent(sheetExtent(center, size)))] }),
    style: new Style({
      fill: new Fill({ color: '#ffffff' }),
      stroke: new Stroke({ color: '#adb5bd', width: 1 }),
    }),
  });
}
