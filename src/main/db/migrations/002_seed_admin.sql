-- 002_seed_admin.sql
-- Siembra del usuario admin inicial.
-- Password: 'admin1234' — hasheada con bcrypt cost 12 (ver src/main/auth/password.ts).
-- must_change_password = 1 obliga al cambio en primer login.
-- INSERT OR IGNORE por defensa en profundidad (la UNIQUE de username ya protege).

INSERT OR IGNORE INTO usuarios (username, password_hash, rol, activo, must_change_password)
VALUES (
  'admin',
  '$2b$12$LAzr0ExeaTqVflaMOTCN1eiAp0G161Y9AEQMztdFTI09HAIHe5SnK',
  'admin',
  1,
  1
);
