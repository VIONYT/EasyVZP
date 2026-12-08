import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  FileButton,
  Group,
  Image,
  NumberInput,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, readAsDataUrl } from '../api';
import { AddressSearch } from '../editor/AddressSearch';
import type { Company } from '../export/exportPdf';
import { useError } from './useError';

const FIELDS = ['companyName', 'vatId', 'approvalNumber', 'email'] as const;
type Settings = Company;

interface DopStatus {
  code: string;
  name: string;
  ok: boolean;
  ms: number;
  error?: string;
}

/** Admins: alle Luftbild-Dienste der Länder mit einem Testbild prüfen. */
function DopCheck() {
  const { t } = useTranslation();
  const [services, setServices] = useState<DopStatus[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { error, capture } = useError();
  return (
    <Stack gap="xs" data-testid="dop-check">
      <Title order={3}>{t('settings.dopTitle')}</Title>
      <Text size="sm" c="dimmed">
        {t('settings.dopHint')}
      </Text>
      <Button
        w="fit-content"
        variant="default"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          await capture(async () =>
            setServices((await api<{ services: DopStatus[] }>('/api/admin/dop-status')).services),
          );
          setBusy(false);
        }}
      >
        {t('settings.dopCheck')}
      </Button>
      {error && (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      )}
      {services && (
        <Table striped withTableBorder fz="sm">
          <Table.Tbody>
            {services.map((x) => (
              <Table.Tr key={x.code}>
                <Table.Td>{x.name}</Table.Td>
                <Table.Td c={x.ok ? 'green' : 'red'}>
                  {x.ok ? `✓ ${t('settings.dopOk')}` : `✗ ${t('settings.dopFailed')}`}
                </Table.Td>
                <Table.Td>{(x.ms / 1000).toFixed(1)} s</Table.Td>
                <Table.Td style={{ wordBreak: 'break-word' }}>{x.error}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Settings>({});
  const [loaded, setLoaded] = useState(false);
  const [hasLogo, setHasLogo] = useState(false);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const { error, capture } = useError();

  useEffect(() => {
    void capture(async () => {
      const r = await api<{ settings: Settings; hasLogo: boolean }>('/api/settings');
      setSettings(r.settings);
      setHasLogo(r.hasLogo);
      setLoaded(true);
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
          <div>
            <Text size="sm" fw={500} mb={4}>
              {t('settings.startAddress')}
            </Text>
            {loaded && (
              <AddressSearch
                w={360}
                initial={settings.startAddress}
                onPick={(lon, lat, label) =>
                  setSettings((s) => ({ ...s, startAddress: label, startCenter: [lon, lat] }))
                }
              />
            )}
            <Group gap="xs" mt={4}>
              <Text size="xs" c="dimmed">
                {settings.startCenter
                  ? `${settings.startAddress} (${settings.startCenter[1].toFixed(5)}, ${settings.startCenter[0].toFixed(5)})`
                  : t('settings.startHint')}
              </Text>
              {settings.startCenter && (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="red"
                  onClick={() =>
                    setSettings((s) => ({ ...s, startAddress: undefined, startCenter: undefined }))
                  }
                >
                  {t('common.remove')}
                </Button>
              )}
            </Group>
          </div>
          <NumberInput
            label={t('settings.signSize')}
            description={t('settings.signSizeHint')}
            w={240}
            min={0.5}
            max={20}
            step={0.5}
            decimalScale={1}
            suffix=" m"
            placeholder="6 m"
            value={settings.signSizeM ?? ''}
            onChange={(v) =>
              setSettings((s) => ({ ...s, signSizeM: typeof v === 'number' ? v : undefined }))
            }
          />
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
      <DopCheck />
    </Stack>
  );
}
