/**
 * Seed script — generates SQL and executes via sqlite3 CLI.
 * Populates the DB with 3 months of realistic gym data.
 *
 * Usage:  npx tsx scripts/seed.ts [--reset]
 */

process.env.TZ = 'America/Buenos_Aires';

import { faker } from '@faker-js/faker/locale/es';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// ── Config ────────────────────────────────────────────────────────
const SOCIOS_COUNT = 45;
const MONTHS_BACK = 3;
const INGRESO_PROB_PER_DAY = 0.55;
const PARTIAL_PAYMENT_PROB = 0.15;
const INACTIVE_SOCIO_PROB = 0.08;

// ── DB path ──────────────────────────────────────────────────────
const platform = os.platform();
let userDataDir: string;
if (platform === 'darwin') {
  userDataDir = path.join(os.homedir(), 'Library/Application Support/zona-fitt-gym');
} else if (platform === 'win32') {
  userDataDir = path.join(process.env['APPDATA'] ?? os.homedir(), 'zona-fitt-gym');
} else {
  userDataDir = path.join(os.homedir(), '.config/zona-fitt-gym');
}
const dbPath = path.join(userDataDir, 'zonafitt.db');

// ── Read existing planes via sqlite3 ─────────────────────────────
interface PlanRow {
  id: number;
  nombre: string;
  duracion_dias: number;
  precio: number;
}

function queryDb(sql: string): string {
  return execSync(`sqlite3 "${dbPath}" "${sql}"`, { encoding: 'utf-8' }).trim();
}

const planesRaw = queryDb(
  "SELECT id || '|' || nombre || '|' || duracion_dias || '|' || precio FROM planes WHERE activo = 1;",
);
if (!planesRaw) {
  console.error('No hay planes activos. Corré la app al menos una vez.');
  process.exit(1);
}
const planes: PlanRow[] = planesRaw.split('\n').map((line) => {
  const [id, nombre, dias, precio] = line.split('|');
  return { id: Number(id), nombre: nombre!, duracion_dias: Number(dias), precio: Number(precio) };
});

console.log(`📂 DB: ${dbPath}`);
console.log(
  `📋 Planes: ${planes.map((p) => `${p.nombre} (${p.duracion_dias}d, $${p.precio})`).join(', ')}`,
);

// ── Helpers ──────────────────────────────────────────────────────
// TZ=America/Buenos_Aires set above, so local Date methods return ARG time.
function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isoDateTime(d: Date): string {
  return `${isoDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomTime(base: Date): Date {
  const d = new Date(base);
  d.setHours(randomBetween(7, 22), randomBetween(0, 59), randomBetween(0, 59));
  return d;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function esc(s: string | null): string {
  if (s === null) return 'NULL';
  return `'${s.replace(/'/g, "''")}'`;
}

// ── Names ────────────────────────────────────────────────────────
const apellidos = [
  'González',
  'López',
  'Martínez',
  'Rodríguez',
  'García',
  'Fernández',
  'Díaz',
  'Pérez',
  'Romero',
  'Sosa',
  'Torres',
  'Ramírez',
  'Flores',
  'Benítez',
  'Acosta',
  'Medina',
  'Herrera',
  'Suárez',
  'Aguirre',
  'Gutiérrez',
  'Castro',
  'Ríos',
  'Ruiz',
  'Ortiz',
  'Morales',
  'Ledesma',
  'Juárez',
  'Figueroa',
  'Córdoba',
  'Villalba',
  'Paz',
  'Luna',
  'Cabrera',
  'Molina',
  'Sánchez',
  'Vargas',
  'Navarro',
  'Campos',
  'Giménez',
  'Rojas',
  'Peralta',
  'Domínguez',
  'Cáceres',
  'Palavecino',
  'Bulacio',
  'Ibáñez',
  'Contreras',
];

const nombresM = [
  'Juan',
  'Carlos',
  'Matías',
  'Lucas',
  'Nicolás',
  'Santiago',
  'Facundo',
  'Agustín',
  'Tomás',
  'Maximiliano',
  'Gonzalo',
  'Martín',
  'Lautaro',
  'Franco',
  'Ezequiel',
  'Brian',
  'Kevin',
  'Diego',
  'Ramiro',
  'Leandro',
];

const nombresF = [
  'María',
  'Lucía',
  'Valentina',
  'Camila',
  'Sofía',
  'Florencia',
  'Rocío',
  'Milagros',
  'Julieta',
  'Agustina',
  'Carolina',
  'Daniela',
  'Micaela',
  'Abril',
  'Martina',
  'Candela',
  'Brisa',
  'Celeste',
  'Yamila',
  'Pilar',
];

const metodosPagoW = [
  'efectivo',
  'efectivo',
  'efectivo',
  'transferencia',
  'transferencia',
  'otro',
] as const;

const observacionesPool = [
  'Lesión de rodilla, cuidado con sentadillas',
  'Entrena por las mañanas',
  'Viene con amigo/a',
  'Trabaja en turno noche, viene tarde',
  'Quiere bajar de peso',
  'Preparación para maratón',
  'Recomendado por socio existente',
];

// ── Date range ───────────────────────────────────────────────────
const now = new Date();
const seedStart = addDays(now, -MONTHS_BACK * 30);

console.log(`📅 Rango: ${isoDate(seedStart)} → ${isoDate(now)}`);
console.log(`👥 Generando ${SOCIOS_COUNT} socios...\n`);

// ── SQL generation ───────────────────────────────────────────────
const sql: string[] = [];
const doReset = process.argv.includes('--reset');

sql.push('PRAGMA foreign_keys = OFF;');
sql.push('BEGIN TRANSACTION;');

if (doReset) {
  sql.push('DELETE FROM ingresos;');
  sql.push('DELETE FROM pagos;');
  sql.push('DELETE FROM membresias;');
  sql.push('DELETE FROM socios WHERE id NOT IN (SELECT id FROM socios LIMIT 0);');
  // Keep admin but reset socios
  sql.push('DELETE FROM socios;');
}

const usedDnis = new Set<string>();
let socioCounter = 100; // start high to avoid conflicts
let membresiaCounter = 1000;
let pagoCounter = 1000;

interface MembresiaInfo {
  id: number;
  start: Date;
  end: Date;
}

for (let i = 0; i < SOCIOS_COUNT; i++) {
  socioCounter++;
  const isFemale = Math.random() > 0.55;
  const nombre = pick(isFemale ? nombresF : nombresM);
  const apellido = pick(apellidos);

  let dni: string;
  do {
    dni = String(randomBetween(20_000_000, 45_000_000));
  } while (usedDnis.has(dni));
  usedDnis.add(dni);

  const telefono = `381${randomBetween(2000000, 9999999)}`;
  const email =
    Math.random() > 0.3
      ? `${nombre
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')}.${apellido
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')}@${pick(['gmail.com', 'hotmail.com', 'yahoo.com.ar'])}`
      : null;
  const fechaNac = faker.date
    .birthdate({ min: 16, max: 55, mode: 'age' })
    .toISOString()
    .slice(0, 10);
  const observaciones = Math.random() > 0.8 ? pick(observacionesPool) : null;
  const activo = Math.random() > INACTIVE_SOCIO_PROB ? 1 : 0;

  const joinDate = faker.date.between({ from: seedStart, to: addDays(now, -14) });
  const joinDt = isoDateTime(joinDate);

  sql.push(
    `INSERT INTO socios (nombre, apellido, dni, telefono, email, fecha_nacimiento, observaciones, activo, created_at, updated_at) VALUES (${esc(nombre)}, ${esc(apellido)}, ${esc(dni)}, ${esc(telefono)}, ${esc(email)}, ${esc(fechaNac)}, ${esc(observaciones)}, ${activo}, ${esc(joinDt)}, ${esc(joinDt)});`,
  );

  // We need the real ROWID — use a variable approach with last_insert_rowid()
  // But sqlite3 CLI doesn't support variables well. Instead, we'll query by DNI.
  const socioRef = `(SELECT id FROM socios WHERE dni = ${esc(dni)})`;

  if (!activo) {
    console.log(`  ❌ ${apellido}, ${nombre} (DNI ${dni}) — inactivo`);
    continue;
  }

  // ── Membership chain ─────────────────────────────────────────
  let currentStart = new Date(joinDate);
  const membresiaInfos: MembresiaInfo[] = [];
  let membresiaCount = 0;

  while (currentStart < now) {
    membresiaCounter++;
    membresiaCount++;
    const plan = pick(planes);
    const startIso = isoDate(currentStart);
    const metodoPago = pick(metodosPagoW);
    const endDate = addDays(currentStart, plan.duracion_dias);
    const endIso = isoDate(endDate);
    const createdAt = isoDateTime(randomTime(currentStart));

    const isPartial = Math.random() < PARTIAL_PAYMENT_PROB;
    let precioPagado: number;
    let saldoPendiente: number;
    let cuotasPactadas: number;
    let fechaLimitePago: string | null;

    if (isPartial) {
      const fraccion = pick([0.3, 0.5, 0.6, 0.7]);
      precioPagado = Math.round(plan.precio * fraccion);
      saldoPendiente = plan.precio - precioPagado;
      cuotasPactadas = pick([2, 3]);
      fechaLimitePago = isoDate(addDays(currentStart, 15));
    } else {
      precioPagado = plan.precio;
      saldoPendiente = 0;
      cuotasPactadas = 1;
      fechaLimitePago = null;
    }

    sql.push(
      `INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado, metodo_pago, saldo_pendiente, fecha_limite_pago, cuotas_pactadas, created_at) VALUES (${socioRef}, ${plan.id}, ${esc(startIso)}, ${esc(endIso)}, ${precioPagado}, ${esc(metodoPago)}, ${saldoPendiente}, ${esc(fechaLimitePago)}, ${cuotasPactadas}, ${esc(createdAt)});`,
    );

    // Use a membresia ref via subquery
    const mRef = `(SELECT id FROM membresias WHERE socio_id = ${socioRef} AND fecha_inicio = ${esc(startIso)} AND plan_id = ${plan.id} ORDER BY id DESC LIMIT 1)`;

    // Initial pago
    if (precioPagado > 0) {
      sql.push(
        `INSERT INTO pagos (membresia_id, monto, metodo_pago, fecha_pago, nota, created_at) VALUES (${mRef}, ${precioPagado}, ${esc(metodoPago)}, ${esc(createdAt)}, NULL, ${esc(createdAt)});`,
      );
    }

    // Follow-up payment for partial
    if (isPartial && saldoPendiente > 0) {
      const paymentWindowDays = Math.min(plan.duracion_dias, 20);
      if (Math.random() < 0.7 && addDays(currentStart, paymentWindowDays) < now) {
        const payDate = addDays(currentStart, randomBetween(5, paymentWindowDays));
        const payDt = isoDateTime(randomTime(payDate));
        const payMetodo = pick(metodosPagoW);
        sql.push(
          `INSERT INTO pagos (membresia_id, monto, metodo_pago, fecha_pago, nota, created_at) VALUES (${mRef}, ${saldoPendiente}, ${esc(payMetodo)}, ${esc(payDt)}, NULL, ${esc(payDt)});`,
        );
        sql.push(
          `UPDATE membresias SET precio_pagado = precio_pagado + ${saldoPendiente}, saldo_pendiente = 0 WHERE id = ${mRef};`,
        );
      }
    }

    membresiaInfos.push({ id: membresiaCounter, start: currentStart, end: endDate });

    const daysGap = Math.random() < 0.7 ? 0 : randomBetween(1, 10);
    currentStart = addDays(endDate, daysGap);

    if (Math.random() < 0.15) break;
  }

  // ── Check-ins ──────────────────────────────────────────────────
  let ingresoCount = 0;
  for (const m of membresiaInfos) {
    let day = new Date(m.start);
    const endCapped = m.end < now ? m.end : now;

    while (day <= endCapped) {
      if (Math.random() < INGRESO_PROB_PER_DAY && day.getDay() !== 0) {
        ingresoCount++;
        const ingresoTime = randomTime(day);
        const metodo = Math.random() < 0.6 ? 'dni' : 'manual';
        const mRefIngreso = `(SELECT id FROM membresias WHERE socio_id = ${socioRef} AND fecha_inicio <= ${esc(isoDate(day))} AND fecha_vencimiento >= ${esc(isoDate(day))} ORDER BY id DESC LIMIT 1)`;
        sql.push(
          `INSERT INTO ingresos (socio_id, membresia_id, metodo, fecha_hora, registrado_por_usuario_id) VALUES (${socioRef}, ${mRefIngreso}, '${metodo}', ${esc(isoDateTime(ingresoTime))}, 1);`,
        );
      }
      day = addDays(day, 1);
    }
  }

  // Baja: if last membership expired > 30 days ago, deactivate the socio
  const lastEnd = membresiaInfos.length > 0 ? membresiaInfos[membresiaInfos.length - 1]!.end : null;
  const isBaja = lastEnd && addDays(lastEnd, 30) < now;
  if (isBaja) {
    sql.push(
      `UPDATE socios SET activo = 0, updated_at = ${esc(isoDateTime(addDays(lastEnd, 30)))} WHERE dni = ${esc(dni)};`,
    );
  }

  const status = isBaja ? '🚪' : membresiaInfos.length > 0 ? (lastEnd! >= now ? '✅' : '⏰') : '❌';
  console.log(
    `  ${status} ${apellido}, ${nombre} (DNI ${dni}) — ${membresiaCount} memb, ${ingresoCount} ingresos${isBaja ? ' [BAJA]' : ''}`,
  );
}

// ── Extra ingresos for today ────────────────────────────────────
// Generate 15-20 check-ins spread across gym hours (7am-10pm ARG)
const todayIngresoCount = randomBetween(15, 20);
const activeDnis = [...usedDnis];
console.log(`\n🏋️ Generando ${todayIngresoCount} ingresos de HOY...`);

for (let t = 0; t < todayIngresoCount; t++) {
  const todayDni = pick(activeDnis);
  const socioRefToday = `(SELECT id FROM socios WHERE dni = '${todayDni}' AND activo = 1)`;
  const hour = randomBetween(7, 21);
  const minute = randomBetween(0, 59);
  const second = randomBetween(0, 59);
  const todayStr = isoDate(now);
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  const fechaHora = `${todayStr} ${timeStr}`;
  const metodo = Math.random() < 0.6 ? 'dni' : 'manual';
  const mRefToday = `(SELECT id FROM membresias WHERE socio_id = ${socioRefToday} ORDER BY fecha_vencimiento DESC LIMIT 1)`;
  sql.push(
    `INSERT OR IGNORE INTO ingresos (socio_id, membresia_id, metodo, fecha_hora, registrado_por_usuario_id) SELECT ${socioRefToday}, ${mRefToday}, '${metodo}', '${fechaHora}', 1 WHERE ${socioRefToday} IS NOT NULL;`,
  );
}

sql.push('COMMIT;');
sql.push('PRAGMA foreign_keys = ON;');

// ── Write & execute ──────────────────────────────────────────────
const sqlFile = '/tmp/zonafitt_seed.sql';
writeFileSync(sqlFile, sql.join('\n'), 'utf-8');
console.log(`\n📝 SQL generado: ${sqlFile} (${sql.length} statements)`);

try {
  execSync(`sqlite3 "${dbPath}" < "${sqlFile}"`, { stdio: 'inherit' });
  console.log('✅ Seed ejecutado correctamente.');

  const counts = queryDb(
    "SELECT 'socios: ' || (SELECT COUNT(*) FROM socios) || ', membresias: ' || (SELECT COUNT(*) FROM membresias) || ', ingresos: ' || (SELECT COUNT(*) FROM ingresos) || ', pagos: ' || (SELECT COUNT(*) FROM pagos);",
  );
  console.log(`📊 ${counts}`);
} catch (err) {
  console.error('❌ Error ejecutando seed SQL:', err);
  process.exit(1);
}
