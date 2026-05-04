import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Text,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MetodoPago, Plan, Socio } from '@shared/types/models';
import { todayARG } from '@shared/utils/dateARG';
import { formatARS } from '../utils/format';

interface Props {
  socio: Socio | null;
  opened: boolean;
  onClose: () => void;
}

/**
 * Proyecta fecha de vencimiento si se renueva hoy con el plan elegido.
 * Replica la regla del service: max(hoy, currentVencimiento) + duracionDias.
 */
function previewVencimiento(
  plan: Plan | undefined,
  currentVencimiento: string | null,
): string | null {
  if (!plan) return null;
  const hoy = todayARG();
  const inicio = currentVencimiento && currentVencimiento > hoy ? currentVencimiento : hoy;
  const d = new Date(`${inicio}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plan.duracionDias);
  return d.toISOString().slice(0, 10);
}

export function RenovarMembresiaModal({ socio, opened, onClose }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [planId, setPlanId] = useState<string | null>(null);
  const [precio, setPrecio] = useState<number | string>(0);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [cuotas, setCuotas] = useState('1');

  const planes = useQuery({
    queryKey: ['planes', { activeOnly: true }],
    queryFn: async () => {
      const res = await window.api.planes.list();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: opened,
  });

  const current = useQuery({
    queryKey: ['membresias', 'current', socio?.id],
    queryFn: async () => {
      if (!socio) return null;
      const res = await window.api.membresias.getCurrent({ socioId: socio.id });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: opened && !!socio,
  });

  const selectedPlan = useMemo(
    () => planes.data?.find((p) => String(p.id) === planId),
    [planes.data, planId],
  );

  // Pre-llena con el primer plan disponible y su precio.
  useEffect(() => {
    if (!opened) return;
    if (planes.data && planes.data.length > 0 && !planId) {
      const first = planes.data[0]!;
      setPlanId(String(first.id));
      setPrecio(first.precio);
    }
  }, [opened, planes.data, planId]);

  // Cuando el usuario cambia el plan, actualiza el precio sugerido.
  useEffect(() => {
    if (selectedPlan) setPrecio(selectedPlan.precio);
  }, [selectedPlan]);

  const renovarM = useMutation({
    mutationFn: async () => {
      if (!socio || !selectedPlan) throw new Error('missing-input');
      const precioPagado = typeof precio === 'number' ? precio : Number(precio) || 0;
      const cuotasPactadas = Number(cuotas) || 1;
      const fechaLimitePago =
        cuotasPactadas > 1 && precioPagado < (selectedPlan.precio ?? 0)
          ? (() => {
              const d = new Date(`${todayARG()}T00:00:00Z`);
              d.setUTCDate(d.getUTCDate() + 15);
              return d.toISOString().slice(0, 10);
            })()
          : undefined;
      const res = await window.api.membresias.renovar({
        socioId: socio.id,
        planId: selectedPlan.id,
        precioPagado,
        metodoPago,
        cuotasPactadas,
        fechaLimitePago,
      });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: (m) => {
      notifications.show({
        color: 'green',
        title: t('renovar.successTitle'),
        message: t('renovar.successMessage', { fecha: m.fechaVencimiento }),
      });
      void qc.invalidateQueries({ queryKey: ['vencimientos'] });
      void qc.invalidateQueries({ queryKey: ['membresias'] });
      void qc.invalidateQueries({ queryKey: ['socios'] });
      handleClose();
    },
  });

  const handleClose = () => {
    setPlanId(null);
    setPrecio(0);
    setMetodoPago('efectivo');
    setCuotas('1');
    renovarM.reset();
    onClose();
  };

  const previewFecha = previewVencimiento(selectedPlan, current.data?.fechaVencimiento ?? null);
  const isAlta = !current.isLoading && !current.data;

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={t(isAlta ? 'renovar.titleAlta' : 'renovar.title', {
        socio: socio ? `${socio.apellido}, ${socio.nombre}` : '',
      })}
      size="md"
    >
      <Stack gap="md">
        {current.data ? (
          <Text size="sm" c="dimmed">
            {t('renovar.vencimientoActual', { fecha: current.data.fechaVencimiento })}
          </Text>
        ) : (
          <Text size="sm" c="dimmed">
            {t('renovar.sinMembresiaPrevia')}
          </Text>
        )}

        <Select
          label={t('renovar.plan')}
          data={
            planes.data?.map((p) => ({
              value: String(p.id),
              label: `${p.nombre} · ${p.duracionDias}d · $${p.precio.toLocaleString('es-AR')}`,
            })) ?? []
          }
          value={planId}
          onChange={setPlanId}
          disabled={planes.isLoading}
          withAsterisk
        />

        <Select
          label={t('renovar.metodoPago')}
          data={[
            { value: 'efectivo', label: t('renovar.metodo.efectivo') },
            { value: 'transferencia', label: t('renovar.metodo.transferencia') },
            { value: 'otro', label: t('renovar.metodo.otro') },
          ]}
          value={metodoPago}
          onChange={(v) => setMetodoPago((v as MetodoPago) ?? 'efectivo')}
          withAsterisk
        />

        <NumberInput
          label={t('renovar.precio')}
          value={precio}
          onChange={setPrecio}
          min={0}
          step={1000}
          thousandSeparator="."
          decimalSeparator=","
          withAsterisk
        />

        <Stack gap={4}>
          <Text size="sm" fw={500}>
            {t('renovar.cuotas')}
          </Text>
          <SegmentedControl
            value={cuotas}
            onChange={setCuotas}
            data={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
            ]}
            fullWidth
          />
        </Stack>

        {selectedPlan &&
        typeof precio === 'number' &&
        precio < selectedPlan.precio &&
        precio > 0 ? (
          <Alert color="yellow" variant="light">
            <Group justify="space-between">
              <Text size="sm">{t('renovar.saldoPendiente')}</Text>
              <Badge color="yellow" variant="filled" size="lg">
                {formatARS(selectedPlan.precio - precio)}
              </Badge>
            </Group>
          </Alert>
        ) : null}

        {previewFecha ? (
          <Alert color="green" variant="light">
            {t('renovar.nuevoVencimiento', { fecha: previewFecha })}
          </Alert>
        ) : null}

        {renovarM.isError ? (
          <Alert color="red" variant="light" role="alert">
            {t('renovar.error')}
          </Alert>
        ) : null}

        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={handleClose} disabled={renovarM.isPending}>
            {t('renovar.cancel')}
          </Button>
          <Button
            onClick={() => renovarM.mutate()}
            loading={renovarM.isPending}
            disabled={!selectedPlan}
          >
            {t(isAlta ? 'renovar.submitAlta' : 'renovar.submit')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
