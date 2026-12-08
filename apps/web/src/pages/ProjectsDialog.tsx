import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import { useError } from './useError';
import { AddressSearch } from '../editor/AddressSearch';
import type { Company } from '../export/exportPdf';

type Status = 'active' | 'archived' | 'deleted';
interface PlanItem {
  id: string;
  name: string;
  status: Status;
  background: 'map' | 'blank';
  createdByName: string;
  lockedByName: string | null;
}
interface ProjectItem {
  id: string;
  name: string;
  status: Status;
  createdByName: string;
  updatedAt: string;
  plans: PlanItem[];
}

/** Einfacher Eingabedialog für Namen (Neues Projekt, Umbenennen, Kopieren). */
function NameDialog({
  title,
  initial,
  onSubmit,
  onClose,
}: {
  title: string;
  initial: string;
  onSubmit: (name: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  return (
    <Modal opened onClose={onClose} title={title}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSubmit(value.trim());
          onClose();
        }}
      >
        <Stack>
          <TextInput
            label={t('projects.name')}
            required
            maxLength={100}
            data-autofocus
            value={value}
            onChange={(e) => setValue(e.currentTarget.value)}
          />
          <Button type="submit" w="fit-content">
            {t('common.save')}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}

export function ProjectsDialog({
  opened,
  onClose,
  onOpenPlan,
}: {
  opened: boolean;
  onClose: () => void;
  onOpenPlan: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<Status>('active');
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<React.ReactNode>(null);
  const { error, capture } = useError();

  const load = () =>
    capture(async () =>
      setProjects(
        (await api<{ projects: ProjectItem[] }>(`/api/projects?status=${view}`)).projects,
      ),
    );
  useEffect(() => {
    if (opened) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neu laden bei Öffnen und Ansichtswechsel
  }, [opened, view]);

  const act = (fn: () => Promise<unknown>) =>
    capture(async () => {
      await fn();
      await load();
    });
  const close = () => setDialog(null);
  const nameDialog = (title: string, initial: string, onSubmit: (n: string) => Promise<unknown>) =>
    setDialog(
      <NameDialog
        title={title}
        initial={initial}
        onSubmit={(n) => act(() => onSubmit(n))}
        onClose={close}
      />,
    );

  const needle = q.trim().toLowerCase();
  const shown = projects
    .map((p) =>
      !needle || p.name.toLowerCase().includes(needle)
        ? p
        : { ...p, plans: p.plans.filter((pl) => pl.name.toLowerCase().includes(needle)) },
    )
    .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.plans.length > 0);

  const setStatus = (kind: 'projects' | 'plans', id: string, status: Status) =>
    act(() => api(`/api/${kind}/${id}`, 'PATCH', { status }));
  const statusItems = (kind: 'projects' | 'plans', id: string, status: Status) =>
    status === 'active' ? (
      <>
        <Menu.Item onClick={() => setStatus(kind, id, 'archived')}>
          {t('projects.archive')}
        </Menu.Item>
        <Menu.Item color="red" onClick={() => setStatus(kind, id, 'deleted')}>
          {t('projects.delete')}
        </Menu.Item>
      </>
    ) : (
      <Menu.Item onClick={() => setStatus(kind, id, 'active')}>{t('projects.restore')}</Menu.Item>
    );

  return (
    <Modal opened={opened} onClose={onClose} title={t('projects.title')} size="xl">
      {dialog}
      <Stack>
        <Group justify="space-between">
          <SegmentedControl
            value={view}
            onChange={(v) => setView(v as Status)}
            data={[
              { value: 'active', label: t('projects.viewActive') },
              { value: 'archived', label: t('projects.viewArchived') },
              { value: 'deleted', label: t('projects.viewDeleted') },
            ]}
          />
          {view === 'active' && (
            <Group gap="xs">
              <Button
                variant="default"
                onClick={() =>
                  nameDialog(t('projects.newProject'), '', (name) =>
                    api('/api/projects', 'POST', { name }),
                  )
                }
              >
                {t('projects.newProject')}
              </Button>
              <Button
                onClick={() =>
                  setDialog(
                    <NewPlanDialog
                      projects={projects}
                      onClose={close}
                      onCreated={(id) => {
                        close();
                        onOpenPlan(id);
                        onClose();
                      }}
                    />,
                  )
                }
                disabled={projects.length === 0}
              >
                {t('projects.newPlan')}
              </Button>
            </Group>
          )}
        </Group>
        <TextInput
          placeholder={t('projects.search')}
          aria-label={t('projects.search')}
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
        />
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        {shown.length === 0 && (
          <Text c="dimmed">{t(view === 'active' ? 'projects.empty' : 'projects.emptyView')}</Text>
        )}
        {shown.map((p) => (
          <Paper key={p.id} withBorder p="sm">
            <Group justify="space-between" wrap="nowrap">
              <div>
                <Text fw={600}>{p.name}</Text>
                <Text size="xs" c="dimmed">
                  {p.createdByName} · {t('projects.planCount', { count: p.plans.length })}
                </Text>
              </div>
              <Menu position="bottom-end">
                <Menu.Target>
                  <ActionIcon
                    variant="subtle"
                    aria-label={t('projects.projectMenu', { name: p.name })}
                  >
                    ⋮
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    onClick={() =>
                      nameDialog(t('projects.rename'), p.name, (name) =>
                        api(`/api/projects/${p.id}`, 'PATCH', { name }),
                      )
                    }
                  >
                    {t('projects.rename')}
                  </Menu.Item>
                  {(p.status === view || view === 'active') &&
                    statusItems('projects', p.id, p.status)}
                </Menu.Dropdown>
              </Menu>
            </Group>
            <Stack gap={4} mt="xs">
              {p.plans.map((pl) => (
                <Group
                  key={pl.id}
                  justify="space-between"
                  wrap="nowrap"
                  pl="md"
                  style={{ borderLeft: '3px solid #e9ecef' }}
                >
                  <Group gap="xs">
                    <Button
                      variant="subtle"
                      size="compact-sm"
                      onClick={() => {
                        onOpenPlan(pl.id);
                        onClose();
                      }}
                    >
                      {pl.name}
                    </Button>
                    {pl.background === 'blank' && (
                      <Badge size="xs" variant="outline">
                        {t('projects.blank')}
                      </Badge>
                    )}
                    {pl.lockedByName && (
                      <Badge size="xs" color="yellow">
                        {t('projects.lockedBy', { name: pl.lockedByName })}
                      </Badge>
                    )}
                    <Text size="xs" c="dimmed">
                      {pl.createdByName}
                    </Text>
                  </Group>
                  <Menu position="bottom-end">
                    <Menu.Target>
                      <ActionIcon
                        variant="subtle"
                        aria-label={t('projects.planMenu', { name: pl.name })}
                      >
                        ⋮
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        onClick={() =>
                          nameDialog(t('projects.rename'), pl.name, (name) =>
                            api(`/api/plans/${pl.id}`, 'PATCH', { name }),
                          )
                        }
                      >
                        {t('projects.rename')}
                      </Menu.Item>
                      <Menu.Item
                        onClick={() =>
                          nameDialog(
                            t('projects.copy'),
                            `${pl.name} (${t('projects.copySuffix')})`,
                            (name) => api(`/api/plans/${pl.id}/copy`, 'POST', { name }),
                          )
                        }
                      >
                        {t('projects.copy')}
                      </Menu.Item>
                      <Menu.Item
                        onClick={() =>
                          setDialog(
                            <MoveDialog
                              plan={pl}
                              projects={projects}
                              onClose={close}
                              onMove={(projectId) =>
                                act(() => api(`/api/plans/${pl.id}`, 'PATCH', { projectId }))
                              }
                            />,
                          )
                        }
                      >
                        {t('projects.move')}
                      </Menu.Item>
                      {statusItems('plans', pl.id, pl.status)}
                    </Menu.Dropdown>
                  </Menu>
                </Group>
              ))}
            </Stack>
          </Paper>
        ))}
      </Stack>
    </Modal>
  );
}

function MoveDialog({
  plan,
  projects,
  onMove,
  onClose,
}: {
  plan: PlanItem;
  projects: ProjectItem[];
  onMove: (id: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<string | null>(null);
  return (
    <Modal opened onClose={onClose} title={t('projects.moveTitle', { name: plan.name })}>
      <Stack>
        <Select
          label={t('projects.targetProject')}
          data={projects
            .filter((p) => p.status === 'active')
            .map((p) => ({ value: p.id, label: p.name }))}
          value={target}
          onChange={setTarget}
        />
        <Button
          disabled={!target}
          w="fit-content"
          onClick={async () => {
            await onMove(target!);
            onClose();
          }}
        >
          {t('projects.move')}
        </Button>
      </Stack>
    </Modal>
  );
}

function NewPlanDialog({
  projects,
  onCreated,
  onClose,
}: {
  projects: ProjectItem[];
  onCreated: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  // zuletzt angelegtes/geändertes aktives Projekt vorbelegen (nicht das alphabetisch erste)
  const [projectId, setProjectId] = useState<string | null>(
    () =>
      projects
        .filter((p) => p.status === 'active')
        .reduce<ProjectItem | null>((a, p) => (!a || p.updatedAt > a.updatedAt ? p : a), null)
        ?.id ?? null,
  );
  const [background, setBackground] = useState<'map' | 'blank'>('map');
  const [size, setSize] = useState({ widthM: 100, lengthM: 60 });
  const [start, setStart] = useState<{ center: [number, number]; label: string } | null>(null);
  // Firmen-Startort vorbelegen (Firmendaten), solange niemand selbst einen Ort wählt
  useEffect(() => {
    void api<{ settings: Company }>('/api/settings')
      .then(({ settings: s }) => {
        if (s.startCenter)
          setStart((cur) => cur ?? { center: s.startCenter!, label: s.startAddress ?? '' });
      })
      .catch(() => undefined);
  }, []);
  const { error, capture } = useError();
  return (
    <Modal opened onClose={onClose} title={t('projects.newPlan')}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await capture(async () => {
            const r = await api<{ plan: { id: string } }>('/api/plans', 'POST', {
              projectId,
              name,
              background,
              ...(background === 'blank' && { blankSize: size }),
              ...(start && { view: { center: start.center, zoom: 18 } }),
            });
            onCreated(r.plan.id);
          });
        }}
      >
        <Stack>
          <TextInput
            label={t('projects.planName')}
            required
            maxLength={100}
            data-autofocus
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <Select
            label={t('projects.project')}
            required
            allowDeselect={false}
            data={projects
              .filter((p) => p.status === 'active')
              .map((p) => ({ value: p.id, label: p.name }))}
            value={projectId}
            onChange={setProjectId}
          />
          <div>
            <Text size="sm" fw={500} mb={4}>
              {t('projects.background')}
            </Text>
            <SegmentedControl
              value={background}
              onChange={(v) => setBackground(v as 'map' | 'blank')}
              data={[
                { value: 'map', label: t('projects.backgroundMap') },
                { value: 'blank', label: t('projects.blank') },
              ]}
            />
            <Text size="xs" c="dimmed" mt={4}>
              {t('projects.backgroundFixed')}
            </Text>
          </div>
          <div>
            <Text size="sm" fw={500} mb={4}>
              {t('projects.start')}
            </Text>
            <AddressSearch
              w={360}
              onPick={(lon, lat, label) => setStart({ center: [lon, lat], label })}
            />
            <Text size="xs" c="dimmed" mt={4} data-testid="plan-start">
              {start
                ? start.label || `${start.center[1].toFixed(5)}, ${start.center[0].toFixed(5)}`
                : t('projects.startHint')}
            </Text>
          </div>
          {background === 'blank' && (
            <Group grow>
              <NumberInput
                label={t('projects.widthM')}
                min={1}
                max={5000}
                value={size.widthM}
                onChange={(v) => setSize({ ...size, widthM: Number(v) || 1 })}
              />
              <NumberInput
                label={t('projects.lengthM')}
                min={1}
                max={5000}
                value={size.lengthM}
                onChange={(v) => setSize({ ...size, lengthM: Number(v) || 1 })}
              />
            </Group>
          )}
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <Button type="submit" w="fit-content" disabled={!projectId}>
            {t('projects.createPlan')}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}
