import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Center,
  Divider,
  Grid,
  Group,
  Loader,
  Modal,
  RingProgress,
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconAlertTriangle,
  IconCheck,
  IconDoor,
  IconRefresh,
  IconSearch,
  IconUser,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { IngresoConSocio, IngresoMetodo, Socio } from '@shared/types/models';
import { RenovarMembresiaModal } from '../components/RenovarMembresiaModal';
import { TablePagination } from '../components/TablePagination';
import { formatFecha, formatHora } from '../utils/format';

function isDniLike(query: string): boolean {
  return /^\d{7,9}$/.test(query.trim());
}

function EntradaModal({
  socio,
  metodo,
  onClose,
  onSuccess,
  onRenovar,
}: {
  socio: Socio | null;
  metodo: IngresoMetodo;
  onClose: () => void;
  onSuccess: () => void;
  onRenovar: (s: Socio) => void;
}) {
  const { t } = useTranslation();

  const statusQ = useQuery({
    queryKey: ['ingresos', 'checkStatus', socio?.id],
    queryFn: async () => {
      const res = await window.api.ingresos.checkStatus({ socioId: socio!.id });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: socio !== null,
  });

  const registrarM = useMutation({
    mutationFn: async ({ forzar }: { forzar?: boolean }) => {
      if (!socio) throw new Error('no-socio');
      const res = await window.api.ingresos.registrar({
        socioId: socio.id,
        metodo,
        ...(forzar ? { forzar: true } : {}),
      });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: (ingreso) => {
      notifications.show({
        color: 'green',
        title: t('entrada.success.title'),
        message: t('entrada.success.message', {
          socio: socio ? `${socio.apellido}, ${socio.nombre}` : '',
          hora: formatHora(ingreso.fechaHora),
        }),
        icon: <IconCheck size={18} />,
      });
      onSuccess();
    },
    onError: (err) => {
      notifications.show({
        color: 'red',
        title: t('entrada.error.generic'),
        message: err instanceof Error ? err.message : '',
      });
    },
  });

  const status = statusQ.data;
  const estado = status?.estado;

  const accentColor =
    estado === 'vigente'
      ? 'green'
      : estado === 'vencida'
        ? 'red'
        : estado === 'sin-membresia'
          ? 'yellow'
          : 'gray';

  const diasRestantes =
    status?.membresia && estado === 'vigente'
      ? Math.max(
          0,
          Math.round(
            (new Date(status.membresia.fechaVencimiento).getTime() - Date.now()) / 86_400_000,
          ),
        )
      : 0;

  const duracionPlan = status?.plan?.duracionDias ?? 30;
  const porcentajeRestante =
    estado === 'vigente' ? Math.round((diasRestantes / duracionPlan) * 100) : 0;

  return (
    <Modal
      opened={socio !== null}
      onClose={onClose}
      withCloseButton={false}
      size="sm"
      centered
      padding={0}
      radius="lg"
    >
      {statusQ.isLoading ? (
        <Center p="xl" py={60}>
          <Loader />
        </Center>
      ) : statusQ.isError ? (
        <Stack gap="md" p="lg">
          <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} />}>
            {statusQ.error instanceof Error ? statusQ.error.message : t('entrada.error.generic')}
          </Alert>
          <Button variant="default" onClick={onClose} fullWidth>
            {t('entrada.modal.cerrar')}
          </Button>
        </Stack>
      ) : status && socio ? (
        <>
          <Box
            py="xl"
            px="lg"
            style={{
              background: `linear-gradient(135deg, var(--mantine-color-${accentColor}-9) 0%, var(--mantine-color-dark-7) 60%)`,
              borderRadius: 'var(--mantine-radius-lg) var(--mantine-radius-lg) 0 0',
            }}
          >
            <Stack align="center" gap="sm">
              <ThemeIcon size={64} radius="xl" variant="white" color={accentColor}>
                <IconUser size={32} />
              </ThemeIcon>
              <div style={{ textAlign: 'center' }}>
                <Text fw={700} size="xl" c="white">
                  {socio.apellido}, {socio.nombre}
                </Text>
                <Text size="sm" c="white" opacity={0.7}>
                  DNI {socio.dni}
                </Text>
              </div>
              <Badge
                color={accentColor}
                variant="filled"
                size="lg"
                radius="sm"
                tt="uppercase"
                fw={700}
              >
                {estado === 'vigente'
                  ? t('entrada.card.vigente')
                  : estado === 'vencida'
                    ? t('entrada.card.vencidaHace', { dias: status.diasVencida })
                    : estado === 'sin-membresia'
                      ? t('entrada.card.sinMembresia')
                      : t('entrada.card.socioInactivo')}
              </Badge>
            </Stack>
          </Box>

          <Stack gap="md" p="lg">
            {status.membresia && status.plan ? (
              <Group justify="center" gap="xl">
                {estado === 'vigente' ? (
                  <RingProgress
                    size={80}
                    thickness={6}
                    roundCaps
                    sections={[{ value: porcentajeRestante, color: accentColor }]}
                    label={
                      <Text ta="center" fw={700} size="sm">
                        {diasRestantes}d
                      </Text>
                    }
                  />
                ) : null}
                <Stack gap={4}>
                  <Text size="sm" fw={600}>
                    {status.plan.nombre}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t('entrada.modal.vence', {
                      fecha: formatFecha(status.membresia.fechaVencimiento),
                    })}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t('entrada.modal.inicio', {
                      fecha: formatFecha(status.membresia.fechaInicio),
                    })}
                  </Text>
                </Stack>
              </Group>
            ) : null}

            {estado === 'socio-inactivo' ? (
              <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} />}>
                {t('entrada.error.inactivo')}
              </Alert>
            ) : null}

            {estado === 'sin-membresia' ? (
              <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={18} />}>
                {t('entrada.error.sinMembresia')}
              </Alert>
            ) : null}

            <Divider />

            {estado === 'vigente' ? (
              <Button
                size="lg"
                fullWidth
                leftSection={<IconDoor size={22} />}
                onClick={() => registrarM.mutate({})}
                loading={registrarM.isPending}
                color="green"
                radius="md"
              >
                {t('entrada.btn.registrar')}
              </Button>
            ) : null}

            {estado === 'vencida' ? (
              <Stack gap="sm">
                <Button
                  size="lg"
                  fullWidth
                  leftSection={<IconRefresh size={20} />}
                  onClick={() => {
                    onClose();
                    onRenovar(socio);
                  }}
                  radius="md"
                >
                  {t('entrada.btn.renovar')}
                </Button>
                <Button
                  size="md"
                  fullWidth
                  color="red"
                  variant="light"
                  leftSection={<IconAlertTriangle size={18} />}
                  onClick={() => registrarM.mutate({ forzar: true })}
                  loading={registrarM.isPending}
                  radius="md"
                >
                  {t('entrada.btn.forzar')}
                </Button>
              </Stack>
            ) : null}

            {estado === 'sin-membresia' ? (
              <Button
                size="lg"
                fullWidth
                leftSection={<IconRefresh size={20} />}
                onClick={() => {
                  onClose();
                  onRenovar(socio);
                }}
                radius="md"
              >
                {t('entrada.btn.renovar')}
              </Button>
            ) : null}

            {estado === 'socio-inactivo' ? null : (
              <Button variant="subtle" color="dimmed" onClick={onClose} fullWidth size="sm">
                {t('entrada.modal.cerrar')}
              </Button>
            )}

            {estado === 'socio-inactivo' ? (
              <Button variant="default" onClick={onClose} fullWidth>
                {t('entrada.modal.cerrar')}
              </Button>
            ) : null}
          </Stack>
        </>
      ) : null}
    </Modal>
  );
}

export function EntradaPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [socioModal, setSocioModal] = useState<Socio | null>(null);
  const [renovando, setRenovando] = useState<Socio | null>(null);
  const [hoyPage, setHoyPage] = useState(1);
  const hoyPageSize = 10;
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const sociosQ = useQuery({
    queryKey: ['socios', 'search', query],
    queryFn: async () => {
      const res = await window.api.socios.list({ query });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: query.trim().length >= 2,
  });

  const sociosEncontrados = useMemo(() => sociosQ.data ?? [], [sociosQ.data]);

  useEffect(() => {
    if (isDniLike(query) && sociosEncontrados.length === 1) {
      setSocioModal(sociosEncontrados[0]!);
    }
  }, [query, sociosEncontrados]);

  const hoyQ = useQuery({
    queryKey: ['ingresos', 'hoy'],
    queryFn: async () => {
      const res = await window.api.ingresos.listHoy();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const metodoFor = (q: string): IngresoMetodo => (isDniLike(q) ? 'dni' : 'manual');

  const handleEntradaSuccess = () => {
    void qc.invalidateQueries({ queryKey: ['ingresos', 'hoy'] });
    setSocioModal(null);
    setQuery('');
    searchRef.current?.focus();
  };

  const resultsList = useMemo(() => {
    if (query.trim().length < 2) return null;
    if (sociosQ.isLoading) {
      return (
        <Center p="md">
          <Loader size="sm" />
        </Center>
      );
    }
    if (sociosEncontrados.length === 0) {
      return (
        <Text c="dimmed" size="sm">
          {t('entrada.search.empty')}
        </Text>
      );
    }
    return (
      <Card radius="md" padding="xs">
        <Stack gap={2}>
          {sociosEncontrados.slice(0, 8).map((s) => (
            <Group
              key={s.id}
              justify="space-between"
              p="sm"
              style={{
                cursor: 'pointer',
                borderRadius: 'var(--mantine-radius-sm)',
                transition: 'background-color 120ms ease',
              }}
              onClick={() => setSocioModal(s)}
              className="entrada-result-row"
            >
              <Text fw={500}>
                {s.apellido}, {s.nombre}
              </Text>
              <Text c="dimmed" size="sm">
                {s.dni}
              </Text>
            </Group>
          ))}
        </Stack>
      </Card>
    );
  }, [query, sociosQ.isLoading, sociosEncontrados, t]);

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('entrada.title')}</Title>
        <Text c="dimmed" size="sm">
          {t('entrada.subtitle')}
        </Text>
      </div>

      <Grid gutter="md">
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Stack gap="md">
            <TextInput
              ref={searchRef}
              size="xl"
              placeholder={t('entrada.search.placeholder')}
              leftSection={<IconSearch size={22} />}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              styles={{
                input: {
                  fontSize: 'var(--mantine-font-size-lg)',
                  letterSpacing: '0.02em',
                },
              }}
            />

            {resultsList ? (
              resultsList
            ) : query.trim().length < 2 ? (
              <Card radius="md" padding="xl">
                <Center>
                  <Stack align="center" gap="xs">
                    <ThemeIcon size={60} radius="xl" variant="light" color="gray">
                      <IconSearch size={28} />
                    </ThemeIcon>
                    <Text c="dimmed" size="sm" ta="center">
                      {t('entrada.search.hint')}
                    </Text>
                  </Stack>
                </Center>
              </Card>
            ) : null}
          </Stack>
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 7 }}>
          <Card radius="md" padding="md" h="100%">
            <Title order={4} mb="sm">
              {t('entrada.hoy.title')}
            </Title>
            {hoyQ.isLoading ? (
              <Center p="md">
                <Loader size="sm" />
              </Center>
            ) : (hoyQ.data ?? []).length === 0 ? (
              <Center p="xl">
                <Text c="dimmed" size="sm">
                  {t('entrada.hoy.empty')}
                </Text>
              </Center>
            ) : (
              <>
                <Table>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th w={80}>{t('entrada.hoy.col.hora')}</Table.Th>
                      <Table.Th>{t('entrada.hoy.col.socio')}</Table.Th>
                      <Table.Th>{t('entrada.hoy.col.dni')}</Table.Th>
                      <Table.Th w={100}>{t('entrada.hoy.col.metodo')}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {(hoyQ.data ?? [])
                      .slice((hoyPage - 1) * hoyPageSize, hoyPage * hoyPageSize)
                      .map((r: IngresoConSocio) => (
                        <Table.Tr key={r.id}>
                          <Table.Td>
                            <Text fw={600}>{formatHora(r.fechaHora)}</Text>
                          </Table.Td>
                          <Table.Td>
                            <Text
                              component={Link}
                              to={`/socios/${r.socioId}`}
                              c="rojoZonaFitt.5"
                              fw={600}
                            >
                              {r.socioApellido}, {r.socioNombre}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text c="dimmed">{r.socioDni}</Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="light" size="sm">
                              {t(`entrada.metodo.${r.metodo}`)}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                  </Table.Tbody>
                </Table>
                <TablePagination
                  total={(hoyQ.data ?? []).length}
                  page={hoyPage}
                  pageSize={hoyPageSize}
                  onPageChange={setHoyPage}
                />
              </>
            )}
          </Card>
        </Grid.Col>
      </Grid>

      <EntradaModal
        socio={socioModal}
        metodo={metodoFor(query)}
        onClose={() => setSocioModal(null)}
        onSuccess={handleEntradaSuccess}
        onRenovar={(s) => {
          setSocioModal(null);
          setRenovando(s);
        }}
      />

      <RenovarMembresiaModal
        socio={renovando}
        opened={!!renovando}
        onClose={() => {
          setRenovando(null);
          void qc.invalidateQueries({ queryKey: ['ingresos', 'hoy'] });
        }}
      />
    </Stack>
  );
}
