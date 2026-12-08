import OlMap from 'ol/Map';
import View from 'ol/View';
import type Layer from 'ol/layer/Layer';
import type BaseLayer from 'ol/layer/Base';
import { createBackground, type Basemap } from '../map/layers';
import i18n from '../i18n';

const TIMEOUT_MS = 120_000;

/** Wartet, bis die Quelle eines Layers bereit ist (die Vektorkarte lädt ihren Stil asynchron). */
async function sourceReady(layer: Layer) {
  const ready = () => layer.getSource()?.getState() === 'ready';
  if (ready()) return;
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (ready()) return resolve();
      if (layer.getSource()?.getState() === 'error')
        return reject(new Error(i18n.t('export.errStyle')));
    };
    layer.on('change:source', () => layer.getSource()?.on('change', check));
    layer.getSource()?.on('change', check);
    check();
  });
}

function withTimeout<T>(p: Promise<T>, what: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(i18n.t('export.errTimeout', { what }))), TIMEOUT_MS),
    ),
  ]);
}

/**
 * Unsichtbare Karte, die nacheinander Ausschnitte des Hintergrunds in Canvases exakter Pixelgröße rendert.
 * Alle Kacheln kommen vom eigenen Server, daher ist das Canvas nicht „tainted“ und darf exportiert werden.
 */
export async function createBackgroundRenderer(
  kind: Basemap | 'blank',
  resolution: number,
  dpi: number,
  rotation = 0,
  /** zusätzlich gerenderte Schicht, z. B. ein kalibrierter Lageplan */
  extra?: BaseLayer,
  onTileError?: () => void,
) {
  // Vektorkarte: Schrift/Linien sind in Bildschirmpixeln definiert → wie bei 96 dpi darstellen.
  const pr = kind === 'basemap' ? dpi / 96 : 1;
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: '1px',
    height: '1px',
  });
  document.body.appendChild(el);
  const layer = kind === 'blank' ? null : (createBackground(kind, false, onTileError) as Layer);
  const view = new View({ center: [0, 0], resolution: resolution * pr, rotation });
  const map = new OlMap({
    target: el,
    pixelRatio: pr,
    controls: [],
    interactions: [],
    layers: [...(layer ? [layer] : []), ...(extra ? [extra] : [])],
    view,
  });
  if (layer) await withTimeout(sourceReady(layer), i18n.t('export.partStyle'));

  return {
    async render(center: [number, number], w: number, h: number): Promise<HTMLCanvasElement> {
      el.style.width = `${w / pr}px`;
      el.style.height = `${h / pr}px`;
      const done = new Promise<void>((resolve) => map.once('rendercomplete', () => resolve()));
      map.updateSize();
      view.setCenter(center);
      view.setResolution(resolution * pr);
      map.render();
      await withTimeout(done, i18n.t('export.partMap'));

      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      // Nach dem OpenLayers-Exportbeispiel: alle Layer-Canvases mit ihrer Transformation zusammensetzen.
      el.querySelectorAll<HTMLCanvasElement>('.ol-layer canvas, canvas.ol-layer').forEach((c) => {
        if (c.width === 0) return;
        const opacity = (c.parentElement as HTMLElement | null)?.style.opacity || c.style.opacity;
        ctx.globalAlpha = opacity ? Number(opacity) : 1;
        // Transformation ist in CSS-Pixeln angegeben → mit pr auf Gerätepixel des Ausgabebilds skalieren.
        const m = c.style.transform.match(/^matrix\(([^(]*)\)$/);
        const t = m
          ? m[1]!.split(',').map(Number)
          : [
              parseFloat(c.style.width) / c.width,
              0,
              0,
              parseFloat(c.style.height) / c.height,
              0,
              0,
            ];
        ctx.setTransform(t[0]! * pr, t[1]! * pr, t[2]! * pr, t[3]! * pr, t[4]! * pr, t[5]! * pr);
        ctx.drawImage(c, 0, 0);
      });
      return out;
    },
    dispose() {
      map.setTarget(undefined);
      map.dispose();
      el.remove();
    },
  };
}
