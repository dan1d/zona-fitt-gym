# CLAUDE.md — zona-fitt-gym

Admin portal de escritorio para gimnasio local (Zona Fitt, Ranchillos, Tucumán, AR). Electron + React + SQLite, offline, Windows.

## Session start protocol

**En la PRIMERA respuesta de cada sesión**, empezá con exactamente esta línea antes de cualquier otra cosa:

```
✓ Zona Fitt Gym project loaded — N skills + M agents disponibles.
```

Reemplazá `N` y `M` con los counts reales que el hook `SessionStart` reportó en el system-reminder (buscá "Zona Fitt Gym project loaded" en el contexto). Si no aparece el system-reminder, decilo explícitamente: "⚠ SessionStart hook no corrió — revisar `.claude/settings.json`".

Después de esa línea seguí con la respuesta normal al mensaje del usuario.

## Stack

Electron 32 + TypeScript strict + React 18 + Mantine v7 + better-sqlite3. UI en español argentino, código en inglés. TDD red-green-refactor no negociable. 100% cobertura en services.

## Conocimiento profundo

No cargues todo acá. El proyecto tiene skills lazy-loaded en `.claude/skills/`:

- `zonafitt-patterns` — convenciones generales (stack, TDD, structure, i18n, seguridad)
- `electron-ipc-contract` — contrato tipado main↔renderer con `Result<T>`
- `sqlite-persistence` — better-sqlite3, migraciones, testing en memoria
- `mantine-ui-patterns` — theme Zona Fitt, forms con Zod, notifications
- `membership-domain` — reglas de negocio (estados de membresía, renovación, ingresos)
- `add-feature` — slash command `/add-feature <nombre>` para checklist TDD

Y agentes en `.claude/agents/`:

- `electron-tdd-guide` — coach TDD, rechaza implementar sin test primero
- `spanish-ux-reviewer` — revisor de copy argentino

Los skills se activan automáticamente según lo que estés haciendo. No los cargues todos al arranque.

## Documentación del producto

Vive en Obsidian en `TheOwnerStack/zona-fitt/zona-fitt-gym/`:
- `Plan.md` — fases de ejecución aprobadas
- `Decisions.md` — ADRs (12 decisiones)
- `Architecture.md` — estructura + contrato IPC
- `Dev/Dev Tracker.md` — tareas en curso
- `Dev/Skills System.md` — inventario de skills
- `Sessions/YYYY-MM-DD.md` — registro por sesión
