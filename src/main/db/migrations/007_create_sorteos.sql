CREATE TABLE IF NOT EXISTS sorteos (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre            TEXT NOT NULL,
  tipo_premio       TEXT NOT NULL CHECK (tipo_premio IN ('membresia-gratis', 'descuento', 'bonificacion-mes', 'producto', 'custom')),
  canal             TEXT NOT NULL DEFAULT 'presencial' CHECK (canal IN ('tiktok', 'whatsapp', 'instagram', 'presencial')),
  config            TEXT NOT NULL DEFAULT '{}',
  estado            TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'activo', 'finalizado', 'cancelado')),
  ganador_socio_id  INTEGER REFERENCES socios(id),
  fecha_sorteo      TEXT,
  participantes     INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);

CREATE INDEX IF NOT EXISTS idx_sorteos_estado ON sorteos(estado);
CREATE INDEX IF NOT EXISTS idx_sorteos_fecha ON sorteos(fecha_sorteo);
