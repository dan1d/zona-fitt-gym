import {
  Alert,
  Badge,
  Card,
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
import {
  IconAlertCircle,
  IconCash,
  IconDoor,
  IconTrendingDown,
  IconTrendingUp,
  IconUserCheck,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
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
import { formatARS, formatFecha } from '../utils/format';

type Preset = 'mesActual' | 'mesPasado' | '30d' | '90d' | 'anio';

function rangoForPreset(preset: Preset): { desde: string; hasta: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.toISOString().slice(0, 10);

  switch (preset) {
    case 'mesActual': {
      const desde = `${y}-${String(m + 1).padStart(2, '0')}-01`;
      return { desde, hasta: today };
    }
    case 'mesPasado': {
      const prev = new Date(y, m - 1, 1);
      const last = new Date(y, m, 0);
      return {
        desde: prev.toISOString().slice(0, 10),
        hasta: last.toISOString().slice(0, 10),
      };
    }
    case '30d': {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      return { desde: d.toISOString().slice(0, 10), hasta: today };
    }
    case '90d': {
      const d = new Date(now);
      d.setDate(d.getDate() - 90);
      return { desde: d.toISOString().slice(0, 10), hasta: today };
    }
    case 'anio': {
      return { desde: `${y}-01-01`, hasta: today };
    }
  }
}

function formatDelta(v: number | null): string {
  if (v == null) return '—';
  const sign = v >= 0 ? '+' : '';
  return `${sign}${v.toFixed(1)}%`;
}

function deltaColor(v: number | null, inverted = false): 'green' | 'red' | 'gray' {
  if (v == null) return 'gray';
  const positive = inverted ? v < 0 : v > 0;
  return positive ? 'green' : v === 0 ? 'gray' : 'red';
}

function shortDate(fecha: string): string {
  return fecha.slice(5);
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: 8,
};

export function ReportesPage() {
  const { t } = useTranslation();
  const [preset, setPreset] = useState<Preset>('mesActual');

  const rango = useMemo(() => rangoForPreset(preset), [preset]);

  const reporteQ = useQuery({
    queryKey: ['reportes', rango.desde, rango.hasta],
    queryFn: async () => {
      const res = await window.api.reportes.periodo({ desde: rango.desde, hasta: rango.hasta });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const data = reporteQ.data;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('reportes.title')}</Title>
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            {t('reportes.periodo')}
          </Text>
          <SegmentedControl
            value={preset}
            onChange={(v) => setPreset(v as Preset)}
            data={[
              { value: 'mesActual', label: t('reportes.preset.mesActual') },
              { value: 'mesPasado', label: t('reportes.preset.mesPasado') },
              { value: '30d', label: t('reportes.preset.30d') },
              { value: '90d', label: t('reportes.preset.90d') },
              { value: 'anio', label: t('reportes.preset.anio') },
            ]}
          />
        </Group>
      </Group>

      <Text size="sm" c="dimmed">
        {t('reportes.rangoLabel', {
          desde: formatFecha(rango.desde),
          hasta: formatFecha(rango.hasta),
        })}
      </Text>

      {reporteQ.isLoading ? (
        <Center p="xl">
          <Loader />
        </Center>
      ) : reporteQ.error ? (
        <Alert icon={<IconAlertCircle size={16} />} title="Error" color="red">
          {reporteQ.error.message}
        </Alert>
      ) : data ? (
        <>
          <Grid gutter="md">
            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <Card radius="md" padding="lg">
                <Group justify="space-between" align="flex-start">
                  <div>
                    <Text size="sm" c="dimmed" mb={4}>
                      {t('reportes.kpi.altas')}
                    </Text>
                    <Text size="2rem" fw={700} lh={1}>
                      {data.altas}
                    </Text>
                  </div>
                  <ThemeIcon color="green" variant="light" size={40} radius="md">
                    <IconUserPlus size={22} />
                  </ThemeIcon>
                </Group>
                <Group gap={4} mt="xs">
                  <Badge size="xs" color={deltaColor(data.delta.altas)}>
                    {formatDelta(data.delta.altas)}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {t('reportes.vsAnterior')}
                  </Text>
                </Group>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <Card radius="md" padding="lg">
                <Group justify="space-between" align="flex-start">
                  <div>
                    <Text size="sm" c="dimmed" mb={4}>
                      {t('reportes.kpi.bajas')}
                    </Text>
                    <Text size="2rem" fw={700} lh={1}>
                      {data.bajas}
                    </Text>
                  </div>
                  <ThemeIcon color="red" variant="light" size={40} radius="md">
                    <IconUserMinus size={22} />
                  </ThemeIcon>
                </Group>
                <Group gap={4} mt="xs">
                  <Badge size="xs" color={deltaColor(data.delta.bajas, true)}>
                    {formatDelta(data.delta.bajas)}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {t('reportes.vsAnterior')}
                  </Text>
                </Group>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <Card radius="md" padding="lg">
                <Group justify="space-between" align="flex-start">
                  <div>
                    <Text size="sm" c="dimmed" mb={4}>
                      {t('reportes.kpi.retenidos')}
                    </Text>
                    <Text size="2rem" fw={700} lh={1}>
                      {data.retenidos}
                    </Text>
                  </div>
                  <ThemeIcon color="blue" variant="light" size={40} radius="md">
                    <IconUserCheck size={22} />
                  </ThemeIcon>
                </Group>
                <Text size="xs" c="dimmed" mt="xs">
                  {t('reportes.kpi.retenidosHint')}
                </Text>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <Card radius="md" padding="lg">
                <Group justify="space-between" align="flex-start">
                  <div>
                    <Text size="sm" c="dimmed" mb={4}>
                      {t('reportes.kpi.ingresos')}
                    </Text>
                    <Text size="2rem" fw={700} lh={1}>
                      {data.ingresosTotal}
                    </Text>
                  </div>
                  <ThemeIcon color="rojoZonaFitt" variant="light" size={40} radius="md">
                    <IconDoor size={22} />
                  </ThemeIcon>
                </Group>
                <Group gap={4} mt="xs">
                  <Badge size="xs" color={deltaColor(data.delta.ingresosTotal)}>
                    {formatDelta(data.delta.ingresosTotal)}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {t('reportes.vsAnterior')}
                  </Text>
                </Group>
              </Card>
            </Grid.Col>
          </Grid>

          <Grid gutter="md">
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Card radius="md" padding="md">
                <Title order={5} mb="sm">
                  {t('reportes.chart.ingresos')}
                </Title>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={data.ingresosPorDia}>
                    <defs>
                      <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#E30613" stopOpacity={0.9} />
                        <stop offset="95%" stopColor="#E30613" stopOpacity={0.4} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                    <XAxis dataKey="fecha" tickFormatter={shortDate} stroke="#888" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="#888" fontSize={11} />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      labelStyle={{ color: '#ccc' }}
                      labelFormatter={(l) => String(l)}
                    />
                    <Bar dataKey="ingresos" fill="url(#barGradient)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Card radius="md" padding="md">
                <Title order={5} mb="sm">
                  {t('reportes.chart.revenue')}
                </Title>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={data.ingresosPorDia}>
                    <defs>
                      <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#40c057" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#40c057" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                    <XAxis dataKey="fecha" tickFormatter={shortDate} stroke="#888" fontSize={11} />
                    <YAxis
                      stroke="#888"
                      fontSize={11}
                      tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      formatter={(v) => formatARS(Number(v))}
                      contentStyle={CHART_TOOLTIP_STYLE}
                      labelStyle={{ color: '#ccc' }}
                      labelFormatter={(l) => String(l)}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#40c057"
                      strokeWidth={2}
                      fill="url(#revenueGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>
            </Grid.Col>
          </Grid>

          <Grid gutter="md">
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Card
                radius="md"
                padding="md"
                bg="dark.7"
                style={{ border: '1px solid var(--mantine-color-dark-5)' }}
              >
                <Group justify="space-between" mb="sm">
                  <Title order={5}>{t('reportes.revenue.title')}</Title>
                  <ThemeIcon color="green" variant="light" size="sm" radius="xl">
                    <IconCash size={14} />
                  </ThemeIcon>
                </Group>
                <Stack gap="sm">
                  <Group justify="space-between">
                    <Text size="sm">{t('reportes.revenue.total')}</Text>
                    <Group gap="xs">
                      <Text fw={700} size="lg">
                        {formatARS(data.revenueTotal)}
                      </Text>
                      <Badge size="sm" color={deltaColor(data.delta.revenueTotal)}>
                        {formatDelta(data.delta.revenueTotal)}
                      </Badge>
                    </Group>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">
                      {t('reportes.revenue.efectivo')}
                    </Text>
                    <Text fw={500}>{formatARS(data.revenueEfectivo)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">
                      {t('reportes.revenue.transferencia')}
                    </Text>
                    <Text fw={500}>{formatARS(data.revenueTransferencia)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">
                      {t('reportes.revenue.otro')}
                    </Text>
                    <Text fw={500}>{formatARS(data.revenueOtro)}</Text>
                  </Group>
                </Stack>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Card
                radius="md"
                padding="md"
                bg="dark.7"
                style={{ border: '1px solid var(--mantine-color-dark-5)' }}
              >
                <Title order={5} mb="sm">
                  {t('reportes.salud.title')}
                </Title>
                <Stack gap="sm">
                  <Group justify="space-between">
                    <Group gap="xs">
                      <ThemeIcon color="green" variant="light" size="sm" radius="xl">
                        <IconUsers size={12} />
                      </ThemeIcon>
                      <Text size="sm">{t('reportes.salud.pagaronATiempo')}</Text>
                    </Group>
                    <Text fw={700}>{data.pagaronATiempo}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Group gap="xs">
                      <ThemeIcon color="red" variant="light" size="sm" radius="xl">
                        <IconTrendingDown size={12} />
                      </ThemeIcon>
                      <Text size="sm">{t('reportes.salud.vencidos')}</Text>
                    </Group>
                    <Text fw={700} c="red">
                      {data.totalVencidos}
                    </Text>
                  </Group>
                  <Group justify="space-between">
                    <Group gap="xs">
                      <ThemeIcon color="rojoZonaFitt" variant="light" size="sm" radius="xl">
                        <IconTrendingUp size={12} />
                      </ThemeIcon>
                      <Text size="sm">{t('reportes.salud.tasaRetencion')}</Text>
                    </Group>
                    <Text fw={700} c={data.retenidos > 0 ? 'green' : 'dimmed'}>
                      {data.retenidos + data.bajas > 0
                        ? `${Math.round((data.retenidos / (data.retenidos + data.bajas)) * 100)}%`
                        : '—'}
                    </Text>
                  </Group>
                </Stack>
              </Card>
            </Grid.Col>
          </Grid>
        </>
      ) : null}
    </Stack>
  );
}
