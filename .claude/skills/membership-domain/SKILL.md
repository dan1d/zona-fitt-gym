---
name: membership-domain
description: Use whenever touching membership or entry logic — src/main/services/membresias.service.ts, ingresos.service.ts, dashboard.service.ts, or any code that computes membership state. Encodes domain rules — the three states (al-dia / por-vencer / vencida), the 7-day por-vencer threshold, how renewal creates a new membresia row (never UPDATE-in-place, preserves history), the entry validation rule (only al-dia and por-vencer can register), why DNI must match exactly in search (regulatory/identity), and the dashboard counter logic. This is the business-logic heart of the product — understanding it prevents letting vencida members in or losing renewal history.
metadata:
  version: "1.0.0"
---

# Membership Domain — Lógica de Negocio

Acá vive la lógica central del producto: qué significa "membresía al día", cuándo se rechaza un ingreso, cómo se preserva historial de renovaciones. Leer antes de tocar `membresias.service.ts` o `ingresos.service.ts`.

## Las 3 estados de membresía

```ts
// src/shared/types/models.ts
export type EstadoMembresia = 'al-dia' | 'por-vencer' | 'vencida';
```

| Estado | Condición | UX color |
|---|---|---|
| `al-dia` | `fecha_vencimiento > hoy + 7 días` | verde |
| `por-vencer` | `hoy ≤ fecha_vencimiento ≤ hoy + 7 días` | amarillo |
| `vencida` | `fecha_vencimiento < hoy` | rojo |

**Umbral "por-vencer" = 7 días** — configurable en settings futuras (no en v1).

**Cálculo canónico:**

```ts
export function computarEstado(fechaVencimiento: string, hoy = todayIso()): EstadoMembresia {
  const venc = new Date(fechaVencimiento);
  const h = new Date(hoy);
  const diffDias = Math.floor((venc.getTime() - h.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDias < 0)  return 'vencida';
  if (diffDias <= 7) return 'por-vencer';
  return 'al-dia';
}
```

**Nota:** `hoy` es inyectable para testing determinístico. Producción usa `new Date().toISOString().slice(0,10)`.

## La regla de la membresía "actual" del socio

Un socio tiene N membresías históricas en la tabla. La **actual** es la más reciente:

```sql
SELECT *
FROM membresias
WHERE socio_id = ?
ORDER BY fecha_vencimiento DESC, created_at DESC
LIMIT 1
```

**Por qué `ORDER BY fecha_vencimiento DESC`:** no `created_at`. Si la recepcionista crea una renovación hacia el pasado por error, la más reciente por `fecha_vencimiento` sigue siendo la verdadera.

## Renovar — INSERT nuevo, nunca UPDATE

```ts
membresiasService.renovar(socioId, planId) {
  const plan = planesService.findById(planId);
  if (!plan || !plan.activo) throw new AppError('NOT_FOUND', 'Plan no disponible.');

  const hoy = todayIso();
  const fechaInicio = hoy;
  const fechaVencimiento = addDays(hoy, plan.duracion_dias);

  return db.prepare(`
    INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado)
    VALUES (?, ?, ?, ?, ?)
    RETURNING *
  `).get(socioId, planId, fechaInicio, fechaVencimiento, plan.precio) as Membresia;
}
```

**Regla de oro:** renovación = fila nueva. Nunca `UPDATE fecha_vencimiento`. Razones:
- Historial auditable (cuándo renovó, qué plan, cuánto pagó)
- Permite reportes de ingresos por período
- Si hubo error en precio, la evidencia queda

**Extensión (no v1):** permitir renovar con `fecha_inicio = max(hoy, ultima_vencimiento)` → si renueva anticipado, extiende desde el vencimiento actual, no desde hoy. Pero **sólo si el socio no está vencido** (si vencida, arranca desde hoy).

## Registro de ingreso — validación

```ts
ingresosService.registrar(socioId: number, metodo: EntryMethod, usuarioId: number): Ingreso {
  const socio = sociosService.findById(socioId);
  if (!socio)         throw new AppError('NOT_FOUND', 'Socio no encontrado.');
  if (!socio.activo)  throw new AppError('MEMBRESIA_INACTIVA', 'El socio está dado de baja.');

  const ultima = membresiasService.ultimaPorSocio(socioId);
  if (!ultima)        throw new AppError('MEMBRESIA_VENCIDA', 'Sin membresías registradas. Crear una.');

  const estado = computarEstado(ultima.fecha_vencimiento);
  if (estado === 'vencida') {
    throw new AppError('MEMBRESIA_VENCIDA', `Membresía venció el ${formatDate(ultima.fecha_vencimiento)}.`);
  }

  return db.prepare(`
    INSERT INTO ingresos (socio_id, membresia_id, metodo, registrado_por_usuario_id)
    VALUES (?, ?, ?, ?)
    RETURNING *
  `).get(socioId, ultima.id, metodo, usuarioId) as Ingreso;
}
```

**Quién puede ingresar:** `al-dia` ✅, `por-vencer` ✅, `vencida` ❌. Por-vencer puede ingresar pero la UI muestra warning amarillo.

**Inactivo:** socios dados de baja no pueden ingresar aunque tengan membresía válida en papel.

## `EntryMethod` — interface abierta

```ts
export type EntryMethod = 'manual' | 'dni' | 'fingerprint';
```

**v1 soporta:** `manual` (recepcionista busca y registra) + `dni` (lector código de barras, barre DNI).

**Slot reservado:** `fingerprint` — cuando se agregue hardware de huella. La columna `ingresos.metodo` ya acepta el valor via `CHECK` constraint. Agregar la implementación no requiere migración.

## Búsqueda de socios — prioridades

1. **Exact DNI match** primero (caso común en Control de Entrada)
2. Luego LIKE en `nombre`, `apellido`, `dni` (parcial)

```ts
socios.search(query: string): Socio[] {
  // Si query es 7-8 dígitos, probar match exacto de DNI primero
  if (/^\d{7,8}$/.test(query)) {
    const exact = db.prepare('SELECT * FROM socios WHERE dni = ? AND activo = 1').get(query);
    if (exact) return [exact as Socio];
  }
  const q = `%${query}%`;
  return db.prepare(`
    SELECT * FROM socios
    WHERE activo = 1 AND (nombre LIKE ? OR apellido LIKE ? OR dni LIKE ?)
    ORDER BY apellido, nombre
    LIMIT 50
  `).all(q, q, q) as Socio[];
}
```

**Por qué DNI exacto primero:** lector de código de barras barre 7-8 dígitos → queremos resolución instantánea de 1 socio, no lista.

## Dashboard — contadores

```ts
// src/main/services/dashboard.service.ts
export const dashboardService = {
  getResumen(hoy = todayIso()): DashboardResumen {
    const porVencerDesde = hoy;
    const porVencerHasta = addDays(hoy, 7);

    const alDia      = countMembresiasActivasDonde(`fecha_vencimiento > ?`, [porVencerHasta]);
    const porVencer  = countMembresiasActivasDonde(`fecha_vencimiento BETWEEN ? AND ?`, [porVencerDesde, porVencerHasta]);
    const vencidas   = countMembresiasActivasDonde(`fecha_vencimiento < ?`, [porVencerDesde]);

    const ingresosHoy = db.prepare(
      `SELECT COUNT(*) AS n FROM ingresos WHERE date(fecha_hora) = ?`
    ).get(hoy) as { n: number };

    return { alDia, porVencer, vencidas, ingresosHoy: ingresosHoy.n };
  },
};
```

**"Membresía activa" en el contador = última membresía por socio.** No contamos todas las filas históricas — sólo la más reciente por socio. Hacerlo con subquery:

```sql
SELECT COUNT(DISTINCT socio_id)
FROM membresias m1
WHERE fecha_vencimiento = (
  SELECT MAX(fecha_vencimiento) FROM membresias m2 WHERE m2.socio_id = m1.socio_id
)
AND m1.fecha_vencimiento > ?
```

## Edge cases probados por tests

| Caso | Qué testear |
|---|---|
| Socio sin membresías | `registrar` falla con `MEMBRESIA_VENCIDA` con mensaje claro |
| Socio con membresía vencida hace 5 días | `computarEstado` retorna `vencida` |
| Vencimiento exactamente hoy | `computarEstado` retorna `por-vencer` (diff = 0) |
| Vencimiento en 7 días exactos | `por-vencer` (diff = 7) |
| Vencimiento en 8 días | `al-dia` |
| Socio desactivado con membresía al día | `registrar` falla con `MEMBRESIA_INACTIVA` |
| Renovar socio vencido → fecha_inicio | = hoy, no el vencimiento viejo |
| Renovación con plan inactivo | falla con `NOT_FOUND` |
| Dos renovaciones el mismo día | ambas quedan registradas, la segunda es la actual |
| Búsqueda por DNI exacto (barra código) | retorna 1 socio inmediatamente |
| Búsqueda por apellido parcial | retorna lista ordenada |

## Para reportes futuros (no v1 pero pensar)

Con el schema actual ya podemos generar:
- Ingresos del mes / año
- Socios activos vs inactivos
- Retención (renovaron vs no renovaron)
- Ingreso económico por plan
- Días/horas de mayor afluencia

**No hardcodear reports ahora.** Mantener el schema limpio para no bloquearlos después.

## Antipatrones

- ❌ `UPDATE membresias SET fecha_vencimiento = ?` — pierde historial
- ❌ Calcular estado en SQL puro con `CASE WHEN` — dispersa la lógica (queda en 3 queries distintas). Centralizar en `computarEstado`
- ❌ Permitir registrar ingreso con membresía vencida — el service debe rechazar siempre
- ❌ Contar todas las filas de membresías en el dashboard — solo la actual por socio
- ❌ Borrar membresías viejas para "limpiar" — son el historial auditable

## Ver también

- `zonafitt-patterns` — convenciones generales
- `sqlite-persistence` — schema de las tablas
- `electron-ipc-contract` — cómo los services se exponen
- `mantine-ui-patterns` — color coding y UI de estados
- Obsidian: `TheOwnerStack/zona-fitt/zona-fitt-gym/Plan.md` — fases 4/5 describen estos flujos
