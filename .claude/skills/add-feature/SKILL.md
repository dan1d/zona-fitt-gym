---
name: add-feature
description: Use when adding a new feature to zona-fitt-gym that spans main + renderer (new entity, new CRUD, new report). Walks through the TDD-ordered checklist — Zod schema in shared → service test first → service impl → IPC handler test → handler impl → preload exposure → hook wrapper → component tests → component impl → E2E scenario. Enforces the "contract first, behavior second, UI last" discipline and the red-green-refactor gates.
allowed-tools: Read Write Edit Glob Grep Bash
user-invocable: true
argument-hint: [feature-name]
metadata:
  version: "1.0.0"
---

# Add a Feature — TDD-Ordered Checklist

Agregar una feature end-to-end en zona-fitt-gym. Sustituir `<feature>` por el nombre (ej: `planes`, `reportes`, `asistencia-grupal`).

**Leer antes:** `zonafitt-patterns` + `electron-ipc-contract` + `sqlite-persistence`. Si la feature toca membership, también `membership-domain`.

## Phase 1 — Contrato (shared)

1. **Modelos TS** en `src/shared/types/models.ts`:
   ```ts
   export interface <Entity> { id: number; /* ... */ }
   export const Create<Entity>Schema = z.object({ /* ... */ });
   export type Create<Entity>Input = z.infer<typeof Create<Entity>Schema>;
   ```

2. **Extender `IpcApi`** en `src/shared/types/ipc.ts`:
   ```ts
   <feature>: {
     create: (data: Create<Entity>Input) => Promise<Result<<Entity>>>;
     findAll: () => Promise<Result<<Entity>[]>>;
     // ...
   }
   ```

3. **Error codes nuevos** (si aplica) en `src/shared/types/errors.ts`:
   ```ts
   export type ErrorCode = /* existentes */ | 'NEW_CODE';
   ```

4. **Copy español** del error en `src/renderer/i18n/errorCopy.ts` y labels en `src/renderer/i18n/es.json`.

## Phase 2 — Migration (si hay tabla nueva)

5. **Nueva migración** `src/main/db/migrations/NNN_<descripcion>.sql`:
   ```sql
   CREATE TABLE IF NOT EXISTS <tabla> (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     -- ...
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE INDEX IF NOT EXISTS idx_<tabla>_<col> ON <tabla>(<col>);
   ```

6. **Corre migraciones** en el test setup: confirmar que `makeTestDb()` picks up la nueva migration.

## Phase 3 — Service (TDD red → green)

7. **Test primero** en `tests/unit/services/<feature>.service.test.ts`:
   - happy path (`create retorna entidad con id`)
   - validación falla (input inválido)
   - cada error code (`DUPLICATE_*`, `NOT_FOUND`, etc.)
   - edge cases del dominio

8. **Implementar** `src/main/services/<feature>.service.ts`:
   - Prepared statements
   - Zod `.parse()` antes de tocar DB
   - Mappear errores SQLite → `AppError`
   - Exportar como objeto literal (`export const <feature>Service = { ... }`)

9. **Verde:** `npm test src/main/services/<feature>.service.test.ts` → 0 fails, 100% líneas.

## Phase 4 — IPC Handler

10. **Test del handler** en `tests/unit/ipc/<feature>.ipc.test.ts`:
    - Cada channel retorna `{ ok: true, data }` en happy path
    - Cada channel retorna `{ ok: false, code, message }` en cada error posible
    - Validación Zod failed → `VALIDATION`

11. **Handler** `src/main/ipc/<feature>.ipc.ts`:
    ```ts
    export function register<Feature>Ipc() {
      ipcMain.handle('<feature>:create', async (_e, input) => {
        try { return toResult(<feature>Service.create(<Schema>.parse(input))); }
        catch (err) { return toError(err); }
      });
      // ...
    }
    ```

12. **Registrar** en `src/main/index.ts`:
    ```ts
    register<Feature>Ipc();
    ```

## Phase 5 — Preload

13. **Exponer en preload** `src/preload/index.ts`:
    ```ts
    <feature>: {
      create:  (d)  => ipcRenderer.invoke('<feature>:create', d),
      findAll: ()   => ipcRenderer.invoke('<feature>:find-all'),
    },
    ```

14. **Typecheck:** `npm run typecheck` — si `IpcApi` y preload desacoplan, TS lo marca aquí.

## Phase 6 — Hooks (renderer)

15. **Hook** `src/renderer/hooks/use<Feature>.ts`:
    ```ts
    export function use<Feature>() {
      return useQuery({
        queryKey: ['<feature>'],
        queryFn: async () => {
          const res = await window.api.<feature>.findAll();
          if (!res.ok) throw new AppError(res.code, res.message);
          return res.data;
        },
      });
    }
    export function useCreate<Feature>() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input) => { /* ... */ },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['<feature>'] }),
      });
    }
    ```

## Phase 7 — UI

16. **Test component** `tests/unit/components/<Feature>Form.test.tsx`:
    - Render con `TestProviders`
    - Submit con input válido → mutation called
    - Submit con input inválido → mensaje de error visible (español)
    - `data-testid` en elementos críticos para E2E

17. **Componentes** en `src/renderer/pages/<Feature>/`:
    - `index.tsx` — lista/tabla
    - `<Feature>Form.tsx` — crear/editar (Mantine Form + zodResolver)
    - Usar `modals.openConfirmModal` para acciones destructivas
    - Mensajes de éxito/error vía `notifications.show`
    - Todo label vía `t(...)`

18. **Ruta** en `src/renderer/app.tsx`:
    ```tsx
    <Route path="/<feature>" element={<<Feature>Page />} />
    ```

19. **Navegación** en `AppShell` — agregar `NavLink` con icono de `@tabler/icons-react`.

## Phase 8 — E2E

20. **Test Playwright** `tests/e2e/<feature>.spec.ts`:
    - Login → navegar a `/<feature>` → crear → ver en lista → editar → desactivar
    - Cubrir la validación visible para el usuario

## Phase 9 — Quality gates

21. **Pre-commit:**
    ```bash
    npm run typecheck    # 0 errores
    npm run lint         # 0 warnings
    npm test             # 0 failures, cobertura objetivo
    npm run e2e          # 0 failures
    ```

22. **Actualizar Obsidian:**
    - `TheOwnerStack/zona-fitt/zona-fitt-gym/Dev/Dev Tracker.md` — marcar feature completa
    - Si hubo decisión arquitectónica, agregar ADR nuevo a `Decisions.md`
    - Crear `Sessions/YYYY-MM-DD.md` con lo que cambió

## Gotchas comunes

- **Olvidarse de `foreign_keys = ON`** → FK constraints no se enforcean en SQLite por default
- **Schema Zod no compartido** → renderer y service divergen; siempre `import { <Schema> } from '@shared/types/models'`
- **Handler que lanza en lugar de devolver `Result`** → renderer no sabe cómo rescatar; siempre `toError(err)`
- **String en español hardcoded en componente** → rompe i18n; va en `es.json`
- **Migration no idempotente** → segundo arranque rompe; usar `IF NOT EXISTS` y `INSERT OR IGNORE`
- **`fetch` o `axios` en renderer** → no hay servidor; todo es IPC
- **Tests que tocan disco real** → `:memory:` siempre

## Ver también

- `zonafitt-patterns` — estándar de calidad, TDD
- `electron-ipc-contract` — detalle de handlers + Result
- `sqlite-persistence` — migrations + testing
- `mantine-ui-patterns` — componentes renderer
- `membership-domain` — si la feature toca socios/membresías
