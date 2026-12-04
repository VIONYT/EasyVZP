import { useEffect, useMemo, useState } from 'react';
import {
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { CATEGORIES, loadCatalog, matches, signUrl, type SignEntry } from '../catalog';

export const SIGN_DRAG_TYPE = 'application/x-easyvzp-sign';

/** Schilderkatalog: Kategorien, Suche (Nummer/Name), Kompakt-Modus; Schild ziehen oder anklicken. */
export function CatalogSidebar({
  selected,
  onSelect,
  disabled,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [signs, setSigns] = useState<SignEntry[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('gefahr');
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    void loadCatalog().then(setSigns);
  }, []);

  const shown = useMemo(
    () =>
      query.trim()
        ? signs.filter((s) => matches(s, query))
        : signs.filter((s) => s.category === category),
    [signs, query, category],
  );

  return (
    <Stack
      gap="xs"
      p="xs"
      w={compact ? 232 : 264}
      style={{ borderRight: '1px solid #dee2e6', overflow: 'hidden' }}
    >
      <TextInput
        size="xs"
        placeholder={t('catalog.search')}
        aria-label={t('catalog.search')}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      <Select
        size="xs"
        aria-label={t('catalog.category')}
        disabled={!!query.trim()}
        allowDeselect={false}
        value={category}
        onChange={(v) => v && setCategory(v)}
        data={CATEGORIES.map((c) => ({ value: c, label: t(`catalog.categories.${c}`) }))}
      />
      <Switch
        size="xs"
        label={t('catalog.compact')}
        checked={compact}
        onChange={(e) => setCompact(e.currentTarget.checked)}
      />
      {disabled && (
        <Text size="xs" c="dimmed">
          {t('catalog.readOnly')}
        </Text>
      )}
      {selected && (
        <Text size="xs" c="blue">
          {t('catalog.placeHint')}
        </Text>
      )}
      <div style={{ overflowY: 'auto', flex: 1 }}>
        {shown.length === 0 && (
          <Text size="xs" c="dimmed">
            {t('catalog.none')}
          </Text>
        )}
        <SimpleGrid cols={compact ? 3 : 2} spacing={4}>
          {shown.map((s) => (
            <Tooltip key={s.id} label={`${s.id} – ${s.name}`} openDelay={400} multiline maw={240}>
              <UnstyledButton
                draggable={!disabled}
                disabled={disabled}
                onDragStart={(e) => e.dataTransfer.setData(SIGN_DRAG_TYPE, s.id)}
                onClick={() => onSelect(selected === s.id ? null : s.id)}
                aria-pressed={selected === s.id}
                aria-label={`${t('catalog.sign')} ${s.id}: ${s.name}`}
                p={4}
                style={{
                  textAlign: 'center',
                  borderRadius: 4,
                  outline: selected === s.id ? '2px solid var(--mantine-color-blue-6)' : undefined,
                  opacity: disabled ? 0.5 : 1,
                }}
              >
                <img
                  src={signUrl(s)}
                  alt=""
                  draggable={false}
                  style={{ width: '100%', height: compact ? 48 : 72, objectFit: 'contain' }}
                />
                <Text size="10px" c="dimmed" truncate>
                  {s.id}
                </Text>
              </UnstyledButton>
            </Tooltip>
          ))}
        </SimpleGrid>
      </div>
    </Stack>
  );
}
