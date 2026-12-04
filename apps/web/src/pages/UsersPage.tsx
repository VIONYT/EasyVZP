import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Code,
  Group,
  Select,
  Stack,
  Switch,
  Table,
  TextInput,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../api';
import { useError } from './useError';

export function UsersPage({ me }: { me: User }) {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState({ email: '', name: '', role: 'user' });
  const [initial, setInitial] = useState<{ email: string; password: string } | null>(null);
  const { error, capture } = useError();

  const load = () =>
    capture(async () => setUsers((await api<{ users: User[] }>('/api/users')).users));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim ersten Anzeigen laden
  }, []);

  const update = (u: User, patch: Record<string, unknown>) =>
    capture(async () => {
      const r = await api<{ user: User; initialPassword?: string }>(
        `/api/users/${u.id}`,
        'PATCH',
        patch,
      );
      if (r.initialPassword) setInitial({ email: u.email, password: r.initialPassword });
      setUsers((list) => list.map((x) => (x.id === u.id ? r.user : x)));
    });

  const roles = [
    { value: 'user', label: t('users.roleUser') },
    { value: 'admin', label: t('users.roleAdmin') },
  ];

  return (
    <Stack p="lg">
      <Title order={2}>{t('users.title')}</Title>
      <Alert color="yellow">{t('users.mvasHint')}</Alert>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      {initial && (
        <Alert color="blue" withCloseButton onClose={() => setInitial(null)} role="status">
          {t('users.initialPassword', { email: initial.email })} <Code>{initial.password}</Code>
        </Alert>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await capture(async () => {
            const r = await api<{ user: User; initialPassword: string }>(
              '/api/users',
              'POST',
              form,
            );
            setUsers((list) => [...list, r.user]);
            setInitial({ email: r.user.email, password: r.initialPassword });
            setForm({ email: '', name: '', role: 'user' });
          });
        }}
      >
        <Group align="end">
          <TextInput
            label={t('auth.email')}
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.currentTarget.value })}
          />
          <TextInput
            label={t('profile.name')}
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.currentTarget.value })}
          />
          <Select
            label={t('users.role')}
            data={roles}
            value={form.role}
            allowDeselect={false}
            onChange={(v) => setForm({ ...form, role: v ?? 'user' })}
          />
          <Button type="submit">{t('users.create')}</Button>
        </Group>
      </form>

      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t('profile.name')}</Table.Th>
            <Table.Th>{t('auth.email')}</Table.Th>
            <Table.Th>{t('users.role')}</Table.Th>
            <Table.Th>{t('users.active')}</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {users.map((u) => (
            <Table.Tr key={u.id}>
              <Table.Td>{u.name}</Table.Td>
              <Table.Td>{u.email}</Table.Td>
              <Table.Td>
                <Select
                  aria-label={t('users.role')}
                  data={roles}
                  value={u.role}
                  allowDeselect={false}
                  disabled={u.id === me.id}
                  onChange={(v) => v && update(u, { role: v })}
                />
              </Table.Td>
              <Table.Td>
                <Switch
                  aria-label={t('users.active')}
                  checked={u.active}
                  disabled={u.id === me.id}
                  onChange={(e) => update(u, { active: e.currentTarget.checked })}
                />
              </Table.Td>
              <Table.Td>
                <Button
                  size="xs"
                  variant="default"
                  onClick={() => update(u, { resetPassword: true })}
                >
                  {t('users.resetPassword')}
                </Button>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
