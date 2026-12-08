import { useEffect, useState } from 'react';
import type Feature from 'ol/Feature';
import type LineString from 'ol/geom/LineString';
import type Polygon from 'ol/geom/Polygon';
import {
  ActionIcon,
  Button,
  ColorInput,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import {
  formatArea,
  formatMeters,
  groundArea,
  groundLength,
  placeAlongLine,
} from '@easyvzp/shared';
import { loadCatalog, parseSub, signById, type SignEntry } from '../catalog';
import { circleRadius, rectSize, resizeCircle, resizeRect } from './shapes';
import { layerOf, type PlanLayer } from './planLayers';
import { locale } from '../i18n';

const SWATCHES = ['#1c1c1c', '#d32f2f', '#f59f00', '#2f9e44', '#1971c2', '#ffffff'];

/** Eigenschaften des ausgewählten Elements; jede Änderung wird sofort gespeichert. */
export function PropertiesPanel({
  feature,
  editable,
  onChange,
  onDuplicate,
  onCopy,
  onDelete,
  onContinue,
  onSaveTemplate,
  layers,
}: {
  feature: Feature;
  editable: boolean;
  onChange: () => void;
  onContinue: () => void;
  onSaveTemplate: () => void;
  layers: PlanLayer[];
  onDuplicate: () => void;
  /** in die Zwischenablage (Einfügen auch in einem anderen Plan) */
  onCopy: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [, rerender] = useState(0);
  // Geometrieänderungen (Verschieben, Eckpunkte) aktualisieren Längen/Flächen im Panel
  useEffect(() => {
    const k = () => rerender((n) => n + 1);
    feature.on('change', k);
    return () => feature.un('change', k);
  }, [feature]);
  const p = feature.getProperties();
  // Gesperrte Elemente: nur Entsperren und Duplizieren möglich
  const canEdit = editable && !p.locked;
  /** Rechteck/Kreis: Geometrie aus Maßen neu erzeugen (statt Eckpunkte zu ziehen) */
  const setRing = (ring: number[][]) => {
    (feature.getGeometry() as Polygon).setCoordinates([ring]);
    onChange();
  };
  const set = (key: string, value: unknown) => {
    feature.set(key, value);
    onChange();
  };
  const num = (
    key: string,
    label: string,
    opts: { min: number; max: number; step: number; suffix?: string },
    fallback = 0,
  ) => (
    <NumberInput
      size="xs"
      label={label}
      disabled={!canEdit}
      min={opts.min}
      max={opts.max}
      step={opts.step}
      decimalScale={2}
      suffix={opts.suffix}
      value={(p[key] as number | undefined) ?? fallback}
      onChange={(v) => typeof v === 'number' && v >= opts.min && v <= opts.max && set(key, v)}
    />
  );
  const sw = (key: string, label: string, fallback = false) => (
    <Switch
      size="xs"
      label={label}
      disabled={!canEdit}
      checked={(p[key] as boolean | undefined) ?? fallback}
      onChange={(e) => set(key, e.currentTarget.checked)}
    />
  );
  const color = (key: string, fallback: string) => (
    <ColorInput
      size="xs"
      label={t('props.color')}
      disabled={!canEdit}
      format="hex"
      swatches={SWATCHES}
      value={(p[key] as string | undefined) ?? fallback}
      onChange={(v) => /^#[0-9a-f]{6}$/i.test(v) && set(key, v)}
    />
  );

  let body: React.ReactNode = null;
  if (p.kind === 'sign') {
    const sign = signById(p.signId as string);
    body = (
      <>
        <Text size="sm">
          {sign?.panel ? sign.name : sign ? `${sign.id} – ${sign.name}` : (p.signId as string)}
        </Text>
        {sign?.panel && (
          <Textarea
            size="xs"
            label={t('props.panelText')}
            disabled={!canEdit}
            autosize
            minRows={2}
            maxLength={200}
            value={(p.text as string | undefined) ?? ''}
            onChange={(e) => set('text', e.currentTarget.value)}
          />
        )}
        {num('sizeM', t('props.sizeM'), { min: 0.5, max: 50, step: 0.5, suffix: ' m' })}
        <Group gap={4} align="flex-end" wrap="nowrap">
          <NumberInput
            size="xs"
            label={t('props.rotation')}
            disabled={!canEdit}
            suffix="°"
            step={1}
            value={(p.rotation as number | undefined) ?? 0}
            onChange={(v) => typeof v === 'number' && set('rotation', ((v % 360) + 360) % 360)}
            style={{ flex: 1 }}
          />
          {[-15, 15].map((d) => (
            <ActionIcon
              key={d}
              variant="default"
              size="input-xs"
              disabled={!canEdit}
              aria-label={t(d < 0 ? 'props.rotateLeft' : 'props.rotateRight')}
              onClick={() =>
                set(
                  'rotation',
                  (((((p.rotation as number | undefined) ?? 0) + d) % 360) + 360) % 360,
                )
              }
            >
              {d < 0 ? '↺' : '↻'}
            </ActionIcon>
          ))}
        </Group>
        {sw('mirrored', t('props.mirrored'))}
        {sw('crossedOut', t('props.crossedOut'))}
        <TextInput
          size="xs"
          label={t('props.label')}
          disabled={!canEdit}
          maxLength={200}
          value={(p.label as string | undefined) ?? ''}
          onChange={(e) => set('label', e.currentTarget.value || undefined)}
        />
        <SubSigns
          ids={(p.subSigns as string[] | undefined) ?? []}
          editable={canEdit}
          onChange={(v) => set('subSigns', v.length ? v : undefined)}
        />
      </>
    );
  } else if (p.kind === 'line') {
    const coords = (feature.getGeometry() as LineString).getCoordinates();
    body = (
      <>
        <Select
          size="xs"
          label={t('props.style')}
          disabled={!canEdit}
          allowDeselect={false}
          value={p.style as string}
          data={(['line', 'barrier', 'guardrail', 'roadMarking', 'arrow', 'ruler'] as const).map(
            (v) => ({
              value: v,
              label: t(`tools.${v}`),
            }),
          )}
          onChange={(v) => v && set('style', v)}
        />
        {p.style !== 'barrier' && color('color', '#1c1c1c')}
        {num('widthM', t('props.widthM'), { min: 0.05, max: 10, step: 0.05, suffix: ' m' }, 0.3)}
        {p.style !== 'barrier' && sw('dashed', t('props.dashed'))}
        {p.style !== 'ruler' && sw('showLength', t('props.showLength'))}
        <Text size="sm">
          {t('props.length')}: {formatMeters(groundLength(coords), locale())}
        </Text>
      </>
    );
  } else if (p.kind === 'area') {
    const ring = (feature.getGeometry() as Polygon).getCoordinates()[0]!;
    const sides = ring.slice(1).map((c, i) => groundLength([ring[i]!, c]));
    body = (
      <>
        {color('color', '#1c1c1c')}
        <SegmentedControl
          size="xs"
          disabled={!canEdit}
          value={(p.fill as string | undefined) ?? 'none'}
          onChange={(v) => set('fill', v)}
          data={(['none', 'solid', 'hatch'] as const).map((v) => ({
            value: v,
            label: t(`props.fill.${v}`),
          }))}
        />
        {num('widthM', t('props.widthM'), { min: 0.05, max: 10, step: 0.05, suffix: ' m' }, 0.15)}
        {sw('showSideLengths', t('props.showSideLengths'))}
        {sw('showArea', t('props.showArea'))}
        <Text size="sm">
          {t('props.area')}: {formatArea(groundArea(ring.slice(0, -1)), locale())}
        </Text>
        {p.style === 'circle' && (
          <NumberInput
            size="xs"
            label={t('props.radius')}
            disabled={!canEdit}
            min={0.1}
            max={2000}
            step={0.5}
            decimalScale={2}
            suffix=" m"
            value={+circleRadius(ring).toFixed(2)}
            onChange={(v) => typeof v === 'number' && v > 0 && setRing(resizeCircle(ring, v))}
          />
        )}
        {p.style === 'rectangle' && sides.length === 4 && (
          <Group grow gap={6}>
            {(['widthM', 'lengthM'] as const).map((k) => (
              <NumberInput
                key={k}
                size="xs"
                label={t(`props.${k === 'widthM' ? 'rectWidth' : 'rectLength'}`)}
                disabled={!canEdit}
                min={0.1}
                max={5000}
                step={0.5}
                decimalScale={2}
                suffix=" m"
                value={+rectSize(ring)[k].toFixed(2)}
                onChange={(v) => {
                  if (typeof v !== 'number' || v <= 0) return;
                  const size = { ...rectSize(ring), [k]: v };
                  setRing(resizeRect(ring, size.widthM, size.lengthM));
                }}
              />
            ))}
          </Group>
        )}
      </>
    );
  } else if (p.kind === 'signLine') {
    const coords = (feature.getGeometry() as LineString).getCoordinates();
    const n = placeAlongLine(coords, p.gapM as number).length;
    body = (
      <>
        <SignSelect
          label={t('tools.lineSign')}
          editable={canEdit}
          value={p.signId as string}
          onChange={(v) => set('signId', v)}
        />
        {num('sizeM', t('props.sizeM'), { min: 0.5, max: 50, step: 0.5, suffix: ' m' })}
        {num('gapM', t('props.gapM'), { min: 0.5, max: 1000, step: 0.5, suffix: ' m' })}
        <Group gap={4} align="flex-end" wrap="nowrap">
          <NumberInput
            size="xs"
            label={t('props.signRotation')}
            disabled={!canEdit}
            suffix="°"
            value={(p.signRotation as number | undefined) ?? 0}
            onChange={(v) => typeof v === 'number' && set('signRotation', ((v % 360) + 360) % 360)}
            style={{ flex: 1 }}
          />
          <ActionIcon
            variant="default"
            size="input-xs"
            disabled={!canEdit}
            aria-label={t('props.flip')}
            onClick={() =>
              set('signRotation', (((p.signRotation as number | undefined) ?? 0) + 180) % 360)
            }
          >
            ⇅
          </ActionIcon>
        </Group>
        {sw('showLine', t('props.showLine'))}
        {p.showLine === true && color('color', '#1c1c1c')}
        <Text size="sm">
          {t('props.signCount', { count: n })} · {formatMeters(groundLength(coords), locale())}
        </Text>
        {canEdit && (
          <Button size="compact-xs" variant="default" w="fit-content" onClick={onContinue}>
            {t('props.continue')}
          </Button>
        )}
      </>
    );
  } else if (p.kind === 'point') {
    body = (
      <>
        {color('color', '#d32f2f')}
        {num('sizeM', t('props.pointSize'), { min: 0.1, max: 20, step: 0.1, suffix: ' m' }, 0.8)}
        <TextInput
          size="xs"
          label={t('props.label')}
          disabled={!canEdit}
          maxLength={200}
          value={(p.label as string | undefined) ?? ''}
          onChange={(e) => set('label', e.currentTarget.value || undefined)}
        />
      </>
    );
  } else if (p.kind === 'text') {
    body = (
      <>
        <Textarea
          size="xs"
          label={t('props.text')}
          disabled={!canEdit}
          autosize
          minRows={2}
          maxLength={1000}
          value={(p.text as string | undefined) ?? ''}
          onChange={(e) => set('text', e.currentTarget.value)}
        />
        {num('sizeM', t('props.textSize'), { min: 0.2, max: 50, step: 0.1, suffix: ' m' }, 1.5)}
        {color('color', '#111111')}
        <Group gap="md">
          {sw('bold', t('props.bold'))}
          {sw('italic', t('props.italic'))}
        </Group>
        {sw('background', t('props.background'), true)}
        {sw('border', t('props.border'), true)}
      </>
    );
  }

  return (
    <Stack
      gap="xs"
      p="xs"
      w={260}
      style={{ borderLeft: '1px solid #dee2e6', overflowY: 'auto' }}
      data-testid="properties"
    >
      <Title order={5}>{t(`props.kind.${p.kind as string}`)}</Title>
      {body}
      {editable && (
        <>
          {layers.length > 1 && (
            <Select
              size="xs"
              mt="xs"
              label={t('props.layer')}
              allowDeselect={false}
              value={layerOf(layers, feature).id}
              data={layers.map((l) => ({ value: l.id, label: l.name }))}
              onChange={(v) => v && set('layer', v)}
            />
          )}
          <Switch
            size="xs"
            mt="xs"
            label={t('props.locked')}
            checked={!!p.locked}
            onChange={(e) => set('locked', e.currentTarget.checked || undefined)}
          />
          <Group gap="xs">
            <Button size="compact-xs" variant="default" onClick={onDuplicate}>
              {t('props.duplicate')}
            </Button>
            <Button size="compact-xs" variant="default" onClick={onCopy}>
              {t('props.copy')}
            </Button>
            <Button size="compact-xs" variant="default" onClick={onSaveTemplate}>
              {t('props.saveTemplate')}
            </Button>
            {canEdit && (
              <Button size="compact-xs" color="red" variant="light" onClick={onDelete}>
                {t('common.delete')}
              </Button>
            )}
          </Group>
        </>
      )}
    </Stack>
  );
}

/** Zusatzzeichen unter dem Hauptschild: hinzufügen, Reihenfolge ändern, entfernen. */
function SubSigns({
  ids,
  editable,
  onChange,
}: {
  ids: string[];
  editable: boolean;
  onChange: (ids: string[]) => void;
}) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<SignEntry[]>([]);
  useEffect(() => {
    void loadCatalog().then((all) =>
      setOptions(all.filter((s) => s.category === 'zusatz' || s.id === 'tafel-weiss')),
    );
  }, []);
  const move = (i: number, d: number) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    onChange(next);
  };
  return (
    <Stack gap={4}>
      <Text size="xs" fw={600}>
        {t('props.subSigns')}
      </Text>
      {ids.map((entry, i) => {
        const { id, text } = parseSub(entry);
        return (
          <Group key={`${id}-${i}`} gap={4} wrap="nowrap">
            {signById(id)?.panel ? (
              <TextInput
                size="xs"
                style={{ flex: 1 }}
                aria-label={t('props.subText')}
                disabled={!editable}
                maxLength={80}
                value={text ?? ''}
                onChange={(e) => {
                  const v = e.currentTarget.value.replace(/\|/g, '/'); // „|“ trennt Nummer und Text
                  onChange(ids.map((x, k) => (k === i ? `${id}|${v}` : x)));
                }}
              />
            ) : (
              <Text size="xs" style={{ flex: 1 }} truncate>
                {id} {signById(id)?.name}
              </Text>
            )}
            {editable && (
              <>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  disabled={i === 0}
                  aria-label={t('props.up')}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </ActionIcon>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  disabled={i === ids.length - 1}
                  aria-label={t('props.down')}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </ActionIcon>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="red"
                  aria-label={t('common.remove')}
                  onClick={() => onChange(ids.filter((_, k) => k !== i))}
                >
                  ✕
                </ActionIcon>
              </>
            )}
          </Group>
        );
      })}
      {editable && (
        <Select
          size="xs"
          aria-label={t('props.addSubSign')}
          placeholder={t('props.addSubSign')}
          searchable
          value={null}
          data={options.map((s) => ({
            value: s.id,
            label: s.panel ? t('props.subPanel') : `${s.id} ${s.name}`,
          }))}
          onChange={(v) => v && onChange([...ids, signById(v)?.panel ? `${v}|Text` : v])}
        />
      )}
    </Stack>
  );
}

/** Auswahl eines beliebigen Schilds aus dem Katalog (durchsuchbar). */
function SignSelect({
  label,
  value,
  editable,
  onChange,
}: {
  label: string;
  value: string;
  editable: boolean;
  onChange: (id: string) => void;
}) {
  const [all, setAll] = useState<SignEntry[]>([]);
  useEffect(() => {
    void loadCatalog().then(setAll);
  }, []);
  return (
    <Select
      size="xs"
      label={label}
      searchable
      disabled={!editable}
      allowDeselect={false}
      value={value}
      data={all.map((s) => ({ value: s.id, label: `${s.id} ${s.name}` }))}
      onChange={(v) => v && onChange(v)}
    />
  );
}
