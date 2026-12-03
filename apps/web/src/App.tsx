import { useEffect, useRef, useState } from 'react';
import {
  Button,
  Group,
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
import { fromExtent } from 'ol/geom/Polygon';
import { fromLonLat, toLonLat } from 'ol/proj';
import { Fill, Stroke, Style } from 'ol/style';
import 'ol/ol.css';
import { PAPER_SIZES_MM, defaultDpi, exportPage, type Paper } from '@easyvzp/shared';
import { createBackground, type Basemap } from './map/layers';
import { featureStyle, prototypeFeatures } from './map/features';
import { exportPdf } from './export/exportPdf';
import './map/proj';

const PLACES = {
  laatzen: { label: 'Laatzen (NI)', lonLat: [9.8469, 52.2742] },
  muenchen: { label: 'München (BY)', lonLat: [11.5755, 48.1372] },
} as const;

export function App() {
  const { t } = useTranslation();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  const features = useRef(prototypeFeatures());
  const areaSource = useRef(new VectorSource());
  const [background, setBackground] = useState<Basemap>('dop');
  const [paper, setPaper] = useState<Paper>('A4');
  const [landscape, setLandscape] = useState(true);
  const [scale, setScale] = useState<number>(500);
  const [dpi, setDpi] = useState<number>(defaultDpi('A4'));
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const map = new OlMap({
      target: mapEl.current!,
      layers: [
        createBackground('dop'),
        new VectorLayer({
          source: new VectorSource({ features: features.current }),
          style: featureStyle,
        }),
        new VectorLayer({
          source: areaSource.current,
          style: new Style({
            stroke: new Stroke({ color: '#1971c2', width: 2, lineDash: [8, 6] }),
            fill: new Fill({ color: 'rgba(25,113,194,0.06)' }),
          }),
        }),
      ],
      view: new View({ center: fromLonLat([...PLACES.laatzen.lonLat]), zoom: 18, maxZoom: 22 }),
    });
    mapRef.current = map;
    return () => map.setTarget(undefined);
  }, []);

  useEffect(() => {
    mapRef.current?.getLayers().setAt(0, createBackground(background));
  }, [background]);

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

  const goTo = (key: keyof typeof PLACES) =>
    mapRef.current?.getView().animate({ center: fromLonLat([...PLACES[key].lonLat]), zoom: 18 });

  const runExport = async () => {
    const map = mapRef.current!;
    setError(null);
    setProgress(0);
    try {
      const center = map.getView().getCenter() as [number, number];
      const area = areaSource.current.getFeatures()[0]?.getGeometry()?.getExtent();
      if (!area) throw new Error(t('prototype.noArea'));
      const bbox = [...toLonLat(area.slice(0, 2)), ...toLonLat(area.slice(2))].join(',');
      const attr = (await (await fetch(`/tiles/attribution?bbox=${bbox}`)).json()) as {
        basemap: string;
        dop: string[];
      };
      const blob = await exportPdf({
        center,
        paper,
        landscape,
        scale,
        dpi,
        background,
        attribution: background === 'dop' ? attr.dop.join(' · ') : attr.basemap,
        title: t('prototype.planTitle'),
        features: features.current,
        onProgress: (d, n) => setProgress(Math.round((d / n) * 100)),
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `easyvzp-prototyp-${paper}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Group p="xs" gap="sm" wrap="wrap" style={{ borderBottom: '1px solid #dee2e6' }}>
        <Text fw={700}>{t('app.title')}</Text>
        <SegmentedControl
          value={background}
          onChange={(v) => setBackground(v as Basemap)}
          data={[
            { value: 'basemap', label: t('prototype.basemap') },
            { value: 'dop', label: t('prototype.dop') },
          ]}
        />
        {(Object.keys(PLACES) as (keyof typeof PLACES)[]).map((k) => (
          <Button key={k} variant="default" size="xs" onClick={() => goTo(k)}>
            {PLACES[k].label}
          </Button>
        ))}
        <Select
          aria-label={t('prototype.paper')}
          w={90}
          value={paper}
          onChange={(v) => {
            const p = (v ?? 'A4') as Paper;
            setPaper(p);
            setDpi(defaultDpi(p));
          }}
          data={Object.keys(PAPER_SIZES_MM)}
          allowDeselect={false}
        />
        <Switch
          label={t('prototype.landscape')}
          checked={landscape}
          onChange={(e) => setLandscape(e.currentTarget.checked)}
        />
        <NumberInput
          aria-label={t('prototype.scale')}
          leftSection="1:"
          w={110}
          min={50}
          max={10000}
          value={scale}
          onChange={(v) => setScale(Number(v) || 0)}
        />
        <NumberInput
          aria-label={t('prototype.dpi')}
          rightSection="dpi"
          w={100}
          min={72}
          max={600}
          value={dpi}
          onChange={(v) => setDpi(Number(v) || 0)}
        />
        <Button onClick={runExport} loading={progress !== null}>
          {t('prototype.export')}
        </Button>
        {progress !== null && (
          <Progress value={progress} w={120} aria-label={t('prototype.progress')} />
        )}
        {error && (
          <Text c="red" size="sm" role="alert">
            {error}
          </Text>
        )}
      </Group>
      <div ref={mapEl} style={{ flex: 1 }} data-testid="map" />
    </div>
  );
}
