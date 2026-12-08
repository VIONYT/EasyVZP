import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  FileButton,
  Group,
  Image,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, readAsDataUrl, type User } from '../api';
import { PasswordForm } from './PasswordForm';
import { LanguageSelect } from './LanguageSelect';
import { SignaturePad } from './SignaturePad';
import { useError } from './useError';

export function ProfilePage({ user, onChange }: { user: User; onChange: (u: User) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(user.name);
  const [version, setVersion] = useState(0); // erzwingt Neuladen des Unterschriftbildes
  const [hasSignature, setHasSignature] = useState(!!user.hasSignature);
  const [shared, setShared] = useState(!!user.signatureShared);
  const { error, capture } = useError();
  // /api/auth/me kennt die Unterschrift nicht: Stand aus /api/me holen
  useEffect(() => {
    void api<{ user: User }>('/api/me').then(({ user: me }) => {
      setHasSignature(!!me.hasSignature);
      setShared(!!me.signatureShared);
    });
  }, []);

  const saveSignature = (data: string) =>
    capture(async () => {
      await api('/api/me/signature', 'PUT', { data });
      setHasSignature(true);
      setVersion((v) => v + 1);
    });

  return (
    <Stack p="lg" maw={720}>
      <Title order={2}>{t('profile.title')}</Title>
      <Text c="dimmed">{user.email}</Text>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await capture(async () =>
            onChange((await api<{ user: User }>('/api/me', 'PATCH', { name })).user),
          );
        }}
      >
        <Group align="end">
          <TextInput
            label={t('profile.name')}
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <Button type="submit">{t('common.save')}</Button>
        </Group>
      </form>

      <Title order={3}>{t('profile.signature')}</Title>
      <Text size="sm" c="dimmed">
        {t('profile.signatureHint')}
      </Text>
      {hasSignature && (
        <Group>
          <Image
            src={`/api/me/signature?v=${version}`}
            alt={t('profile.signature')}
            h={80}
            w="auto"
            fit="contain"
            bd="1px solid #dee2e6"
          />
          <Button
            variant="subtle"
            color="red"
            onClick={() =>
              capture(async () => {
                await api('/api/me/signature', 'DELETE');
                setHasSignature(false);
              })
            }
          >
            {t('common.remove')}
          </Button>
        </Group>
      )}
      <Switch
        label={t('profile.signatureShared')}
        description={t('profile.signatureSharedHint')}
        checked={shared}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          void capture(async () => {
            await api('/api/me/signature/shared', 'PUT', { shared: next });
            setShared(next);
          });
        }}
      />
      <SignaturePad onSave={saveSignature} />
      <FileButton
        accept="image/png,image/jpeg"
        onChange={async (f) => f && saveSignature(await readAsDataUrl(f))}
      >
        {(props) => (
          <Button variant="default" w="fit-content" {...props}>
            {t('profile.uploadSignature')}
          </Button>
        )}
      </FileButton>

      <Title order={3}>{t('profile.language')}</Title>
      <LanguageSelect />
      <Title order={3}>{t('auth.changePassword')}</Title>
      <PasswordForm />
    </Stack>
  );
}
