import { useRef } from 'react';
import { Button, Group } from '@mantine/core';
import { useTranslation } from 'react-i18next';

const W = 480;
const H = 160;

/** Unterschrift mit Maus/Stift zeichnen; liefert ein PNG als Data-URL. */
export function SignaturePad({ onSave }: { onSave: (dataUrl: string) => void }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const empty = useRef(true);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const;
  };
  const ctx = () => {
    const c = canvas.current!.getContext('2d')!;
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#10204a';
    return c;
  };

  return (
    <div>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        aria-label={t('profile.signaturePad')}
        style={{
          border: '1px solid #ced4da',
          borderRadius: 4,
          touchAction: 'none',
          maxWidth: '100%',
          background: '#fff',
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const c = ctx();
          c.beginPath();
          c.moveTo(...point(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const c = ctx();
          c.lineTo(...point(e));
          c.stroke();
          empty.current = false;
        }}
        onPointerUp={() => (drawing.current = false)}
      />
      <Group mt="xs">
        <Button
          variant="default"
          onClick={() => {
            canvas.current!.getContext('2d')!.clearRect(0, 0, W, H);
            empty.current = true;
          }}
        >
          {t('profile.clear')}
        </Button>
        <Button onClick={() => !empty.current && onSave(canvas.current!.toDataURL('image/png'))}>
          {t('profile.saveSignature')}
        </Button>
      </Group>
    </div>
  );
}
