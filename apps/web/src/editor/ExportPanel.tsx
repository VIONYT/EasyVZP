import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  Group,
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
import { PAPER_SIZES_MM, defaultDpi, type Paper } from '@easyvzp/shared';
import { api } from '../api';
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
}) {
  const { t } = useTranslation();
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
        </Tabs.List>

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
                <Group gap={6} wrap="nowrap" align="flex-end">
                  <Select
                    size="xs"
                    w={70}
                    label={t('prototype.paper')}
                    disabled={!editable}
                    allowDeselect={false}
                    value={a.paper}
                    data={Object.keys(PAPER_SIZES_MM)}
                    onChange={(v) => v && setArea(a.id, { paper: v as Paper })}
                  />
                  <NumberInput
                    size="xs"
                    w={95}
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
                    w={70}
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
    </Stack>
  );
}
