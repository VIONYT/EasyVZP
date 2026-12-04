import { useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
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
import { api } from '../api';
import { topUsed } from './usage';

export const SIGN_DRAG_TYPE = 'application/x-easyvzp-sign';

/** Schilderkatalog: Kategorien, Suche (Nummer/Name), Kompakt-Modus; Schild ziehen oder anklicken. */
export function CatalogSidebar({
  selected,
  onSelect,
  disabled,
  userId,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  disabled: boolean;
  userId: string;
}) {
  const { t } = useTranslation();
  const [signs, setSigns] = useState<SignEntry[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('gefahr');
  const [compact, setCompact] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  useEffect(() => {
    void loadCatalog().then(setSigns);
    void api<{ favorites: string[] }>('/api/me/favorites').then((r) => setFavorites(r.favorites));
  }, []);
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    void api('/api/me/favorites', 'PUT', { favorites: next }).catch(() => setFavorites(favorites));
  };

  const shown = useMemo(() => {
    if (query.trim()) return signs.filter((s) => matches(s, query));
    // Favoriten/Häufig: in der gespeicherten Reihenfolge, unbekannte Nummern überspringen
    const pick = (ids: string[]) =>
      ids.map((id) => signs.find((s) => s.id === id)).filter((s) => !!s);
    if (category === 'favorites') return pick(favorites);
    if (category === 'frequent') return pick(topUsed(userId));
    return signs.filter((s) => s.category === category);
    // topUsed liest localStorage; neu berechnen, wenn ein Schild gesetzt wurde (selected wechselt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signs, query, category, favorites, userId, selected]);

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
        data={[
          { value: 'favorites', label: `★ ${t('catalog.favorites')}` },
          { value: 'frequent', label: t('catalog.frequent') },
          ...CATEGORIES.map((c) => ({ value: c, label: t(`catalog.categories.${c}`) })),
        ]}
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
            {category === 'favorites' && !query.trim()
              ? t('catalog.noFavorites')
              : category === 'frequent' && !query.trim()
                ? t('catalog.noFrequent')
                : t('catalog.none')}
          </Text>
        )}
        <SimpleGrid cols={compact ? 3 : 2} spacing={4}>
          {shown.map((s) => (
            <div key={s.id} style={{ position: 'relative' }}>
              <Tooltip label={`${s.id} – ${s.name}`} openDelay={400} multiline maw={240}>
                <UnstyledButton
                  w="100%"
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
                    outline:
                      selected === s.id ? '2px solid var(--mantine-color-blue-6)' : undefined,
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
              <ActionIcon
                size="xs"
                variant="subtle"
                color={favorites.includes(s.id) ? 'yellow' : 'gray'}
                style={{ position: 'absolute', top: 0, right: 0 }}
                aria-pressed={favorites.includes(s.id)}
                aria-label={t(
                  favorites.includes(s.id) ? 'catalog.unfavorite' : 'catalog.favorite',
                  {
                    id: s.id,
                  },
                )}
                onClick={() => toggleFavorite(s.id)}
              >
                {favorites.includes(s.id) ? '★' : '☆'}
              </ActionIcon>
            </div>
          ))}
        </SimpleGrid>
      </div>
    </Stack>
  );
}
