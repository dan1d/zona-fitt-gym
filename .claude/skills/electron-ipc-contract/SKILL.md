---
name: electron-ipc-contract
description: Use whenever adding or modifying IPC handlers (src/main/ipc/*.ipc.ts), the preload bridge (src/preload/index.ts), or the shared IPC type contract (src/shared/types/ipc.ts). Encodes the typed Result pattern for main↔renderer communication, how handlers remain thin wrappers around services, how errors are normalized into { ok, code, message } tuples, why we use contextIsolation + nodeIntegration: false, and the channel naming convention (domain:action). Prevents the #1 class of Electron bugs — silent drift between handler signature and renderer call site.
metadata:
  version: "1.0.0"
---

# Electron IPC — Typed Contract

Main (Node.js) and Renderer (browser) communicate via `ipcRenderer.invoke` + `ipcMain.handle`. Without a typed contract, renaming a handler in main silently breaks renderer at runtime. We lock this down with a shared TS interface.

## The contract file — `src/shared/types/ipc.ts`

Single source of truth for every IPC call:

```ts
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export interface IpcApi {
  auth: {
    login: (username: string, password: string) => Promise<Result<Session>>;
    logout: () => Promise<Result<void>>;
    changePassword: (userId: number, old: string, next: string) => Promise<Result<void>>;
    currentUser: () => Promise<Result<Usuario | null>>;
  };
  socios: {
    create: (data: CreateSocioInput) => Promise<Result<Socio>>;
    update: (id: number, data: UpdateSocioInput) => Promise<Result<Socio>>;
    findAll: (filter?: SocioFilter) => Promise<Result<Socio[]>>;
    findById: (id: number) => Promise<Result<Socio | null>>;
    search: (query: string) => Promise<Result<Socio[]>>;
    toggleActivo: (id: number) => Promise<Result<Socio>>;
  };
  // ... membresias, planes, ingresos, dashboard
}
```

**Tres lugares consumen este tipo:**
1. `src/preload/index.ts` — expone `window.api` con el shape
2. `src/main/ipc/*.ipc.ts` — handlers implementan un slice
3. `src/renderer/hooks/*.ts` — TanStack Query wrappers

Renombrar un método acá rompe los 3 lados en tiempo de compilación. **Esto es el objetivo.**

## El preload — solo proxies

```ts
// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron';
import type { IpcApi } from '../shared/types/ipc';

const api: IpcApi = {
  auth: {
    login:          (u, p)     => ipcRenderer.invoke('auth:login', u, p),
    logout:         ()         => ipcRenderer.invoke('auth:logout'),
    changePassword: (id, o, n) => ipcRenderer.invoke('auth:change-password', id, o, n),
    currentUser:    ()         => ipcRenderer.invoke('auth:current-user'),
  },
  // ...
};

contextBridge.exposeInMainWorld('api', api);
```

**Reglas del preload:**
- Cero lógica — solo `ipcRenderer.invoke` passthrough
- `contextIsolation: true`, `nodeIntegration: false` en el `BrowserWindow`
- El tipo `IpcApi` se importa y se usa como contract — el cast `api as IpcApi` nos obliga a mantener el shape en sync

## Handlers — thin wrappers sobre services

**Regla:** cero lógica de negocio en handlers. Parsean, llaman al service, formatean el resultado.

```ts
// src/main/ipc/socios.ipc.ts
import { ipcMain } from 'electron';
import { sociosService } from '../services/socios.service';
import { CreateSocioSchema } from '../../shared/types/models';
import { toResult, toError } from './_result';

export function registerSociosIpc() {
  ipcMain.handle('socios:create', async (_e, input) => {
    try {
      const parsed = CreateSocioSchema.parse(input);
      const socio = sociosService.create(parsed);
      return toResult(socio);
    } catch (err) {
      return toError(err);
    }
  });
  // ... otros handlers
}
```

**`toResult` y `toError` viven en `src/main/ipc/_result.ts`:**

```ts
import type { Result } from '../../shared/types/ipc';
import { ZodError } from 'zod';
import { AppError } from '../../shared/types/errors';

export function toResult<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function toError(err: unknown): Result<never> {
  if (err instanceof ZodError) {
    return { ok: false, code: 'VALIDATION', message: err.issues.map(i => i.message).join(', ') };
  }
  if (err instanceof AppError) {
    return { ok: false, code: err.code, message: err.message };
  }
  log.error('Unhandled IPC error', err);
  return { ok: false, code: 'INTERNAL', message: 'Error interno. Revisar logs.' };
}
```

## Error codes — taxonomía cerrada

```ts
// src/shared/types/errors.ts
export class AppError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); }
}

export type ErrorCode =
  | 'VALIDATION'          // Zod falló
  | 'NOT_FOUND'           // entidad no existe
  | 'DUPLICATE_DNI'       // constraint único
  | 'INVALID_CREDENTIALS' // auth
  | 'MEMBRESIA_VENCIDA'   // ingreso rechazado
  | 'MEMBRESIA_INACTIVA'  // socio desactivado
  | 'FORBIDDEN'           // rol insuficiente (futuro)
  | 'INTERNAL';           // fallback
```

**Renderer mappea code → copy en español:**

```ts
// src/renderer/i18n/errorCopy.ts
export const errorCopy: Record<ErrorCode, string> = {
  DUPLICATE_DNI:       'Ese DNI ya está registrado.',
  MEMBRESIA_VENCIDA:   'La membresía está vencida. Renovála para registrar el ingreso.',
  MEMBRESIA_INACTIVA:  'Este socio está dado de baja.',
  INVALID_CREDENTIALS: 'Usuario o contraseña incorrectos.',
  NOT_FOUND:           'No encontramos ese registro.',
  VALIDATION:          'Hay campos con errores. Revisá el formulario.',
  FORBIDDEN:           'No tenés permiso para esto.',
  INTERNAL:            'Algo falló. Probá de nuevo en un momento.',
};
```

## Channel naming — `domain:action`

| Channel | Uso |
|---|---|
| `socios:create` | Crear socio |
| `socios:toggle-activo` | Activar/desactivar |
| `membresias:renovar` | Crear nueva membresía |
| `ingresos:registrar` | Registrar entrada al gym |
| `dashboard:get-resumen` | Contadores del dashboard |

**Convención:** kebab-case en actions con múltiples palabras (`change-password`, no `changePassword` ni `change_password`).

## Renderer — consumo vía TanStack Query

Los componentes NO llaman `window.api` directamente. Llaman hooks que encapsulan TanStack Query:

```ts
// src/renderer/hooks/useSocios.ts
export function useSocios(filter?: SocioFilter) {
  return useQuery({
    queryKey: ['socios', filter],
    queryFn: async () => {
      const res = await window.api.socios.findAll(filter);
      if (!res.ok) throw new AppError(res.code, res.message);
      return res.data;
    },
  });
}

export function useCreateSocio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateSocioInput) => {
      const res = await window.api.socios.create(input);
      if (!res.ok) throw new AppError(res.code, res.message);
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['socios'] }),
  });
}
```

**Regla:** si `res.ok === false`, se lanza `AppError` — el boundary de TanStack lo rescata y el componente lo muestra vía Mantine Notifications con `errorCopy[code]`.

## Testing handlers

```ts
// tests/unit/ipc/socios.ipc.test.ts
import { describe, it, expect, vi } from 'vitest';
import { ipcMain } from 'electron';

describe('socios:create handler', () => {
  it('retorna Result.ok cuando el input es válido', async () => {
    const handler = getHandler('socios:create');
    const res = await handler({}, validInput);
    expect(res.ok).toBe(true);
  });

  it('retorna VALIDATION cuando el DNI es inválido', async () => {
    const handler = getHandler('socios:create');
    const res = await handler({}, { ...validInput, dni: 'abc' });
    expect(res).toEqual({ ok: false, code: 'VALIDATION', message: expect.any(String) });
  });

  it('retorna DUPLICATE_DNI cuando el DNI existe', async () => {
    // seed DB with existing DNI first
    const handler = getHandler('socios:create');
    const res = await handler({}, validInput);
    expect(res).toEqual({ ok: false, code: 'DUPLICATE_DNI', message: expect.any(String) });
  });
});
```

## Antipatrones

- ❌ Lógica en handler (SQL, bcrypt, transformaciones) — va al service
- ❌ `throw` en handler — siempre `return toError(err)`
- ❌ Handler devolviendo shape distinto al `Result<T>`
- ❌ Renderer llamando `window.api.*` directo sin hook
- ❌ Strings de error hardcoded en el handler (viola i18n) — usar `ErrorCode`
- ❌ Channel con formato distinto al `domain:action`

## Ver también

- `zonafitt-patterns` — stack general
- `sqlite-persistence` — services que los handlers invocan
- `mantine-ui-patterns` — consumo en renderer vía Mantine + Zod
