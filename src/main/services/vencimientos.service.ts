import type Database from 'better-sqlite3';
import type { Membresia, MembresiaEstado, Plan, Socio, VencimientoRow } from '@shared/types/models';
import { todayARG } from '../utils/datetime';

/**
 * Diferencia en días calendario entre dos fechas ISO YYYY-MM-DD.
 * Positivo si `to` > `from`. Usamos Date.UTC para evitar DST.
 */
function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

function estadoFor(
  membresia: Membresia | null,
  hoy: string,
  horizonteDias: number,
): { estado: MembresiaEstado; diasRestantes: number } {
  if (!membresia) {
    return { estado: 'vencida', diasRestantes: -Infinity };
  }
  const dias = diffDays(hoy, membresia.fechaVencimiento);
  if (dias < 0) return { estado: 'vencida', diasRestantes: dias };
  if (dias <= horizonteDias) return { estado: 'por-vencer', diasRestantes: dias };
  return { estado: 'vigente', diasRestantes: dias };
}

interface JoinedRow {
  // socios
  s_id: number;
  s_nombre: string;
  s_apellido: string;
  s_dni: string;
  s_telefono: string | null;
  s_email: string | null;
  s_fecha_nacimiento: string | null;
  s_observaciones: string | null;
  s_activo: number;
  s_created_at: string;
  s_updated_at: string;
  // membresías (pueden ser NULL por LEFT JOIN)
  m_id: number | null;
  m_plan_id: number | null;
  m_fecha_inicio: string | null;
  m_fecha_vencimiento: string | null;
  m_precio_pagado: number | null;
  m_metodo_pago: string | null;
  m_saldo_pendiente: number | null;
  m_fecha_limite_pago: string | null;
  m_cuotas_pactadas: number | null;
  m_created_at: string | null;
  // plan asociado
  p_id: number | null;
  p_nombre: string | null;
  p_duracion_dias: number | null;
  p_precio: number | null;
  p_activo: number | null;
  p_created_at: string | null;
  p_updated_at: string | null;
}

function socioFromRow(r: JoinedRow): Socio {
  return {
    id: r.s_id,
    nombre: r.s_nombre,
    apellido: r.s_apellido,
    dni: r.s_dni,
    telefono: r.s_telefono,
    email: r.s_email,
    fechaNacimiento: r.s_fecha_nacimiento,
    observaciones: r.s_observaciones,
    activo: r.s_activo === 1,
    createdAt: r.s_created_at,
    updatedAt: r.s_updated_at,
  };
}

function membresiaFromRow(r: JoinedRow): Membresia | null {
  if (r.m_id == null) return null;
  return {
    id: r.m_id,
    socioId: r.s_id,
    planId: r.m_plan_id!,
    fechaInicio: r.m_fecha_inicio!,
    fechaVencimiento: r.m_fecha_vencimiento!,
    precioPagado: r.m_precio_pagado!,
    metodoPago: r.m_metodo_pago! as Membresia['metodoPago'],
    saldoPendiente: r.m_saldo_pendiente!,
    fechaLimitePago: r.m_fecha_limite_pago,
    cuotasPactadas: r.m_cuotas_pactadas!,
    createdAt: r.m_created_at!,
  };
}

function planFromRow(r: JoinedRow): Plan | null {
  if (r.p_id == null) return null;
  return {
    id: r.p_id,
    nombre: r.p_nombre!,
    duracionDias: r.p_duracion_dias!,
    precio: r.p_precio!,
    activo: r.p_activo === 1,
    createdAt: r.p_created_at!,
    updatedAt: r.p_updated_at!,
  };
}

/**
 * Lista socios activos con su membresía más reciente + estado calculado.
 * Incluye a todos (vigente/por-vencer/vencida) — el caller filtra/ordena según UI.
 *
 * El join trae la membresía con mayor fecha_vencimiento por socio (o NULL).
 */
export function listVencimientos(
  db: Database.Database,
  opts: { horizonteDias: number; hoy?: string },
): VencimientoRow[] {
  const hoy = opts.hoy ?? todayARG();

  const rows = db
    .prepare(
      `SELECT
         s.id AS s_id, s.nombre AS s_nombre, s.apellido AS s_apellido, s.dni AS s_dni,
         s.telefono AS s_telefono, s.email AS s_email, s.fecha_nacimiento AS s_fecha_nacimiento,
         s.observaciones AS s_observaciones, s.activo AS s_activo,
         s.created_at AS s_created_at, s.updated_at AS s_updated_at,
         m.id AS m_id, m.plan_id AS m_plan_id,
         m.fecha_inicio AS m_fecha_inicio, m.fecha_vencimiento AS m_fecha_vencimiento,
         m.precio_pagado AS m_precio_pagado, m.metodo_pago AS m_metodo_pago,
         m.saldo_pendiente AS m_saldo_pendiente, m.fecha_limite_pago AS m_fecha_limite_pago,
         m.cuotas_pactadas AS m_cuotas_pactadas, m.created_at AS m_created_at,
         p.id AS p_id, p.nombre AS p_nombre, p.duracion_dias AS p_duracion_dias,
         p.precio AS p_precio, p.activo AS p_activo,
         p.created_at AS p_created_at, p.updated_at AS p_updated_at
       FROM socios s
       LEFT JOIN (
         SELECT m1.*
         FROM membresias m1
         INNER JOIN (
           SELECT socio_id, MAX(fecha_vencimiento) AS max_fv
           FROM membresias GROUP BY socio_id
         ) latest ON latest.socio_id = m1.socio_id AND latest.max_fv = m1.fecha_vencimiento
       ) m ON m.socio_id = s.id
       LEFT JOIN planes p ON p.id = m.plan_id
       WHERE s.activo = 1`,
    )
    .all() as JoinedRow[];

  const out: VencimientoRow[] = rows.map((r) => {
    const membresia = membresiaFromRow(r);
    const { estado, diasRestantes } = estadoFor(membresia, hoy, opts.horizonteDias);
    return {
      socio: socioFromRow(r),
      membresia,
      plan: planFromRow(r),
      estado,
      diasRestantes,
    };
  });

  // Ordenar por urgencia — vencidas primero (diasRestantes más negativo), luego
  // las que están por vencer, luego vigentes. Empate por apellido.
  out.sort((a, b) => {
    if (a.diasRestantes !== b.diasRestantes) return a.diasRestantes - b.diasRestantes;
    return a.socio.apellido.localeCompare(b.socio.apellido, 'es');
  });

  return out;
}
