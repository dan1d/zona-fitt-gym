import type Database from 'better-sqlite3';
import type { DeudorRow, EstadoDeuda, MetodoPago, MotivoDeuda } from '@shared/types/models';
import { getGracePeriodDias } from './settings.service';
import { todayARG } from '../utils/datetime';

function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

interface DeudorJoinRow {
  s_id: number;
  s_nombre: string;
  s_apellido: string;
  s_dni: string;
  s_telefono: string | null;
  s_email: string | null;
  s_fecha_nacimiento: string | null;
  s_observaciones: string | null;
  s_created_at: string;
  s_updated_at: string;
  m_id: number;
  m_fecha_vencimiento: string;
  m_precio_pagado: number;
  m_metodo_pago: MetodoPago;
  m_saldo_pendiente: number;
  m_fecha_limite_pago: string | null;
  p_id: number | null;
  p_nombre: string | null;
  p_duracion_dias: number | null;
  p_precio: number | null;
  p_activo: number | null;
  p_created_at: string | null;
  p_updated_at: string | null;
  ultimo_ingreso: string | null;
}

function buildSocio(r: DeudorJoinRow) {
  return {
    id: r.s_id,
    nombre: r.s_nombre,
    apellido: r.s_apellido,
    dni: r.s_dni,
    telefono: r.s_telefono,
    email: r.s_email,
    fechaNacimiento: r.s_fecha_nacimiento,
    observaciones: r.s_observaciones,
    activo: true,
    createdAt: r.s_created_at,
    updatedAt: r.s_updated_at,
  };
}

function buildPlan(r: DeudorJoinRow) {
  return r.p_id
    ? {
        id: r.p_id,
        nombre: r.p_nombre!,
        duracionDias: r.p_duracion_dias!,
        precio: r.p_precio!,
        activo: r.p_activo === 1,
        createdAt: r.p_created_at!,
        updatedAt: r.p_updated_at!,
      }
    : null;
}

export function listDeudores(db: Database.Database, opts: { hoy?: string } = {}): DeudorRow[] {
  const hoy = opts.hoy ?? todayARG();
  const graceDias = getGracePeriodDias(db);

  const rows = db
    .prepare(
      `SELECT
         s.id AS s_id, s.nombre AS s_nombre, s.apellido AS s_apellido, s.dni AS s_dni,
         s.telefono AS s_telefono, s.email AS s_email, s.fecha_nacimiento AS s_fecha_nacimiento,
         s.observaciones AS s_observaciones, s.created_at AS s_created_at, s.updated_at AS s_updated_at,
         last_m.id AS m_id,
         latest.max_fv AS m_fecha_vencimiento,
         last_m.precio_pagado AS m_precio_pagado,
         last_m.metodo_pago AS m_metodo_pago,
         last_m.saldo_pendiente AS m_saldo_pendiente,
         last_m.fecha_limite_pago AS m_fecha_limite_pago,
         p.id AS p_id, p.nombre AS p_nombre, p.duracion_dias AS p_duracion_dias,
         p.precio AS p_precio, p.activo AS p_activo,
         p.created_at AS p_created_at, p.updated_at AS p_updated_at,
         (SELECT MAX(fecha_hora) FROM ingresos WHERE socio_id = s.id) AS ultimo_ingreso
       FROM socios s
       INNER JOIN (
         SELECT socio_id, MAX(fecha_vencimiento) AS max_fv
         FROM membresias GROUP BY socio_id
       ) latest ON latest.socio_id = s.id
       INNER JOIN membresias last_m
         ON last_m.socio_id = s.id AND last_m.fecha_vencimiento = latest.max_fv
       LEFT JOIN planes p ON p.id = last_m.plan_id
       WHERE s.activo = 1
         AND (latest.max_fv < ? OR last_m.saldo_pendiente > 0)`,
    )
    .all(hoy) as DeudorJoinRow[];

  return rows
    .map((r) => {
      const vencida = r.m_fecha_vencimiento < hoy;
      const diasAtraso = vencida ? diffDays(r.m_fecha_vencimiento, hoy) : 0;
      const tieneSaldo = r.m_saldo_pendiente > 0;

      let motivoDeuda: MotivoDeuda;
      if (vencida && tieneSaldo) motivoDeuda = 'ambos';
      else if (tieneSaldo) motivoDeuda = 'saldo-pendiente';
      else motivoDeuda = 'vencida';

      const estado: EstadoDeuda = vencida && diasAtraso <= graceDias ? 'grace' : 'moroso';

      return {
        socio: buildSocio(r),
        plan: buildPlan(r),
        membresiaId: r.m_id,
        fechaVencimiento: r.m_fecha_vencimiento,
        diasAtraso,
        estado,
        ultimoPago: r.m_precio_pagado,
        ultimoIngreso: r.ultimo_ingreso,
        saldoPendiente: r.m_saldo_pendiente,
        fechaLimitePago: r.m_fecha_limite_pago,
        motivoDeuda,
      } satisfies DeudorRow;
    })
    .sort((a, b) => b.diasAtraso - a.diasAtraso);
}
