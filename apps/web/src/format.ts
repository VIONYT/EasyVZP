import { locale } from './i18n';

/** Dateigröße lesbar: KB, MB oder GB (Basis 1024). */
export function formatBytes(bytes: number): string {
  const n = (v: number) => v.toLocaleString(locale(), { maximumFractionDigits: 1 });
  if (bytes < 1024 ** 2) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${n(bytes / 1024 ** 2)} MB`;
  return `${n(bytes / 1024 ** 3)} GB`;
}

/** Text oder Bytes als Datei herunterladen. */
export function download(data: string | Uint8Array<ArrayBuffer>, type: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
