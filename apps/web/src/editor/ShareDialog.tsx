import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  CopyButton,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n';
import { api } from '../api';

interface Share {
  id: string;
  created_at: string;
  expires_at: string;
  created_by_name: string | null;
}

const date = (d: string) =>
  new Date(d).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Lese-Links eines Plans: anlegen (Link wird nur einmal angezeigt), gültige Links sehen, widerrufen. */
export function ShareDialog({ planId, onClose }: { planId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [shares, setShares] = useState<Share[]>([]);
  const [rev, setRev] = useState(0);
  const [days, setDays] = useState(30);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ shares: Share[] }>(`/api/plans/${planId}/shares`).then(
      (r) => setShares(r.shares),
      () => setError(t('errors.internal')),
    );
  }, [planId, rev, t]);

  const create = async () => {
    setError(null);
    try {
      const r = await api<{ token: string }>(`/api/plans/${planId}/shares`, 'POST', { days });
      setLink(`${location.origin}/#share=${r.token}`);
      setRev((n) => n + 1);
    } catch {
      setError(t('errors.internal'));
    }
  };

  return (
    <Modal opened onClose={onClose} title={t('share.title')} size="lg">
      <Stack>
        <Text size="sm">{t('share.hint')}</Text>
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        <Group align="flex-end">
          <NumberInput
            label={t('share.days')}
            w={140}
            min={1}
            max={365}
            value={days}
            onChange={(v) => setDays(typeof v === 'number' ? Math.min(365, Math.max(1, v)) : 30)}
          />
          <Button onClick={() => void create()}>{t('share.create')}</Button>
        </Group>
        {link && (
          <Alert color="green" data-testid="share-link">
            <Text size="sm" mb={4}>
              {t('share.once')}
            </Text>
            <Group gap="xs" wrap="nowrap">
              <TextInput
                readOnly
                value={link}
                style={{ flex: 1 }}
                aria-label={t('share.link')}
                onFocus={(e) => e.currentTarget.select()}
              />
              <CopyButton value={link}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="default" onClick={copy}>
                    {copied ? t('share.copied') : t('share.copy')}
                  </Button>
                )}
              </CopyButton>
            </Group>
          </Alert>
        )}
        <Text size="sm" fw={600}>
          {t('share.active', { count: shares.length })}
        </Text>
        {shares.map((s) => (
          <Group key={s.id} justify="space-between" wrap="nowrap">
            <Text size="sm">
              {t('share.row', {
                created: date(s.created_at),
                expires: date(s.expires_at),
                name: s.created_by_name ?? '–',
              })}
            </Text>
            <Button
              size="compact-xs"
              color="red"
              variant="light"
              onClick={() =>
                void api(`/api/shares/${s.id}`, 'DELETE').then(() => setRev((n) => n + 1))
              }
            >
              {t('share.revoke')}
            </Button>
          </Group>
        ))}
      </Stack>
    </Modal>
  );
}
