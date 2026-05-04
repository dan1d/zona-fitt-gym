import { createTheme, type MantineColorsTuple } from '@mantine/core';

const rojoZonaFitt: MantineColorsTuple = [
  '#ffe5e6',
  '#ffbcbe',
  '#ff9294',
  '#ff666a',
  '#fe3e42',
  '#e52429',
  '#b31a1e',
  '#801013',
  '#4e0608',
  '#1f0000',
];

const DARK_CARD_BORDER = '1px solid var(--mantine-color-dark-4)';

export const zonaFittTheme = createTheme({
  primaryColor: 'rojoZonaFitt',
  primaryShade: 5,
  colors: { rojoZonaFitt },
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  defaultRadius: 'md',
  headings: {
    fontWeight: '700',
  },
  components: {
    Card: {
      defaultProps: {
        bg: 'dark.7',
        radius: 'md',
        padding: 'md',
      },
      styles: () => ({
        root: {
          border: DARK_CARD_BORDER,
        },
      }),
    },
    Paper: {
      styles: () => ({
        root: {
          backgroundColor: 'var(--mantine-color-dark-7)',
          border: DARK_CARD_BORDER,
        },
      }),
    },
    Table: {
      defaultProps: {
        highlightOnHover: true,
        withRowBorders: true,
        verticalSpacing: 'sm',
        horizontalSpacing: 'md',
      },
      styles: () => ({
        table: {
          borderCollapse: 'separate' as const,
          borderSpacing: 0,
        },
        thead: {
          backgroundColor: 'var(--mantine-color-dark-8)',
        },
        th: {
          fontWeight: 600,
          fontSize: 'var(--mantine-font-size-xs)',
          textTransform: 'uppercase' as const,
          letterSpacing: '0.04em',
          color: 'var(--mantine-color-dimmed)',
          borderBottom: '1px solid var(--mantine-color-dark-4) !important',
          padding: 'var(--mantine-spacing-sm) var(--mantine-spacing-md)',
        },
        td: {
          borderBottom: '1px solid var(--mantine-color-dark-5) !important',
        },
        tr: {
          transition: 'background-color 120ms ease',
          '&[data-hover]:hover': {
            backgroundColor: 'var(--mantine-color-dark-6)',
          },
        },
      }),
    },
    Modal: {
      defaultProps: {
        radius: 'md',
        overlayProps: { backgroundOpacity: 0.7, blur: 4 },
      },
      styles: () => ({
        content: {
          backgroundColor: 'var(--mantine-color-dark-7)',
          border: DARK_CARD_BORDER,
        },
        header: {
          backgroundColor: 'var(--mantine-color-dark-7)',
          borderBottom: '1px solid var(--mantine-color-dark-5)',
        },
        title: {
          fontWeight: 600,
        },
      }),
    },
    TextInput: {
      styles: () => ({
        input: {
          backgroundColor: 'var(--mantine-color-dark-6)',
          borderColor: 'var(--mantine-color-dark-4)',
          '&:focus': {
            borderColor: 'var(--mantine-color-rojoZonaFitt-5)',
          },
        },
      }),
    },
    PasswordInput: {
      styles: () => ({
        input: {
          backgroundColor: 'var(--mantine-color-dark-6)',
          borderColor: 'var(--mantine-color-dark-4)',
        },
      }),
    },
    NumberInput: {
      styles: () => ({
        input: {
          backgroundColor: 'var(--mantine-color-dark-6)',
          borderColor: 'var(--mantine-color-dark-4)',
        },
      }),
    },
    Textarea: {
      styles: () => ({
        input: {
          backgroundColor: 'var(--mantine-color-dark-6)',
          borderColor: 'var(--mantine-color-dark-4)',
        },
      }),
    },
    Select: {
      styles: () => ({
        input: {
          backgroundColor: 'var(--mantine-color-dark-6)',
          borderColor: 'var(--mantine-color-dark-4)',
        },
        dropdown: {
          backgroundColor: 'var(--mantine-color-dark-7)',
          border: DARK_CARD_BORDER,
        },
      }),
    },
    SegmentedControl: {
      styles: () => ({
        root: {
          backgroundColor: 'var(--mantine-color-dark-8)',
        },
      }),
    },
    NavLink: {
      styles: () => ({
        root: {
          borderRadius: 'var(--mantine-radius-md)',
          marginBottom: 4,
          '&[data-active]': {
            backgroundColor: 'var(--mantine-color-rojoZonaFitt-9)',
            color: 'var(--mantine-color-rojoZonaFitt-4)',
          },
        },
      }),
    },
    AppShell: {
      styles: () => ({
        navbar: {
          backgroundColor: 'var(--mantine-color-dark-8)',
          borderRight: '1px solid var(--mantine-color-dark-5)',
        },
        header: {
          backgroundColor: 'var(--mantine-color-dark-8)',
          borderBottom: '1px solid var(--mantine-color-dark-5)',
        },
        main: {
          backgroundColor: 'var(--mantine-color-dark-9)',
        },
      }),
    },
    Button: {
      defaultProps: {
        radius: 'md',
      },
    },
    Badge: {
      defaultProps: {
        radius: 'sm',
      },
    },
    Alert: {
      styles: () => ({
        root: {
          border: DARK_CARD_BORDER,
        },
      }),
    },
    Tooltip: {
      defaultProps: {
        withArrow: true,
      },
      styles: () => ({
        tooltip: {
          backgroundColor: 'var(--mantine-color-dark-5)',
          color: 'var(--mantine-color-white)',
          fontSize: 'var(--mantine-font-size-xs)',
        },
      }),
    },
    Breadcrumbs: {
      styles: () => ({
        separator: {
          color: 'var(--mantine-color-dark-3)',
        },
      }),
    },
  },
});
