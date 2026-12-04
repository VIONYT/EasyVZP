import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  FileButton,
  Group,
  Image,
  Stack,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, readAsDataUrl } from '../api';
import { useError } from './useError';

const FIELDS = ['companyName', 'vatId', 'approvalNumber', 'email', 'startAddress'] as const;
type Settings = Partial<Record<(typeof FIELDS)[number] | 'defaultDescription', string>>;

export function SettingsPage() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Settings>({});
  const [hasLogo, setHasLogo] = useState(false);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const { error, capture } = useError();

  useEffect(() => {
    void capture(async () => {
      const r = await api<{ settings: Settings; hasLogo: boolean }>('/api/settings');
      setSettings(r.settings);
      setHasLogo(r.hasLogo);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim ersten Anzeigen laden
  }, []);

  const set =
    (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = e.currentTarget.value; // vor dem Updater lesen: React setzt currentTarget danach auf null
      setSettings((s) => ({ ...s, [k]: value }));
    };

  return (
    <Stack p="lg" maw={720}>
      <Title order={2}>{t('settings.title')}</Title>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaved(false);
          if (await capture(() => api('/api/settings', 'PUT', settings))) setSaved(true);
        }}
      >
        <Stack>
          {FIELDS.map((k) => (
            <TextInput
              key={k}
              label={t(`settings.${k}`)}
              type={k === 'email' ? 'email' : 'text'}
              value={settings[k] ?? ''}
              onChange={set(k)}
            />
          ))}
          <Textarea
            label={t('settings.defaultDescription')}
            autosize
            minRows={2}
            maxLength={2000}
            value={settings.defaultDescription ?? ''}
            onChange={set('defaultDescription')}
          />
          {saved && (
            <Alert color="green" role="status">
              {t('common.saved')}
            </Alert>
          )}
          <Button type="submit" w="fit-content">
            {t('common.save')}
          </Button>
        </Stack>
      </form>

      <Title order={3}>{t('settings.logo')}</Title>
      {hasLogo && (
        <Image
          src={`/api/settings/logo?v=${version}`}
          alt={t('settings.logo')}
          h={80}
          w="auto"
          fit="contain"
        />
      )}
      <Group>
        <FileButton
          accept="image/png,image/jpeg"
          onChange={async (f) =>
            f &&
            capture(async () => {
              await api('/api/settings/logo', 'PUT', { data: await readAsDataUrl(f) });
              setHasLogo(true);
              setVersion((v) => v + 1);
            })
          }
        >
          {(props) => (
            <Button variant="default" {...props}>
              {t('settings.uploadLogo')}
            </Button>
          )}
        </FileButton>
        {hasLogo && (
          <Button
            variant="subtle"
            color="red"
            onClick={() =>
              capture(async () => {
                await api('/api/settings/logo', 'DELETE');
                setHasLogo(false);
              })
            }
          >
            {t('common.remove')}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
