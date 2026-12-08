import { Modal, Table, Kbd, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { TOOL_KEYS } from './tools';

/** Übersicht der Tastenkürzel (Taste „?“ oder Knopf im Editor). */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : t('keys.ctrl');
  const general: [string, string][] = [
    [`${mod}+Z`, t('editor.undo')],
    [`${mod}+⇧+Z · ${mod}+Y`, t('editor.redo')],
    [`${mod}+C`, t('keys.copy')],
    [`${mod}+V`, t('keys.paste')],
    [t('keys.delete'), t('keys.deleteSelection')],
    ['Esc', t('keys.escape')],
    ['?', t('keys.help')],
  ];
  const drawing: [string, string][] = [
    [t('keys.shift'), t('keys.snap')],
    ['Enter', t('tools.finish')],
    ['Backspace', t('tools.removePoint')],
    [`⇧+${t('keys.click')}`, t('keys.toggleSelect')],
    [`${mod}+${t('keys.drag')}`, t('keys.boxSelect')],
    ['Alt+⇧+' + t('keys.drag'), t('editor.rotation')],
  ];
  const rows = (list: [string, string][]) =>
    list.map(([k, v]) => (
      <Table.Tr key={k}>
        <Table.Td w={170}>
          <Kbd size="xs">{k}</Kbd>
        </Table.Td>
        <Table.Td>{v}</Table.Td>
      </Table.Tr>
    ));
  return (
    <Modal opened onClose={onClose} title={t('keys.title')} size="lg">
      <Title order={5}>{t('keys.general')}</Title>
      <Table fz="sm" mb="sm">
        <Table.Tbody>{rows(general)}</Table.Tbody>
      </Table>
      <Title order={5}>{t('keys.tools')}</Title>
      <Table fz="sm" mb="sm">
        <Table.Tbody>
          {rows(Object.entries(TOOL_KEYS).map(([k, tool]) => [`⇧+${k}`, t(`tools.${tool}`)]))}
        </Table.Tbody>
      </Table>
      <Title order={5}>{t('keys.drawing')}</Title>
      <Table fz="sm">
        <Table.Tbody>{rows(drawing)}</Table.Tbody>
      </Table>
    </Modal>
  );
}
