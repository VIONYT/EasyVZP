import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon,
  Group,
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
import { byFolder, loadTemplates, type Template } from './templates';

export const SIGN_DRAG_TYPE = 'application/x-easyvzp-sign';

/** Schilderkatalog: Kategorien, Suche (Nummer/Name), Kompakt-Modus; Schild ziehen oder anklicken. */
export function CatalogSidebar({
  selected,
  onSelect,
  disabled,
  userId,
  isAdmin,
  templatesRev,
  onTouchDrop,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Touch: Eintrag mit dem Finger auf die Karte gezogen (Bildschirmpunkt beim Loslassen) */
  onTouchDrop: (id: string, clientX: number, clientY: number) => void;
  disabled: boolean;
  userId: string;
  isAdmin: boolean;
  /** steigt, wenn eine Vorlage gespeichert wurde → Liste neu laden */
  templatesRev: number;
}) {
  const { t } = useTranslation();
  const [signs, setSigns] = useState<SignEntry[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('gefahr');
  const [compact, setCompact] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templatesDeleted, setTemplatesDeleted] = useState(0);
  const touchDrag = useTouchDrag(disabled, onTouchDrop);
  useEffect(() => {
    void loadTemplates().then(setTemplates, () => setTemplates([]));
  }, [templatesRev, templatesDeleted]);
  useEffect(() => {
    void loadCatalog().then(setSigns);
    void api<{ favorites: string[] }>('/api/me/favorites').then((r) => setFavorites(r.favorites));
  }, []);
  // nacheinander speichern: sonst kann eine ältere Liste die neuere auf dem Server überholen
  const favSave = useRef<Promise<unknown>>(Promise.resolve());
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    favSave.current = favSave.current
      .then(() => api('/api/me/favorites', 'PUT', { favorites: next }))
      .catch(() =>
        // gescheitert: Stand vom Server übernehmen statt einer veralteten Liste
        api<{ favorites: string[] }>('/api/me/favorites').then(
          (r) => setFavorites(r.favorites),
          () => undefined,
        ),
      );
  };

  const shown = useMemo(() => {
    if (query.trim()) return signs.filter((s) => matches(s, query));
    // Favoriten/Häufig: in der gespeicherten Reihenfolge, unbekannte Nummern überspringen
    const pick = (ids: string[]) =>
      ids.map((id) => signs.find((s) => s.id === id)).filter((s) => !!s);
    if (category === 'favorites') return pick(favorites);
    if (category === 'frequent') return pick(topUsed(userId));
    if (category === 'templates') return [];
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
      {touchDrag.ghost && (
        <div
          data-testid="drag-ghost"
          style={{
            position: 'fixed',
            left: touchDrag.ghost.x - 28,
            top: touchDrag.ghost.y - 28,
            width: 56,
            height: 56,
            pointerEvents: 'none',
            zIndex: 1000,
            opacity: 0.85,
            background: touchDrag.ghost.src ? undefined : 'var(--mantine-color-blue-1)',
            borderRadius: 6,
          }}
        >
          {touchDrag.ghost.src && (
            <img
              src={touchDrag.ghost.src}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          )}
        </div>
      )}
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
          { value: 'templates', label: t('catalog.templates') },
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
        {category === 'templates' && !query.trim() && (
          <Stack gap={4} data-testid="templates">
            {templates.length === 0 && (
              <Text size="xs" c="dimmed">
                {t('catalog.noTemplates')}
              </Text>
            )}
            {byFolder(templates).map((tpl, i, list) => {
              const value = `tpl:${tpl.id}`;
              const newFolder = !!tpl.folder && tpl.folder !== list[i - 1]?.folder;
              return (
                <Fragment key={tpl.id}>
                  {newFolder && (
                    <Text size="xs" fw={700} mt={6} role="heading" aria-level={4}>
                      📁 {tpl.folder}
                    </Text>
                  )}
                  <Group gap={4} wrap="nowrap">
                    <UnstyledButton
                      draggable={!disabled}
                      disabled={disabled}
                      onDragStart={(e) => e.dataTransfer.setData(SIGN_DRAG_TYPE, value)}
                      {...touchDrag.handlers(value, tpl.preview ?? undefined)}
                      onClick={() =>
                        touchDrag.consumeClick() || onSelect(selected === value ? null : value)
                      }
                      aria-pressed={selected === value}
                      aria-label={`${t('catalog.template')} ${tpl.name}`}
                      p={6}
                      style={{
                        touchAction: 'pan-y',
                        flex: 1,
                        borderRadius: 4,
                        border: '1px solid var(--mantine-color-gray-3)',
                        outline:
                          selected === value ? '2px solid var(--mantine-color-blue-6)' : undefined,
                        opacity: disabled ? 0.5 : 1,
                      }}
                    >
                      {tpl.preview && (
                        <img
                          src={tpl.preview}
                          alt=""
                          draggable={false}
                          style={{
                            width: '100%',
                            height: 'auto',
                            display: 'block',
                            marginBottom: 4,
                          }}
                        />
                      )}
                      <Text size="sm" fw={600} truncate>
                        {tpl.name}
                      </Text>
                      <Text size="10px" c="dimmed" truncate>
                        {t('catalog.templateInfo', {
                          count: tpl.data.features.length,
                          name: tpl.created_by_name ?? '–',
                        })}
                      </Text>
                    </UnstyledButton>
                    {(tpl.created_by === userId || isAdmin) && (
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        aria-label={t('catalog.renameTemplate', { name: tpl.name })}
                        onClick={() => {
                          const name = window.prompt(t('catalog.renamePrompt'), tpl.name)?.trim();
                          if (name && name !== tpl.name)
                            void api(`/api/templates/${tpl.id}`, 'PATCH', {
                              name: name.slice(0, 100),
                            }).then(() => setTemplatesDeleted((n) => n + 1));
                        }}
                      >
                        ✎
                      </ActionIcon>
                    )}
                    {(tpl.created_by === userId || isAdmin) && (
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        aria-label={t('catalog.moveTemplate', { name: tpl.name })}
                        onClick={() => {
                          const folder = window.prompt(t('catalog.folderPrompt'), tpl.folder ?? '');
                          if (folder !== null && folder.trim() !== (tpl.folder ?? ''))
                            void api(`/api/templates/${tpl.id}`, 'PATCH', {
                              folder: folder.trim().slice(0, 100),
                            }).then(() => setTemplatesDeleted((n) => n + 1));
                        }}
                      >
                        📁
                      </ActionIcon>
                    )}
                    {(tpl.created_by === userId || isAdmin) && (
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="red"
                        aria-label={t('catalog.deleteTemplate', { name: tpl.name })}
                        onClick={() =>
                          void api(`/api/templates/${tpl.id}`, 'DELETE').then(() =>
                            setTemplatesDeleted((n) => n + 1),
                          )
                        }
                      >
                        ✕
                      </ActionIcon>
                    )}
                  </Group>
                </Fragment>
              );
            })}
          </Stack>
        )}
        {category !== 'templates' && shown.length === 0 && (
          <Text size="xs" c="dimmed">
            {category === 'favorites' && !query.trim()
              ? t('catalog.noFavorites')
              : category === 'frequent' && !query.trim()
                ? t('catalog.noFrequent')
                : t('catalog.none')}
          </Text>
        )}
        <SimpleGrid
          cols={compact ? 3 : 2}
          spacing={4}
          hidden={category === 'templates' && !query.trim()}
        >
          {shown.map((s) => (
            <div key={s.id} style={{ position: 'relative' }}>
              <Tooltip label={`${s.id} – ${s.name}`} openDelay={400} multiline maw={240}>
                <UnstyledButton
                  w="100%"
                  draggable={!disabled}
                  disabled={disabled}
                  onDragStart={(e) => e.dataTransfer.setData(SIGN_DRAG_TYPE, s.id)}
                  {...touchDrag.handlers(s.id, signUrl(s))}
                  onClick={() =>
                    touchDrag.consumeClick() || onSelect(selected === s.id ? null : s.id)
                  }
                  aria-pressed={selected === s.id}
                  aria-label={`${t('catalog.sign')} ${s.id}: ${s.name}`}
                  p={4}
                  style={{
                    touchAction: 'pan-y',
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

/**
 * Ziehen mit dem Finger: senkrecht wischen scrollt die Liste (touch-action: pan-y), seitlich ziehen nimmt den
 * Eintrag mit; ein Bild folgt dem Finger, Loslassen meldet den Bildschirmpunkt. Maus nutzt HTML-Drag & Drop.
 */
function useTouchDrag(
  disabled: boolean,
  onDrop: (id: string, clientX: number, clientY: number) => void,
) {
  const drag = useRef<{ id: string; src?: string; x0: number; y0: number; active: boolean } | null>(
    null,
  );
  const dragged = useRef(false);
  const [ghost, setGhost] = useState<{ src?: string; x: number; y: number } | null>(null);
  const end = () => {
    drag.current = null;
    setGhost(null);
  };
  return {
    ghost,
    /** nach einem Ziehen kein Klick auswerten (sonst schaltet die Kachel den Setz-Modus um) */
    consumeClick: () => {
      const was = dragged.current;
      dragged.current = false;
      return was;
    },
    handlers: (id: string, src?: string) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.pointerType === 'touch' && !disabled)
          drag.current = { id, src, x0: e.clientX, y0: e.clientY, active: false };
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || e.pointerId === undefined) return;
        if (!d.active) {
          const [dx, dy] = [e.clientX - d.x0, e.clientY - d.y0];
          if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy)) return;
          d.active = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setGhost({ src: d.src, x: e.clientX, y: e.clientY });
      },
      onPointerUp: (e: React.PointerEvent) => {
        const d = drag.current;
        end();
        if (!d?.active) return;
        dragged.current = true;
        onDrop(d.id, e.clientX, e.clientY);
      },
      onPointerCancel: end,
    }),
  };
}
