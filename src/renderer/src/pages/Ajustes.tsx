import {
  Badge,
  Button,
  Card,
  Center,
  Divider,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconBrandGoogleDrive,
  IconCheck,
  IconClock,
  IconCloudUpload,
  IconDatabaseImport,
  IconPlugConnected,
  IconPlugConnectedX,
  IconX,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

export function AjustesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery({
    queryKey: ['backup', 'status'],
    queryFn: async () => {
      const res = await window.api.backup.status();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    refetchInterval: 30_000,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await window.api.backup.connect();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: () => {
      notifications.show({
        title: t('ajustes.backup.connectSuccess'),
        message: '',
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      void queryClient.invalidateQueries({ queryKey: ['backup'] });
    },
    onError: () => {
      notifications.show({
        title: t('ajustes.backup.connectError'),
        message: '',
        color: 'red',
        icon: <IconX size={16} />,
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const res = await window.api.backup.disconnect();
      if (!res.ok) throw new Error(res.message);
    },
    onSuccess: () => {
      notifications.show({
        title: t('ajustes.backup.disconnectSuccess'),
        message: '',
        color: 'blue',
      });
      void queryClient.invalidateQueries({ queryKey: ['backup'] });
    },
  });

  const runNowMutation = useMutation({
    mutationFn: async () => {
      const res = await window.api.backup.runNow();
      if (!res.ok) throw new Error(res.message);
    },
    onSuccess: () => {
      notifications.show({
        title: t('ajustes.backup.runSuccess'),
        message: '',
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      void queryClient.invalidateQueries({ queryKey: ['backup'] });
    },
    onError: () => {
      notifications.show({
        title: t('ajustes.backup.runError'),
        message: '',
        color: 'red',
        icon: <IconX size={16} />,
      });
    },
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      const res = await window.api.backup.import();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: (data) => {
      if (!data.success) {
        if (data.error === 'Importación cancelada') return;
        notifications.show({
          title: t('ajustes.import.error'),
          message: data.error ?? '',
          color: 'red',
          icon: <IconX size={16} />,
        });
        return;
      }
      notifications.show({
        title: t('ajustes.import.success'),
        message: '',
        color: 'green',
        icon: <IconCheck size={16} />,
      });
    },
    onError: () => {
      notifications.show({
        title: t('ajustes.import.error'),
        message: '',
        color: 'red',
        icon: <IconX size={16} />,
      });
    },
  });

  if (isLoading) {
    return (
      <Center h="50vh">
        <Loader />
      </Center>
    );
  }

  const connected = status?.connected ?? false;
  const email = status?.email ?? null;

  return (
    <Stack gap="lg">
      <Title order={2}>{t('ajustes.title')}</Title>

      <Card shadow="sm" padding="lg" radius="md" withBorder>
        <Stack gap="md">
          <Group justify="space-between">
            <Group gap="sm">
              <IconBrandGoogleDrive size={24} />
              <Text fw={600} size="lg">
                {t('ajustes.backup.title')}
              </Text>
            </Group>
            <Badge
              color={connected ? 'green' : 'gray'}
              variant="light"
              size="lg"
              leftSection={
                connected ? <IconPlugConnected size={14} /> : <IconPlugConnectedX size={14} />
              }
            >
              {connected
                ? t('ajustes.backup.status.connected')
                : t('ajustes.backup.status.disconnected')}
            </Badge>
          </Group>

          <Text size="sm" c="dimmed">
            {t('ajustes.backup.subtitle')}
          </Text>

          {connected && email ? (
            <Text size="sm" c="dimmed">
              {t('ajustes.backup.status.email', { email })}
            </Text>
          ) : null}

          <Divider />

          <Group gap="sm">
            <IconClock size={16} color="var(--mantine-color-dimmed)" />
            <Text size="sm" c="dimmed">
              {t('ajustes.backup.schedule')}
            </Text>
          </Group>

          {status?.lastBackupDate ? (
            <Group gap="xs">
              <Text size="sm">
                {t('ajustes.backup.lastBackup', {
                  date: new Date(status.lastBackupDate).toLocaleString('es-AR'),
                })}
              </Text>
              {status.lastBackupResult === 'success' ? (
                <Badge color="green" size="sm">
                  {t('ajustes.backup.lastBackup.success')}
                </Badge>
              ) : (
                <Badge color="red" size="sm">
                  {t('ajustes.backup.lastBackup.error', {
                    error: status.lastBackupError ?? '',
                  })}
                </Badge>
              )}
            </Group>
          ) : (
            <Text size="sm" c="dimmed" fs="italic">
              {t('ajustes.backup.noBackup')}
            </Text>
          )}

          <Divider />

          <Group>
            {connected ? (
              <>
                <Button
                  leftSection={<IconCloudUpload size={16} />}
                  onClick={() => runNowMutation.mutate()}
                  loading={runNowMutation.isPending}
                >
                  {runNowMutation.isPending
                    ? t('ajustes.backup.btn.running')
                    : t('ajustes.backup.btn.runNow')}
                </Button>
                <Button
                  variant="subtle"
                  color="red"
                  leftSection={<IconPlugConnectedX size={16} />}
                  onClick={() => disconnectMutation.mutate()}
                  loading={disconnectMutation.isPending}
                >
                  {t('ajustes.backup.btn.disconnect')}
                </Button>
              </>
            ) : (
              <Button
                leftSection={<IconBrandGoogleDrive size={16} />}
                onClick={() => connectMutation.mutate()}
                loading={connectMutation.isPending}
              >
                {t('ajustes.backup.btn.connect')}
              </Button>
            )}
          </Group>
        </Stack>
      </Card>

      <Card shadow="sm" padding="lg" radius="md" withBorder>
        <Stack gap="md">
          <Group gap="sm">
            <IconDatabaseImport size={24} />
            <Text fw={600} size="lg">
              {t('ajustes.import.title')}
            </Text>
          </Group>

          <Text size="sm" c="dimmed">
            {t('ajustes.import.subtitle')}
          </Text>

          <Divider />

          <Button
            leftSection={<IconDatabaseImport size={16} />}
            variant="outline"
            onClick={() => importMutation.mutate()}
            loading={importMutation.isPending}
          >
            {importMutation.isPending ? t('ajustes.import.btn.importing') : t('ajustes.import.btn')}
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
