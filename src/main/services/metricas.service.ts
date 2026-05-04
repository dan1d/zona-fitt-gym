import type Database from 'better-sqlite3';
import type { DashboardKPIs } from '@shared/types/models';
import { todayARG } from '../utils/datetime';

/**
 * Calcula KPIs agregados para el dashboard en una sola pasada de queries.
 *
 * Todas las operaciones temporales aceptan `hoy` (ISO YYYY-MM-DD) inyectable
 * porque SQLite `datetime('now')` no se puede mockear con vi.setSystemTime.
 * Eso permite tests deterministas sin pelear con el reloj.
 *
 * Definiciones clave (ver Decisions.md para el razonamiento):
 * - sociosConDeuda: socios activos cuya membresía más reciente está vencida.
 *   Socios sin membresía NO cuentan (podrían ser nuevos sin alta todavía).
 * - tasaRenovacionPct: de los socios con membresía vencida hace ≥7 días,
 *   porcentaje que renovó (tiene una membresía posterior). Umbral de 7 días
 *   para darles "chance" antes de contarlos como churned.
 * - planMasPopular: GROUP BY plan.nombre, ventana rodante de 30 días.
 * - revenuePctChange: null cuando revenueMesAnterior === 0 (evita /0 y permite
 *   que la UI muestre "—" en vez de un Infinity o un 0 engañoso).
 */
export function dashboardKPIs(db: Database.Database, opts: { hoy?: string } = {}): DashboardKPIs {
  const hoy = opts.hoy ?? todayARG();

  const sociosActivos = (
    db.prepare(`SELECT COUNT(*) AS n FROM socios WHERE activo = 1`).get() as {
      n: number;
    }
  ).n;

  const sociosNuevosMes = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM socios
           WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', ?)`,
      )
      .get(hoy) as { n: number }
  ).n;

  const membresiasVigentes = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT socio_id) AS n
           FROM membresias
           WHERE fecha_vencimiento >= ?`,
      )
      .get(hoy) as { n: number }
  ).n;

  const vencenEstaSemana = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT socio_id) AS n
           FROM membresias
           WHERE fecha_vencimiento BETWEEN ? AND date(?, '+7 days')`,
      )
      .get(hoy, hoy) as { n: number }
  ).n;

  // Socios con deuda: activos cuya membresía más reciente (MAX fecha_vencimiento)
  // está vencida. Sin membresía NO cuenta.
  const sociosConDeuda = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
             SELECT s.id, MAX(m.fecha_vencimiento) AS ult
             FROM socios s
             INNER JOIN membresias m ON m.socio_id = s.id
             WHERE s.activo = 1
             GROUP BY s.id
             HAVING ult < ?
           )`,
      )
      .get(hoy) as { n: number }
  ).n;

  const ingresosHoy = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM ingresos
           WHERE date(fecha_hora) = ?`,
      )
      .get(hoy) as { n: number }
  ).n;

  const ingresosSemana = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM ingresos
           WHERE date(fecha_hora) BETWEEN date(?, '-6 days') AND ?`,
      )
      .get(hoy, hoy) as { n: number }
  ).n;

  const promedioDiarioSemana = ingresosSemana / 7;

  const revenueMes = (
    db
      .prepare(
        `SELECT COALESCE(SUM(precio_pagado), 0) AS total
           FROM membresias
           WHERE strftime('%Y-%m', fecha_inicio) = strftime('%Y-%m', ?)`,
      )
      .get(hoy) as { total: number }
  ).total;

  const revenueMesAnterior = (
    db
      .prepare(
        `SELECT COALESCE(SUM(precio_pagado), 0) AS total
           FROM membresias
           WHERE strftime('%Y-%m', fecha_inicio) = strftime('%Y-%m', date(?, 'start of month', '-1 day'))`,
      )
      .get(hoy) as { total: number }
  ).total;

  const revenuePctChange =
    revenueMesAnterior === 0
      ? null
      : ((revenueMes - revenueMesAnterior) / revenueMesAnterior) * 100;

  const topPlan = db
    .prepare(
      `SELECT p.nombre AS nombre, COUNT(*) AS count
       FROM membresias m
       INNER JOIN planes p ON p.id = m.plan_id
       WHERE m.fecha_inicio BETWEEN date(?, '-30 days') AND ?
       GROUP BY p.nombre
       ORDER BY count DESC, p.nombre ASC
       LIMIT 1`,
    )
    .get(hoy, hoy) as { nombre: string; count: number } | undefined;

  const planMasPopular = topPlan ?? null;

  // tasaRenovacionPct:
  //   numerador = socios cuya última membresía venció hace ≥7 días Y que tienen
  //               otra membresía iniciada después de ese vencimiento.
  //   denominador = total de socios cuya última membresía venció hace ≥7 días.
  //
  // Nota sutil: "última membresía vencida hace ≥7 días" se interpreta como la
  // primera membresía que venció ≥7 días atrás, no estrictamente la más reciente.
  // En la práctica, si alguien renovó, su "más reciente" puede estar vigente —
  // por eso miramos socios con AL MENOS UNA membresía vencida ≥7d.
  const vencidos7dRow = db
    .prepare(
      `SELECT COUNT(DISTINCT socio_id) AS n
       FROM membresias
       WHERE fecha_vencimiento <= date(?, '-7 days')`,
    )
    .get(hoy) as { n: number };
  const vencidos7d = vencidos7dRow.n;

  const renovadosRow = db
    .prepare(
      `SELECT COUNT(DISTINCT m1.socio_id) AS n
       FROM membresias m1
       INNER JOIN membresias m2
         ON m2.socio_id = m1.socio_id
        AND m2.fecha_inicio > m1.fecha_vencimiento
       WHERE m1.fecha_vencimiento <= date(?, '-7 days')`,
    )
    .get(hoy) as { n: number };
  const renovados = renovadosRow.n;

  const tasaRenovacionPct = vencidos7d === 0 ? 0 : (renovados / vencidos7d) * 100;

  const year = hoy.slice(0, 4);
  const monthlyTrend = db
    .prepare(
      `SELECT strftime('%m', i.fecha_hora) AS mes, COUNT(*) AS ingresos
       FROM ingresos i
       WHERE strftime('%Y', i.fecha_hora) = ?
       GROUP BY mes ORDER BY mes`,
    )
    .all(year) as { mes: string; ingresos: number }[];

  const monthlyRevenue = db
    .prepare(
      `SELECT strftime('%m', fecha_inicio) AS mes, COALESCE(SUM(precio_pagado), 0) AS revenue
       FROM membresias
       WHERE strftime('%Y', fecha_inicio) = ?
       GROUP BY mes ORDER BY mes`,
    )
    .all(year) as { mes: string; revenue: number }[];

  const revMap = new Map(monthlyRevenue.map((r) => [r.mes, r.revenue]));
  const ingMap = new Map(monthlyTrend.map((r) => [r.mes, r.ingresos]));
  const MESES = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
  const MESES_LABEL = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  const trend = MESES.map((m, i) => ({
    mes: MESES_LABEL[i]!,
    ingresos: ingMap.get(m) ?? 0,
    revenue: revMap.get(m) ?? 0,
  }));

  const recentActivityRows = db
    .prepare(
      `SELECT 'ingreso' AS tipo, s.apellido || ', ' || s.nombre AS socio,
              'Check-in' AS detalle, i.fecha_hora AS fecha
       FROM ingresos i INNER JOIN socios s ON s.id = i.socio_id
       UNION ALL
       SELECT 'pago' AS tipo, s.apellido || ', ' || s.nombre AS socio,
              p.nombre AS detalle, m.created_at AS fecha
       FROM membresias m INNER JOIN socios s ON s.id = m.socio_id
       INNER JOIN planes p ON p.id = m.plan_id
       UNION ALL
       SELECT 'alta' AS tipo, apellido || ', ' || nombre AS socio,
              'Nuevo socio' AS detalle, created_at AS fecha
       FROM socios
       ORDER BY fecha DESC LIMIT 10`,
    )
    .all() as {
    tipo: 'ingreso' | 'pago' | 'alta';
    socio: string;
    detalle: string;
    fecha: string;
  }[];

  const recentCheckInRows = db
    .prepare(
      `SELECT s.apellido || ', ' || s.nombre AS socio,
              substr(i.fecha_hora, 12, 5) AS hora, s.dni
       FROM ingresos i INNER JOIN socios s ON s.id = i.socio_id
       ORDER BY i.fecha_hora DESC LIMIT 8`,
    )
    .all() as { socio: string; hora: string; dni: string }[];

  return {
    sociosActivos,
    sociosNuevosMes,
    membresiasVigentes,
    vencenEstaSemana,
    sociosConDeuda,
    ingresosHoy,
    ingresosSemana,
    promedioDiarioSemana,
    revenueMes,
    revenueMesAnterior,
    revenuePctChange,
    planMasPopular,
    tasaRenovacionPct,
    monthlyTrend: trend,
    recentActivity: recentActivityRows,
    recentCheckIns: recentCheckInRows,
  };
}
