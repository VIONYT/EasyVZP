import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';

export interface Lock {
  mine: boolean;
  byName: string | null;
  /** Stand des Plans auf dem Server */
  version?: number;
}
/** stale: Sperre neu bekommen, aber die geladene Fassung ist veraltet → neu laden */
export type SaveState =
  'connecting' | 'saved' | 'saving' | 'error' | 'conflict' | 'stale' | 'readonly';

const HEARTBEAT_MS = 30_000;
const SAVE_DELAY_MS = 500;
const RETRY_MS = 5_000;

const csrf = () => document.cookie.match(/(?:^|; )easyvzp_csrf=([^;]*)/)?.[1] ?? '';

/**
 * Sperre (Heartbeat) und Autosave eines Plans.
 * `schedule()` nach jeder Änderung aufrufen; gespeichert wird entprellt mit Versionsprüfung.
 */
export function usePlanSession(
  planId: string,
  initialVersion: number,
  getContent: () => unknown,
  /** Sperr-Token dieses Editor-Fensters: Neuladen oder zweiter Tab übernimmt die Sperre sauber */
  token: string,
) {
  const [lock, setLock] = useState<Lock | null>(null);
  const [state, setState] = useState<SaveState>('connecting');
  const version = useRef(initialVersion);
  const dirty = useRef(false);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const contentRef = useRef(getContent);
  useEffect(() => {
    contentRef.current = getContent;
  });
  const saveRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const hadLock = useRef(false);

  const applyLock = useCallback((l: Lock) => {
    const gained = l.mine && !hadLock.current;
    hadLock.current = l.mine;
    setLock(l);
    if (!l.mine) setState((s) => (s === 'conflict' || s === 'stale' ? s : 'readonly'));
    // Wer die Sperre neu bekommt (z. B. als Leser, nachdem der Bearbeiter gegangen ist), darf nur mit
    // dem aktuellen Stand weiterarbeiten – sonst endete die erste Änderung im Konflikt.
    else if (gained && l.version !== undefined && l.version > version.current) setState('stale');
    // Sperre zurück (z. B. nach Netzausfall abgelaufen) und noch Ungespeichertes: jetzt nachholen
    else if (gained && dirty.current) void saveRef.current();
    else setState((s) => (s === 'readonly' || s === 'connecting' ? 'saved' : s));
  }, []);

  const inflight = useRef<Promise<void>>(Promise.resolve());

  // Kein useCallback: save liest nur Refs; aufgerufen wird immer die aktuelle Fassung über saveRef.
  const save = (): Promise<void> => {
    if (saving.current || !dirty.current) return inflight.current;
    saving.current = true;
    dirty.current = false;
    setState('saving');
    let retrying = false;
    inflight.current = (async () => {
      try {
        const r = await api<{ version: number }>(`/api/plans/${planId}`, 'PUT', {
          version: version.current,
          lockToken: token,
          content: contentRef.current(),
        });
        version.current = r.version;
        if (!dirty.current) setState('saved');
      } catch (e) {
        const code = e instanceof ApiError ? e.code : 'network';
        if (code === 'version_conflict') setState('conflict');
        else if (code === 'not_locked') {
          // Änderung nicht verwerfen: wird gespeichert, sobald die Sperre zurück ist (applyLock);
          // bis dahin warnt der Browser beim Schließen
          dirty.current = true;
          retrying = true;
          applyLock({ mine: false, byName: null });
        } else {
          // Netz- oder Serverfehler: Änderung bleibt vorgemerkt und wird erneut gesendet
          dirty.current = true;
          retrying = true;
          setState('error');
          timer.current = setTimeout(() => void saveRef.current(), RETRY_MS);
        }
      } finally {
        saving.current = false;
        if (dirty.current && !retrying)
          timer.current = setTimeout(() => void save(), SAVE_DELAY_MS);
      }
    })();
    return inflight.current;
  };
  useEffect(() => {
    saveRef.current = save;
  });

  const schedule = useCallback(() => {
    dirty.current = true;
    setState('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), SAVE_DELAY_MS);
  }, []);

  const acquire = useCallback(
    (takeover = false) =>
      api<{ lock: Lock }>(`/api/plans/${planId}/lock${takeover ? '/takeover' : ''}`, 'POST', {
        token,
      }).then(
        (r) => applyLock(r.lock),
        () => setState('error'),
      ),
    [planId, applyLock, token],
  );

  useEffect(() => {
    void acquire();
    const beat = setInterval(() => void acquire(), HEARTBEAT_MS);
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) e.preventDefault();
    };
    const release = () =>
      fetch(`/api/plans/${planId}/lock?token=${token}`, {
        method: 'DELETE',
        keepalive: true, // übersteht das Schließen/Neuladen des Tabs
        headers: { 'x-csrf-token': csrf() },
      });
    // Beim Neuladen/Schließen laufen keine React-Aufräumfunktionen → Sperre über pagehide freigeben
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pagehide', release);
    return () => {
      clearInterval(beat);
      clearTimeout(timer.current);
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pagehide', release);
      // Planwechsel in der App: erst offene Änderungen speichern, dann die Sperre freigeben
      void inflight.current.then(() => saveRef.current()).finally(release);
    };
  }, [planId, acquire, token]);

  /** Zwischenstand zurückholen: erst Ausstehendes speichern, dann wiederherstellen und neu laden. */
  const restoreVersion = async (versionId: string) => {
    clearTimeout(timer.current);
    await saveRef.current();
    await api(`/api/plans/${planId}/versions/${versionId}/restore`, 'POST', {
      version: version.current,
      lockToken: token,
    });
    location.reload();
  };

  return {
    lock,
    state,
    schedule,
    acquire,
    restoreVersion,
    editable: !!lock?.mine && state !== 'conflict' && state !== 'stale',
  };
}
