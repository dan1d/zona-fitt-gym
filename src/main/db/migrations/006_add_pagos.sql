-- Partial payments: track individual payment records per membership
CREATE TABLE pagos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  membresia_id  INTEGER NOT NULL REFERENCES membresias(id) ON DELETE CASCADE,
  monto         REAL NOT NULL CHECK (monto > 0),
  metodo_pago   TEXT NOT NULL DEFAULT 'efectivo' CHECK (metodo_pago IN ('efectivo', 'transferencia', 'otro')),
  fecha_pago    TEXT NOT NULL DEFAULT (datetime('now')),
  nota          TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_pagos_membresia ON pagos(membresia_id);

-- Extend membresias for partial payment tracking
ALTER TABLE membresias ADD COLUMN saldo_pendiente REAL NOT NULL DEFAULT 0;
ALTER TABLE membresias ADD COLUMN fecha_limite_pago TEXT;
ALTER TABLE membresias ADD COLUMN cuotas_pactadas INTEGER NOT NULL DEFAULT 1;

-- Backfill: existing memberships are fully paid (saldo_pendiente stays 0)
-- and get a single pago record for historical consistency
INSERT INTO pagos (membresia_id, monto, metodo_pago, fecha_pago, created_at)
SELECT id, precio_pagado, metodo_pago, created_at, created_at
FROM membresias
WHERE precio_pagado > 0;
