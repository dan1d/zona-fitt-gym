import {
  ActionIcon,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Modal,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconEdit, IconPlus, IconRefresh, IconSearch, IconUserOff } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { SocioInput } from '@shared/schemas/socio';
import type { Socio } from '@shared/types/models';
import { SocioForm } from '../components/SocioForm';
import { RenovarMembresiaModal } from '../components/RenovarMembresiaModal';
import { TablePagination } from '../components/TablePagination';

export function SociosPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Socio | null>(null);
  const [formOpen, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [renovando, setRenovando] = useState<Socio | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const socios = useQuery({
    queryKey: ['socios', query],
    queryFn: async () => {
      const res = await window.api.socios.list({ query });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const createM = useMutation({
    mutationFn: (values: SocioInput) => window.api.socios.create(values),
    onSuccess: (res) => {
      if (!res.ok) return;
      notifications.show({ color: 'green', title: t('socios.form.successCreate'), message: '' });
      void qc.invalidateQueries({ queryKey: ['socios'] });
      closeForm();
      setRenovando(res.data);
    },
  });

  const updateM = useMutation({
    mutationFn: ({ id, data }: { id: number; data: SocioInput }) =>
      window.api.socios.update({ id, data }),
    onSuccess: (res) => {
      if (!res.ok) return;
      notifications.show({ color: 'green', title: t('socios.form.successUpdate'), message: '' });
      void qc.invalidateQueries({ queryKey: ['socios'] });
      closeForm();
    },
  });

  const deactivateM = useMutation({
    mutationFn: (id: number) => window.api.socios.deactivate({ id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['socios'] });
    },
  });

  const handleEdit = (s: Socio) => {
    setEditing(s);
    openForm();
  };

  const handleNew = () => {
    setEditing(null);
    openForm();
  };

  const handleDeactivate = (s: Socio) => {
    modals.openConfirmModal({
      title: t('socios.confirmDeactivate.title'),
      children: <Text size="sm">{t('socios.confirmDeactivate.message')}</Text>,
      labels: {
        confirm: t('socios.confirmDeactivate.confirm'),
        cancel: t('socios.confirmDeactivate.cancel'),
      },
      confirmProps: { color: 'red' },
      onConfirm: () => deactivateM.mutate(s.id),
    });
  };

  const handleSubmit = async (values: SocioInput) => {
    if (editing) {
      return updateM.mutateAsync({ id: editing.id, data: values });
    }
    return createM.mutateAsync(values);
  };

  const rows = socios.data ?? [];

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('socios.title')}</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={handleNew}>
          {t('socios.new')}
        </Button>
      </Group>

      <TextInput
        placeholder={t('socios.search')}
        leftSection={<IconSearch size={16} />}
        value={query}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setPage(1);
        }}
        size="md"
      />

      <Card radius="md" padding={0}>
        {socios.isLoading ? (
          <Center p="xl">
            <Loader />
          </Center>
        ) : rows.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">{query ? t('socios.emptyFiltered') : t('socios.empty')}</Text>
          </Center>
        ) : (
          <>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('socios.col.apellido')}</Table.Th>
                  <Table.Th>{t('socios.col.nombre')}</Table.Th>
                  <Table.Th>{t('socios.col.dni')}</Table.Th>
                  <Table.Th>{t('socios.col.telefono')}</Table.Th>
                  <Table.Th>{t('socios.col.email')}</Table.Th>
                  <Table.Th w={120}>{t('socios.col.acciones')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.slice((page - 1) * pageSize, page * pageSize).map((s) => (
                  <Table.Tr
                    key={s.id}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('button, a, [role="button"]')) return;
                      navigate(`/socios/${s.id}`);
                    }}
                  >
                    <Table.Td>
                      <Text c="rojoZonaFitt.5" fw={600}>
                        {s.apellido}
                      </Text>
                    </Table.Td>
                    <Table.Td>{s.nombre}</Table.Td>
                    <Table.Td>
                      <Text c="dimmed">{s.dni}</Text>
                    </Table.Td>
                    <Table.Td>{s.telefono ?? '—'}</Table.Td>
                    <Table.Td>
                      <Text c="dimmed" size="sm">
                        {s.email ?? '—'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        <Tooltip label={t('socios.action.edit')}>
                          <ActionIcon variant="subtle" color="gray" onClick={() => handleEdit(s)}>
                            <IconEdit size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label={t('socios.action.renovar')}>
                          <ActionIcon
                            variant="subtle"
                            color="green"
                            onClick={() => setRenovando(s)}
                          >
                            <IconRefresh size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label={t('socios.action.deactivate')}>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            onClick={() => handleDeactivate(s)}
                          >
                            <IconUserOff size={16} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <TablePagination
              total={rows.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>

      <Modal
        opened={formOpen}
        onClose={closeForm}
        title={editing ? t('socios.form.title.edit') : t('socios.form.title.create')}
        size="lg"
      >
        <SocioForm initial={editing ?? undefined} onSubmit={handleSubmit} onCancel={closeForm} />
      </Modal>

      <RenovarMembresiaModal
        socio={renovando}
        opened={!!renovando}
        onClose={() => setRenovando(null)}
      />
    </Stack>
  );
}
