import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  NumberInput,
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
import GeoJSON from 'ol/format/GeoJSON';
import Translate from 'ol/interaction/Translate';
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
  type Paper,
} from '@easyvzp/shared';
import { api, type User } from '../api';
import { createBackground, type Basemap } from '../map/layers';
import { featureStyle } from '../map/features';
import { exportPdf } from '../export/exportPdf';
import { usePlanSession, type SaveState } from './usePlanSession';
import { CatalogSidebar, SIGN_DRAG_TYPE } from './CatalogSidebar';
import { DEFAULT_SIGN_SIZE_M, loadCatalog } from '../catalog';
import '../map/proj';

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
  const translate = useRef(new Translate({ layers: [] }));
  const areaSource = useRef(new VectorSource());
  const [background, setBackground] = useState<Basemap>('basemap');
  const [paper, setPaper] = useState<Paper>('A4');
  const [landscape, setLandscape] = useState(true);
  const [scale, setScale] = useState<number>(500);
  const [dpi, setDpi] = useState<number>(defaultDpi('A4'));
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  useEffect(() => {
    selectedRef.current = selectedSign;
  }, [selectedSign]);
  const editableRef = useRef(editable);
  useEffect(() => {
    editableRef.current = editable;
  }, [editable]);

  useEffect(() => {
    const featureLayer = new VectorLayer({ source: source.current, style: featureStyle });
    translate.current = new Translate({ layers: [featureLayer] });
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
    const map = new OlMap({
      target: mapEl.current!,
      layers,
      view: new View({
        center,
        zoom: plan.content.view.zoom,
        rotation: plan.content.view.rotation,
        maxZoom: 22,
      }),
    });
    map.addInteraction(translate.current);
    // Neuer Plan mit weißem Hintergrund: Blatt einpassen statt Deutschland-Übersicht
    if (plan.background === 'blank' && plan.version === 1) {
      map
        .getView()
        .fit(sheetExtent(center, plan.content.blankSize!), { padding: [40, 40, 40, 40] });
    }
    translate.current.on('translateend', () => schedule());
    map.on('moveend', () => editableRef.current && schedule());
    map.on('singleclick', (e) => {
      if (!selectedRef.current || !editableRef.current) return;
      addSign(source.current, selectedRef.current, e.coordinate);
      schedule();
    });
    // Katalog laden; danach Schilder neu zeichnen (Stil braucht Größe und Datei aus dem Katalog)
    void loadCatalog().then(() => featureLayer.changed());
    mapRef.current = map;
    return () => map.setTarget(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Karte nur einmal je Plan aufbauen
  }, []);

  useEffect(() => translate.current.setActive(editable), [editable]);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Group p="xs" gap="sm" wrap="wrap" style={{ borderBottom: '1px solid #dee2e6' }}>
        <Text fw={600}>
          {plan.project_name} / {plan.name}
        </Text>
        <Badge color={STATE_COLOR[state]} variant="light" role="status">
          {t(`editor.state.${state}`)}
        </Badge>
        {plan.background === 'map' && (
          <SegmentedControl
            size="xs"
            value={background}
            onChange={(v) => setBackground(v as Basemap)}
            data={[
              { value: 'basemap', label: t('prototype.basemap') },
              { value: 'dop', label: t('prototype.dop') },
            ]}
          />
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
        <CatalogSidebar selected={selectedSign} onSelect={setSelectedSign} disabled={!editable} />
        <div
          ref={mapEl}
          style={{
            flex: 1,
            background: plan.background === 'blank' ? '#e9ecef' : undefined,
            cursor: selectedSign && editable ? 'copy' : undefined,
          }}
          data-testid="map"
          onKeyDown={(e) => e.key === 'Escape' && setSelectedSign(null)}
          onDragOver={(e) =>
            editable && e.dataTransfer.types.includes(SIGN_DRAG_TYPE) && e.preventDefault()
          }
          onDrop={(e) => {
            const id = e.dataTransfer.getData(SIGN_DRAG_TYPE);
            if (!id || !editable) return;
            e.preventDefault();
            addSign(source.current, id, mapRef.current!.getEventCoordinate(e.nativeEvent));
            schedule();
          }}
        />
      </div>
    </div>
  );
}

function addSign(source: VectorSource, signId: string, coordinate: number[]) {
  const f = new Feature({ geometry: new Point(coordinate) });
  f.setProperties({ kind: 'sign', signId, sizeM: DEFAULT_SIGN_SIZE_M });
  source.addFeature(f);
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
