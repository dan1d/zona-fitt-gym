import { Badge, Card, Group, Stack, Text, ThemeIcon, Tooltip } from '@mantine/core';
import { IconInfoCircle, type IconProps } from '@tabler/icons-react';
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface StatCardProps {
  label: string;
  value: string | number;
  icon: ComponentType<IconProps>;
  color?: 'green' | 'red' | 'orange' | 'blue' | 'gray' | 'rojoZonaFitt';
  hint?: ReactNode;
  delta?: string | null;
  deltaColor?: 'green' | 'red' | 'gray';
  tooltip?: string;
  to?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  color = 'blue',
  hint,
  delta,
  deltaColor = 'gray',
  tooltip,
  to,
}: StatCardProps) {
  const content = (
    <Card
      radius="md"
      padding="lg"
      style={{
        cursor: to ? 'pointer' : 'default',
        height: '100%',
        transition: 'transform 150ms ease, box-shadow 150ms ease',
      }}
      className={to ? 'statcard-hover' : undefined}
    >
      <Stack gap="xs" h="100%">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <ThemeIcon color={color} variant="light" size={42} radius="md">
            <Icon size={22} />
          </ThemeIcon>
          {tooltip ? (
            <Tooltip label={tooltip} multiline w={220}>
              <ThemeIcon color="gray" variant="subtle" size="sm" radius="xl">
                <IconInfoCircle size={14} />
              </ThemeIcon>
            </Tooltip>
          ) : null}
        </Group>

        <Text size="xl" fw={700} lh={1.1} style={{ fontSize: 28 }}>
          {value}
        </Text>

        <Group gap="xs" wrap="nowrap">
          <Text c="dimmed" size="sm" fw={500}>
            {label}
          </Text>
          {delta ? (
            <Badge color={deltaColor} variant="light" size="sm">
              {delta}
            </Badge>
          ) : null}
        </Group>

        {hint ? (
          typeof hint === 'string' ? (
            <Text c="dimmed" size="xs">
              {hint}
            </Text>
          ) : (
            hint
          )
        ) : null}
      </Stack>
    </Card>
  );

  if (to) {
    return (
      <Link to={to} style={{ textDecoration: 'none', color: 'inherit' }}>
        {content}
      </Link>
    );
  }
  return content;
}
