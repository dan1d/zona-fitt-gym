import {
  Alert,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Grid,
  Group,
  Loader,
  Modal,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import type { SocioInput } from '@shared/schemas/socio';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCalendar,
  IconCash,
  IconDoor,
  IconHistory,
  IconPencil,
  IconRefresh,
  IconUser,
} from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import type { EstadoIngreso, Socio } from '@shared/types/models';
import { RenovarMembresiaModal } from '../components/RenovarMembresiaModal';
import { SocioForm } from '../components/SocioForm';
import { StatCard } from '../components/StatCard';
import { formatARS, formatFecha, formatFechaHora } from '../utils/format';

function estadoBadge(
  estado: EstadoIngreso,
  diasVencida: number,
  t: (k: string, v?: Record<string, unknown>) => string,
) {
  switch (estado) {
    case 'vigente':
      return (
        <Badge size="lg" color="green" variant="light">
          {t('socioDetalle.estado.vigente')}
        </Badge>
      );
    case 'vencida':
      return (
        <Badge size="lg" color="red" variant="light">
          {t('socioDetalle.estado.vencidaHace', { dias: diasVencida })}
        </Badge>
      );
    case 'sin-membresia':
      return (
        <Badge size="lg" color="gray" variant="light">
          {t('socioDetalle.estado.sinMembresia')}
        </Badge>
      );
    case 'socio-inactivo':
      return (
        <Badge size="lg" color="dark" variant="light">
          {t('socioDetalle.estado.inactivo')}
        </Badge>
      );
  }
}

export function SocioDetallePage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { id } = useParams<{ id: string }>();
  const socioId = Number(id);
  const [editing, setEditing] = useState<Socio | null>(null);
  const [renovando, setRenovando] = useState<Socio | null>(null);

  const detailQ = useQuery({
    queryKey: ['socios', 'detail', socioId],
    queryFn: async () => {
      const res = await window.api.socios.detail({ id: socioId });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: Number.isFinite(socioId),
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['socios', 'detail', socioId] });
    void qc.invalidateQueries({ queryKey: ['socios'] });
    void qc.invalidateQueries({ queryKey: ['vencimientos'] });
    void qc.invalidateQueries({ queryKey: ['metricas'] });
  };

  const updateM = useMutation({
    mutationFn: (values: SocioInput) => window.api.socios.update({ id: socioId, data: values }),
    onSuccess: (res) => {
      if (!res.ok) return;
      notifications.show({ color: 'green', title: t('socios.form.successUpdate'), message: '' });
      setEditing(null);
      refreshAll();
    },
  });

  const handleEditSubmit = async (values: SocioInput) => updateM.mutateAsync(values);

  if (detailQ.isLoading) {
    return (
      <Center p="xl">
        <Loader />
      </Center>
    );
  }

  if (detailQ.isError || !detailQ.data) {
    return (
      <Stack gap="md">
        <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} />}>
          {detailQ.isError
            ? `Error: ${detailQ.error?.message ?? t('entrada.error.generic')}`
            : t('socioDetalle.noEncontrado')}
        </Alert>
        <Group gap="sm">
          <Button
            component={Link}
            to="/socios"
            leftSection={<IconArrowLeft size={16} />}
            variant="default"
          >
            {t('socioDetalle.volver')}
          </Button>
          {detailQ.isError ? (
            <Button
              leftSection={<IconRefresh size={16} />}
              variant="light"
              onClick={() => void detailQ.refetch()}
            >
              {t('deudores.btn.renovar')}
            </Button>
          ) : null}
        </Group>
      </Stack>
    );
  }

  const d = detailQ.data;
  const { socio } = d;

  return (
    <Stack gap="md">
      <Breadcrumbs>
        <Text component={Link} to="/socios" c="rojoZonaFitt.5">
          {t('nav.socios')}
        </Text>
        <Text c="dimmed">
          {socio.apellido}, {socio.nombre}
        </Text>
      </Breadcrumbs>

      <Card radius="md" padding="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap">
          <Group gap="md" align="flex-start">
            <ThemeIcon size={50} radius="xl" variant="light" color="rojoZonaFitt">
              <IconUser size={26} />
            </ThemeIcon>
            <div>
              <Title order={2}>
                {socio.apellido}, {socio.nombre}
              </Title>
              <Text c="dimmed">
                {t('socioDetalle.header.dni', { dni: socio.dni })}
                {socio.telefono ? ` · ${socio.telefono}` : ''}
                {socio.email ? ` · ${socio.email}` : ''}
              </Text>
              <Group gap="xs" mt="xs">
                {estadoBadge(d.estado, d.diasVencida, t)}
                <Text size="sm" c="dimmed">
                  {t('socioDetalle.header.desde', { fecha: formatFecha(d.socioDesde) })}
                </Text>
              </Group>
            </div>
          </Group>

          <Group gap="sm">
            <Button
              leftSection={<IconRefresh size={16} />}
              onClick={() => setRenovando(socio)}
              disabled={!socio.activo}
            >
              {d.membresiaActual ? t('socioDetalle.btn.renovar') : t('socioDetalle.btn.alta')}
            </Button>
            <Button
              variant="default"
              leftSection={<IconPencil size={16} />}
              onClick={() => setEditing(socio)}
            >
              {t('socioDetalle.btn.editar')}
            </Button>
          </Group>
        </Group>
      </Card>

      <Grid gutter="md">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatCard
            label={t('socioDetalle.kpi.totalPagado')}
            value={formatARS(d.totalPagado)}
            icon={IconCash}
            color="green"
            hint={t('socioDetalle.kpi.totalPagadoHint', { n: d.cantidadMembresias })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatCard
            label={t('socioDetalle.kpi.ingresos30d')}
            value={d.ingresosUltimos30Dias}
            icon={IconDoor}
            color="blue"
            hint={t('socioDetalle.kpi.ultimoIngreso', {
              fecha: formatFechaHora(d.ultimoIngreso),
            })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatCard
            label={t('socioDetalle.kpi.planActual')}
            value={d.planActual?.nombre ?? '—'}
            icon={IconCalendar}
            color="rojoZonaFitt"
            hint={
              d.membresiaActual
                ? t('socioDetalle.kpi.vence', {
                    fecha: formatFecha(d.membresiaActual.fechaVencimiento),
                  })
                : t('socioDetalle.kpi.sinPlan')
            }
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatCard
            label={t('socioDetalle.kpi.cantidadMembresias')}
            value={d.cantidadMembresias}
            icon={IconHistory}
            color="gray"
            hint={t('socioDetalle.kpi.cantidadMembresiasHint')}
          />
        </Grid.Col>
      </Grid>

      {socio.observaciones ? (
        <Alert variant="light" color="blue" title={t('socioDetalle.observaciones')}>
          {socio.observaciones}
        </Alert>
      ) : null}

      <Grid gutter="md">
        <Grid.Col span={{ base: 12, md: 7 }}>
          <Card radius="md" padding="md">
            <Title order={5} mb="sm">
              {t('socioDetalle.pagos.title')}
            </Title>
            {d.historialPagos.length === 0 ? (
              <Text c="dimmed" size="sm">
                {t('socioDetalle.pagos.empty')}
              </Text>
            ) : (
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('socioDetalle.pagos.col.fecha')}</Table.Th>
                    <Table.Th>{t('socioDetalle.pagos.col.plan')}</Table.Th>
                    <Table.Th>{t('socioDetalle.pagos.col.vencimiento')}</Table.Th>
                    <Table.Th>{t('socioDetalle.pagos.col.metodo')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>
                      {t('socioDetalle.pagos.col.monto')}
                    </Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {d.historialPagos.map((p) => (
                    <Table.Tr key={p.id}>
                      <Table.Td>{formatFecha(p.fechaInicio)}</Table.Td>
                      <Table.Td>{p.planNombre ?? '—'}</Table.Td>
                      <Table.Td>{formatFecha(p.fechaVencimiento)}</Table.Td>
                      <Table.Td>{t(`socioDetalle.pagos.metodo.${p.metodoPago}`)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          {formatARS(p.precioPagado)}
                          {p.planPrecioActual != null && p.planPrecioActual !== p.precioPagado ? (
                            <Tooltip
                              label={t('socioDetalle.pagos.precioActual', {
                                precio: formatARS(p.planPrecioActual),
                              })}
                            >
                              <Badge
                                size="xs"
                                variant="light"
                                color={p.planPrecioActual > p.precioPagado ? 'yellow' : 'green'}
                              >
                                {p.planPrecioActual > p.precioPagado ? '↑' : '↓'}
                              </Badge>
                            </Tooltip>
                          ) : null}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Card radius="md" padding="md">
            <Title order={5} mb="sm">
              {t('socioDetalle.ingresos.title')}
            </Title>
            {d.historialIngresos.length === 0 ? (
              <Text c="dimmed" size="sm">
                {t('socioDetalle.ingresos.empty')}
              </Text>
            ) : (
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('socioDetalle.ingresos.col.fecha')}</Table.Th>
                    <Table.Th>{t('socioDetalle.ingresos.col.metodo')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {d.historialIngresos.slice(0, 20).map((i) => (
                    <Table.Tr key={i.id}>
                      <Table.Td>{formatFechaHora(i.fechaHora)}</Table.Td>
                      <Table.Td>{t(`entrada.metodo.${i.metodo}`)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
            {d.historialIngresos.length > 20 ? (
              <Text c="dimmed" size="xs" mt="xs">
                {t('socioDetalle.ingresos.mas', { n: d.historialIngresos.length - 20 })}
              </Text>
            ) : null}
          </Card>
        </Grid.Col>
      </Grid>

      <Modal
        opened={!!editing}
        onClose={() => setEditing(null)}
        title={t('socios.form.title.edit')}
        size="lg"
      >
        {editing ? (
          <SocioForm
            initial={editing}
            onSubmit={handleEditSubmit}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Modal>

      <RenovarMembresiaModal
        socio={renovando}
        opened={!!renovando}
        onClose={() => {
          setRenovando(null);
          refreshAll();
        }}
      />
    </Stack>
  );
}
