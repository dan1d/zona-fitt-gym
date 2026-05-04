import type Database from 'better-sqlite3';
import type {
  EstadoIngreso,
  Ingreso,
  MetodoPago,
  PagoRow,
  SocioDetail,
} from '@shared/types/models';
import { getSocioById } from './socios.service';
import { getCurrentMembresia, getMembresiasHistory } from './membresias.service';
import { getPlanById } from './planes.service';
import { todayARG } from '../utils/datetime';

/** Días calendario, DST-safe vía Date.UTC. */
function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

interface IngresoRow {
  id: number;
  socio_id: number;
  membresia_id: number | null;
  metodo: Ingreso['metodo'];
  fecha_hora: string;
  registrado_por_usuario_id: number | null;
}

interface PagoRowDb {
  id: number;
  plan_nombre: string | null;
  plan_precio: number | null;
  fecha_inicio: string;
  fecha_vencimiento: string;
  precio_pagado: number;
  metodo_pago: MetodoPago;
  created_at: string;
}

function ingresoFromRow(r: IngresoRow): Ingreso {
  return {
    id: r.id,
    socioId: r.socio_id,
    membresiaId: r.membresia_id,
    metodo: r.metodo,
    fechaHora: r.fecha_hora,
    registradoPorUsuarioId: r.registrado_por_usuario_id,
  };
}

function pagoFromRow(r: PagoRowDb): PagoRow {
  return {
    id: r.id,
    planNombre: r.plan_nombre,
    planPrecioActual: r.plan_precio,
    fechaInicio: r.fecha_inicio,
    fechaVencimiento: r.fecha_vencimiento,
    precioPagado: r.precio_pagado,
    metodoPago: r.metodo_pago,
    createdAt: r.created_at,
  };
}

/**
 * Agrega toda la info del socio para la vista /socios/:id.
 *
 * Devuelve null si el socio no existe (controller traduce a 404).
 * Acepta `hoy?` para el cálculo de "ingresos últimos 30 días" y del estado —
 * SQLite `date('now')` no es mockable en tests.
 *
 * `socioDesde`: primera fecha_inicio de membresía, o socios.created_at si nunca
 *   tuvo una. Es el "¿desde cuándo es socio?" que ve recepción.
 *
 * `estado`: reutiliza la semántica granular de EstadoIngreso (misma que el flujo
 *   de entrada), para que los badges sean consistentes entre pantallas.
 */
export function getSocioDetail(
  db: Database.Database,
  socioId: number,
  opts: { hoy?: string } = {},
): SocioDetail | null {
  const socio = getSocioById(db, socioId);
  if (!socio) return null;

  const hoy = opts.hoy ?? todayARG();
  const membresia = getCurrentMembresia(db, socioId);
  const plan = membresia ? getPlanById(db, membresia.planId) : null;

  let estado: EstadoIngreso;
  let diasVencida = 0;
  if (!socio.activo) {
    estado = 'socio-inactivo';
  } else if (!membresia) {
    estado = 'sin-membresia';
  } else {
    const d = diffDays(hoy, membresia.fechaVencimiento);
    if (d < 0) {
      estado = 'vencida';
      diasVencida = -d;
    } else {
      estado = 'vigente';
    }
  }

  const totalPagadoRow = db
    .prepare(`SELECT COALESCE(SUM(precio_pagado), 0) AS total FROM membresias WHERE socio_id = ?`)
    .get(socioId) as { total: number };

  const cantidadRow = db
    .prepare(`SELECT COUNT(*) AS n FROM membresias WHERE socio_id = ?`)
    .get(socioId) as { n: number };

  const primeraMembresiaRow = db
    .prepare(`SELECT MIN(fecha_inicio) AS min_fi FROM membresias WHERE socio_id = ?`)
    .get(socioId) as { min_fi: string | null };

  const socioDesde = primeraMembresiaRow.min_fi ?? socio.createdAt.slice(0, 10);

  const ultimoIngresoRow = db
    .prepare(`SELECT MAX(fecha_hora) AS ult FROM ingresos WHERE socio_id = ?`)
    .get(socioId) as { ult: string | null };

  const ingresos30Row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM ingresos
       WHERE socio_id = ?
         AND date(fecha_hora) BETWEEN date(?, '-30 days') AND ?`,
    )
    .get(socioId, hoy, hoy) as { n: number };

  const pagosRows = db
    .prepare(
      `SELECT m.id, p.nombre AS plan_nombre, p.precio AS plan_precio,
              m.fecha_inicio, m.fecha_vencimiento, m.precio_pagado, m.metodo_pago, m.created_at
       FROM membresias m
       LEFT JOIN planes p ON p.id = m.plan_id
       WHERE m.socio_id = ?
       ORDER BY m.fecha_inicio DESC, m.id DESC`,
    )
    .all(socioId) as PagoRowDb[];

  const historialIngresosRows = db
    .prepare(
      `SELECT id, socio_id, membresia_id, metodo, fecha_hora, registrado_por_usuario_id
       FROM ingresos
       WHERE socio_id = ?
       ORDER BY fecha_hora DESC, id DESC`,
    )
    .all(socioId) as IngresoRow[];

  // membresiaActual viene de getCurrentMembresia (ya ordenado por fecha_vencimiento DESC)
  /* c8 ignore next 3 */
  const membresiaActual = membresia
    ? (getMembresiasHistory(db, socioId).find((m) => m.id === membresia.id) ?? membresia)
    : null;

  return {
    socio,
    membresiaActual,
    planActual: plan,
    estado,
    diasVencida,
    totalPagado: totalPagadoRow.total,
    socioDesde,
    cantidadMembresias: cantidadRow.n,
    ultimoIngreso: ultimoIngresoRow.ult,
    ingresosUltimos30Dias: ingresos30Row.n,
    historialPagos: pagosRows.map(pagoFromRow),
    historialIngresos: historialIngresosRows.map(ingresoFromRow),
  };
}
