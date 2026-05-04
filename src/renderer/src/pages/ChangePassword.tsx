import { Alert, Button, Center, Paper, PasswordInput, Stack, Text, Title } from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth';

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const schema = z
    .object({
      current: z.string().min(1),
      next: z.string().min(8, t('auth.change.minLength')),
      confirm: z.string(),
    })
    .refine((v) => v.next === v.confirm, {
      message: t('auth.change.mismatch'),
      path: ['confirm'],
    });

  type FormValues = z.infer<typeof schema>;

  const form = useForm<FormValues>({
    initialValues: { current: '', next: '', confirm: '' },
    validate: zodResolver(schema),
  });

  const handleSubmit = form.onSubmit(async (values) => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await changePassword(values.current, values.next);
    setSubmitting(false);
    if (res.ok) {
      notifications.show({
        color: 'green',
        title: t('auth.change.success'),
        message: '',
      });
      navigate('/', { replace: true });
      return;
    }
    if (res.code === 'INVALID_CREDENTIALS') {
      setErrorMsg(t('auth.change.errorCurrent'));
    } else if (res.code === 'VALIDATION') {
      setErrorMsg(res.message || t('auth.change.errorGeneric'));
    } else {
      setErrorMsg(t('auth.change.errorGeneric'));
    }
  });

  return (
    <Center h="100vh" bg="dark.9">
      <Paper p="xl" radius="md" withBorder w={440}>
        <Stack gap="md">
          <Title order={2} ta="center">
            {t('auth.change.title')}
          </Title>
          <Text ta="center" c="dimmed" size="sm">
            {t('auth.change.subtitle')}
          </Text>

          {errorMsg ? (
            <Alert color="red" variant="light" role="alert">
              {errorMsg}
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit}>
            <Stack gap="md">
              <PasswordInput
                label={t('auth.change.current')}
                autoComplete="current-password"
                autoFocus
                {...form.getInputProps('current')}
              />
              <PasswordInput
                label={t('auth.change.next')}
                autoComplete="new-password"
                {...form.getInputProps('next')}
              />
              <PasswordInput
                label={t('auth.change.confirm')}
                autoComplete="new-password"
                {...form.getInputProps('confirm')}
              />
              <Button type="submit" fullWidth loading={submitting}>
                {submitting ? t('auth.change.loading') : t('auth.change.submit')}
              </Button>
            </Stack>
          </form>
        </Stack>
      </Paper>
    </Center>
  );
}
