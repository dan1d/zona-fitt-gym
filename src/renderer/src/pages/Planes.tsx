import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconCheck,
  IconEdit,
  IconPlus,
  IconToggleLeft,
  IconToggleRight,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Plan } from '@shared/types/models';
import type { PlanInputDto } from '@shared/types/ipc';
import { formatARS } from '../utils/format';

function PlanForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: Plan;
  onSubmit: (values: PlanInputDto) => Promise<unknown>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [nombre, setNombre] = useState(initial?.nombre ?? '');
  const [duracionDias, setDuracionDias] = useState<number>(initial?.duracionDias ?? 30);
  const [precio, setPrecio] = useState<number>(initial?.precio ?? 0);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || duracionDias <= 0 || precio < 0) return;
    setLoading(true);
    try {
      await onSubmit({ nombre: nombre.trim(), duracionDias, precio });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <TextInput
          label={t('planes.form.nombre')}
          value={nombre}
          onChange={(e) => setNombre(e.currentTarget.value)}
          required
        />
        <NumberInput
          label={t('planes.form.duracion')}
          value={duracionDias}
          onChange={(v) => setDuracionDias(Number(v) || 30)}
          min={1}
          max={730}
          suffix={` ${t('planes.form.dias')}`}
          required
        />
        <NumberInput
          label={t('planes.form.precio')}
          value={precio}
          onChange={(v) => setPrecio(Number(v) || 0)}
          min={0}
          prefix="$"
          decimalScale={0}
          thousandSeparator="."
          required
        />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onCancel}>
            {t('planes.form.cancel')}
          </Button>
          <Button type="submit" loading={loading}>
            {t('planes.form.submit')}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

export function PlanesPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Plan | null>(null);
  const [formOpen, { open: openForm, close: closeForm }] = useDisclosure(false);

  const planesQ = useQuery({
    queryKey: ['planes'],
    queryFn: async () => {
      const res = await window.api.planes.list({ includeInactive: true });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const createM = useMutation({
    mutationFn: (values: PlanInputDto) => window.api.planes.create(values),
    onSuccess: (res) => {
      if (!res.ok) return;
      notifications.show({
        color: 'green',
        title: t('planes.notify.created'),
        message: '',
        icon: <IconCheck size={18} />,
      });
      void qc.invalidateQueries({ queryKey: ['planes'] });
      closeForm();
    },
  });

  const updateM = useMutation({
    mutationFn: ({ id, data }: { id: number; data: PlanInputDto }) =>
      window.api.planes.update({ id, data }),
    onSuccess: (res) => {
      if (!res.ok) return;
      notifications.show({
        color: 'green',
        title: t('planes.notify.updated'),
        message: '',
        icon: <IconCheck size={18} />,
      });
      void qc.invalidateQueries({ queryKey: ['planes'] });
      closeForm();
    },
  });

  const toggleM = useMutation({
    mutationFn: (id: number) => window.api.planes.toggleActive({ id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['planes'] });
    },
  });

  const handleNew = () => {
    setEditing(null);
    openForm();
  };

  const handleEdit = (p: Plan) => {
    setEditing(p);
    openForm();
  };

  const handleSubmit = async (values: PlanInputDto) => {
    if (editing) {
      return updateM.mutateAsync({ id: editing.id, data: values });
    }
    return createM.mutateAsync(values);
  };

  const planes = planesQ.data ?? [];

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('planes.title')}</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={handleNew}>
          {t('planes.new')}
        </Button>
      </Group>

      <Card radius="md" padding={0}>
        {planesQ.isLoading ? (
          <Center p="xl">
            <Loader />
          </Center>
        ) : planes.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">{t('planes.empty')}</Text>
          </Center>
        ) : (
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('planes.col.nombre')}</Table.Th>
                <Table.Th>{t('planes.col.duracion')}</Table.Th>
                <Table.Th>{t('planes.col.precio')}</Table.Th>
                <Table.Th>{t('planes.col.estado')}</Table.Th>
                <Table.Th w={100}>{t('planes.col.acciones')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {planes.map((p) => (
                <Table.Tr key={p.id} style={{ opacity: p.activo ? 1 : 0.5 }}>
                  <Table.Td>
                    <Text fw={600}>{p.nombre}</Text>
                  </Table.Td>
                  <Table.Td>
                    {p.duracionDias} {t('planes.dias')}
                  </Table.Td>
                  <Table.Td>
                    <Text fw={600}>{formatARS(p.precio)}</Text>
                  </Table.Td>
                  <Table.Td>
                    {p.activo ? (
                      <Badge color="green" variant="light">
                        {t('planes.estado.activo')}
                      </Badge>
                    ) : (
                      <Badge color="gray" variant="light">
                        {t('planes.estado.inactivo')}
                      </Badge>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      <Tooltip label={t('planes.action.edit')}>
                        <ActionIcon variant="subtle" color="gray" onClick={() => handleEdit(p)}>
                          <IconEdit size={16} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip
                        label={
                          p.activo ? t('planes.action.deactivate') : t('planes.action.activate')
                        }
                      >
                        <ActionIcon
                          variant="subtle"
                          color={p.activo ? 'yellow' : 'green'}
                          onClick={() => toggleM.mutate(p.id)}
                        >
                          {p.activo ? <IconToggleRight size={16} /> : <IconToggleLeft size={16} />}
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>

      <Modal
        opened={formOpen}
        onClose={closeForm}
        title={editing ? t('planes.form.title.edit') : t('planes.form.title.create')}
        size="md"
      >
        <PlanForm
          key={editing?.id ?? 'new'}
          initial={editing ?? undefined}
          onSubmit={handleSubmit}
          onCancel={closeForm}
        />
      </Modal>
    </Stack>
  );
}
