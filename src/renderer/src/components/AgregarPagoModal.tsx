import { Alert, Button, Group, Modal, NumberInput, Select, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MetodoPago } from '@shared/types/models';
import { formatARS } from '../utils/format';

interface Props {
  membresiaId: number;
  saldoPendiente: number;
  socioNombre: string;
  opened: boolean;
  onClose: () => void;
}

export function AgregarPagoModal({
  membresiaId,
  saldoPendiente,
  socioNombre,
  opened,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [monto, setMonto] = useState<number | string>(saldoPendiente);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');

  const pagoM = useMutation({
    mutationFn: async () => {
      const montoNum = typeof monto === 'number' ? monto : Number(monto) || 0;
      if (montoNum <= 0) throw new Error('monto-invalido');
      const res = await window.api.pagos.create({
        membresiaId,
        monto: montoNum,
        metodoPago,
      });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    onSuccess: () => {
      notifications.show({
        color: 'green',
        title: t('agregarPago.success'),
        message: '',
      });
      void qc.invalidateQueries({ queryKey: ['deudores'] });
      void qc.invalidateQueries({ queryKey: ['membresias'] });
      void qc.invalidateQueries({ queryKey: ['metricas'] });
      handleClose();
    },
  });

  const handleClose = () => {
    setMonto(saldoPendiente);
    setMetodoPago('efectivo');
    pagoM.reset();
    onClose();
  };

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={t('agregarPago.title', { socio: socioNombre })}
      size="sm"
    >
      <Stack gap="md">
        <Alert color="yellow" variant="light">
          <Group justify="space-between">
            <Text size="sm">{t('agregarPago.saldoPendiente')}</Text>
            <Text fw={700}>{formatARS(saldoPendiente)}</Text>
          </Group>
        </Alert>

        <NumberInput
          label={t('agregarPago.monto')}
          value={monto}
          onChange={setMonto}
          min={1}
          max={saldoPendiente}
          step={1000}
          thousandSeparator="."
          decimalSeparator=","
          withAsterisk
        />

        <Select
          label={t('agregarPago.metodoPago')}
          data={[
            { value: 'efectivo', label: t('renovar.metodo.efectivo') },
            { value: 'transferencia', label: t('renovar.metodo.transferencia') },
            { value: 'otro', label: t('renovar.metodo.otro') },
          ]}
          value={metodoPago}
          onChange={(v) => setMetodoPago((v as MetodoPago) ?? 'efectivo')}
          withAsterisk
        />

        {pagoM.isError ? (
          <Alert color="red" variant="light" role="alert">
            {t('agregarPago.error')}
          </Alert>
        ) : null}

        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={handleClose} disabled={pagoM.isPending}>
            {t('agregarPago.cancel')}
          </Button>
          <Button onClick={() => pagoM.mutate()} loading={pagoM.isPending} color="green">
            {t('agregarPago.submit')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
