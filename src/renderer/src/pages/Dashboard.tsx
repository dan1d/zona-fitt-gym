import {
  Badge,
  Button,
  Card,
  Center,
  Grid,
  Group,
  Loader,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconCheck,
  IconCurrencyDollar,
  IconDoor,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../hooks/useAuth';
import { formatARS } from '../utils/format';

function formatPct(n: number | null): string {
  if (n == null) return '';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(0)}%`;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Ahora';
  if (mins < 60) return `hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs}h`;
  return `hace ${Math.floor(hrs / 24)}d`;
}

function tipoIcon(tipo: string) {
  switch (tipo) {
    case 'ingreso':
      return <IconDoor size={14} />;
    case 'pago':
      return <IconCurrencyDollar size={14} />;
    case 'alta':
      return <IconUserPlus size={14} />;
    default:
      return null;
  }
}

function tipoColor(tipo: string) {
  switch (tipo) {
    case 'ingreso':
      return 'blue';
    case 'pago':
      return 'green';
    case 'alta':
      return 'rojoZonaFitt';
    default:
      return 'gray';
  }
}

function CurrentClock() {
  const [time, setTime] = useState(
    new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
  );
  useEffect(() => {
    const id = setInterval(() => {
      setTime(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    return () => clearInterval(id);
  }, []);
  return (
    <Text size="2.5rem" fw={700} ta="center" lh={1}>
      {time}
    </Text>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const kpisQ = useQuery({
    queryKey: ['metricas', 'dashboard'],
    queryFn: async () => {
      const res = await window.api.metricas.dashboard();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const k = kpisQ.data;

  if (kpisQ.isLoading || !k) {
    return (
      <Center p="xl">
        <Loader />
      </Center>
    );
  }

  const pctColor = k.revenuePctChange == null ? 'gray' : k.revenuePctChange >= 0 ? 'green' : 'red';

  return (
    <Stack gap="md">
      <Title order={4}>{t('dashboard.section.resumen')}</Title>
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card radius="md" padding="lg">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text size="sm" c="dimmed" mb={4}>
                  {t('dashboard.kpi.sociosActivos')}
                </Text>
                <Text size="2rem" fw={700} lh={1}>
                  {k.sociosActivos.toLocaleString('es-AR')}
                </Text>
              </div>
              <ThemeIcon color="rojoZonaFitt" variant="light" size={40} radius="md">
                <IconUsers size={22} />
              </ThemeIcon>
            </Group>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card radius="md" padding="lg">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text size="sm" c="dimmed" mb={4}>
                  {t('dashboard.kpi.membresiasVigentes')}
                </Text>
                <Text size="2rem" fw={700} lh={1}>
                  {k.membresiasVigentes.toLocaleString('es-AR')}
                </Text>
              </div>
              <ThemeIcon color="green" variant="light" size={40} radius="md">
                <IconCheck size={22} />
              </ThemeIcon>
            </Group>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card radius="md" padding="lg">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text size="sm" c="dimmed" mb={4}>
                  {t('dashboard.kpi.nuevosMes')}
                </Text>
                <Text size="2rem" fw={700} lh={1} c="rojoZonaFitt.5">
                  {k.sociosNuevosMes > 0 ? `+${k.sociosNuevosMes}` : '0'}
                </Text>
              </div>
              {k.revenuePctChange != null ? (
                <Badge color={pctColor} variant="light" size="lg">
                  {formatPct(k.revenuePctChange)}
                </Badge>
              ) : null}
            </Group>
          </Card>
        </Grid.Col>
      </Grid>

      {/* Quick actions */}
      <Group gap="sm">
        <Button
          variant="light"
          color="green"
          leftSection={<IconDoor size={18} />}
          onClick={() => navigate('/entrada')}
        >
          {t('dashboard.action.entrada')}
        </Button>
        <Button
          variant="light"
          color="rojoZonaFitt"
          leftSection={<IconUserPlus size={18} />}
          onClick={() => navigate('/socios')}
        >
          {t('dashboard.action.nuevoSocio')}
        </Button>
        <Button
          variant="light"
          color="yellow"
          leftSection={<IconAlertTriangle size={18} />}
          onClick={() => navigate('/deudores')}
        >
          {t('dashboard.action.deudores')}
          {k.sociosConDeuda > 0 ? (
            <Badge color="red" variant="filled" size="sm" ml={6} circle>
              {k.sociosConDeuda}
            </Badge>
          ) : null}
        </Button>
      </Group>

      {/* Charts row */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Card radius="md" padding="md">
            <Title order={5} mb="sm">
              {t('dashboard.section.tendencia')}
            </Title>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={k.monthlyTrend}>
                <defs>
                  <linearGradient id="redGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E30613" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#E30613" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="mes" stroke="#888" fontSize={11} />
                <YAxis stroke="#888" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #333',
                    borderRadius: 8,
                  }}
                  labelStyle={{ color: '#ccc' }}
                />
                <Area
                  type="monotone"
                  dataKey="ingresos"
                  stroke="#E30613"
                  strokeWidth={2}
                  fill="url(#redGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Card
            radius="md"
            padding="md"
            bg="dark.7"
            h="100%"
            style={{ border: '1px solid var(--mantine-color-dark-5)' }}
          >
            <Group justify="space-between" mb="sm">
              <Title order={5}>{t('dashboard.section.actividadReciente')}</Title>
              <Text component={Link} to="/entrada" size="xs" c="rojoZonaFitt.5">
                {t('dashboard.section.verTodo')}
              </Text>
            </Group>
            <Stack gap="xs">
              {k.recentActivity.length === 0 ? (
                <Text size="sm" c="dimmed">
                  {t('dashboard.section.sinActividad')}
                </Text>
              ) : (
                k.recentActivity.slice(0, 5).map((a, i) => (
                  <Group key={i} gap="xs" wrap="nowrap" align="flex-start">
                    <ThemeIcon
                      color={tipoColor(a.tipo)}
                      variant="light"
                      size="sm"
                      radius="xl"
                      mt={2}
                    >
                      {tipoIcon(a.tipo)}
                    </ThemeIcon>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text size="sm" fw={500} truncate>
                        {a.socio}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {a.detalle}
                      </Text>
                    </div>
                    <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                      {timeAgo(a.fecha)}
                    </Text>
                  </Group>
                ))
              )}
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>

      {/* Bottom row */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card radius="md" padding="md">
            <Title order={5} mb={4}>
              {t('dashboard.section.metricas')}
            </Title>
            <Text size="xs" c="dimmed" mb="sm">
              {t('reportes.chart.revenue')}
            </Text>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={k.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="mes" stroke="#888" fontSize={10} />
                <YAxis
                  stroke="#888"
                  fontSize={10}
                  tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(v) => formatARS(Number(v))}
                  contentStyle={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #333',
                    borderRadius: 8,
                  }}
                  labelStyle={{ color: '#ccc' }}
                />
                <Bar dataKey="revenue" fill="#E30613" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card
            radius="md"
            padding="md"
            bg="dark.7"
            h="100%"
            style={{ border: '1px solid var(--mantine-color-dark-5)' }}
          >
            <Group justify="space-between" mb="sm">
              <Title order={5}>{t('dashboard.section.checkIns')}</Title>
              <Text component={Link} to="/entrada" size="xs" c="rojoZonaFitt.5">
                {t('dashboard.section.verTodo')}
              </Text>
            </Group>
            <Stack gap="xs">
              {k.recentCheckIns.length === 0 ? (
                <Text size="sm" c="dimmed">
                  {t('dashboard.section.sinCheckIns')}
                </Text>
              ) : (
                k.recentCheckIns.map((ci, i) => (
                  <Group key={i} justify="space-between" wrap="nowrap">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Text size="sm" fw={500} truncate>
                        {ci.socio}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {ci.dni}
                      </Text>
                    </div>
                    <Group gap="xs" wrap="nowrap">
                      <Text size="sm" c="dimmed">
                        {ci.hora}
                      </Text>
                      <ThemeIcon color="green" variant="light" size="xs" radius="xl">
                        <IconCheck size={10} />
                      </ThemeIcon>
                    </Group>
                  </Group>
                ))
              )}
            </Stack>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Card
            radius="md"
            padding="md"
            bg="dark.7"
            h="100%"
            style={{ border: '1px solid var(--mantine-color-dark-5)' }}
          >
            <Title order={5} mb="md">
              {t('dashboard.section.sistema')}
            </Title>
            <Stack align="center" gap="xs">
              <CurrentClock />
              <Text size="sm" fw={500}>
                {user?.username?.toUpperCase() ?? 'ADMIN'}
              </Text>
              <Badge color="green" variant="dot" size="lg">
                {t('dashboard.section.sesionActiva')}
              </Badge>
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
