import {
  Alert,
  Button,
  FileButton,
  Group,
  Slider,
  Stack,
  Switch,
  Text,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { Overlay } from '../map/overlay';

/** Lageplan (Bild/PDF) als Hintergrund: hochladen, ein-/ausblenden, Deckkraft, kalibrieren, entfernen. */
export function OverlayPanel({
  overlay,
  editable,
  busy,
  error,
  calibStep,
  onUpload,
  onChange,
  onCalibrate,
  onCancelCalibrate,
  onRemove,
}: {
  overlay?: Overlay;
  editable: boolean;
  busy: boolean;
  error: string | null;
  /** 0–3 während der Kalibrierung, sonst null */
  calibStep: number | null;
  onUpload: (file: File) => void;
  onChange: (patch: Partial<Overlay>) => void;
  onCalibrate: () => void;
  onCancelCalibrate: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack
      gap="xs"
      p="xs"
      w={300}
      style={{ borderLeft: '1px solid #dee2e6', overflowY: 'auto' }}
      data-testid="overlay-panel"
    >
      <Title order={5}>{t('overlay.title')}</Title>
      <Text size="xs" c="dimmed">
        {t('overlay.hint')}
      </Text>
      {error && (
        <Alert color="red" py={6} role="alert">
          {error}
        </Alert>
      )}
      {editable && (
        <FileButton
          accept="image/png,image/jpeg,application/pdf"
          onChange={(f) => f && onUpload(f)}
        >
          {(props) => (
            <Button size="xs" variant="default" loading={busy} {...props}>
              {overlay ? t('overlay.replace') : t('overlay.upload')}
            </Button>
          )}
        </FileButton>
      )}
      {overlay && (
        <>
          <Switch
            size="xs"
            label={t('overlay.visible')}
            checked={overlay.visible}
            onChange={(e) => onChange({ visible: e.currentTarget.checked })}
          />
          <Text size="xs">{t('overlay.opacity')}</Text>
          <Slider
            size="sm"
            min={0.1}
            max={1}
            step={0.05}
            value={overlay.opacity}
            label={(v) => `${Math.round(v * 100)} %`}
            aria-label={t('overlay.opacity')}
            onChange={(v) => onChange({ opacity: v })}
          />
          {editable &&
            (calibStep === null ? (
              <Button size="xs" onClick={onCalibrate}>
                {t('overlay.calibrate')}
              </Button>
            ) : (
              <Alert color="blue" py={6} data-testid="calib-hint">
                <Text size="sm" fw={600}>
                  {t('overlay.step', { n: calibStep + 1 })}
                </Text>
                <Text size="sm">
                  {t(calibStep % 2 === 0 ? 'overlay.clickImage' : 'overlay.clickMap', {
                    n: Math.floor(calibStep / 2) + 1,
                  })}
                </Text>
                <Button size="compact-xs" variant="subtle" mt={4} onClick={onCancelCalibrate}>
                  {t('common.cancel')}
                </Button>
              </Alert>
            ))}
          {editable && (
            <Group>
              <Button size="compact-xs" variant="subtle" color="red" onClick={onRemove}>
                {t('overlay.remove')}
              </Button>
            </Group>
          )}
        </>
      )}
    </Stack>
  );
}
