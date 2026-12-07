import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Center, Group, Loader, SegmentedControl, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n';
import OlMap from 'ol/Map';
import View from 'ol/View';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import { fromLonLat } from 'ol/proj';
import 'ol/ol.css';
import { api } from '../api';
import { createBackground, type Basemap } from '../map/layers';
import { featureStyle } from '../map/style';
import { blankSheet } from '../map/sheet';
import { overlayLayer, type Overlay } from '../map/overlay';
import { loadImage } from '../editor/overlayFile';
import { loadCatalog } from '../catalog';
import { layerOf, layersOf, renderOrder, type PlanLayer } from '../editor/planLayers';

interface SharedPlan {
  name: string;
  project_name: string;
  background: 'map' | 'blank';
  content: {
    view: { center: [number, number]; zoom: number; rotation: number };
    blankSize?: { widthM: number; lengthM: number };
    features: object;
    overlay?: Overlay;
    layers?: PlanLayer[];
  };
  expires_at: string;
  hasImage: boolean;
  pdfDate: string | null;
}

const geojson = new GeoJSON({ featureProjection: 'EPSG:3857' });

/** Plan über einen Lese-Link ansehen – ohne Konto, ohne Bearbeiten. */
export function ShareView({ token }: { token: string }) {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<SharedPlan | null | 'error'>(null);
  const [background, setBackground] = useState<Basemap>('basemap');
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  useEffect(() => {
    api<{ plan: SharedPlan }>(`/api/share/${token}`).then(
      (r) => setPlan(r.plan),
      () => setPlan('error'),
    );
  }, [token]);

  useEffect(() => {
    if (!plan || plan === 'error' || !mapEl.current) return;
    const c = plan.content;
    const center = fromLonLat(c.view.center);
    const layers = layersOf(c);
    const features = new VectorLayer({
      source: new VectorSource({ features: geojson.readFeatures(c.features) }),
      // nur sichtbare Ebenen, in Ebenen-Reihenfolge
      style: (f, res) => (layerOf(layers, f).visible ? featureStyle(f, res) : []),
      renderOrder: renderOrder(layers),
    });
    const map = new OlMap({
      target: mapEl.current,
      layers: [
        plan.background === 'map' ? createBackground('basemap') : blankSheet(center, c.blankSize!),
        features,
      ],
      view: new View({ center, zoom: c.view.zoom, rotation: c.view.rotation, maxZoom: 22 }),
    });
    void loadCatalog().then(() => features.changed());
    if (plan.hasImage && c.overlay)
      void loadImage(`/api/share/${token}/background-image`).then((img) =>
        map.getLayers().insertAt(1, overlayLayer(c.overlay!, img)),
      );
    mapRef.current = map;
    return () => map.setTarget(undefined);
  }, [plan, token]);

  useEffect(() => {
    if (plan && plan !== 'error' && plan.background === 'map')
      mapRef.current?.getLayers().setAt(0, createBackground(background));
  }, [background, plan]);

  if (plan === 'error')
    return (
      <Center h="100vh">
        <Text c="red" role="alert">
          {t('share.invalid')}
        </Text>
      </Center>
    );
  if (!plan)
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Group p="xs" gap="sm" style={{ borderBottom: '1px solid #dee2e6' }}>
        <Text fw={700}>EasyVZP</Text>
        <Text fw={600}>
          {plan.project_name} / {plan.name}
        </Text>
        <Badge variant="light" color="gray">
          {t('share.readOnly')}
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
        {plan.pdfDate && (
          <Button size="xs" component="a" href={`/api/share/${token}/pdf`} download>
            {t('share.pdf', {
              date: new Date(plan.pdfDate).toLocaleDateString(locale(), {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              }),
            })}
          </Button>
        )}
        <Text size="xs" c="dimmed" ml="auto">
          {t('share.validUntil', { date: new Date(plan.expires_at).toLocaleDateString(locale()) })}
        </Text>
      </Group>
      <div
        ref={mapEl}
        style={{ flex: 1, background: plan.background === 'blank' ? '#e9ecef' : undefined }}
        data-testid="map"
      />
    </div>
  );
}
