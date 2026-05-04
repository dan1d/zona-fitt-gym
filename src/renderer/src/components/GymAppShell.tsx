import {
  ActionIcon,
  AppShell,
  Badge,
  Box,
  Divider,
  Group,
  Image,
  NavLink,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconCalendar,
  IconChartBar,
  IconDoor,
  IconGift,
  IconHome,
  IconLogout,
  IconSettings,
  IconTool,
  IconTrophy,
  IconUsers,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink, useLocation, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import logoImg from '../assets/zona_fit_logo.png';

type NavItem = {
  to: string;
  labelKey: string;
  icon: ReactNode;
};

const navItems: NavItem[] = [
  { to: '/', labelKey: 'nav.dashboard', icon: <IconHome size={20} /> },
  { to: '/entrada', labelKey: 'nav.entrada', icon: <IconDoor size={20} /> },
  { to: '/socios', labelKey: 'nav.socios', icon: <IconUsers size={20} /> },
  { to: '/vencimientos', labelKey: 'nav.vencimientos', icon: <IconCalendar size={20} /> },
  { to: '/reportes', labelKey: 'nav.reportes', icon: <IconChartBar size={20} /> },
  { to: '/deudores', labelKey: 'nav.deudores', icon: <IconAlertTriangle size={20} /> },
  { to: '/sorteos', labelKey: 'nav.sorteos', icon: <IconTrophy size={20} /> },
  { to: '/wrapped', labelKey: 'nav.wrapped', icon: <IconGift size={20} /> },
  { to: '/planes', labelKey: 'nav.planes', icon: <IconSettings size={20} /> },
  { to: '/ajustes', labelKey: 'nav.ajustes', icon: <IconTool size={20} /> },
];

export function GymAppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 240, breakpoint: 'sm' }} padding="md">
      <AppShell.Header px="md">
        <Group justify="space-between" h="100%">
          <Group gap="xs">
            <Image src={logoImg} alt="Zona Fitt" h={36} w="auto" fit="contain" />
            <Badge size="xs" variant="light" color="dark">
              Admin
            </Badge>
          </Group>
          <Group gap="sm">
            {user ? (
              <Text size="sm" c="dimmed" fw={500}>
                {user.username}
              </Text>
            ) : null}
            <Tooltip label={t('nav.logout')}>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={handleLogout}
                aria-label={t('nav.logout')}
              >
                <IconLogout size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        <AppShell.Section grow>
          <Stack gap={2}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                component={RouterNavLink}
                to={item.to}
                label={t(item.labelKey)}
                leftSection={item.icon}
                active={
                  item.to === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.to)
                }
              />
            ))}
          </Stack>
        </AppShell.Section>

        <AppShell.Section>
          <Divider color="dark.5" mb="sm" />
          <Box px="xs">
            <Text size="xs" c="dimmed" fw={600} style={{ letterSpacing: '0.06em' }}>
              ZONA FITT GYM
            </Text>
            <Text size="xs" c="dark.2">
              Ranchillos, Tucuman
            </Text>
          </Box>
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main>{children}</AppShell.Main>
    </AppShell>
  );
}
