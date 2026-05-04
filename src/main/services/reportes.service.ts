import type Database from 'better-sqlite3';
import type { ReportePeriodo } from '@shared/types/models';

interface PeriodoArgs {
  desde: string;
  hasta: string;
}

function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

function computeKPIs(db: Database.Database, desde: string, hasta: string) {
  const altas = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM socios
         WHERE date(created_at) BETWEEN ? AND ?`,
      )
      .get(desde, hasta) as { n: number }
  ).n;

  const bajas = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM socios
         WHERE activo = 0
           AND date(updated_at) BETWEEN ? AND ?`,
      )
      .get(desde, hasta) as { n: number }
  ).n;

  const revenueRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(precio_pagado), 0) AS total,
         COALESCE(SUM(CASE WHEN metodo_pago = 'efectivo' THEN precio_pagado ELSE 0 END), 0) AS efectivo,
         COALESCE(SUM(CASE WHEN metodo_pago = 'transferencia' THEN precio_pagado ELSE 0 END), 0) AS transferencia,
         COALESCE(SUM(CASE WHEN metodo_pago = 'otro' THEN precio_pagado ELSE 0 END), 0) AS otro
       FROM membresias
       WHERE date(fecha_inicio) BETWEEN ? AND ?`,
    )
    .get(desde, hasta) as {
    total: number;
    efectivo: number;
    transferencia: number;
    otro: number;
  };

  const ingresosTotal = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM ingresos
         WHERE date(fecha_hora) BETWEEN ? AND ?`,
      )
      .get(desde, hasta) as { n: number }
  ).n;

  const retenidos = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT s.id) AS n
         FROM socios s
         INNER JOIN membresias m ON m.socio_id = s.id
         WHERE s.activo = 1
           AND m.fecha_vencimiento >= ?`,
      )
      .get(hasta) as { n: number }
  ).n;

  const pagaronATiempo = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT m2.socio_id) AS n
         FROM membresias m2
         INNER JOIN membresias m1
           ON m1.socio_id = m2.socio_id
          AND m1.id <> m2.id
          AND m1.fecha_vencimiento < m2.fecha_vencimiento
          AND m2.fecha_inicio <= m1.fecha_vencimiento
         WHERE date(m2.fecha_inicio) BETWEEN ? AND ?`,
      )
      .get(desde, hasta) as { n: number }
  ).n;

  const totalVencidos = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT s.id) AS n
         FROM socios s
         INNER JOIN (
           SELECT socio_id, MAX(fecha_vencimiento) AS ult
           FROM membresias GROUP BY socio_id
         ) latest ON latest.socio_id = s.id
         WHERE s.activo = 1 AND latest.ult < ?`,
      )
      .get(hasta) as { n: number }
  ).n;

  return {
    altas,
    bajas,
    retenidos,
    ingresosTotal,
    revenueTotal: revenueRow.total,
    revenueEfectivo: revenueRow.efectivo,
    revenueTransferencia: revenueRow.transferencia,
    revenueOtro: revenueRow.otro,
    pagaronATiempo,
    totalVencidos,
  };
}

function computeIngresosPorDia(
  db: Database.Database,
  desde: string,
  hasta: string,
): ReportePeriodo['ingresosPorDia'] {
  const rows = db
    .prepare(
      `SELECT date(i.fecha_hora) AS fecha, COUNT(*) AS ingresos
       FROM ingresos i
       WHERE date(i.fecha_hora) BETWEEN ? AND ?
       GROUP BY fecha
       ORDER BY fecha`,
    )
    .all(desde, hasta) as { fecha: string; ingresos: number }[];

  const revenueRows = db
    .prepare(
      `SELECT date(fecha_inicio) AS fecha, COALESCE(SUM(precio_pagado), 0) AS revenue
       FROM membresias
       WHERE date(fecha_inicio) BETWEEN ? AND ?
       GROUP BY fecha
       ORDER BY fecha`,
    )
    .all(desde, hasta) as { fecha: string; revenue: number }[];

  const revenueMap = new Map(revenueRows.map((r) => [r.fecha, r.revenue]));
  const ingresoMap = new Map(rows.map((r) => [r.fecha, r.ingresos]));

  const result: ReportePeriodo['ingresosPorDia'] = [];
  let cursor = desde;
  while (cursor <= hasta) {
    result.push({
      fecha: cursor,
      ingresos: ingresoMap.get(cursor) ?? 0,
      revenue: revenueMap.get(cursor) ?? 0,
    });
    cursor = shiftDate(cursor, 1);
  }
  return result;
}

export function getReportePeriodo(db: Database.Database, args: PeriodoArgs): ReportePeriodo {
  const { desde, hasta } = args;
  const current = computeKPIs(db, desde, hasta);

  const rangeDays = diffDays(desde, hasta);
  const prevHasta = shiftDate(desde, -1);
  const prevDesde = shiftDate(prevHasta, -rangeDays);
  const prev = computeKPIs(db, prevDesde, prevHasta);

  const ingresosPorDia = computeIngresosPorDia(db, desde, hasta);

  return {
    desde,
    hasta,
    ...current,
    delta: {
      altas: pctDelta(current.altas, prev.altas),
      bajas: pctDelta(current.bajas, prev.bajas),
      revenueTotal: pctDelta(current.revenueTotal, prev.revenueTotal),
      ingresosTotal: pctDelta(current.ingresosTotal, prev.ingresosTotal),
    },
    ingresosPorDia,
  };
}
