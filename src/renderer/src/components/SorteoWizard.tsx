import {
  Badge,
  Button,
  Card,
  Center,
  Grid,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Stepper,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconBrandInstagram,
  IconBrandTiktok,
  IconBrandWhatsapp,
  IconCheck,
  IconConfetti,
  IconGift,
  IconPercentage,
  IconShoppingBag,
  IconStar,
  IconTag,
  IconTrophy,
  IconUsers,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CanalSorteo,
  Plan,
  SorteoConfig,
  SorteoConGanador,
  SorteoParticipante,
  TipoPremio,
} from '@shared/types/models';

const PREMIO_OPTIONS: {
  value: TipoPremio;
  icon: typeof IconGift;
  color: string;
}[] = [
  { value: 'membresia-gratis', icon: IconStar, color: 'yellow' },
  { value: 'descuento', icon: IconPercentage, color: 'blue' },
  { value: 'bonificacion-mes', icon: IconGift, color: 'green' },
  { value: 'producto', icon: IconShoppingBag, color: 'orange' },
  { value: 'custom', icon: IconTag, color: 'grape' },
];

const CANAL_OPTIONS: { value: CanalSorteo; icon: typeof IconTrophy; color: string }[] = [
  { value: 'tiktok', icon: IconBrandTiktok, color: 'pink' },
  { value: 'whatsapp', icon: IconBrandWhatsapp, color: 'green' },
  { value: 'instagram', icon: IconBrandInstagram, color: 'grape' },
  { value: 'presencial', icon: IconUsers, color: 'blue' },
];

interface Props {
  opened: boolean;
  onClose: () => void;
  planes: Plan[];
}

export function SorteoWizard({ opened, onClose, planes }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [tipoPremio, setTipoPremio] = useState<TipoPremio | null>(null);
  const [canal, setCanal] = useState<CanalSorteo>('tiktok');
  const [nombre, setNombre] = useState('');
  const [planId, setPlanId] = useState<number | null>(null);
  const [porcentaje, setPorcentaje] = useState<number>(10);
  const [descripcion, setDescripcion] = useState('');
  const [resultado, setResultado] = useState<SorteoConGanador | null>(null);

  const eligibleQ = useQuery({
    queryKey: ['sorteos', 'eligible'],
    queryFn: async () => {
      const res = await window.api.sorteos.eligible();
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: opened && step >= 2,
  });

  const createAndRunM = useMutation({
    mutationFn: async () => {
      const config = buildConfig();
      const createRes = await window.api.sorteos.create({
        nombre,
        tipoPremio: tipoPremio!,
        canal,
        config,
      });
      if (!createRes.ok) throw new Error(createRes.message);

      const runRes = await window.api.sorteos.run({ id: createRes.data.id });
      if (!runRes.ok) throw new Error(runRes.message);
      return runRes.data;
    },
    onSuccess: (data) => {
      setResultado(data);
      void qc.invalidateQueries({ queryKey: ['sorteos'] });
      void qc.invalidateQueries({ queryKey: ['socios'] });
      void qc.invalidateQueries({ queryKey: ['metricas'] });
    },
    onError: (err) => {
      notifications.show({
        color: 'red',
        title: t('sorteos.error.sortear'),
        message: err.message,
      });
    },
  });

  function buildConfig(): SorteoConfig {
    switch (tipoPremio) {
      case 'membresia-gratis':
        return { tipo: 'membresia-gratis', planId: planId! };
      case 'bonificacion-mes':
        return { tipo: 'bonificacion-mes', planId: planId! };
      case 'descuento':
        return { tipo: 'descuento', porcentaje };
      case 'producto':
        return { tipo: 'producto', descripcion };
      case 'custom':
        return { tipo: 'custom', descripcion };
      default:
        return { tipo: 'custom', descripcion: '' };
    }
  }

  function canAdvance(): boolean {
    switch (step) {
      case 0:
        return tipoPremio != null;
      case 1: {
        if (!nombre.trim()) return false;
        if (tipoPremio === 'membresia-gratis' || tipoPremio === 'bonificacion-mes') {
          return planId != null;
        }
        if (tipoPremio === 'descuento') return porcentaje > 0 && porcentaje <= 100;
        if (tipoPremio === 'producto' || tipoPremio === 'custom')
          return descripcion.trim().length > 0;
        return true;
      }
      case 2:
        return (eligibleQ.data?.length ?? 0) > 0;
      default:
        return false;
    }
  }

  function handleClose() {
    setStep(0);
    setTipoPremio(null);
    setCanal('tiktok');
    setNombre('');
    setPlanId(null);
    setPorcentaje(10);
    setDescripcion('');
    setResultado(null);
    onClose();
  }

  if (resultado) {
    return (
      <Modal opened={opened} onClose={handleClose} size="md" centered>
        <Stack align="center" gap="lg" py="xl">
          <ThemeIcon size={80} radius="xl" color="yellow" variant="light">
            <IconConfetti size={44} />
          </ThemeIcon>
          <Title order={2} ta="center">
            {t('sorteos.resultado.title')}
          </Title>
          <Title order={3} c="rojoZonaFitt.5" ta="center">
            {t('sorteos.resultado.ganador', {
              nombre: resultado.ganadorNombre,
              apellido: resultado.ganadorApellido,
            })}
          </Title>
          <Badge size="lg" variant="light" color="green">
            {t(`sorteos.premio.${resultado.tipoPremio}`)}
          </Badge>
          <Text c="dimmed">
            {t('sorteos.resultado.participaron', { n: resultado.participantes })}
          </Text>
          <Group>
            <Button variant="default" onClick={handleClose}>
              {t('sorteos.resultado.btn.cerrar')}
            </Button>
            <Button
              onClick={() => {
                setResultado(null);
                setStep(0);
                setTipoPremio(null);
                setNombre('');
              }}
            >
              {t('sorteos.resultado.btn.nuevo')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    );
  }

  return (
    <Modal opened={opened} onClose={handleClose} size="lg" title={t('sorteos.wizard.title')}>
      <Stepper
        active={step}
        onStepClick={setStep}
        allowNextStepsSelect={false}
        color="rojoZonaFitt"
      >
        <Stepper.Step label={t('sorteos.wizard.paso1')} icon={<IconGift size={18} />}>
          <Stack gap="md" mt="md">
            <Title order={4}>{t('sorteos.wizard.paso1.title')}</Title>
            <Text c="dimmed" size="sm">
              {t('sorteos.wizard.paso1.subtitle')}
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              {PREMIO_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = tipoPremio === opt.value;
                return (
                  <UnstyledButton key={opt.value} onClick={() => setTipoPremio(opt.value)}>
                    <Card
                      radius="md"
                      padding="md"
                      style={{
                        border: selected
                          ? '2px solid var(--mantine-color-rojoZonaFitt-5)'
                          : '1px solid var(--mantine-color-dark-5)',
                        cursor: 'pointer',
                      }}
                      bg={selected ? 'dark.6' : 'dark.7'}
                    >
                      <Group gap="sm">
                        <ThemeIcon color={opt.color} variant="light" size={40} radius="md">
                          <Icon size={22} />
                        </ThemeIcon>
                        <div>
                          <Text fw={600} size="sm">
                            {t(`sorteos.premio.${opt.value}`)}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {t(`sorteos.premio.${opt.value}.desc`)}
                          </Text>
                        </div>
                        {selected ? (
                          <ThemeIcon color="rojoZonaFitt" size="sm" radius="xl" ml="auto">
                            <IconCheck size={12} />
                          </ThemeIcon>
                        ) : null}
                      </Group>
                    </Card>
                  </UnstyledButton>
                );
              })}
            </SimpleGrid>
          </Stack>
        </Stepper.Step>

        <Stepper.Step label={t('sorteos.wizard.paso2')} icon={<IconTag size={18} />}>
          <Stack gap="md" mt="md">
            <Title order={4}>{t('sorteos.wizard.paso2.title')}</Title>
            <Text c="dimmed" size="sm">
              {t('sorteos.wizard.paso2.subtitle')}
            </Text>

            <TextInput
              label={t('sorteos.wizard.paso2.nombre')}
              placeholder={t('sorteos.wizard.paso2.nombrePlaceholder')}
              value={nombre}
              onChange={(e) => setNombre(e.currentTarget.value)}
              required
            />

            <Text size="sm" fw={500}>
              {t('sorteos.wizard.paso2.canal')}
            </Text>
            <Group gap="sm">
              {CANAL_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = canal === opt.value;
                return (
                  <UnstyledButton key={opt.value} onClick={() => setCanal(opt.value)}>
                    <Card
                      radius="md"
                      padding="sm"
                      style={{
                        border: selected
                          ? '2px solid var(--mantine-color-rojoZonaFitt-5)'
                          : '1px solid var(--mantine-color-dark-5)',
                        cursor: 'pointer',
                      }}
                      bg={selected ? 'dark.6' : 'dark.7'}
                    >
                      <Group gap="xs">
                        <Icon
                          size={18}
                          color={selected ? 'var(--mantine-color-rojoZonaFitt-5)' : undefined}
                        />
                        <Text size="sm" fw={selected ? 600 : 400}>
                          {t(`sorteos.canal.${opt.value}`)}
                        </Text>
                      </Group>
                    </Card>
                  </UnstyledButton>
                );
              })}
            </Group>

            {tipoPremio === 'membresia-gratis' || tipoPremio === 'bonificacion-mes' ? (
              <Select
                label={t('sorteos.wizard.paso2.plan')}
                data={planes
                  .filter((p) => p.activo)
                  .map((p) => ({
                    value: String(p.id),
                    label: `${p.nombre} (${p.duracionDias} días)`,
                  }))}
                value={planId ? String(planId) : null}
                onChange={(v) => setPlanId(v ? Number(v) : null)}
                required
              />
            ) : null}

            {tipoPremio === 'descuento' ? (
              <NumberInput
                label={t('sorteos.wizard.paso2.porcentaje')}
                value={porcentaje}
                onChange={(v) => setPorcentaje(Number(v) || 10)}
                min={1}
                max={100}
                suffix="%"
              />
            ) : null}

            {tipoPremio === 'producto' || tipoPremio === 'custom' ? (
              <TextInput
                label={t('sorteos.wizard.paso2.descripcion')}
                placeholder={t('sorteos.wizard.paso2.descripcionPlaceholder')}
                value={descripcion}
                onChange={(e) => setDescripcion(e.currentTarget.value)}
                required
              />
            ) : null}
          </Stack>
        </Stepper.Step>

        <Stepper.Step label={t('sorteos.wizard.paso3')} icon={<IconUsers size={18} />}>
          <Stack gap="md" mt="md">
            <Title order={4}>{t('sorteos.wizard.paso3.title')}</Title>
            <Text c="dimmed" size="sm">
              {t('sorteos.wizard.paso3.subtitle')}
            </Text>

            {eligibleQ.isLoading ? (
              <Center p="xl">
                <Loader />
              </Center>
            ) : (eligibleQ.data?.length ?? 0) === 0 ? (
              <Card radius="md" padding="lg" bg="dark.7">
                <Text c="dimmed" ta="center">
                  {t('sorteos.wizard.paso3.empty')}
                </Text>
              </Card>
            ) : (
              <>
                <Badge size="lg" variant="light" color="green">
                  {t('sorteos.wizard.paso3.total', { n: eligibleQ.data!.length })}
                </Badge>
                <Card radius="md" padding="xs" bg="dark.7" mah={300} style={{ overflow: 'auto' }}>
                  <Table striped>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>{t('sorteos.wizard.paso3.col.socio')}</Table.Th>
                        <Table.Th>{t('sorteos.wizard.paso3.col.dni')}</Table.Th>
                        <Table.Th>{t('sorteos.wizard.paso3.col.plan')}</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {eligibleQ.data!.map((p: SorteoParticipante) => (
                        <Table.Tr key={p.socioId}>
                          <Table.Td>
                            {p.apellido}, {p.nombre}
                          </Table.Td>
                          <Table.Td>{p.dni}</Table.Td>
                          <Table.Td>
                            <Badge size="sm" variant="light">
                              {p.planNombre}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card>
              </>
            )}
          </Stack>
        </Stepper.Step>
      </Stepper>

      <Group justify="space-between" mt="xl">
        <Button variant="default" onClick={step === 0 ? handleClose : () => setStep(step - 1)}>
          {step === 0 ? t('sorteos.wizard.btn.cancelar') : t('sorteos.wizard.btn.anterior')}
        </Button>
        {step < 2 ? (
          <Button onClick={() => setStep(step + 1)} disabled={!canAdvance()}>
            {t('sorteos.wizard.btn.siguiente')}
          </Button>
        ) : (
          <Button
            color="rojoZonaFitt"
            leftSection={<IconTrophy size={18} />}
            onClick={() => createAndRunM.mutate()}
            loading={createAndRunM.isPending}
            disabled={!canAdvance()}
          >
            {t('sorteos.wizard.btn.crear')}
          </Button>
        )}
      </Group>
    </Modal>
  );
}
