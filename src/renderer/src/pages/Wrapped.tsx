import {
  Badge,
  Card,
  Center,
  Grid,
  Group,
  Loader,
  NumberInput,
  SegmentedControl,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconCash,
  IconDoor,
  IconFlame,
  IconMedal,
  IconTrophy,
  IconUserHeart,
  IconUsers,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatARS } from '../utils/format';

const MESES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function mesLabel(ym: string): string {
  const m = parseInt(ym.slice(5), 10);
  return MESES_ES[m - 1] ?? ym;
}

export function WrappedPage() {
  const { t } = useTranslation();
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mesSeleccionado, setMesSeleccionado] = useState<string | null>(null);

  const wrappedQ = useQuery({
    queryKey: ['wrapped', anio],
    queryFn: async () => {
      const res = await window.api.wrapped.highlights({ anio });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const data = wrappedQ.data;

  const mesesDisponibles = useMemo(() => data?.topAsistentesPorMes.map((m) => m.mes) ?? [], [data]);

  const mesActivo =
    mesSeleccionado && mesesDisponibles.includes(mesSeleccionado)
      ? mesSeleccionado
      : (mesesDisponibles[mesesDisponibles.length - 1] ?? null);

  const asistentesDelMes = useMemo(
    () => data?.topAsistentesPorMes.find((m) => m.mes === mesActivo)?.asistentes ?? [],
    [data, mesActivo],
  );

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('wrapped.title')}</Title>
        <NumberInput
          value={anio}
          onChange={(v) => typeof v === 'number' && setAnio(v)}
          min={2020}
          max={2099}
          w={120}
        />
      </Group>

      <Text size="sm" c="dimmed">
        {t('wrapped.subtitle', { anio })}
      </Text>

      {wrappedQ.isLoading ? (
        <Center p="xl">
          <Loader />
        </Center>
      ) : data ? (
        <>
          <Grid gutter="md">
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <Card radius="md" padding="md" h="100%">
                <Group gap="xs" mb="xs">
                  <ThemeIcon variant="light" color="blue" size="lg">
                    <IconDoor size={20} />
                  </ThemeIcon>
                  <Text size="sm" fw={500}>
                    {t('wrapped.totalIngresos')}
                  </Text>
                </Group>
                <Text size="xl" fw={700}>
                  {data.totalIngresos.toLocaleString('es-AR')}
                </Text>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <Card radius="md" padding="md" h="100%">
                <Group gap="xs" mb="xs">
                  <ThemeIcon variant="light" color="green" size="lg">
                    <IconCash size={20} />
                  </ThemeIcon>
                  <Text size="sm" fw={500}>
                    {t('wrapped.totalRevenue')}
                  </Text>
                </Group>
                <Text size="xl" fw={700}>
                  {formatARS(data.totalRevenue)}
                </Text>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <Card radius="md" padding="md" h="100%">
                <Group gap="xs" mb="xs">
                  <ThemeIcon variant="light" color="violet" size="lg">
                    <IconUsers size={20} />
                  </ThemeIcon>
                  <Text size="sm" fw={500}>
                    {t('wrapped.sociosActivos')}
                  </Text>
                </Group>
                <Text size="xl" fw={700}>
                  {data.sociosActivos}
                </Text>
              </Card>
            </Grid.Col>
          </Grid>

          <Grid gutter="md">
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Card radius="md" padding="md">
                <Group gap="xs" mb="sm">
                  <ThemeIcon variant="light" color="yellow" size="lg">
                    <IconTrophy size={20} />
                  </ThemeIcon>
                  <Title order={5}>{t('wrapped.topAsistentes.title')}</Title>
                </Group>

                {mesesDisponibles.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    {t('wrapped.noData')}
                  </Text>
                ) : (
                  <>
                    <SegmentedControl
                      value={mesActivo ?? ''}
                      onChange={setMesSeleccionado}
                      data={mesesDisponibles.map((m) => ({ value: m, label: mesLabel(m) }))}
                      size="xs"
                      mb="sm"
                      fullWidth
                    />
                    <Table striped highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>#</Table.Th>
                          <Table.Th>{t('wrapped.col.socio')}</Table.Th>
                          <Table.Th ta="right">{t('wrapped.col.ingresos')}</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {asistentesDelMes.map((row, i) => (
                          <Table.Tr key={row.socio.id}>
                            <Table.Td>
                              {i < 3 ? (
                                <Badge
                                  size="sm"
                                  color={i === 0 ? 'yellow' : i === 1 ? 'gray' : 'orange'}
                                >
                                  {i + 1}
                                </Badge>
                              ) : (
                                i + 1
                              )}
                            </Table.Td>
                            <Table.Td>
                              {row.socio.apellido}, {row.socio.nombre}
                            </Table.Td>
                            <Table.Td ta="right" fw={600}>
                              {row.ingresos}
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </>
                )}
              </Card>
            </Grid.Col>

            <Grid.Col span={{ base: 12, md: 6 }}>
              <Stack gap="md">
                {data.mejorRacha ? (
                  <Card radius="md" padding="md">
                    <Group gap="xs" mb="sm">
                      <ThemeIcon variant="light" color="orange" size="lg">
                        <IconFlame size={20} />
                      </ThemeIcon>
                      <Title order={5}>{t('wrapped.racha.title')}</Title>
                    </Group>
                    <Group gap="xs">
                      <Text size="lg" fw={700}>
                        {data.mejorRacha.dias} {t('wrapped.racha.dias')}
                      </Text>
                      <Text size="sm" c="dimmed">
                        —
                      </Text>
                      <Text size="sm">
                        {data.mejorRacha.socio.apellido}, {data.mejorRacha.socio.nombre}
                      </Text>
                    </Group>
                  </Card>
                ) : null}

                <Card radius="md" padding="md">
                  <Group gap="xs" mb="sm">
                    <ThemeIcon variant="light" color="teal" size="lg">
                      <IconMedal size={20} />
                    </ThemeIcon>
                    <Title order={5}>{t('wrapped.puntuales.title')}</Title>
                  </Group>
                  {data.pagaronSiempreATiempo.length === 0 ? (
                    <Text size="sm" c="dimmed">
                      {t('wrapped.noData')}
                    </Text>
                  ) : (
                    <Group gap="xs" wrap="wrap">
                      {data.pagaronSiempreATiempo.map((row) => (
                        <Badge key={row.socio.id} variant="light" color="teal" size="lg">
                          {row.socio.apellido}, {row.socio.nombre}
                        </Badge>
                      ))}
                    </Group>
                  )}
                </Card>

                <Card radius="md" padding="md">
                  <Group gap="xs" mb="sm">
                    <ThemeIcon variant="light" color="pink" size="lg">
                      <IconUserHeart size={20} />
                    </ThemeIcon>
                    <Title order={5}>{t('wrapped.recuperados.title')}</Title>
                  </Group>
                  {data.recuperados.length === 0 ? (
                    <Text size="sm" c="dimmed">
                      {t('wrapped.noData')}
                    </Text>
                  ) : (
                    <Group gap="xs" wrap="wrap">
                      {data.recuperados.map((row) => (
                        <Badge key={row.socio.id} variant="light" color="pink" size="lg">
                          {row.socio.apellido}, {row.socio.nombre}
                        </Badge>
                      ))}
                    </Group>
                  )}
                </Card>
              </Stack>
            </Grid.Col>
          </Grid>
        </>
      ) : null}
    </Stack>
  );
}
