import {
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconRefresh } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { MembresiaEstado, Socio, VencimientoRow } from '@shared/types/models';
import { RenovarMembresiaModal } from '../components/RenovarMembresiaModal';
import { TablePagination } from '../components/TablePagination';
import { formatARS, formatFecha } from '../utils/format';

type Filtro = 'todos' | 'vencidas' | 'por-vencer' | 'vigentes';

function EstadoBadge({ row }: { row: VencimientoRow }) {
  const { t } = useTranslation();
  const { estado, diasRestantes } = row;
  if (estado === 'vigente') {
    return (
      <Badge color="green" variant="light">
        {t('vencimientos.estado.vigente', { dias: diasRestantes })}
      </Badge>
    );
  }
  if (estado === 'por-vencer') {
    return (
      <Badge color="yellow" variant="light">
        {t('vencimientos.estado.porVencer', { dias: diasRestantes })}
      </Badge>
    );
  }
  return (
    <Badge color="red" variant="light">
      {diasRestantes === -Infinity
        ? t('vencimientos.estado.sinMembresia')
        : t('vencimientos.estado.vencidaHace', { dias: Math.abs(diasRestantes) })}
    </Badge>
  );
}

function countsFor(rows: VencimientoRow[]): Record<MembresiaEstado | 'sinMembresia', number> {
  const out = { vigente: 0, 'por-vencer': 0, vencida: 0, sinMembresia: 0 } as Record<
    MembresiaEstado | 'sinMembresia',
    number
  >;
  for (const r of rows) {
    if (r.estado === 'vencida' && r.diasRestantes === -Infinity) out.sinMembresia += 1;
    else out[r.estado] += 1;
  }
  return out;
}

export function VencimientosPage() {
  const { t } = useTranslation();
  const [horizonte, setHorizonte] = useState<'7' | '15' | '30'>('7');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [renovando, setRenovando] = useState<Socio | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const vencimientos = useQuery({
    queryKey: ['vencimientos', horizonte],
    queryFn: async () => {
      const res = await window.api.vencimientos.list({ horizonteDias: Number(horizonte) });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const rows = useMemo(() => vencimientos.data ?? [], [vencimientos.data]);
  const counts = useMemo(() => countsFor(rows), [rows]);

  const filtered = useMemo(() => {
    if (filtro === 'todos') return rows;
    if (filtro === 'vencidas')
      return rows.filter((r) => r.estado === 'vencida' && r.diasRestantes !== -Infinity);
    if (filtro === 'por-vencer') return rows.filter((r) => r.estado === 'por-vencer');
    return rows.filter((r) => r.estado === 'vigente');
  }, [rows, filtro]);

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('vencimientos.title')}</Title>
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            {t('vencimientos.horizonte')}
          </Text>
          <SegmentedControl
            value={horizonte}
            onChange={(v) => setHorizonte(v as '7' | '15' | '30')}
            data={[
              { value: '7', label: t('vencimientos.horizonte7') },
              { value: '15', label: t('vencimientos.horizonte15') },
              { value: '30', label: t('vencimientos.horizonte30') },
            ]}
            size="sm"
          />
        </Group>
      </Group>

      <Card radius="md" padding="md">
        <Group gap="lg" wrap="wrap">
          <Group gap="xs">
            <Badge color="red" variant="filled" size="lg" circle>
              {counts.vencida}
            </Badge>
            <Text size="sm">{t('vencimientos.resumen.vencidas')}</Text>
          </Group>
          <Group gap="xs">
            <Badge color="yellow" variant="filled" size="lg" circle>
              {counts['por-vencer']}
            </Badge>
            <Text size="sm">{t('vencimientos.resumen.porVencer')}</Text>
          </Group>
          <Group gap="xs">
            <Badge color="green" variant="filled" size="lg" circle>
              {counts.vigente}
            </Badge>
            <Text size="sm">{t('vencimientos.resumen.vigentes')}</Text>
          </Group>
          {counts.sinMembresia > 0 ? (
            <Group gap="xs">
              <Badge color="gray" variant="filled" size="lg" circle>
                {counts.sinMembresia}
              </Badge>
              <Text size="sm">{t('vencimientos.resumen.sinMembresia')}</Text>
            </Group>
          ) : null}
        </Group>
      </Card>

      <SegmentedControl
        value={filtro}
        onChange={(v) => {
          setFiltro(v as Filtro);
          setPage(1);
        }}
        data={[
          { value: 'todos', label: t('vencimientos.filtro.todos') },
          { value: 'vencidas', label: t('vencimientos.filtro.vencidas') },
          { value: 'por-vencer', label: t('vencimientos.filtro.porVencer') },
          { value: 'vigentes', label: t('vencimientos.filtro.vigentes') },
        ]}
        size="sm"
      />

      <Card radius="md" padding={0}>
        {vencimientos.isLoading ? (
          <Center p="xl">
            <Loader />
          </Center>
        ) : filtered.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">{t('vencimientos.empty')}</Text>
          </Center>
        ) : (
          <>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('vencimientos.col.socio')}</Table.Th>
                  <Table.Th>{t('vencimientos.col.dni')}</Table.Th>
                  <Table.Th>{t('vencimientos.col.plan')}</Table.Th>
                  <Table.Th>{t('vencimientos.col.vencimiento')}</Table.Th>
                  <Table.Th>{t('vencimientos.col.ultimoPago')}</Table.Th>
                  <Table.Th>{t('vencimientos.col.estado')}</Table.Th>
                  <Table.Th w={120}>{t('vencimientos.col.acciones')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filtered.slice((page - 1) * pageSize, page * pageSize).map((r) => (
                  <Table.Tr key={r.socio.id}>
                    <Table.Td>
                      <Text
                        component={Link}
                        to={`/socios/${r.socio.id}`}
                        c="rojoZonaFitt.5"
                        fw={600}
                      >
                        {r.socio.apellido}, {r.socio.nombre}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text c="dimmed">{r.socio.dni}</Text>
                    </Table.Td>
                    <Table.Td>{r.plan?.nombre ?? '—'}</Table.Td>
                    <Table.Td>{formatFecha(r.membresia?.fechaVencimiento) ?? '—'}</Table.Td>
                    <Table.Td>
                      {r.membresia ? (
                        <Text size="sm">
                          {formatFecha(r.membresia.fechaInicio)} ·{' '}
                          {formatARS(r.membresia.precioPagado)}
                        </Text>
                      ) : (
                        <Text size="sm" c="dimmed">
                          —
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <EstadoBadge row={r} />
                    </Table.Td>
                    <Table.Td>
                      <Button
                        size="xs"
                        variant="light"
                        leftSection={<IconRefresh size={14} />}
                        onClick={() => setRenovando(r.socio)}
                      >
                        {t('vencimientos.renovar')}
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <TablePagination
              total={filtered.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      <RenovarMembresiaModal
        socio={renovando}
        opened={!!renovando}
        onClose={() => setRenovando(null)}
      />
    </Stack>
  );
}
