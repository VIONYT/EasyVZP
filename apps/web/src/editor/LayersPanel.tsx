import { ActionIcon, Button, Group, Radio, Stack, Switch, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { PlanLayer } from './planLayers';

/** Ebenen verwalten: aktive Ebene, sichtbar, gesperrt, Reihenfolge (oben = zuoberst), umbenennen, löschen. */
export function LayersPanel({
  layers,
  active,
  counts,
  editable,
  onActive,
  onChange,
  onDelete,
}: {
  layers: PlanLayer[];
  active: string;
  /** Anzahl Elemente je Ebene */
  counts: Record<string, number>;
  editable: boolean;
  onActive: (id: string) => void;
  onChange: (layers: PlanLayer[]) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  const set = (id: string, patch: Partial<PlanLayer>) =>
    onChange(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  // Anzeige oben = zuletzt gezeichnet; gespeichert wird von unten nach oben
  const shown = [...layers].reverse();
  const move = (id: string, up: boolean) => {
    const i = layers.findIndex((l) => l.id === id);
    const j = up ? i + 1 : i - 1;
    if (j < 0 || j >= layers.length) return;
    const next = [...layers];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const rename = (l: PlanLayer) => {
    const name = window.prompt(t('layers.renamePrompt'), l.name)?.trim();
    if (name) set(l.id, { name: name.slice(0, 60) });
  };
  return (
    <Stack
      gap="xs"
      p="xs"
      w={320}
      style={{ borderLeft: '1px solid #dee2e6', overflowY: 'auto' }}
      data-testid="layers-panel"
    >
      <Title order={5}>{t('layers.title')}</Title>
      <Text size="xs" c="dimmed">
        {t('layers.hint')}
      </Text>
      <Radio.Group value={active} onChange={onActive}>
        <Stack gap={6}>
          {shown.map((l, k) => (
            <Group key={l.id} gap={4} wrap="nowrap" data-testid={`layer-${l.name}`}>
              <Radio
                value={l.id}
                aria-label={t('layers.activate', { name: l.name })}
                disabled={!editable || l.locked}
              />
              <Text size="sm" style={{ flex: 1 }} truncate>
                {l.name}{' '}
                <Text span size="xs" c="dimmed">
                  ({counts[l.id] ?? 0})
                </Text>
              </Text>
              <Switch
                size="xs"
                aria-label={t('layers.visible', { name: l.name })}
                checked={l.visible}
                onChange={(e) => set(l.id, { visible: e.currentTarget.checked })}
              />
              <ActionIcon
                size="sm"
                variant={l.locked ? 'filled' : 'subtle'}
                aria-label={t('layers.lock', { name: l.name })}
                aria-pressed={l.locked}
                disabled={!editable}
                onClick={() => set(l.id, { locked: !l.locked })}
              >
                🔒
              </ActionIcon>
              {editable && (
                <>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    disabled={k === 0}
                    aria-label={t('layers.up', { name: l.name })}
                    onClick={() => move(l.id, true)}
                  >
                    ↑
                  </ActionIcon>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    disabled={k === shown.length - 1}
                    aria-label={t('layers.down', { name: l.name })}
                    onClick={() => move(l.id, false)}
                  >
                    ↓
                  </ActionIcon>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    aria-label={t('layers.rename', { name: l.name })}
                    onClick={() => rename(l)}
                  >
                    ✎
                  </ActionIcon>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="red"
                    disabled={layers.length === 1}
                    aria-label={t('layers.delete', { name: l.name })}
                    onClick={() =>
                      window.confirm(
                        t('layers.deleteConfirm', {
                          name: l.name,
                          target: layers.find((x) => x.id !== l.id)?.name,
                        }),
                      ) && onDelete(l.id)
                    }
                  >
                    ✕
                  </ActionIcon>
                </>
              )}
            </Group>
          ))}
        </Stack>
      </Radio.Group>
      {editable && (
        <Button
          size="xs"
          variant="default"
          w="fit-content"
          onClick={() => {
            const name = window
              .prompt(t('layers.newPrompt'), t('layers.newDefault', { n: layers.length + 1 }))
              ?.trim();
            if (!name) return;
            const layer = {
              id: crypto.randomUUID(),
              name: name.slice(0, 60),
              visible: true,
              locked: false,
            };
            onChange([...layers, layer]);
            onActive(layer.id);
          }}
        >
          {t('layers.add')}
        </Button>
      )}
    </Stack>
  );
}
