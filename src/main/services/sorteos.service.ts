import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type {
  CanalSorteo,
  EstadoSorteo,
  Sorteo,
  SorteoConGanador,
  SorteoConfig,
  SorteoParticipante,
  TipoPremio,
} from '@shared/types/models';
import { createMembresia } from './membresias.service';
import { todayARG, SQL_NOW } from '../utils/datetime';

interface SorteoRow {
  id: number;
  nombre: string;
  tipo_premio: TipoPremio;
  canal: CanalSorteo;
  config: string;
  estado: EstadoSorteo;
  ganador_socio_id: number | null;
  fecha_sorteo: string | null;
  participantes: number;
  created_at: string;
}

interface SorteoJoinRow extends SorteoRow {
  ganador_nombre: string | null;
  ganador_apellido: string | null;
}

function fromRow(r: SorteoJoinRow): SorteoConGanador {
  return {
    id: r.id,
    nombre: r.nombre,
    tipoPremio: r.tipo_premio,
    canal: r.canal,
    config: JSON.parse(r.config) as SorteoConfig,
    estado: r.estado,
    ganadorSocioId: r.ganador_socio_id,
    fechaSorteo: r.fecha_sorteo,
    participantes: r.participantes,
    createdAt: r.created_at,
    ganadorNombre: r.ganador_nombre,
    ganadorApellido: r.ganador_apellido,
  };
}

const SELECT_WITH_GANADOR = `
  s.id, s.nombre, s.tipo_premio, s.canal, s.config, s.estado,
  s.ganador_socio_id, s.fecha_sorteo, s.participantes, s.created_at,
  so.nombre AS ganador_nombre, so.apellido AS ganador_apellido
FROM sorteos s
LEFT JOIN socios so ON so.id = s.ganador_socio_id`;

interface EligibleRow {
  socio_id: number;
  nombre: string;
  apellido: string;
  dni: string;
  plan_nombre: string;
}

export interface CreateSorteoInput {
  nombre: string;
  tipoPremio: TipoPremio;
  canal: CanalSorteo;
  config: SorteoConfig;
}

export function createSorteo(db: Database.Database, input: CreateSorteoInput): SorteoConGanador {
  if (!input.nombre.trim()) {
    throw new AppError('VALIDATION', 'El nombre del sorteo es obligatorio');
  }

  const configJson = JSON.stringify(input.config);

  const res = db
    .prepare(
      `INSERT INTO sorteos (nombre, tipo_premio, canal, config, estado, created_at)
       VALUES (?, ?, ?, ?, 'activo', ${SQL_NOW})`,
    )
    .run(input.nombre.trim(), input.tipoPremio, input.canal, configJson);

  return getSorteoById(db, Number(res.lastInsertRowid))!;
}

export function getSorteoById(db: Database.Database, id: number): SorteoConGanador | null {
  const row = db.prepare(`SELECT ${SELECT_WITH_GANADOR} WHERE s.id = ?`).get(id) as
    | SorteoJoinRow
    | undefined;
  return row ? fromRow(row) : null;
}

export function listSorteos(
  db: Database.Database,
  filters?: { estado?: EstadoSorteo },
): SorteoConGanador[] {
  if (filters?.estado) {
    return (
      db
        .prepare(`SELECT ${SELECT_WITH_GANADOR} WHERE s.estado = ? ORDER BY s.created_at DESC`)
        .all(filters.estado) as SorteoJoinRow[]
    ).map(fromRow);
  }
  return (
    db.prepare(`SELECT ${SELECT_WITH_GANADOR} ORDER BY s.created_at DESC`).all() as SorteoJoinRow[]
  ).map(fromRow);
}

export function getEligibleParticipants(db: Database.Database): SorteoParticipante[] {
  const hoy = todayARG();
  const rows = db
    .prepare(
      `SELECT s.id AS socio_id, s.nombre, s.apellido, s.dni, p.nombre AS plan_nombre
       FROM socios s
       JOIN membresias m ON m.socio_id = s.id
       JOIN planes p ON p.id = m.plan_id
       WHERE s.activo = 1
         AND m.fecha_vencimiento >= ?
         AND m.saldo_pendiente = 0
         AND m.id = (
           SELECT m2.id FROM membresias m2
           WHERE m2.socio_id = s.id
           ORDER BY m2.fecha_vencimiento DESC LIMIT 1
         )
       ORDER BY s.apellido, s.nombre`,
    )
    .all(hoy) as EligibleRow[];

  return rows.map((r) => ({
    socioId: r.socio_id,
    nombre: r.nombre,
    apellido: r.apellido,
    dni: r.dni,
    planNombre: r.plan_nombre,
  }));
}

export function runSorteo(db: Database.Database, sorteoId: number): SorteoConGanador {
  const sorteo = getSorteoById(db, sorteoId);
  if (!sorteo) {
    throw new AppError('NOT_FOUND', `Sorteo ${sorteoId} no existe`);
  }
  if (sorteo.estado !== 'activo') {
    throw new AppError('VALIDATION', 'Solo se pueden sortear sorteos en estado activo');
  }

  const participants = getEligibleParticipants(db);
  if (participants.length === 0) {
    throw new AppError('VALIDATION', 'No hay socios elegibles para el sorteo');
  }

  const winnerIdx = Math.floor(Math.random() * participants.length);
  const winner = participants[winnerIdx]!;

  db.transaction(() => {
    db.prepare(
      `UPDATE sorteos SET estado = 'finalizado', ganador_socio_id = ?, fecha_sorteo = ${SQL_NOW}, participantes = ? WHERE id = ?`,
    ).run(winner.socioId, participants.length, sorteoId);

    applyReward(db, sorteo, winner.socioId);
  })();

  return getSorteoById(db, sorteoId)!;
}

function applyReward(db: Database.Database, sorteo: Sorteo, ganadorId: number): void {
  const config = sorteo.config;
  switch (config.tipo) {
    case 'membresia-gratis':
      createMembresia(db, {
        socioId: ganadorId,
        planId: config.planId,
        precioPagado: 0,
        metodoPago: 'otro',
      });
      break;
    case 'bonificacion-mes':
      createMembresia(db, {
        socioId: ganadorId,
        planId: config.planId,
        precioPagado: 0,
        metodoPago: 'otro',
      });
      break;
    case 'descuento':
    case 'producto':
    case 'custom':
      break;
  }
}

export function cancelSorteo(db: Database.Database, sorteoId: number): SorteoConGanador {
  const sorteo = getSorteoById(db, sorteoId);
  if (!sorteo) {
    throw new AppError('NOT_FOUND', `Sorteo ${sorteoId} no existe`);
  }
  if (sorteo.estado === 'finalizado') {
    throw new AppError('VALIDATION', 'No se puede cancelar un sorteo ya finalizado');
  }

  db.prepare(`UPDATE sorteos SET estado = 'cancelado' WHERE id = ?`).run(sorteoId);
  return getSorteoById(db, sorteoId)!;
}
