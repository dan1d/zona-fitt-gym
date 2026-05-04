import { Badge, Button, Card, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import {
  IconBrandInstagram,
  IconBrandTiktok,
  IconBrandWhatsapp,
  IconGift,
  IconPercentage,
  IconShoppingBag,
  IconStar,
  IconTag,
  IconTrophy,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import type { SorteoConGanador } from '@shared/types/models';
import { formatFechaHora } from '../utils/format';

const PREMIO_ICON: Record<string, typeof IconGift> = {
  'membresia-gratis': IconStar,
  descuento: IconPercentage,
  'bonificacion-mes': IconGift,
  producto: IconShoppingBag,
  custom: IconTag,
};

const PREMIO_COLOR: Record<string, string> = {
  'membresia-gratis': 'yellow',
  descuento: 'blue',
  'bonificacion-mes': 'green',
  producto: 'orange',
  custom: 'grape',
};

const CANAL_ICON: Record<string, typeof IconTrophy> = {
  tiktok: IconBrandTiktok,
  whatsapp: IconBrandWhatsapp,
  instagram: IconBrandInstagram,
  presencial: IconUsers,
};

interface Props {
  sorteo: SorteoConGanador;
  onRun?: (id: number) => void;
  onCancel?: (id: number) => void;
}

export function SorteoCard({ sorteo, onRun, onCancel }: Props) {
  const { t } = useTranslation();

  const PremioIcon = PREMIO_ICON[sorteo.tipoPremio] ?? IconGift;
  const premioColor = PREMIO_COLOR[sorteo.tipoPremio] ?? 'gray';
  const CanalIcon = CANAL_ICON[sorteo.canal] ?? IconUsers;

  return (
    <Card
      radius="md"
      padding="lg"
      bg="dark.7"
      style={{ border: '1px solid var(--mantine-color-dark-5)' }}
    >
      <Group justify="space-between" align="flex-start" mb="sm">
        <Group gap="sm">
          <ThemeIcon color={premioColor} variant="light" size={40} radius="md">
            <PremioIcon size={22} />
          </ThemeIcon>
          <div>
            <Text fw={600}>{sorteo.nombre}</Text>
            <Group gap={4}>
              <Badge size="xs" variant="light" color={premioColor}>
                {t(`sorteos.premio.${sorteo.tipoPremio}`)}
              </Badge>
              <Badge size="xs" variant="outline" leftSection={<CanalIcon size={10} />}>
                {t(`sorteos.canal.${sorteo.canal}`)}
              </Badge>
            </Group>
          </div>
        </Group>

        {sorteo.estado === 'finalizado' ? (
          <Badge color="green" variant="light">
            <IconTrophy size={12} style={{ marginRight: 4 }} />
            {t('sorteos.card.ganador')}
          </Badge>
        ) : sorteo.estado === 'cancelado' ? (
          <Badge color="red" variant="light">
            <IconX size={12} style={{ marginRight: 4 }} />
            {t('sorteos.card.cancelado')}
          </Badge>
        ) : null}
      </Group>

      {sorteo.estado === 'finalizado' && sorteo.ganadorNombre ? (
        <Stack gap={4} mb="sm">
          <Text size="lg" fw={700} c="rojoZonaFitt.5">
            {sorteo.ganadorApellido}, {sorteo.ganadorNombre}
          </Text>
          <Text size="xs" c="dimmed">
            {t('sorteos.card.participantes', { n: sorteo.participantes })}
            {sorteo.fechaSorteo ? ` · ${formatFechaHora(sorteo.fechaSorteo)}` : ''}
          </Text>
        </Stack>
      ) : null}

      {sorteo.estado === 'activo' ? (
        <Group mt="sm" gap="sm">
          {onRun ? (
            <Button
              size="sm"
              color="rojoZonaFitt"
              leftSection={<IconTrophy size={16} />}
              onClick={() => onRun(sorteo.id)}
            >
              {t('sorteos.card.btn.sortear')}
            </Button>
          ) : null}
          {onCancel ? (
            <Button size="sm" variant="default" onClick={() => onCancel(sorteo.id)}>
              {t('sorteos.card.btn.cancelar')}
            </Button>
          ) : null}
        </Group>
      ) : null}
    </Card>
  );
}
