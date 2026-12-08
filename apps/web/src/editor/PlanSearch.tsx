import { useState } from 'react';
import { Combobox, TextInput, useCombobox } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type Feature from 'ol/Feature';
import { searchPlan } from './planSearch';

/** Suche im Plan: Zeichennummer, Name, Text – Treffer wird ausgewählt und angezeigt. */
export function PlanSearch({
  features,
  onPick,
}: {
  /** aktuelle Elemente (beim Tippen abgefragt) */
  features: () => Feature[];
  onPick: (f: Feature) => void;
}) {
  const { t } = useTranslation();
  const combobox = useCombobox();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<ReturnType<typeof searchPlan>>([]);
  return (
    <Combobox
      store={combobox}
      width={340}
      position="bottom-start"
      onOptionSubmit={(i) => {
        onPick(hits[Number(i)]!.feature);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <TextInput
          size="xs"
          w={190}
          aria-label={t('editor.findInPlan')}
          placeholder={t('editor.findInPlan')}
          value={q}
          onChange={(e) => {
            const v = e.currentTarget.value;
            setQ(v);
            setHits(searchPlan(features(), v));
            combobox.openDropdown();
          }}
          onFocus={() => q && combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
          onKeyDown={(e) => e.key === 'Escape' && combobox.closeDropdown()}
        />
      </Combobox.Target>
      <Combobox.Dropdown hidden={!q.trim()}>
        <Combobox.Options mah={300} style={{ overflowY: 'auto' }}>
          {hits.length === 0 && <Combobox.Empty>{t('editor.noHits')}</Combobox.Empty>}
          {hits.map((h, i) => (
            <Combobox.Option key={i} value={String(i)}>
              {h.label}
            </Combobox.Option>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
