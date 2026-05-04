import { Alert, Box, Button, Center, Image, PasswordInput, Stack, Text } from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth';
import splashLogo from '../assets/zona_fit_splash.png';

const loginSchema = z.object({
  password: z.string().min(1, 'Contraseña requerida'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginForm>({
    initialValues: { password: '' },
    validate: zodResolver(loginSchema),
  });

  const handleSubmit = form.onSubmit(async (values) => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await login('admin', values.password);
    setSubmitting(false);
    if (res.ok) {
      navigate(res.data.mustChangePassword ? '/cambiar-password' : '/', { replace: true });
      return;
    }
    if (res.code === 'INVALID_CREDENTIALS') {
      setErrorMsg(t('auth.login.errorInvalid'));
    } else if (res.code === 'FORBIDDEN') {
      setErrorMsg(t('auth.login.errorForbidden'));
    } else {
      setErrorMsg(t('auth.login.errorGeneric'));
    }
  });

  return (
    <Center h="100vh" bg="dark.9">
      <Stack align="center" gap="xl" w={380}>
        {/* Branding */}
        <Stack align="center" gap="md">
          <Image
            src={splashLogo}
            alt="Zona Fitt"
            w={280}
            fit="contain"
            style={{ filter: 'drop-shadow(0 4px 24px rgba(227, 6, 19, 0.3))' }}
          />
          <Text size="sm" c="dimmed" style={{ letterSpacing: '0.3em', textTransform: 'uppercase' }}>
            {t('auth.lock.subtitle')}
          </Text>
        </Stack>

        {/* Lock title */}
        <Box
          px="md"
          py={6}
          style={{
            border: '1px solid var(--mantine-color-dark-4)',
            borderRadius: 'var(--mantine-radius-sm)',
          }}
        >
          <Text size="xs" c="dimmed" fw={600} style={{ letterSpacing: '0.1em' }}>
            {t('auth.lock.title')}
          </Text>
        </Box>

        {errorMsg ? (
          <Alert color="red" variant="light" role="alert" w="100%">
            {errorMsg}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} style={{ width: '100%' }}>
          <Stack gap="md" w="100%">
            <PasswordInput
              placeholder={t('auth.lock.placeholder')}
              size="md"
              autoFocus
              autoComplete="current-password"
              styles={{
                input: {
                  backgroundColor: 'var(--mantine-color-dark-7)',
                  border: '1px solid var(--mantine-color-dark-4)',
                  textAlign: 'center',
                },
              }}
              {...form.getInputProps('password')}
            />
            <Button
              type="submit"
              fullWidth
              size="md"
              color="rojoZonaFitt"
              loading={submitting}
              style={{ letterSpacing: '0.05em' }}
            >
              {submitting ? t('auth.login.loading') : t('auth.lock.submit')}
            </Button>
          </Stack>
        </form>

        <Text size="xs" c="dimmed" ta="center">
          {t('auth.lock.help')}
        </Text>
      </Stack>
    </Center>
  );
}
