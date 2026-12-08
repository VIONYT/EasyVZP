import { useEffect, useState } from 'react';
import { Alert, Button, Group, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../api';
import { locale } from '../i18n';

interface Entry {
  id: number;
  at: string;
  action: string;
  actorName: string | null;
  details: Record<string, unknown>;
}

/** Tagesgrenze im Browser (Ortszeit) als ISO-Zeitpunkt; `nextDay`: Beginn des Folgetags. */
const dayStart = (date: string, nextDay = false) => {
  const d = new Date(`${date}T00:00:00`);
  if (nextDay) d.setDate(d.getDate() + 1);
  return d.toISOString();
};

/** Details als „Schlüssel: Wert“; Nutzer-IDs als Name (sofern das Konto noch existiert) */
const detailText = (details: Record<string, unknown>, names: Map<string, string>) =>
  Object.entries(details)
    .map(([k, v]) => {
      const text = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return `${k}: ${names.get(text) ?? text}`;
    })
    .join(', ');

/** Admins: Protokoll sicherheitsrelevanter Vorgänge, filterbar, neueste zuerst. */
export function AuditPage() {
  const { t, i18n } = useTranslation();
  const [action, setAction] = useState<string | null>(null);
  const [actor, setActor] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = (before?: number) => {
    const qs = new URLSearchParams();
    if (action) qs.set('action', action);
    if (actor) qs.set('actor', actor);
    if (from) qs.set('from', dayStart(from));
    if (to) qs.set('to', dayStart(to, true));
    if (before) qs.set('before', String(before));
    return api<{ entries: Entry[]; more: boolean; actions: string[] }>(
      `/api/admin/audit?${qs}`,
    ).then(
      (r) => {
        setEntries((prev) => (before ? [...prev, ...r.entries] : r.entries));
        setMore(r.more);
        setActions(r.actions);
        setError(null);
      },
      (e: Error) => setError(e.message),
    );
  };

  useEffect(() => {
    void fetchPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neu laden, wenn sich ein Filter ändert
  }, [action, actor, from, to]);
  useEffect(() => {
    void api<{ users: User[] }>('/api/users').then((r) => setUsers(r.users));
  }, []);

  const names = new Map(users.map((u) => [u.id, u.name]));
  const label = (a: string) => (i18n.exists(`audit.actions.${a}`) ? t(`audit.actions.${a}`) : a);
  const fmt = new Intl.DateTimeFormat(locale(), { dateStyle: 'short', timeStyle: 'medium' });

  return (
    <Stack p="lg" data-testid="audit">
      <Title order={2}>{t('audit.title')}</Title>
      <Text size="sm" c="dimmed">
        {t('audit.hint')}
      </Text>
      <Group align="end">
        <Select
          label={t('audit.action')}
          placeholder={t('audit.all')}
          clearable
          searchable
          value={action}
          onChange={setAction}
          data={actions.map((a) => ({ value: a, label: label(a) }))}
        />
        <Select
          label={t('audit.person')}
          placeholder={t('audit.all')}
          clearable
          searchable
          value={actor}
          onChange={setActor}
          data={users.map((u) => ({ value: u.id, label: u.name }))}
        />
        <TextInput
          type="date"
          label={t('audit.from')}
          value={from}
          onChange={(e) => setFrom(e.currentTarget.value)}
        />
        <TextInput
          type="date"
          label={t('audit.to')}
          value={to}
          onChange={(e) => setTo(e.currentTarget.value)}
        />
      </Group>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      <Table fz="sm" striped withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t('audit.at')}</Table.Th>
            <Table.Th>{t('audit.person')}</Table.Th>
            <Table.Th>{t('audit.action')}</Table.Th>
            <Table.Th>{t('audit.details')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {entries.map((e) => (
            <Table.Tr key={e.id}>
              <Table.Td style={{ whiteSpace: 'nowrap' }}>{fmt.format(new Date(e.at))}</Table.Td>
              <Table.Td>{e.actorName ?? t('audit.system')}</Table.Td>
              <Table.Td>{label(e.action)}</Table.Td>
              <Table.Td style={{ wordBreak: 'break-all' }}>{detailText(e.details, names)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {entries.length === 0 && !error && <Text c="dimmed">{t('audit.empty')}</Text>}
      {more && (
        <Button
          variant="default"
          w="fit-content"
          onClick={() => void fetchPage(entries.at(-1)!.id)}
        >
          {t('audit.more')}
        </Button>
      )}
    </Stack>
  );
}
