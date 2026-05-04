import type Database from 'better-sqlite3';
import type { WrappedHighlights } from '@shared/types/models';

interface SocioMini {
  id: number;
  nombre: string;
  apellido: string;
}

interface TopAsistenteRow {
  id: number;
  nombre: string;
  apellido: string;
  mes: string;
  cnt: number;
}

interface IngresoFechaRow {
  socio_id: number;
  nombre: string;
  apellido: string;
  fecha: string;
}

interface PuntualRow {
  socio_id: number;
  nombre: string;
  apellido: string;
  total_membresias: number;
  a_tiempo: number;
}

interface RecuperadoRow {
  socio_id: number;
  nombre: string;
  apellido: string;
}

export function getWrappedHighlights(
  db: Database.Database,
  opts: { anio: number },
): WrappedHighlights {
  const desde = `${opts.anio}-01-01`;
  const hasta = `${opts.anio}-12-31`;

  const topRows = db
    .prepare(
      `SELECT s.id, s.nombre, s.apellido,
              strftime('%Y-%m', i.fecha_hora) AS mes,
              COUNT(*) AS cnt
       FROM ingresos i
       INNER JOIN socios s ON s.id = i.socio_id
       WHERE date(i.fecha_hora) BETWEEN ? AND ?
       GROUP BY mes, s.id
       ORDER BY mes, cnt DESC`,
    )
    .all(desde, hasta) as TopAsistenteRow[];

  const topAsistentesPorMes = buildTopPorMes(topRows);

  const ingresosFechas = db
    .prepare(
      `SELECT i.socio_id, s.nombre, s.apellido, date(i.fecha_hora) AS fecha
       FROM ingresos i
       INNER JOIN socios s ON s.id = i.socio_id
       WHERE date(i.fecha_hora) BETWEEN ? AND ?
       ORDER BY i.socio_id, fecha`,
    )
    .all(desde, hasta) as IngresoFechaRow[];

  const mejorRacha = calcularMejorRacha(ingresosFechas);

  const puntuales = db
    .prepare(
      `SELECT s.id AS socio_id, s.nombre, s.apellido,
              COUNT(m2.id) AS total_membresias,
              SUM(CASE
                WHEN NOT EXISTS (
                  SELECT 1 FROM membresias m1
                  WHERE m1.socio_id = m2.socio_id
                    AND m1.id <> m2.id
                    AND m1.fecha_vencimiento = (
                      SELECT MAX(m3.fecha_vencimiento) FROM membresias m3
                      WHERE m3.socio_id = m2.socio_id
                        AND m3.fecha_vencimiento < m2.fecha_vencimiento
                    )
                    AND m2.fecha_inicio > m1.fecha_vencimiento
                ) THEN 1 ELSE 0
              END) AS a_tiempo
       FROM socios s
       INNER JOIN membresias m2 ON m2.socio_id = s.id
       WHERE date(m2.fecha_inicio) BETWEEN ? AND ?
       GROUP BY s.id
       HAVING total_membresias >= 2 AND a_tiempo = total_membresias`,
    )
    .all(desde, hasta) as PuntualRow[];

  const pagaronSiempreATiempo = puntuales.map((r) => ({
    socio: { id: r.socio_id, nombre: r.nombre, apellido: r.apellido },
  }));

  const recuperados = (
    db
      .prepare(
        `SELECT DISTINCT s.id AS socio_id, s.nombre, s.apellido
         FROM membresias m2
         INNER JOIN membresias m1
           ON m1.socio_id = m2.socio_id
          AND m1.id <> m2.id
          AND m1.fecha_vencimiento < m2.fecha_inicio
         INNER JOIN socios s ON s.id = m2.socio_id
         WHERE date(m2.fecha_inicio) BETWEEN ? AND ?`,
      )
      .all(desde, hasta) as RecuperadoRow[]
  ).map((r) => ({
    socio: { id: r.socio_id, nombre: r.nombre, apellido: r.apellido },
  }));

  const totals = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ingresos WHERE date(fecha_hora) BETWEEN ? AND ?) AS total_ingresos,
         (SELECT COALESCE(SUM(precio_pagado), 0) FROM membresias WHERE date(fecha_inicio) BETWEEN ? AND ?) AS total_revenue,
         (SELECT COUNT(*) FROM socios WHERE activo = 1) AS socios_activos`,
    )
    .get(desde, hasta, desde, hasta) as {
    total_ingresos: number;
    total_revenue: number;
    socios_activos: number;
  };

  return {
    periodo: String(opts.anio),
    topAsistentesPorMes,
    mejorRacha,
    pagaronSiempreATiempo,
    recuperados,
    totalIngresos: totals.total_ingresos,
    totalRevenue: totals.total_revenue,
    sociosActivos: totals.socios_activos,
  };
}

function buildTopPorMes(rows: TopAsistenteRow[]): WrappedHighlights['topAsistentesPorMes'] {
  const byMes = new Map<string, WrappedHighlights['topAsistentesPorMes'][number]>();
  for (const r of rows) {
    let entry = byMes.get(r.mes);
    if (!entry) {
      entry = { mes: r.mes, asistentes: [] };
      byMes.set(r.mes, entry);
    }
    if (entry.asistentes.length < 10) {
      entry.asistentes.push({
        socio: { id: r.id, nombre: r.nombre, apellido: r.apellido },
        ingresos: r.cnt,
      });
    }
  }
  return [...byMes.values()];
}

function calcularMejorRacha(rows: IngresoFechaRow[]): WrappedHighlights['mejorRacha'] {
  if (rows.length === 0) return null;

  let bestSocio: SocioMini | null = null;
  let bestStreak = 0;

  let currentSocioId = -1;
  let currentStreak = 0;
  let lastDate = '';
  let currentSocio: SocioMini | null = null;

  for (const r of rows) {
    if (r.socio_id !== currentSocioId) {
      currentSocioId = r.socio_id;
      currentStreak = 1;
      lastDate = r.fecha;
      currentSocio = { id: r.socio_id, nombre: r.nombre, apellido: r.apellido };
    } else {
      if (r.fecha === lastDate) continue;
      const daysDiff = diffDays(lastDate, r.fecha);
      if (daysDiff === 1) {
        currentStreak++;
      } else {
        currentStreak = 1;
      }
      lastDate = r.fecha;
    }
    if (currentStreak > bestStreak) {
      bestStreak = currentStreak;
      bestSocio = currentSocio;
    }
  }

  if (!bestSocio || bestStreak < 2) return null;
  return { socio: bestSocio, dias: bestStreak };
}

function diffDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}
