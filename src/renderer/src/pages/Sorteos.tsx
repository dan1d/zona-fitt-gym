import {
  Alert,
  Button,
  Center,
  Grid,
  Group,
  Loader,
  SegmentedControl,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconPlus, IconTrophy } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SorteoCard } from '../components/SorteoCard';
import { SorteoWizard } from '../components/SorteoWizard';

type Tab = 'activos' | 'historial';

export function SorteosPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('activos');
  const [wizardOpen, setWizardOpen] = useState(false);

  const sorteosQ = useQuery({
    queryKey: ['sorteos', tab],
    queryFn: async () => {
      const estado = tab === 'activos' ? 'activo' : undefined;
      const res = await window.api.sorteos.list(estado ? { estado } : {});
      if (!res.ok) throw new Error(res.message);
      if (tab === 'historial') {
        return res.data.filter((s) => s.estado !== 'activo');
      }
      return res.data;
    },
  });

  const planesQ = useQuery({
    queryKey: ['planes'],
    queryFn: async () => {
      const res = await window.api.planes.list({ includeInactive: false });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const runM = useMutation({
    mutationFn: async (id: number) => {
      const res = await window.api.sorteos.run({ id });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sorteos'] });
      void qc.invalidateQueries({ queryKey: ['socios'] });
      void qc.invalidateQueries({ queryKey: ['metricas'] });
    },
    onError: (err) => {
      notifications.show({
        color: 'red',
        title: t('sorteos.error.sortear'),
        message: err.message,
      });
    },
  });

  const cancelM = useMutation({
    mutationFn: async (id: number) => {
      const res = await window.api.sorteos.cancel({ id });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: () => {
      notifications.show({ color: 'green', title: t('sorteos.success.cancelado'), message: '' });
      void qc.invalidateQueries({ queryKey: ['sorteos'] });
    },
  });

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>{t('sorteos.title')}</Title>
          <Text size="sm" c="dimmed" mt={4}>
            {t('sorteos.subtitle')}
          </Text>
        </div>
        <Button
          leftSection={<IconPlus size={16} />}
          color="rojoZonaFitt"
          onClick={() => setWizardOpen(true)}
        >
          {t('sorteos.btn.nuevo')}
        </Button>
      </Group>

      <SegmentedControl
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        data={[
          { value: 'activos', label: t('sorteos.tabs.activos') },
          { value: 'historial', label: t('sorteos.tabs.historial') },
        ]}
      />

      {sorteosQ.isLoading ? (
        <Center p="xl">
          <Loader />
        </Center>
      ) : sorteosQ.error ? (
        <Alert icon={<IconAlertCircle size={16} />} title="Error" color="red">
          {sorteosQ.error.message}
        </Alert>
      ) : sorteosQ.data && sorteosQ.data.length > 0 ? (
        <Grid gutter="md">
          {sorteosQ.data.map((s) => (
            <Grid.Col key={s.id} span={{ base: 12, md: 6 }}>
              <SorteoCard
                sorteo={s}
                onRun={s.estado === 'activo' ? (id) => runM.mutate(id) : undefined}
                onCancel={s.estado === 'activo' ? (id) => cancelM.mutate(id) : undefined}
              />
            </Grid.Col>
          ))}
        </Grid>
      ) : (
        <Center py="xl">
          <Stack align="center" gap="sm">
            <ThemeIcon size={60} radius="xl" color="dark.5" variant="light">
              <IconTrophy size={30} />
            </ThemeIcon>
            <Text c="dimmed">
              {tab === 'activos' ? t('sorteos.empty.activos') : t('sorteos.empty.historial')}
            </Text>
            {tab === 'activos' ? (
              <Button
                variant="light"
                color="rojoZonaFitt"
                leftSection={<IconPlus size={16} />}
                onClick={() => setWizardOpen(true)}
              >
                {t('sorteos.btn.nuevo')}
              </Button>
            ) : null}
          </Stack>
        </Center>
      )}

      <SorteoWizard
        opened={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          void qc.invalidateQueries({ queryKey: ['sorteos'] });
        }}
        planes={planesQ.data ?? []}
      />
    </Stack>
  );
}
