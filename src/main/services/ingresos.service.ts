import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type {
  CheckMembresiaResult,
  Ingreso,
  IngresoConSocio,
  IngresoMetodo,
} from '@shared/types/models';
import { getSocioById } from './socios.service';
import { getPlanById } from './planes.service';
import { getCurrentMembresia } from './membresias.service';
import { todayARG } from '../utils/datetime';

/**
 * Días calendario entre dos fechas ISO YYYY-MM-DD. Positivo si `to` > `from`.
 * Usamos Date.UTC para evitar DST.
 */
function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

interface IngresoRow {
  id: number;
  socio_id: number;
  membresia_id: number | null;
  metodo: IngresoMetodo;
  fecha_hora: string;
  registrado_por_usuario_id: number | null;
}

function fromRow(row: IngresoRow): Ingreso {
  return {
    id: row.id,
    socioId: row.socio_id,
    membresiaId: row.membresia_id,
    metodo: row.metodo,
    fechaHora: row.fecha_hora,
    registradoPorUsuarioId: row.registrado_por_usuario_id,
  };
}

const SELECT_COLS = 'id, socio_id, membresia_id, metodo, fecha_hora, registrado_por_usuario_id';

/**
 * Consulta el estado de membresía de un socio para el flujo de entrada.
 * Es puramente de lectura — no registra nada. La UI lo usa para mostrar
 * el card con el badge antes de que recepción tipee "Registrar ingreso".
 */
export function checkMembresia(db: Database.Database, socioId: number): CheckMembresiaResult {
  const socio = getSocioById(db, socioId);
  if (!socio) {
    return { socio: null, membresia: null, plan: null, estado: 'sin-membresia', diasVencida: 0 };
  }
  if (!socio.activo) {
    return { socio, membresia: null, plan: null, estado: 'socio-inactivo', diasVencida: 0 };
  }

  const membresia = getCurrentMembresia(db, socioId);
  if (!membresia) {
    return { socio, membresia: null, plan: null, estado: 'sin-membresia', diasVencida: 0 };
  }

  const plan = getPlanById(db, membresia.planId);
  const hoy = todayARG();
  const diasHastaVenc = diffDays(hoy, membresia.fechaVencimiento);

  if (diasHastaVenc < 0) {
    return { socio, membresia, plan, estado: 'vencida', diasVencida: -diasHastaVenc };
  }
  return { socio, membresia, plan, estado: 'vigente', diasVencida: 0 };
}

export interface RegistrarIngresoArgs {
  socioId: number;
  metodo: IngresoMetodo;
  registradoPorUsuarioId?: number | null;
  /** Admin override — permite registrar aunque la membresía esté vencida/ausente. */
  forzar?: boolean;
}

/**
 * Registra el ingreso de un socio. Validaciones:
 *  - socio existe (NOT_FOUND)
 *  - socio está activo (FORBIDDEN) — no bypasseable por `forzar`
 *  - membresía presente (MEMBRESIA_INACTIVA) — bypasseable por `forzar`
 *  - membresía vigente (MEMBRESIA_VENCIDA) — bypasseable por `forzar`
 *
 * Siempre guarda membresiaId si existe (incluso vencida), para auditoría.
 */
export function registrarIngreso(db: Database.Database, args: RegistrarIngresoArgs): Ingreso {
  const socio = getSocioById(db, args.socioId);
  if (!socio) {
    throw new AppError('NOT_FOUND', `Socio ${args.socioId} no existe`);
  }
  if (!socio.activo) {
    throw new AppError('FORBIDDEN', 'El socio está desactivado');
  }

  const membresia = getCurrentMembresia(db, args.socioId);

  if (!args.forzar) {
    if (!membresia) {
      throw new AppError('MEMBRESIA_INACTIVA', 'El socio no tiene membresía registrada');
    }
    const hoy = todayARG();
    if (membresia.fechaVencimiento < hoy) {
      throw new AppError('MEMBRESIA_VENCIDA', 'La membresía del socio está vencida');
    }
  }

  const res = db
    .prepare(
      `INSERT INTO ingresos (socio_id, membresia_id, metodo, registrado_por_usuario_id)
       VALUES (?, ?, ?, ?)`,
    )
    .run(args.socioId, membresia?.id ?? null, args.metodo, args.registradoPorUsuarioId ?? null);

  const row = db
    .prepare(`SELECT ${SELECT_COLS} FROM ingresos WHERE id = ?`)
    .get(Number(res.lastInsertRowid)) as IngresoRow;
  return fromRow(row);
}

interface IngresoConSocioRow extends IngresoRow {
  socio_nombre: string;
  socio_apellido: string;
  socio_dni: string;
}

function ingresoConSocioFromRow(row: IngresoConSocioRow): IngresoConSocio {
  return {
    ...fromRow(row),
    socioNombre: row.socio_nombre,
    socioApellido: row.socio_apellido,
    socioDni: row.socio_dni,
  };
}

export interface ListIngresosHoyOptions {
  /**
   * Fecha ISO (YYYY-MM-DD) a considerar como "hoy". Por defecto usa el reloj
   * local JS. Inyectable para tests deterministas (SQLite `date('now')` no es
   * mockable por fake timers de Vitest).
   */
  hoy?: string;
}

/**
 * Ingresos del día, ordenados por fecha_hora DESC, con datos del socio
 * embebidos para render directo en la pantalla de recepción.
 */
export function listIngresosHoy(
  db: Database.Database,
  opts: ListIngresosHoyOptions = {},
): IngresoConSocio[] {
  const hoy = opts.hoy ?? todayARG();
  const rows = db
    .prepare(
      `SELECT
         i.id, i.socio_id, i.membresia_id, i.metodo, i.fecha_hora, i.registrado_por_usuario_id,
         s.nombre AS socio_nombre, s.apellido AS socio_apellido, s.dni AS socio_dni
       FROM ingresos i
       INNER JOIN socios s ON s.id = i.socio_id
       WHERE DATE(i.fecha_hora) = ?
       ORDER BY i.fecha_hora DESC, i.id DESC`,
    )
    .all(hoy) as IngresoConSocioRow[];
  return rows.map(ingresoConSocioFromRow);
}
