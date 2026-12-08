import { useEffect, useRef, useState, type RefObject } from 'react';
import type OlMap from 'ol/Map';
import type BaseLayer from 'ol/layer/Base';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import {
  calibrate,
  initialOverlay,
  overlayLayer,
  worldToPixel,
  type Overlay,
} from '../map/overlay';
import { fileToImageBlob, loadImage } from './overlayFile';

/**
 * Lageplan (Bild/PDF) über der Karte: Bild laden, als Kartenschicht zeigen, hochladen und mit
 * zwei Passpunkten einpassen. `onChange` speichert den Plan (die Lage steckt im Planinhalt).
 */
export function useOverlay({
  planId,
  lockToken,
  initial,
  mapRef,
  onChange,
}: {
  planId: string;
  lockToken: string;
  initial: Overlay | undefined;
  mapRef: RefObject<OlMap | null>;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  // Lageplan (Bild/PDF) als Hintergrund
  const [overlay, setOverlay] = useState(initial);
  const [overlayImg, setOverlayImg] = useState<HTMLImageElement | null>(null);
  const [overlayBusy, setOverlayBusy] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  /** Kalibrierung: Schritt 0–3 (Bildpunkt, Kartenpunkt, Bildpunkt, Kartenpunkt) */
  const [calib, setCalib] = useState<{
    step: number;
    pairs: { px?: number[]; world?: number[] }[];
  } | null>(null);
  const calibClickRef = useRef<(c: number[]) => void>(() => undefined);
  const calibRef = useRef(false);
  const overlayLayerRef = useRef<BaseLayer | null>(null);

  // Lageplan-Bild laden (neu bei jedem Hochladen: rev)
  useEffect(() => {
    if (!overlay) return;
    let alive = true;
    loadImage(`/api/plans/${planId}/background-image?v=${overlay.rev}`).then(
      (img) => alive && setOverlayImg(img),
      () => alive && setOverlayError(t('overlay.loadError')),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuem Bild
  }, [overlay?.rev, planId]);
  // Schicht direkt über dem Hintergrund, bei jeder Änderung (Lage, Deckkraft) neu
  useEffect(() => {
    const layers = mapRef.current?.getLayers();
    if (!layers) return;
    if (overlayLayerRef.current) layers.remove(overlayLayerRef.current);
    overlayLayerRef.current = overlay && overlayImg ? overlayLayer(overlay, overlayImg) : null;
    if (overlayLayerRef.current) layers.insertAt(1, overlayLayerRef.current);
  }, [overlay, overlayImg, mapRef]);

  const updateOverlay = (next: Overlay | undefined) => {
    setOverlay(next);
    onChange();
  };
  const uploadOverlay = async (file: File) => {
    setOverlayError(null);
    setOverlayBusy(true);
    try {
      const blob = await fileToImageBlob(file);
      await api(`/api/plans/${planId}/background-image?token=${lockToken}`, 'PUT', blob);
      const url = URL.createObjectURL(blob);
      const img = await loadImage(url);
      URL.revokeObjectURL(url);
      const v = mapRef.current!.getView();
      const ext = v.calculateExtent();
      updateOverlay(
        initialOverlay(
          img.naturalWidth,
          img.naturalHeight,
          v.getCenter()!,
          (ext[2]! - ext[0]!) * 0.7,
          (overlay?.rev ?? 0) + 1,
        ),
      );
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setOverlayError(
        t(
          code === 'type'
            ? 'overlay.badType'
            : code === 'too_large'
              ? 'overlay.tooLarge'
              : 'overlay.uploadError',
        ),
      );
    } finally {
      setOverlayBusy(false);
    }
  };
  const calibClick = (c: number[]) => {
    if (!calib || !overlay) return;
    const pairs = [...calib.pairs];
    const i = Math.floor(calib.step / 2);
    if (calib.step % 2 === 0) {
      const px = worldToPixel(overlay, c);
      if (px[0] < 0 || px[1] < 0 || px[0] > overlay.width || px[1] > overlay.height) return; // nicht auf dem Bild
      pairs[i] = { px };
    } else pairs[i] = { ...pairs[i], world: c };
    if (calib.step < 3) return setCalib({ step: calib.step + 1, pairs });
    setCalib(null);
    try {
      updateOverlay(calibrate(overlay, pairs as { px: number[]; world: number[] }[]));
    } catch {
      setOverlayError(t('overlay.tooClose'));
    }
  };
  useEffect(() => {
    calibClickRef.current = calibClick;
  });

  // Auswahl auf der Karte ruht, solange kalibriert wird (liest der Klick-Handler der Karte)
  useEffect(() => {
    calibRef.current = !!calib;
  }, [calib]);

  const remove = () => {
    // scheitert das Löschen, bleibt nur das Bild auf dem Server liegen; trotzdem Bescheid geben
    void api(`/api/plans/${planId}/background-image?token=${lockToken}`, 'DELETE').catch(() =>
      setOverlayError(t('overlay.removeError')),
    );
    setOverlayImg(null);
    setCalib(null);
    updateOverlay(undefined);
  };

  return {
    overlay,
    overlayImg,
    overlayBusy,
    overlayError,
    setOverlayError,
    calib,
    setCalib,
    calibRef,
    calibClickRef,
    updateOverlay,
    uploadOverlay,
    removeOverlay: remove,
  };
}
