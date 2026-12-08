import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n';
import { api } from '../api';
import { useError } from './useError';
import { StoragePanel } from './StoragePanel';

interface Row {
  id: string;
  name: string;
  status: string;
  createdByName: string;
  planCount: number;
  lastActivity: string;
}

export function AdminProjectsPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const [months, setMonths] = useState<number>(12);
  const [now] = useState(() => Date.now());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [info, setInfo] = useState<string | null>(null);
  const { error, capture } = useError();

  const load = () =>
    capture(async () => setRows((await api<{ projects: Row[] }>('/api/admin/projects')).projects));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim ersten Anzeigen laden
  }, []);

  const cutoff = now - months * 30 * 24 * 3600 * 1000;
  const shown =
    months === 0 ? rows : rows.filter((r) => new Date(r.lastActivity).getTime() < cutoff);
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const cleanup = (action: 'archive' | 'delete') =>
    capture(async () => {
      await api('/api/admin/cleanup', 'POST', { projectIds: [...selected], action });
      setSelected(new Set());
      await load();
    });

  return (
    <Stack p="lg">
      <Title order={2}>{t('admin.title')}</Title>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      {info && (
        <Alert color="green" role="status" withCloseButton onClose={() => setInfo(null)}>
          {info}
        </Alert>
      )}
      <Group align="end">
        <NumberInput
          label={t('admin.olderThan')}
          min={0}
          max={240}
          w={220}
          value={months}
          onChange={(v) => setMonths(Number(v) || 0)}
        />
        <Button variant="default" disabled={selected.size === 0} onClick={() => cleanup('archive')}>
          {t('admin.archiveSelected', { count: selected.size })}
        </Button>
        <Button
          color="red"
          variant="light"
          disabled={selected.size === 0}
          onClick={() => cleanup('delete')}
        >
          {t('admin.deleteSelected', { count: selected.size })}
        </Button>
        <Button
          color="red"
          ml="auto"
          onClick={() => {
            if (!window.confirm(t('admin.emptyTrashConfirm'))) return;
            void capture(async () => {
              const r = await api<{ plans: number; projects: number }>(
                '/api/admin/trash/empty',
                'POST',
              );
              setInfo(t('admin.trashEmptied', r));
              await load();
            });
          }}
        >
          {t('admin.emptyTrash')}
        </Button>
      </Group>
      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>
              <Checkbox
                aria-label={t('admin.selectAll')}
                checked={shown.length > 0 && shown.every((r) => selected.has(r.id))}
                onChange={(e) =>
                  setSelected(e.currentTarget.checked ? new Set(shown.map((r) => r.id)) : new Set())
                }
              />
            </Table.Th>
            <Table.Th>{t('projects.project')}</Table.Th>
            <Table.Th>{t('admin.createdBy')}</Table.Th>
            <Table.Th>{t('admin.plans')}</Table.Th>
            <Table.Th>{t('admin.lastActivity')}</Table.Th>
            <Table.Th>{t('admin.status')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {shown.map((r) => (
            <Table.Tr key={r.id}>
              <Table.Td>
                <Checkbox
                  aria-label={r.name}
                  checked={selected.has(r.id)}
                  onChange={() => toggle(r.id)}
                />
              </Table.Td>
              <Table.Td>{r.name}</Table.Td>
              <Table.Td>{r.createdByName}</Table.Td>
              <Table.Td>{r.planCount}</Table.Td>
              <Table.Td>{new Date(r.lastActivity).toLocaleDateString(locale())}</Table.Td>
              <Table.Td>{t(`admin.statusValue.${r.status}`)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {shown.length === 0 && <Text c="dimmed">{t('admin.none')}</Text>}
      <StoragePanel />
    </Stack>
  );
}
