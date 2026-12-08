import { useEffect, useState } from 'react';
import { Alert, Button, Group, NumberInput, Stack, Table, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import { formatBytes } from '../format';

interface Storage {
  database: number;
  plans: number;
  versions: number;
  images: number;
  exports: number;
  planCount: number;
  versionCount: number;
  pdfCount: number;
  pdfBytes: number;
}

/** Admins: Speicherplatz der Instanz und Ausdünnen des Versionsverlaufs. */
export function StoragePanel() {
  const { t } = useTranslation();
  const [s, setS] = useState<Storage | null>(null);
  const [tiles, setTiles] = useState<{ bytes: number | null; maxBytes: number } | null>(null);
  const [days, setDays] = useState(180);
  const [info, setInfo] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  useEffect(() => {
    void api<Storage>('/api/admin/storage').then(setS, () => setS(null));
    void api<{ bytes: number | null; maxBytes: number }>('/api/admin/storage/tiles').then(
      setTiles,
      () => setTiles(null),
    );
  }, [rev]);
  if (!s) return null;
  const other = Math.max(0, s.database - s.plans - s.versions - s.images - s.exports);
  const rows: [string, string, string?][] = [
    [t('storage.database'), formatBytes(s.database)],
    [`  ${t('storage.plans')}`, formatBytes(s.plans), t('storage.count', { count: s.planCount })],
    [
      `  ${t('storage.versions')}`,
      formatBytes(s.versions),
      t('storage.count', { count: s.versionCount }),
    ],
    [`  ${t('storage.images')}`, formatBytes(s.images)],
    [`  ${t('storage.exportRecords')}`, formatBytes(s.exports)],
    [`  ${t('storage.other')}`, formatBytes(other)],
    [t('storage.pdfs'), formatBytes(s.pdfBytes), t('storage.count', { count: s.pdfCount })],
    [
      t('storage.tiles'),
      tiles?.bytes != null ? formatBytes(tiles.bytes) : t('storage.unknown'),
      tiles?.maxBytes
        ? t('storage.limit', { size: formatBytes(tiles.maxBytes) })
        : t('storage.noLimit'),
    ],
  ];
  return (
    <Stack gap="xs" mt="xl" data-testid="storage">
      <Title order={3}>{t('storage.title')}</Title>
      <Table fz="sm" withTableBorder maw={640}>
        <Table.Tbody>
          {rows.map(([label, size, note]) => (
            <Table.Tr key={label}>
              <Table.Td style={{ whiteSpace: 'pre' }}>{label}</Table.Td>
              <Table.Td ta="right">{size}</Table.Td>
              <Table.Td c="dimmed">{note}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="sm" c="dimmed" maw={640}>
        {t('storage.hint')}
      </Text>
      {info && (
        <Alert color="green" role="status" maw={640} withCloseButton onClose={() => setInfo(null)}>
          {info}
        </Alert>
      )}
      <Group align="end">
        <NumberInput
          label={t('storage.pruneDays')}
          min={1}
          max={3650}
          w={260}
          value={days}
          onChange={(v) => setDays(Number(v) || 1)}
        />
        <Button
          variant="default"
          onClick={async () => {
            if (!window.confirm(t('storage.pruneConfirm', { days }))) return;
            const r = await api<{ deleted: number }>('/api/admin/versions/prune', 'POST', {
              olderThanDays: days,
            });
            setInfo(t('storage.pruned', { count: r.deleted }));
            setRev((n) => n + 1);
          }}
        >
          {t('storage.prune')}
        </Button>
      </Group>
    </Stack>
  );
}
