import { Group, Pagination, Select, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';

interface Props {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
}

export function TablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}: Props) {
  const { t } = useTranslation();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = Math.min((page - 1) * pageSize + 1, total);
  const to = Math.min(page * pageSize, total);

  if (total <= pageSizeOptions[0]!) return null;

  return (
    <Group justify="space-between" px="md" py="sm">
      <Text size="sm" c="dimmed">
        {t('pagination.showing', { from, to, total })}
      </Text>
      <Group gap="md">
        {onPageSizeChange ? (
          <Group gap="xs">
            <Text size="sm" c="dimmed">
              {t('pagination.perPage')}
            </Text>
            <Select
              size="xs"
              w={70}
              value={String(pageSize)}
              onChange={(v) => {
                if (v) onPageSizeChange(Number(v));
              }}
              data={pageSizeOptions.map((n) => ({ value: String(n), label: String(n) }))}
            />
          </Group>
        ) : null}
        <Pagination total={totalPages} value={page} onChange={onPageChange} size="sm" withEdges />
      </Group>
    </Group>
  );
}
