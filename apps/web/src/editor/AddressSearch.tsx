import { useState } from 'react';
import { Combobox, Loader, TextInput, useCombobox } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api } from '../api';

interface Hit {
  label: string;
  lon: number;
  lat: number;
}

/** Adresssuche über den eigenen Server (Nominatim-Proxy); gesucht wird erst bei Enter. */
export function AddressSearch({
  onPick,
  w = 260,
  initial = '',
}: {
  /** gewählter Ort und seine Bezeichnung (bei Koordinaten die Eingabe) */
  onPick: (lon: number, lat: number, label: string) => void;
  w?: number;
  initial?: string;
}) {
  const { t } = useTranslation();
  const combobox = useCombobox();
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    // Koordinaten direkt: „52.37, 9.73“ (Breite, Länge)
    const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) return onPick(Number(m[2]), Number(m[1]), q.trim());
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      setHits(
        (await api<{ results: Hit[] }>(`/api/geocode?q=${encodeURIComponent(q.trim())}`)).results,
      );
    } catch {
      setHits([]);
    } finally {
      setBusy(false);
      combobox.openDropdown();
    }
  };

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(i) => {
        const h = hits![Number(i)]!;
        onPick(h.lon, h.lat, h.label);
        setQ(h.label);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <TextInput
          size="xs"
          w={w}
          aria-label={t('editor.search')}
          placeholder={t('editor.search')}
          value={q}
          rightSection={busy ? <Loader size={12} /> : null}
          onChange={(e) => {
            setQ(e.currentTarget.value);
            combobox.closeDropdown();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !combobox.dropdownOpened) {
              e.preventDefault();
              void search();
            }
          }}
          onBlur={() => combobox.closeDropdown()}
        />
      </Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Options>
          {hits?.length === 0 && <Combobox.Empty>{t('editor.noHits')}</Combobox.Empty>}
          {hits?.map((h, i) => (
            <Combobox.Option key={i} value={String(i)}>
              {h.label}
            </Combobox.Option>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
