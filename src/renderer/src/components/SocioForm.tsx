import { Alert, Button, Grid, Group, Stack, Textarea, TextInput } from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { socioSchema, type SocioInput } from '@shared/schemas/socio';
import type { Socio } from '@shared/types/models';

interface Props {
  initial?: Socio;
  onSubmit: (values: SocioInput) => Promise<{ ok: boolean; code?: string; message?: string }>;
  onCancel: () => void;
}

function toFormValues(s: Socio | undefined): SocioInput {
  return {
    nombre: s?.nombre ?? '',
    apellido: s?.apellido ?? '',
    dni: s?.dni ?? '',
    telefono: s?.telefono ?? '',
    email: s?.email ?? '',
    fechaNacimiento: s?.fechaNacimiento ?? '',
    observaciones: s?.observaciones ?? '',
  } as SocioInput;
}

export function SocioForm({ initial, onSubmit, onCancel }: Props) {
  const { t } = useTranslation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<SocioInput>({
    initialValues: toFormValues(initial),
    validate: zodResolver(socioSchema),
  });

  const handleSubmit = form.onSubmit(async (values) => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await onSubmit(values);
    setSubmitting(false);
    if (res.ok) return;
    if (res.code === 'DUPLICATE_DNI') {
      form.setFieldError('dni', t('socios.form.errorDuplicateDni'));
    } else if (res.code === 'VALIDATION') {
      setErrorMsg(res.message ?? t('socios.form.errorGeneric'));
    } else {
      setErrorMsg(t('socios.form.errorGeneric'));
    }
  });

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        {errorMsg ? (
          <Alert color="red" variant="light" role="alert">
            {errorMsg}
          </Alert>
        ) : null}

        <Grid>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.nombre')}
              autoFocus
              withAsterisk
              {...form.getInputProps('nombre')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.apellido')}
              withAsterisk
              {...form.getInputProps('apellido')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.dni')}
              withAsterisk
              placeholder="12345678"
              {...form.getInputProps('dni')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.telefono')}
              placeholder="+54 9 381..."
              {...form.getInputProps('telefono')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.email')}
              type="email"
              {...form.getInputProps('email')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <TextInput
              label={t('socios.form.fechaNacimiento')}
              type="date"
              {...form.getInputProps('fechaNacimiento')}
            />
          </Grid.Col>
          <Grid.Col span={12}>
            <Textarea
              label={t('socios.form.observaciones')}
              rows={3}
              {...form.getInputProps('observaciones')}
            />
          </Grid.Col>
        </Grid>

        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onCancel} disabled={submitting}>
            {t('socios.form.cancel')}
          </Button>
          <Button type="submit" loading={submitting}>
            {t('socios.form.submit')}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
