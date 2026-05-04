-- 003_seed_planes.sql
-- Siembra los 4 planes default. Los precios son placeholders (ARS); la admin
-- los edita desde la UI de Planes. INSERT OR IGNORE evita duplicar si ya existen.
-- No asumimos IDs — la admin puede borrar y recrear si quiere.

INSERT OR IGNORE INTO planes (nombre, duracion_dias, precio, activo) VALUES
  ('Mensual',    30,  15000, 1),
  ('Trimestral', 90,  40000, 1),
  ('Semestral', 180,  75000, 1),
  ('Anual',     365, 140000, 1);
