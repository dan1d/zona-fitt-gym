---
name: zonafitt-patterns
description: Use on every session touching the zona-fitt-gym repo. Encodes project-wide conventions — Electron 32 + TypeScript strict + React 18 + Mantine v7 + better-sqlite3 stack, TDD discipline (red-green-refactor), directory layout (main/preload/shared/renderer), Spanish-argentinian UI with code-in-English, Zod validation redundancy at service layer, prepared statements only, bcrypt cost 12, contextIsolation true with nodeIntegration false, testing strategy (Vitest in-memory SQLite for services / Playwright for E2E), and why the client's non-technical users drive "botones grandes / mensajes amigables" design choices.
metadata:
  version: "1.0.0"
---

# Zona Fitt Gym — Project Patterns

Admin portal de escritorio para gimnasio local en Ranchillos (Tucumán, AR). Offline, single-user, Windows installer. Read this FIRST on every zona-fitt-gym session.

## Stack de referencia

| Capa | Tecnología | Versión | Notas |
|---|---|---|---|
| Shell | Electron | 32 | contextIsolation + preload tipado |
| Lenguaje | TypeScript | `strict: true` | Desde día 1, no negociable |
| UI | React | 18 | Sin RSC — es desktop, no necesita |
| Design system | Mantine | v7 | AppShell, Form, Table, Notifications, DatePicker |
| Validación | Zod | latest | Misma schema en form y service |
| Server state | TanStack Query | v5 | Wrappers sobre `window.api.*` |
| Client state | Zustand | latest | SOLO para sesión. Todo lo demás, TanStack Query |
| DB | better-sqlite3 | latest | Sync API; corre en main process |
| Auth | bcrypt | cost 12 | Password hash local, no servidor |
| Sesión persistida | electron-store | latest | Archivo JSON opcionalmente cifrado |
| Logs | electron-log | latest | Nunca `console.log` con datos sensibles |
| Tests unit | Vitest + `@testing-library/react` | — | SQLite `:memory:` para services |
| Tests E2E | Playwright (Electron) | — | Login → crear socio → registrar ingreso |
| Build | electron-vite | — | No Webpack, no plain Vite |
| Packaging | electron-builder | — | Target `nsis` (Windows installer) |

## Estructura de carpetas

```
src/
├── main/            ← Node.js process (services, IPC handlers, DB)
├── preload/         ← contextBridge (solo proxies tipados, zero lógica)
├── shared/types/    ← ipc.ts, models.ts, errors.ts (contrato)
└── renderer/        ← React app (pages, components, hooks, stores, i18n)
```

**Regla de oro:** nada de lógica de negocio en `renderer/`. Renderer consume `window.api` (expuesto por preload) y delega TODO al main. Si ves SQL en un componente, está mal.

## TDD — no negociable

Rojo → Verde → Refactor, en ese orden:

1. Escribir test que falle (`describe`/`it`, assertion que describa comportamiento)
2. Implementar mínimo para que pase
3. Refactorizar con tests verdes

**Cobertura objetivo:**
- Services: **100% líneas** (SimpleCov-style rigor — este es el core del producto)
- Overall: **80%+**
- IPC handlers: test que cada handler mapea a service correcto y formatea errores
- Components: `@testing-library/react` — happy path + validación + error state

**Antes de cerrar cualquier fase:**
```bash
npm run typecheck   # 0 errores
npm run lint        # 0 warnings
npm test            # 0 failures
npm run e2e         # 0 failures (para fases con UI)
```

## Idioma

- **Código, comentarios, nombres de variables, nombres de archivos:** inglés
- **UI labels, mensajes de error, notificaciones, alt text:** español argentino
- **i18n:** `src/renderer/i18n/es.json` — claves en inglés, valores en español. Nunca hardcodear strings en componentes.

```tsx
// ❌ MAL
<Button>Guardar socio</Button>

// ✅ BIEN
<Button>{t('socio.form.save')}</Button>
// es.json: "socio.form.save": "Guardar socio"
```

**Tono de mensajes:** amigable, no técnico. Los usuarios son recepcionistas, no devs.
- ❌ `Error: DNI constraint violation on table socios`
- ✅ `Ese DNI ya está registrado. ¿Querés buscar al socio existente?`

## Validación Zod — doble capa

La validación se repite **dos veces**: en form (UX rápida) y en service (defensa). Si un usuario envía JSON crudo por DevTools, el service lo rechaza igual.

```ts
// shared/types/models.ts
export const CreateSocioSchema = z.object({
  nombre: z.string().min(1).max(100),
  apellido: z.string().min(1).max(100),
  dni: z.string().regex(/^\d{7,8}$/),
  email: z.string().email().optional(),
  // ...
});
export type CreateSocioInput = z.infer<typeof CreateSocioSchema>;
```

Se importa en:
1. Renderer: Mantine Form con `zodResolver(CreateSocioSchema)`
2. Main: `sociosService.create` llama `CreateSocioSchema.parse(input)` antes de tocar DB

## UX del cliente — diseñado para no-técnicos

- **Botones grandes** en flujos principales (control de entrada)
- **Modales de confirmación** para TODA acción destructiva (desactivar socio, renovar membresía, borrar plan)
- **Notificaciones Mantine** para feedback, no `alert()`
- **Atajos de teclado útiles:** `Ctrl+F` foco búsqueda, `F1` ayuda, `Esc` cerrar modal
- **Error boundary global** con botón "Reportar problema" (copia log a clipboard)
- **Loading states** visibles — nunca UI congelada sin indicador

## Seguridad

- `contextIsolation: true`, `nodeIntegration: false` — siempre, sin excepción
- CSP estricta en `index.html`: `default-src 'self'`
- SQL: **solo prepared statements** — si ves string concat con variables, es bug de inyección
- bcrypt cost factor **12** (balance seguridad/performance; re-evaluar cada 2 años)
- Nunca loggear: passwords, hashes, session tokens
- `electron-store` con flag de encryption si termina guardando algo sensible

## Backup & recovery

- DB vive en `app.getPath('userData')/zonafitt.db` → sobrevive reinstalaciones
- Backup automático al cerrar la app → `userData/backups/YYYY-MM-DD.db`
- Mantener **últimos 30 días** de backups, borrar más viejos
- NO incluir backups en el installer

## Convenciones de naming

| Tipo | Patrón | Ejemplo |
|---|---|---|
| Service | `<domain>.service.ts` | `socios.service.ts` |
| IPC handler | `<domain>.ipc.ts` | `socios.ipc.ts` |
| IPC channel | `<domain>:<action>` | `socios:create`, `ingresos:registrar` |
| Migration | `NNN_<description>.sql` | `001_initial_schema.sql` |
| Component | PascalCase file + default export | `SocioForm.tsx` |
| Hook | camelCase `use<X>` | `useSocios.ts` |
| Page | PascalCase en `pages/` | `Dashboard.tsx` |
| Zod schema | `<Action><Entity>Schema` | `CreateSocioSchema` |

## Anti-patrones a evitar

- ❌ Lógica en renderer (SQL, bcrypt, fs) — todo va por IPC
- ❌ `any` en TypeScript — preferí `unknown` y narrow
- ❌ `console.log` con datos sensibles — usar `electron-log`
- ❌ `nodeIntegration: true` en cualquier BrowserWindow
- ❌ Strings en español hardcoded en componentes — i18n
- ❌ Tests que tocan el sistema de archivos real — SQLite `:memory:`
- ❌ Migraciones no idempotentes — `CREATE TABLE IF NOT EXISTS`, `INSERT OR IGNORE`
- ❌ Handlers IPC que re-implementan lógica del service — son thin wrappers

## Ver también

- `electron-ipc-contract` — contrato tipado main↔renderer
- `sqlite-persistence` — migrations + testing en memoria
- `mantine-ui-patterns` — theme Zona Fitt + formularios
- `membership-domain` — reglas de negocio (vencimientos, renovación)
- `add-feature` — checklist TDD para agregar features
- Obsidian: `TheOwnerStack/zona-fitt/zona-fitt-gym/` (Plan, Decisions, Architecture)
