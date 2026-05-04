import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Socio } from '@shared/types/models';
import { socioSchema, type SocioInput } from '@shared/schemas/socio';
import { SQL_NOW } from '../utils/datetime';

interface SocioRow {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string | null;
  email: string | null;
  fecha_nacimiento: string | null;
  observaciones: string | null;
  activo: number;
  created_at: string;
  updated_at: string;
}

function fromRow(row: SocioRow): Socio {
  return {
    id: row.id,
    nombre: row.nombre,
    apellido: row.apellido,
    dni: row.dni,
    telefono: row.telefono,
    email: row.email,
    fechaNacimiento: row.fecha_nacimiento,
    observaciones: row.observaciones,
    activo: row.activo === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapUniqueError(err: unknown, dni: string): AppError {
  // better-sqlite3 lanza SqliteError con message "UNIQUE constraint failed: socios.dni"
  if (err instanceof Error && /UNIQUE constraint failed: socios\.dni/i.test(err.message)) {
    return new AppError('DUPLICATE_DNI', `Ya existe un socio con DNI ${dni}`);
  }
  /* c8 ignore next */
  return new AppError('INTERNAL', err instanceof Error ? err.message : 'Error interno');
}

export function createSocio(db: Database.Database, input: SocioInput): Socio {
  const data = socioSchema.parse(input);
  try {
    const res = db
      .prepare(
        `INSERT INTO socios (nombre, apellido, dni, telefono, email, fecha_nacimiento, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         RETURNING *`,
      )
      .get(
        data.nombre,
        data.apellido,
        data.dni,
        data.telefono,
        data.email,
        data.fechaNacimiento,
        data.observaciones,
      ) as SocioRow;
    return fromRow(res);
  } catch (err) {
    throw mapUniqueError(err, data.dni);
  }
}

export function getSocioById(db: Database.Database, id: number): Socio | null {
  const row = db.prepare('SELECT * FROM socios WHERE id = ?').get(id) as SocioRow | undefined;
  return row ? fromRow(row) : null;
}

export function findSocioByDni(db: Database.Database, dni: string): Socio | null {
  const row = db.prepare('SELECT * FROM socios WHERE dni = ?').get(dni) as SocioRow | undefined;
  return row ? fromRow(row) : null;
}

export interface ListSociosOptions {
  query?: string;
  includeInactive?: boolean;
}

export function listSocios(db: Database.Database, opts: ListSociosOptions): Socio[] {
  const where: string[] = [];
  const params: unknown[] = [];

  if (!opts.includeInactive) {
    where.push('activo = 1');
  }
  if (opts.query && opts.query.trim() !== '') {
    const q = `%${opts.query.trim().toLowerCase()}%`;
    where.push('(LOWER(apellido) LIKE ? OR LOWER(nombre) LIKE ? OR dni LIKE ?)');
    params.push(q, q, q);
  }

  const sql =
    `SELECT * FROM socios` +
    (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
    ` ORDER BY apellido COLLATE NOCASE ASC, nombre COLLATE NOCASE ASC`;

  const rows = db.prepare(sql).all(...params) as SocioRow[];
  return rows.map(fromRow);
}

export function updateSocio(db: Database.Database, id: number, input: SocioInput): Socio {
  const data = socioSchema.parse(input);
  try {
    const res = db
      .prepare(
        `UPDATE socios
         SET nombre = ?, apellido = ?, dni = ?, telefono = ?, email = ?,
             fecha_nacimiento = ?, observaciones = ?,
             updated_at = ${SQL_NOW}
         WHERE id = ?`,
      )
      .run(
        data.nombre,
        data.apellido,
        data.dni,
        data.telefono,
        data.email,
        data.fechaNacimiento,
        data.observaciones,
        id,
      );
    if (res.changes === 0) {
      throw new AppError('NOT_FOUND', `Socio ${id} no existe`);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw mapUniqueError(err, data.dni);
  }

  const updated = getSocioById(db, id);
  if (!updated) throw new AppError('NOT_FOUND', `Socio ${id} no existe`);
  return updated;
}

export function deactivateSocio(db: Database.Database, id: number): void {
  const res = db
    .prepare(`UPDATE socios SET activo = 0, updated_at = ${SQL_NOW} WHERE id = ?`)
    .run(id);
  if (res.changes === 0) {
    throw new AppError('NOT_FOUND', `Socio ${id} no existe`);
  }
}
