import {
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconAlertTriangle, IconCurrencyDollar, IconRefresh } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { DeudorRow, Socio } from '@shared/types/models';
import { AgregarPagoModal } from '../components/AgregarPagoModal';
import { RenovarMembresiaModal } from '../components/RenovarMembresiaModal';
import { TablePagination } from '../components/TablePagination';
import { formatARS, formatFecha, formatFechaHora } from '../utils/format';

export function DeudoresPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [renovando, setRenovando] = useState<Socio | null>(null);
  const [pagando, setPagando] = useState<DeudorRow | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const deudoresQ = useQuery({
    queryKey: ['deudores'],
    queryFn: async () => {
      const res = await window.api.deudores.list();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const graceQ = useQuery({
    queryKey: ['settings', 'gracePeriod'],
    queryFn: async () => {
      const res = await window.api.settings.getGracePeriod();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
  });

  const rows = deudoresQ.data ?? [];
  const graceCount = rows.filter((r) => r.estado === 'grace').length;
  const morosoCount = rows.filter((r) => r.estado === 'moroso').length;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t('deudores.title')}</Title>
        <Text size="sm" c="dimmed">
          {t('deudores.gracePeriod', { dias: graceQ.data ?? '...' })}
        </Text>
      </Group>

      <Card radius="md" padding="md">
        <Group gap="lg" wrap="wrap">
          <Group gap="xs">
            <Badge color="yellow" variant="filled" size="lg" circle>
              {graceCount}
            </Badge>
            <Text size="sm">{t('deudores.resumen.grace')}</Text>
          </Group>
          <Group gap="xs">
            <Badge color="red" variant="filled" size="lg" circle>
              {morosoCount}
            </Badge>
            <Text size="sm">{t('deudores.resumen.moroso')}</Text>
          </Group>
        </Group>
      </Card>

      <Card radius="md" padding={0}>
        {deudoresQ.isLoading ? (
          <Center p="xl">
            <Loader />
          </Center>
        ) : rows.length === 0 ? (
          <Center p="xl">
            <Text c="dimmed">{t('deudores.empty')}</Text>
          </Center>
        ) : (
          <>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('deudores.col.socio')}</Table.Th>
                  <Table.Th>{t('deudores.col.dni')}</Table.Th>
                  <Table.Th>{t('deudores.col.plan')}</Table.Th>
                  <Table.Th>{t('deudores.col.vencimiento')}</Table.Th>
                  <Table.Th>{t('deudores.col.atraso')}</Table.Th>
                  <Table.Th>{t('deudores.col.saldo')}</Table.Th>
                  <Table.Th>{t('deudores.col.estado')}</Table.Th>
                  <Table.Th>{t('deudores.col.ultimoIngreso')}</Table.Th>
                  <Table.Th w={220}>{t('deudores.col.acciones')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.slice((page - 1) * pageSize, page * pageSize).map((r) => (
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
                    <Table.Td>{formatFecha(r.fechaVencimiento)}</Table.Td>
                    <Table.Td>
                      {r.diasAtraso > 0 ? (
                        <Text fw={700} c={r.estado === 'moroso' ? 'red' : 'yellow'}>
                          {r.diasAtraso}d
                        </Text>
                      ) : (
                        <Text c="dimmed">—</Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {r.saldoPendiente > 0 ? (
                        <Text fw={700} c="red">
                          {formatARS(r.saldoPendiente)}
                        </Text>
                      ) : (
                        <Text c="dimmed">—</Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {r.estado === 'grace' ? (
                        <Badge color="yellow" variant="light">
                          {t('deudores.estado.grace')}
                        </Badge>
                      ) : (
                        <Badge
                          color="red"
                          variant="light"
                          leftSection={<IconAlertTriangle size={12} />}
                        >
                          {t('deudores.estado.moroso')}
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {formatFechaHora(r.ultimoIngreso)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} wrap="nowrap">
                        {(r.motivoDeuda === 'saldo-pendiente' || r.motivoDeuda === 'ambos') && (
                          <Button
                            size="xs"
                            variant="light"
                            color="green"
                            leftSection={<IconCurrencyDollar size={14} />}
                            onClick={() => setPagando(r)}
                          >
                            {t('deudores.btn.agregarPago')}
                          </Button>
                        )}
                        {(r.motivoDeuda === 'vencida' || r.motivoDeuda === 'ambos') && (
                          <Button
                            size="xs"
                            variant="light"
                            leftSection={<IconRefresh size={14} />}
                            onClick={() => setRenovando(r.socio)}
                          >
                            {t('deudores.btn.renovar')}
                          </Button>
                        )}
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
            />
          </>
        )}
      </Card>

      <RenovarMembresiaModal
        socio={renovando}
        opened={!!renovando}
        onClose={() => {
          setRenovando(null);
          void qc.invalidateQueries({ queryKey: ['deudores'] });
        }}
      />

      {pagando && (
        <AgregarPagoModal
          membresiaId={pagando.membresiaId}
          saldoPendiente={pagando.saldoPendiente}
          socioNombre={`${pagando.socio.apellido}, ${pagando.socio.nombre}`}
          opened={!!pagando}
          onClose={() => setPagando(null)}
        />
      )}
    </Stack>
  );
}
