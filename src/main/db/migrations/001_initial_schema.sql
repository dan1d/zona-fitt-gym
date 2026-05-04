-- 001_initial_schema.sql
-- Schema v1 — Zona Fitt Gym
-- Idempotente: todas las sentencias usan IF NOT EXISTS / OR IGNORE.

CREATE TABLE IF NOT EXISTS usuarios (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  username             TEXT NOT NULL UNIQUE,
  password_hash        TEXT NOT NULL,
  rol                  TEXT NOT NULL CHECK (rol IN ('admin', 'recepcionista')),
  activo               INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS planes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  duracion_dias INTEGER NOT NULL CHECK (duracion_dias > 0),
  precio        REAL NOT NULL CHECK (precio >= 0),
  activo        INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS socios (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre           TEXT NOT NULL,
  apellido         TEXT NOT NULL,
  dni              TEXT NOT NULL UNIQUE,
  telefono         TEXT,
  email            TEXT,
  fecha_nacimiento TEXT,
  observaciones    TEXT,
  activo           INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_socios_dni ON socios(dni);
CREATE INDEX IF NOT EXISTS idx_socios_apellido ON socios(apellido);

CREATE TABLE IF NOT EXISTS membresias (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  socio_id          INTEGER NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  plan_id           INTEGER NOT NULL REFERENCES planes(id),
  fecha_inicio      TEXT NOT NULL,
  fecha_vencimiento TEXT NOT NULL,
  precio_pagado     REAL NOT NULL CHECK (precio_pagado >= 0),
  metodo_pago       TEXT NOT NULL DEFAULT 'efectivo' CHECK (metodo_pago IN ('efectivo', 'transferencia', 'otro')),
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_membresias_socio ON membresias(socio_id);
CREATE INDEX IF NOT EXISTS idx_membresias_venc ON membresias(fecha_vencimiento);

CREATE TABLE IF NOT EXISTS ingresos (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  socio_id                  INTEGER NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  membresia_id              INTEGER REFERENCES membresias(id),
  metodo                    TEXT NOT NULL CHECK (metodo IN ('manual', 'dni', 'fingerprint')),
  fecha_hora                TEXT NOT NULL DEFAULT (datetime('now')),
  registrado_por_usuario_id INTEGER REFERENCES usuarios(id)
);

CREATE INDEX IF NOT EXISTS idx_ingresos_socio ON ingresos(socio_id);
CREATE INDEX IF NOT EXISTS idx_ingresos_fecha ON ingresos(fecha_hora);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('grace_period_dias', '10');
