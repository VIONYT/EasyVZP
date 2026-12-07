import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type OlMap from 'ol/Map';
import type Feature from 'ol/Feature';
import type LineString from 'ol/geom/LineString';
import type VectorSource from 'ol/source/Vector';
import type Draw from 'ol/interaction/Draw';
import Snap from 'ol/interaction/Snap';
import { bearing, pointAt } from '@easyvzp/shared';
import {
  createDraw,
  currentSegment,
  isDegenerate,
  newProps,
  type DrawControl,
  type DrawTool,
} from './tools';

interface Handlers {
  /** vor dem Zeichnen (z. B. Auswahl aufheben) */
  onStart: () => void;
  /** Element fertig und in der Quelle; `isNew` = nicht nur eine fortgesetzte Linie, `done` = Werkzeug beendet */
  onEnd: (f: Feature, isNew: boolean, done: boolean) => void;
}

/**
 * Zeichen-Controller: aktives Werkzeug mit Draw + Einrasten, Winkelsperre, 15°-Raster,
 * Eingabe von Länge/Richtung und Fortsetzen einer Schilderlinie.
 */
export function useDrawTool(
  mapRef: RefObject<OlMap | null>,
  source: RefObject<VectorSource>,
  editable: boolean,
  handlers: Handlers,
) {
  const { t } = useTranslation();
  const [tool, setTool] = useState<DrawTool | null>(null);
  const [multi, setMulti] = useState(false);
  const [locked, setLocked] = useState(false);
  const [grid, setGrid] = useState(false);
  const [segment, setSegment] = useState({ lengthM: 10, angle: 0 });
  const [lineSign, setLineSign] = useState('605-10');
  const control = useRef<DrawControl>({ shift: false, grid: false, lockedAngle: null });
  const draw = useRef<Draw | null>(null);
  const sketch = useRef<Feature | null>(null);
  /** Schilderlinie, die beim nächsten Zeichnen fortgesetzt wird („Fortsetzen“) */
  const continueRef = useRef<Feature | null>(null);
  const lastDrawEnd = useRef(0);
  const toolRef = useRef(tool);
  const live = useRef({ multi, lineSign, handlers });
  useEffect(() => {
    toolRef.current = tool;
    live.current = { multi, lineSign, handlers };
  });

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tool || !editable) return;
    live.current.handlers.onStart();
    const c = control.current;
    const d = createDraw(tool, source.current, c);
    const snap = new Snap({ source: source.current });
    const extending = continueRef.current;
    continueRef.current = null;
    const before = (extending?.getGeometry() as LineString | undefined)?.getCoordinates();
    d.on('drawstart', (e) => (sketch.current = e.feature));
    const restore = () => {
      if (extending && before && !source.current.hasFeature(extending)) {
        (extending.getGeometry() as LineString).setCoordinates(before);
        source.current.addFeature(extending);
      }
    };
    d.on('drawabort', () => {
      sketch.current = null;
      restore();
    });
    d.on('drawend', (e) => {
      lastDrawEnd.current = Date.now();
      sketch.current = null;
      c.lockedAngle = null;
      setLocked(false);
      const isNew = e.feature !== extending;
      if (isNew)
        e.feature.setProperties(
          newProps(tool, { text: t('tools.textDefault'), signId: live.current.lineSign }),
        );
      // Das Feature landet direkt nach diesem Ereignis in der Quelle
      queueMicrotask(() => {
        if (isDegenerate(e.feature)) return source.current.removeFeature(e.feature);
        const done = tool === 'text' || !live.current.multi;
        if (done) setTool(null);
        live.current.handlers.onEnd(e.feature as Feature, isNew, done);
      });
    });
    map.addInteraction(d);
    map.addInteraction(snap);
    draw.current = d;
    if (extending && before) {
      // Draw fügt die Linie beim Abschluss selbst wieder in die Quelle ein
      source.current.removeFeature(extending);
      d.extend(extending as Feature<LineString>);
      // wie beim normalen Zeichnen: letzter Punkt = Mauszeiger (sonst setzt „Punkt setzen“ falsch an)
      (extending.getGeometry() as LineString).setCoordinates([...before, before.at(-1)!]);
    }
    return () => {
      map.removeInteraction(d);
      map.removeInteraction(snap);
      restore(); // Werkzeugwechsel mitten im Fortsetzen
      draw.current = null;
      sketch.current = null;
      c.lockedAngle = null;
      setLocked(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Werkzeugwechsel neu aufbauen
  }, [tool, editable]);

  return {
    tool,
    setTool,
    toolRef,
    multi,
    setMulti,
    locked,
    grid,
    segment,
    setSegment,
    lineSign,
    setLineSign,
    control,
    draw,
    sketch,
    continueRef,
    lastDrawEnd,
    toggleGrid: () => {
      control.current.grid = !grid;
      setGrid(!grid);
    },
    /** Richtung des aktuellen Abschnitts festhalten bzw. lösen */
    toggleLock: () => {
      const seg = currentSegment(sketch.current);
      if (control.current.lockedAngle !== null || !seg) control.current.lockedAngle = null;
      else control.current.lockedAngle = bearing(seg[0], seg[1]);
      setLocked(control.current.lockedAngle !== null);
    },
    /** Punkt aus eingegebener Länge und Richtung setzen */
    appendSegment: () => {
      const seg = currentSegment(sketch.current);
      if (!seg || !draw.current) return;
      const saved = control.current.lockedAngle;
      control.current.lockedAngle = null; // eingegebene Werte gelten exakt
      draw.current.appendCoordinates([pointAt(seg[0], segment.angle, segment.lengthM)]);
      control.current.lockedAngle = saved;
    },
  };
}
