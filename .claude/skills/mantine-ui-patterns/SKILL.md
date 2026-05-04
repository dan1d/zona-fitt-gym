---
name: mantine-ui-patterns
description: Use whenever writing or modifying renderer code under src/renderer/ — pages, components, hooks, forms, notifications, theme. Encodes Mantine v7 conventions for zona-fitt-gym — theme tokens (rojo #E30613 / negro #0A0A0A / blanco #FFFFFF), MantineProvider setup, AppShell layout with Spanish sidebar, form handling with useForm + zodResolver, how mutations + Notifications combine for UX feedback, when to use modals vs pages, big-button entry flow for Control de Entrada, color coding for membership states (verde al-día, amarillo por-vencer, rojo vencida), and the always-in-Spanish label rule with code-in-English naming.
metadata:
  version: "1.0.0"
---

# Mantine UI — Patterns para Zona Fitt Gym

Mantine v7 es el design system. Theme tokenizado con paleta Zona Fitt, Forms con Zod, Notifications para feedback.

## Theme — paleta Zona Fitt

```ts
// src/renderer/theme.ts
import { createTheme, MantineColorsTuple } from '@mantine/core';

const rojoZonaFitt: MantineColorsTuple = [
  '#ffe5e6', '#ffbcbe', '#ff9294', '#ff666a', '#fe3e42',
  '#e52429', '#b31a1e', '#801013', '#4e0608', '#1f0000',
];

export const zonaFittTheme = createTheme({
  primaryColor: 'rojoZonaFitt',
  primaryShade: 5,
  colors: { rojoZonaFitt },
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  defaultRadius: 'md',
  components: {
    Button: Button.extend({ defaultProps: { size: 'md' } }),
    Table:  Table.extend({ defaultProps: { striped: true, highlightOnHover: true } }),
    Modal:  Modal.extend({ defaultProps: { centered: true, size: 'md' } }),
  },
});
```

**Paleta source:** `#E30613` (primary), `#0A0A0A` (text en dark mode), `#FFFFFF` (bg). El shade 5 corresponde al primary puro.

## Root — MantineProvider + Notifications + QueryClient

```tsx
// src/renderer/main.tsx
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { ModalsProvider } from '@mantine/modals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/dates/styles.css';

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}>
    <MantineProvider theme={zonaFittTheme}>
      <Notifications position="top-right" />
      <ModalsProvider>
        <App />
      </ModalsProvider>
    </MantineProvider>
  </QueryClientProvider>,
);
```

**CSS imports obligatorios** — Mantine v7 no inyecta styles automáticamente.

## AppShell — sidebar en español

```tsx
// src/renderer/components/AppShell.tsx
import { AppShell, NavLink } from '@mantine/core';
import { IconHome, IconUsers, IconCalendar, IconDoor, IconSettings } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

export function GymAppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <AppShell header={{ height: 60 }} navbar={{ width: 260, breakpoint: 'sm' }}>
      <AppShell.Header>{/* logo + user menu */}</AppShell.Header>
      <AppShell.Navbar p="md">
        <NavLink label={t('nav.dashboard')}    leftSection={<IconHome />}     to="/" />
        <NavLink label={t('nav.entrada')}      leftSection={<IconDoor />}     to="/entrada" />
        <NavLink label={t('nav.socios')}       leftSection={<IconUsers />}    to="/socios" />
        <NavLink label={t('nav.vencimientos')} leftSection={<IconCalendar />} to="/vencimientos" />
        <NavLink label={t('nav.planes')}       leftSection={<IconSettings />} to="/planes" />
      </AppShell.Navbar>
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell>
  );
}
```

**Orden del sidebar = frecuencia de uso:** Entrada primero (pantalla de operación diaria), luego Socios/Vencimientos/Planes.

## Forms — useForm + zodResolver + Zod shared

```tsx
// src/renderer/pages/Socios/SocioForm.tsx
import { useForm, zodResolver } from '@mantine/form';
import { CreateSocioSchema } from '@shared/types/models';
import { useCreateSocio } from '@/hooks/useSocios';
import { notifications } from '@mantine/notifications';
import { errorCopy } from '@/i18n/errorCopy';

export function SocioForm({ onSuccess }: { onSuccess: () => void }) {
  const { t } = useTranslation();
  const create = useCreateSocio();

  const form = useForm({
    mode: 'uncontrolled',
    initialValues: { nombre: '', apellido: '', dni: '', email: '', telefono: '' },
    validate: zodResolver(CreateSocioSchema),
  });

  const submit = form.onSubmit(async (values) => {
    try {
      await create.mutateAsync(values);
      notifications.show({ color: 'green', title: t('socio.form.created'), message: '' });
      onSuccess();
    } catch (err: any) {
      notifications.show({ color: 'red', title: 'Error', message: errorCopy[err.code] ?? err.message });
    }
  });

  return (
    <form onSubmit={submit}>
      <TextInput label={t('socio.form.nombre')}   {...form.getInputProps('nombre')} />
      <TextInput label={t('socio.form.apellido')} {...form.getInputProps('apellido')} />
      <TextInput label={t('socio.form.dni')}      {...form.getInputProps('dni')} />
      <TextInput label={t('socio.form.email')}    {...form.getInputProps('email')} />
      <Button type="submit" loading={create.isPending}>
        {t('socio.form.save')}
      </Button>
    </form>
  );
}
```

**Reglas:**
- `mode: 'uncontrolled'` — más performante, Mantine v7 recomienda
- `zodResolver(<schema>)` importado de `@mantine/form` — el MISMO schema que usa el service
- Labels SIEMPRE vía `t(...)` — nunca hardcoded

## Mutations + Notifications = feedback UX

Patrón: mutation → notification verde en éxito, roja con `errorCopy[code]` en error. Nunca `alert()`.

```tsx
const { mutate } = useMutation({
  mutationFn: async (id: number) => { /* ... */ },
  onSuccess: () => notifications.show({ color: 'green', title: 'Listo', message: '' }),
  onError:   (err: any) => notifications.show({ color: 'red',   title: 'Error', message: errorCopy[err.code] ?? err.message }),
});
```

## Modales — acciones destructivas siempre confirman

```tsx
import { modals } from '@mantine/modals';

function confirmDesactivar(socio: Socio, onConfirm: () => void) {
  modals.openConfirmModal({
    title: `¿Desactivar a ${socio.nombre} ${socio.apellido}?`,
    children: <Text size="sm">El socio no va a poder registrar ingresos. Se puede reactivar después.</Text>,
    labels: { confirm: 'Sí, desactivar', cancel: 'Cancelar' },
    confirmProps: { color: 'red' },
    onConfirm,
  });
}
```

**Qué requiere confirmación:**
- Desactivar socio
- Borrar/desactivar plan
- Renovar membresía (muestra plan + precio + fechas antes de confirmar)
- Cerrar sesión

## Color coding — estados de membresía

```ts
// src/renderer/utils/estadoColor.ts
import type { EstadoMembresia } from '@shared/types/models';

export const estadoColor: Record<EstadoMembresia, string> = {
  'al-dia':     'green',
  'por-vencer': 'yellow',
  'vencida':    'red',
};

export const estadoLabel: Record<EstadoMembresia, string> = {
  'al-dia':     'Al día',
  'por-vencer': 'Por vencer',
  'vencida':    'Vencida',
};
```

Uso en Badge:

```tsx
<Badge color={estadoColor[estado]} variant="filled">{estadoLabel[estado]}</Badge>
```

## Control de Entrada — pantalla de operación diaria

Esta es LA pantalla que se usa cada minuto. UX priorizada:

- **Input de búsqueda grande, centrado, con foco automático al entrar a la página**
- **Resultado del socio con card grande** — nombre, plan, estado (badge grande con color)
- **Botón "✓ REGISTRAR INGRESO"** tamaño `xl`, color `green`, deshabilitado si membresía vencida
- **Banner rojo full-width** si vencida: `"Membresía vencida — renová antes de ingresar"` con botón "Renovar ahora"
- **Historial del día en sidebar lateral** — últimas 10 entradas
- **Atajo `Ctrl+F`** → foco al input (además del autofocus inicial)

```tsx
<TextInput
  size="xl"
  placeholder={t('entrada.buscar.placeholder')}  // "Buscar por nombre o DNI..."
  ref={inputRef}
  autoFocus
  onChange={(e) => setQuery(e.currentTarget.value)}
/>
```

## Tablas — striped, hoverable, búsqueda server-side

```tsx
<Table>
  <Table.Thead><Table.Tr>
    <Table.Th>{t('socio.col.nombre')}</Table.Th>
    <Table.Th>{t('socio.col.dni')}</Table.Th>
    <Table.Th>{t('socio.col.estado')}</Table.Th>
    <Table.Th>{t('socio.col.acciones')}</Table.Th>
  </Table.Tr></Table.Thead>
  <Table.Tbody>
    {socios.map(s => (
      <Table.Tr key={s.id}>
        <Table.Td>{s.apellido}, {s.nombre}</Table.Td>
        <Table.Td>{s.dni}</Table.Td>
        <Table.Td><Badge color={estadoColor[s.estado]}>{estadoLabel[s.estado]}</Badge></Table.Td>
        <Table.Td><ActionMenu socio={s} /></Table.Td>
      </Table.Tr>
    ))}
  </Table.Tbody>
</Table>
```

**Búsqueda:** siempre server-side (IPC → service → SQL `LIKE`). No filtrar en memoria — el volumen puede crecer y arruinar UX.

## Atajos de teclado

```tsx
import { useHotkeys } from '@mantine/hooks';

useHotkeys([
  ['mod+F', () => searchRef.current?.focus()],
  ['F1',    () => navigate('/ayuda')],
  ['Escape', () => modals.closeAll()],
]);
```

## Loading / empty / error states

- **Loading:** `<Skeleton />` en tablas, `<Loader />` pequeño en botones (`loading={mutation.isPending}`)
- **Empty:** `<Stack align="center"><IconUserOff /><Text>Sin socios todavía.</Text><Button>Crear el primero</Button></Stack>`
- **Error:** Notifications + banner inline en la página. Nunca pantalla blanca.

## Testing componentes

```tsx
// tests/unit/components/SocioForm.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestProviders } from '../../helpers/TestProviders';  // envuelve en MantineProvider + QueryClient

it('muestra error de validación si DNI tiene 6 dígitos', async () => {
  render(<TestProviders><SocioForm onSuccess={vi.fn()} /></TestProviders>);
  await userEvent.type(screen.getByLabelText(/DNI/), '123456');
  await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
  expect(await screen.findByText(/DNI debe tener 7 u 8 dígitos/i)).toBeInTheDocument();
});
```

## Antipatrones

- ❌ Strings hardcoded — usar i18n `t()`
- ❌ `alert()` / `confirm()` nativos — usar Mantine Modals + Notifications
- ❌ Crear theme per-componente — todo va en `theme.ts`
- ❌ Filtrar tablas grandes en memoria — server-side
- ❌ Forms sin `zodResolver` — la validación vive en shared, usarla
- ❌ Inline styles con colores hex — usar tokens del theme (`c="rojoZonaFitt.5"`)

## Ver también

- `zonafitt-patterns` — tono de mensajes, i18n general
- `electron-ipc-contract` — cómo hooks consumen `window.api`
- `membership-domain` — estados y colores
