import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  Group,
  MultiSelect,
  NumberInput,
  Paper as Card,
  Progress,
  Select,
  Stack,
  Switch,
  Tabs,
  Text,
  TextInput,
  Textarea,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n';
import { formatBytes } from '../format';
import { PAPER_SIZES_MM, defaultDpi, type Paper } from '@easyvzp/shared';
import { api, type User } from '../api';
import type { PlanLayer } from './planLayers';
import type {
  ExportArea,
  ExportSettings,
  LegendEntry,
  LegendOverrides,
  PlanMeta,
  Revision,
} from '../export/model';

/** Exportbezogener Teil des Plan-Inhalts (wird mit dem Plan gespeichert). */
export interface ExportDoc {
  exportAreas: ExportArea[];
  meta: PlanMeta;
  legend: LegendOverrides;
  exportSettings: ExportSettings;
}

interface UserName {
  id: string;
  name: string;
  hasSignature: boolean;
}

const today = () => new Date().toISOString().slice(0, 10);

export function ExportPanel({
  doc,
  update,
  editable,
  userName,
  responsibleId,
  onResponsible,
  legendCandidates,
  onAddArea,
  onShowArea,
  onExport,
  progress,
  error,
  user,
  planId,
  exportsRev,
  onShowAreas,
  onCsv,
  onDxf,
  dxfZip,
  layers,
}: {
  doc: ExportDoc;
  update: (patch: Partial<ExportDoc>) => void;
  editable: boolean;
  userName: string;
  responsibleId: string | null;
  onResponsible: (id: string | null) => void;
  /** verwendete Zeichen/Stile (aus der Karte gelesen) */
  legendCandidates: () => LegendEntry[];
  onAddArea: () => void;
  onShowArea: (a: ExportArea) => void;
  onExport: () => void;
  progress: number | null;
  error: string | null;
  user: User;
  planId: string;
  /** steigt nach jedem gespeicherten Export → Liste neu laden */
  exportsRev: number;
  onShowAreas: (areas: ExportArea[]) => void;
  onCsv: () => void;
  /** Plan als DXF (CAD) herunterladen */
  onDxf: () => Promise<void>;
  /** Plan hat einen Lageplan: DXF kommt als ZIP mit Bild und Weltdatei */
  dxfZip?: boolean;
  layers: PlanLayer[];
}) {
  const { t } = useTranslation();
  const [dxfBusy, setDxfBusy] = useState(false);
  const [users, setUsers] = useState<UserName[]>([]);
  useEffect(() => {
    void api<{ users: UserName[] }>('/api/users/names').then((r) => setUsers(r.users));
  }, []);
  const m = doc.meta;
  const setMeta = (patch: Partial<PlanMeta>) => update({ meta: { ...m, ...patch } });
  const setArea = (id: string, patch: Partial<ExportArea>) =>
    update({ exportAreas: doc.exportAreas.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const revisions = m.revisions ?? [];
  const setRevision = (i: number, patch: Partial<Revision>) =>
    setMeta({ revisions: revisions.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const s = doc.exportSettings;
  const hidden = new Set(doc.legend.hidden ?? []);
  const responsible = users.find((u) => u.id === responsibleId);
  const candidates = legendCandidates();

  const text = (key: keyof PlanMeta, label: string, type = 'text') => (
    <TextInput
      size="xs"
      label={label}
      type={type}
      disabled={!editable}
      maxLength={300}
      value={(m[key] as string | undefined) ?? ''}
      onChange={(e) => setMeta({ [key]: e.currentTarget.value })}
    />
  );

  return (
    <Stack
      gap="xs"
      p="xs"
      w={360}
      style={{ borderLeft: '1px solid #dee2e6', overflowY: 'auto' }}
      data-testid="export-panel"
    >
      <Tabs defaultValue="areas">
        <Tabs.List grow>
          <Tabs.Tab value="areas">{t('export.stepAreas')}</Tabs.Tab>
          <Tabs.Tab value="block">{t('export.stepBlock')}</Tabs.Tab>
          <Tabs.Tab value="history">{t('export.history')}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="history" pt="xs">
          <ExportHistory
            planId={planId}
            user={user}
            rev={exportsRev}
            editable={editable}
            onShowAreas={onShowAreas}
            onTakeAreas={(areas) =>
              update({ exportAreas: areas.map((a) => ({ ...a, id: crypto.randomUUID() })) })
            }
          />
        </Tabs.Panel>

        <Tabs.Panel value="areas" pt="xs">
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              {t('export.areasHint')}
            </Text>
            {doc.exportAreas.map((a, i) => (
              <Card key={a.id} withBorder p="xs" data-testid={`area-${i + 1}`}>
                <Group justify="space-between" mb={4}>
                  <Text size="sm" fw={600}>
                    {t('export.sheet', { n: i + 1 })}
                  </Text>
                  <Group gap={4}>
                    <Button size="compact-xs" variant="subtle" onClick={() => onShowArea(a)}>
                      {t('export.show')}
                    </Button>
                    {editable && (
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="red"
                        aria-label={t('export.removeArea', { n: i + 1 })}
                        onClick={() =>
                          update({ exportAreas: doc.exportAreas.filter((x) => x.id !== a.id) })
                        }
                      >
                        ✕
                      </ActionIcon>
                    )}
                  </Group>
                </Group>
                {/* gleichmäßig verteilt: feste Breiten ließen „Papierformat“ in „Maßstab“ laufen */}
                <Group gap={6} wrap="nowrap" align="flex-end" grow>
                  <Select
                    size="xs"
                    label={t('prototype.paper')}
                    disabled={!editable}
                    allowDeselect={false}
                    value={a.paper}
                    data={Object.keys(PAPER_SIZES_MM)}
                    onChange={(v) => v && setArea(a.id, { paper: v as Paper })}
                  />
                  <NumberInput
                    size="xs"
                    label={t('prototype.scale')}
                    leftSection="1:"
                    disabled={!editable}
                    min={50}
                    max={10000}
                    value={a.scale}
                    onChange={(v) =>
                      typeof v === 'number' && v >= 50 && v <= 10000 && setArea(a.id, { scale: v })
                    }
                  />
                  <NumberInput
                    size="xs"
                    label={t('export.rotation')}
                    suffix="°"
                    disabled={!editable}
                    value={a.rotation}
                    onChange={(v) =>
                      typeof v === 'number' && setArea(a.id, { rotation: ((v % 360) + 360) % 360 })
                    }
                  />
                </Group>
                <Switch
                  size="xs"
                  mt={6}
                  label={t('prototype.landscape')}
                  disabled={!editable}
                  checked={a.landscape}
                  onChange={(e) => setArea(a.id, { landscape: e.currentTarget.checked })}
                />
                {layers.length > 1 && (
                  <MultiSelect
                    size="xs"
                    mt={6}
                    label={t('export.layers')}
                    disabled={!editable}
                    data={layers.map((l) => ({ value: l.id, label: l.name }))}
                    value={a.layers ?? layers.filter((l) => l.visible).map((l) => l.id)}
                    onChange={(v) => setArea(a.id, { layers: v })}
                  />
                )}
              </Card>
            ))}
            <Button size="xs" variant="default" onClick={onAddArea}>
              {t('export.addArea')}
            </Button>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="block" pt="xs">
          <Stack gap={6}>
            {text('client', t('export.client'))}
            {text('address', t('export.address'))}
            <Group grow gap={6}>
              {text('periodFrom', t('export.periodFrom'), 'date')}
              {text('periodTo', t('export.periodTo'), 'date')}
            </Group>
            <Textarea
              size="xs"
              label={t('export.description')}
              disabled={!editable}
              autosize
              minRows={2}
              maxLength={500}
              value={m.description ?? ''}
              onChange={(e) => setMeta({ description: e.currentTarget.value })}
            />
            <Group grow gap={6}>
              {text('drawingDate', t('export.drawingDate'), 'date')}
              {text('version', t('export.version'))}
            </Group>
            <Select
              size="xs"
              label={t('export.responsible')}
              placeholder={t('export.responsibleNone')}
              disabled={!editable}
              clearable
              value={responsibleId}
              data={users.map((u) => ({ value: u.id, label: u.name }))}
              onChange={onResponsible}
            />
            {responsible && !responsible.hasSignature && (
              <Text size="xs" c="orange">
                {t('export.noSignature')}
              </Text>
            )}

            <Text size="xs" fw={600} mt={4}>
              {t('export.revisions')}
            </Text>
            {revisions.map((r, i) => (
              <Group key={i} gap={4} wrap="nowrap" align="flex-end">
                <TextInput
                  size="xs"
                  w={40}
                  aria-label={t('export.revIndex')}
                  disabled={!editable}
                  maxLength={5}
                  value={r.index}
                  onChange={(e) => setRevision(i, { index: e.currentTarget.value })}
                />
                <TextInput
                  size="xs"
                  w={120}
                  type="date"
                  aria-label={t('export.revDate')}
                  disabled={!editable}
                  value={r.date}
                  onChange={(e) => setRevision(i, { date: e.currentTarget.value })}
                />
                <TextInput
                  size="xs"
                  style={{ flex: 1 }}
                  aria-label={t('export.revText')}
                  placeholder={t('export.revText')}
                  disabled={!editable}
                  maxLength={200}
                  value={r.text}
                  onChange={(e) => setRevision(i, { text: e.currentTarget.value })}
                />
                {editable && (
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="red"
                    aria-label={t('common.remove')}
                    onClick={() => setMeta({ revisions: revisions.filter((_, k) => k !== i) })}
                  >
                    ✕
                  </ActionIcon>
                )}
              </Group>
            ))}
            {editable && (
              <Button
                size="compact-xs"
                variant="default"
                w="fit-content"
                onClick={() =>
                  setMeta({
                    revisions: [
                      ...revisions,
                      {
                        index: String.fromCharCode(97 + (revisions.length % 26)),
                        date: today(),
                        text: '',
                        author: userName,
                      },
                    ],
                  })
                }
              >
                {t('export.addRevision')}
              </Button>
            )}

            <Text size="xs" fw={600} mt={4}>
              {t('export.contents')}
            </Text>
            <Group gap="md">
              {(['logo', 'signature', 'legend', 'overview'] as const).map((k) => (
                <Checkbox
                  key={k}
                  size="xs"
                  label={t(`export.opt.${k}`)}
                  checked={s[k]}
                  onChange={(e) =>
                    update({ exportSettings: { ...s, [k]: e.currentTarget.checked } })
                  }
                />
              ))}
            </Group>
            <NumberInput
              size="xs"
              w={160}
              label={t('prototype.dpi')}
              placeholder={t('export.dpiDefault', {
                dpi: defaultDpi(doc.exportAreas[0]?.paper ?? 'A4'),
              })}
              suffix=" dpi"
              min={72}
              max={600}
              value={s.dpi ?? ''}
              onChange={(v) =>
                update({
                  exportSettings: { ...s, dpi: typeof v === 'number' && v >= 72 ? v : undefined },
                })
              }
            />
            {s.legend && candidates.length > 0 && (
              <>
                <Text size="xs" fw={600} mt={4}>
                  {t('export.legend')}
                </Text>
                {candidates.map((e) => (
                  <Group key={e.key} gap={6} wrap="nowrap">
                    <Checkbox
                      size="xs"
                      aria-label={e.label}
                      checked={!hidden.has(e.key)}
                      onChange={(ev) => {
                        const next = new Set(hidden);
                        if (ev.currentTarget.checked) next.delete(e.key);
                        else next.add(e.key);
                        update({ legend: { ...doc.legend, hidden: [...next] } });
                      }}
                    />
                    <TextInput
                      size="xs"
                      style={{ flex: 1 }}
                      aria-label={t('export.legendName')}
                      maxLength={120}
                      placeholder={e.label}
                      value={doc.legend.names?.[e.key] ?? ''}
                      onChange={(ev) =>
                        update({
                          legend: {
                            ...doc.legend,
                            names: { ...doc.legend.names, [e.key]: ev.currentTarget.value },
                          },
                        })
                      }
                    />
                  </Group>
                ))}
              </>
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>

      {error && (
        <Alert color="red" role="alert" py={6}>
          {error}
        </Alert>
      )}
      {progress !== null && <Progress value={progress} aria-label={t('prototype.progress')} />}
      <Button onClick={onExport} loading={progress !== null} disabled={!doc.exportAreas.length}>
        {t('export.create', { count: doc.exportAreas.length })}
      </Button>
      {/* untereinander: nebeneinander wurde „Schilderübersicht als Excel (CSV)“ abgeschnitten */}
      <Stack gap="xs">
        <Button size="xs" variant="default" onClick={onCsv}>
          {t('export.csv')}
        </Button>
        <Button
          size="xs"
          variant="default"
          loading={dxfBusy}
          onClick={() => {
            setDxfBusy(true);
            void onDxf().finally(() => setDxfBusy(false));
          }}
        >
          {t(dxfZip ? 'export.dxfZip' : 'export.dxf')}
        </Button>
      </Stack>
    </Stack>
  );
}

interface PastExport {
  id: string;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
  pdf_size: number | null;
  params: { areas?: ExportArea[] };
}

/** Frühere Exporte des Plans: PDF erneut laden, Blätter auf der Karte zeigen oder übernehmen. */
function ExportHistory({
  planId,
  user,
  rev,
  editable,
  onShowAreas,
  onTakeAreas,
}: {
  planId: string;
  user: User;
  rev: number;
  editable: boolean;
  onShowAreas: (areas: ExportArea[]) => void;
  onTakeAreas: (areas: ExportArea[]) => void;
}) {
  const { t } = useTranslation();
  const [list, setList] = useState<PastExport[] | null>(null);
  const [error, setError] = useState(false);
  const [deleted, setDeleted] = useState(0);
  useEffect(() => {
    api<{ exports: PastExport[] }>(`/api/plans/${planId}/exports`).then(
      (r) => setList(r.exports),
      () => setError(true),
    );
  }, [planId, rev, deleted]);

  if (error)
    return (
      <Text size="sm" c="red">
        {t('export.historyError')}
      </Text>
    );
  if (!list) return null;
  if (!list.length)
    return (
      <Text size="sm" c="dimmed">
        {t('export.historyEmpty')}
      </Text>
    );
  return (
    <Stack gap="xs" data-testid="export-history">
      {list.map((x) => {
        const areas = x.params.areas ?? [];
        const when = new Date(x.created_at).toLocaleString(locale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        return (
          <Card key={x.id} withBorder p="xs">
            <Text size="sm" fw={600}>
              {when}
            </Text>
            <Text size="xs" c="dimmed">
              {x.created_by_name ?? '–'} ·{' '}
              {areas.map((a) => `${a.paper} 1:${a.scale.toLocaleString(locale())}`).join(', ') ||
                '–'}
              {x.pdf_size !== null && ` · ${formatBytes(x.pdf_size)}`}
            </Text>
            <Group gap={4} mt={4}>
              {x.pdf_size !== null ? (
                <Button
                  size="compact-xs"
                  variant="default"
                  component="a"
                  download
                  href={`/api/exports/${x.id}/pdf`}
                >
                  {t('export.download')}
                </Button>
              ) : (
                <Text size="xs" c="dimmed">
                  {t('export.noPdf')}
                </Text>
              )}
              {areas.length > 0 && (
                <Button size="compact-xs" variant="default" onClick={() => onShowAreas(areas)}>
                  {t('export.showOnMap')}
                </Button>
              )}
              <Button
                size="compact-xs"
                variant="default"
                onClick={() =>
                  void api<{ plan: { id: string } }>(`/api/exports/${x.id}/restore`, 'POST', {
                    label: t('export.restoredLabel', {
                      date: new Date(x.created_at).toLocaleDateString(locale()),
                    }),
                  }).then(
                    (r) => (location.hash = `plan=${r.plan.id}`),
                    () => setError(true),
                  )
                }
              >
                {t('export.restore')}
              </Button>
              {areas.length > 0 && editable && (
                <Button size="compact-xs" variant="default" onClick={() => onTakeAreas(areas)}>
                  {t('export.takeAreas')}
                </Button>
              )}
              {(x.created_by === user.id || user.role === 'admin') && (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="red"
                  onClick={() =>
                    void api(`/api/exports/${x.id}`, 'DELETE').then(
                      () => setDeleted((n) => n + 1),
                      () => setError(true),
                    )
                  }
                >
                  {t('common.delete')}
                </Button>
              )}
            </Group>
          </Card>
        );
      })}
    </Stack>
  );
}
