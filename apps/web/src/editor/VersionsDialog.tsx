import { useEffect, useState } from 'react';
import { Alert, Button, Group, Modal, Table, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import { locale } from '../i18n';

interface Version {
  id: string;
  content_at: string;
  user_name: string | null;
  elements: number;
}

/** Versionsverlauf eines Plans: Zwischenstände wiederherstellen oder als neuen Plan öffnen. */
export function VersionsDialog({
  planId,
  editable,
  onRestore,
  onClose,
}: {
  planId: string;
  editable: boolean;
  onRestore: (versionId: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    api<{ versions: Version[] }>(`/api/plans/${planId}/versions`).then(
      (r) => setVersions(r.versions),
      () => setError(true),
    );
  }, [planId]);
  const date = (d: string) =>
    new Date(d).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(false);
    try {
      await fn();
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <Modal opened onClose={onClose} title={t('versions.title')} size="lg">
      <Text size="sm" c="dimmed" mb="sm">
        {t('versions.hint')}
      </Text>
      {error && (
        <Alert color="red" mb="sm" role="alert">
          {t('versions.error')}
        </Alert>
      )}
      {versions?.length === 0 && <Text size="sm">{t('versions.empty')}</Text>}
      {!!versions?.length && (
        <Table fz="sm" striped data-testid="versions">
          <Table.Tbody>
            {versions.map((v) => (
              <Table.Tr key={v.id}>
                <Table.Td>{date(v.content_at)}</Table.Td>
                <Table.Td>{v.user_name ?? '–'}</Table.Td>
                <Table.Td>{t('versions.elements', { count: v.elements })}</Table.Td>
                <Table.Td>
                  <Group gap={4} justify="flex-end" wrap="nowrap">
                    <Button
                      size="compact-xs"
                      variant="default"
                      disabled={!editable || busy}
                      onClick={() =>
                        window.confirm(t('versions.confirm', { date: date(v.content_at) })) &&
                        void run(() => onRestore(v.id))
                      }
                    >
                      {t('versions.restore')}
                    </Button>
                    <Button
                      size="compact-xs"
                      variant="default"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const r = await api<{ plan: { id: string } }>(
                            `/api/plans/${planId}/versions/${v.id}/copy`,
                            'POST',
                            { label: t('export.restoredLabel', { date: date(v.content_at) }) },
                          );
                          location.hash = `plan=${r.plan.id}`;
                        })
                      }
                    >
                      {t('versions.copy')}
                    </Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Modal>
  );
}
