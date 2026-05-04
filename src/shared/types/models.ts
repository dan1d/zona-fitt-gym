/**
 * Modelos de dominio compartidos entre main y renderer.
 * Mantener en sync con las migraciones SQL (src/main/db/migrations/).
 */

export type Rol = 'admin' | 'recepcionista';

export interface Usuario {
  id: number;
  username: string;
  rol: Rol;
  activo: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Variante interna del main process — incluye el hash, nunca cruza IPC. */
export interface UsuarioWithHash extends Usuario {
  passwordHash: string;
}

export interface Socio {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: string | null;
  observaciones: string | null;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Input del CRUD — lo que el form envía y lo que el service acepta. */
export interface SocioInput {
  nombre: string;
  apellido: string;
  dni: string;
  telefono?: string | null;
  email?: string | null;
  fechaNacimiento?: string | null;
  observaciones?: string | null;
}

export interface Plan {
  id: number;
  nombre: string;
  duracionDias: number;
  precio: number;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanInput {
  nombre: string;
  duracionDias: number;
  precio: number;
}

/**
 * Estado calculado de la membresía respecto a la fecha actual.
 * - vigente: fecha_vencimiento >= hoy + horizonte (no urge)
 * - por-vencer: fecha_vencimiento en [hoy, hoy + horizonte]
 * - vencida: fecha_vencimiento < hoy
 */
export type MembresiaEstado = 'vigente' | 'por-vencer' | 'vencida';

export interface Membresia {
  id: number;
  socioId: number;
  planId: number;
  fechaInicio: string;
  fechaVencimiento: string;
  precioPagado: number;
  metodoPago: MetodoPago;
  saldoPendiente: number;
  fechaLimitePago: string | null;
  cuotasPactadas: number;
  createdAt: string;
}

export interface Pago {
  id: number;
  membresiaId: number;
  monto: number;
  metodoPago: MetodoPago;
  fechaPago: string;
  nota: string | null;
  createdAt: string;
}

export interface MembresiaInput {
  socioId: number;
  planId: number;
  fechaInicio: string;
  precioPagado: number;
  metodoPago?: MetodoPago;
}

/** Fila del listado de vencimientos: socio + su membresía más reciente + estado. */
export interface VencimientoRow {
  socio: Socio;
  membresia: Membresia | null;
  plan: Plan | null;
  estado: MembresiaEstado;
  diasRestantes: number;
}

/** Método de pago de la membresía. */
export type MetodoPago = 'efectivo' | 'transferencia' | 'otro';

/** Método de registro del ingreso. 'fingerprint' queda reservado para futuro. */
export type IngresoMetodo = 'manual' | 'dni' | 'fingerprint';

export interface Ingreso {
  id: number;
  socioId: number;
  membresiaId: number | null;
  metodo: IngresoMetodo;
  fechaHora: string;
  registradoPorUsuarioId: number | null;
}

/** Fila del listado "ingresos de hoy" — incluye datos del socio para render directo. */
export interface IngresoConSocio extends Ingreso {
  socioNombre: string;
  socioApellido: string;
  socioDni: string;
}

/**
 * Estado de membresía para el flujo de entrada. Más granular que MembresiaEstado
 * porque "sin-membresia" y "vencida" requieren UX diferente en recepción.
 */
export type EstadoIngreso = 'vigente' | 'vencida' | 'sin-membresia' | 'socio-inactivo';

export interface CheckMembresiaResult {
  socio: Socio | null;
  membresia: Membresia | null;
  plan: Plan | null;
  estado: EstadoIngreso;
  diasVencida: number;
}

/** KPIs agregados para el dashboard. Todos los counts/sums vienen de SQL agg. */
export interface DashboardKPIs {
  // Socios
  sociosActivos: number;
  sociosNuevosMes: number;
  // Membresías
  membresiasVigentes: number;
  vencenEstaSemana: number;
  sociosConDeuda: number;
  // Actividad
  ingresosHoy: number;
  ingresosSemana: number;
  promedioDiarioSemana: number;
  // Dinero
  revenueMes: number;
  revenueMesAnterior: number;
  /** null si revenueMesAnterior === 0 (evita divide-by-zero). */
  revenuePctChange: number | null;
  // Insights
  planMasPopular: { nombre: string; count: number } | null;
  /** 0–100. Definición: socios con membresía vencida hace ≥7 días que renovaron / total de vencidas. */
  tasaRenovacionPct: number;
  // Charts
  monthlyTrend: { mes: string; ingresos: number; revenue: number }[];
  // Feed
  recentActivity: {
    tipo: 'ingreso' | 'pago' | 'alta';
    socio: string;
    detalle: string;
    fecha: string;
  }[];
  recentCheckIns: { socio: string; hora: string; dni: string }[];
}

/** Highlights estilo Spotify Wrapped para el gym. */
export interface WrappedHighlights {
  periodo: string;
  topAsistentesPorMes: {
    mes: string;
    asistentes: { socio: { id: number; nombre: string; apellido: string }; ingresos: number }[];
  }[];
  mejorRacha: { socio: { id: number; nombre: string; apellido: string }; dias: number } | null;
  pagaronSiempreATiempo: { socio: { id: number; nombre: string; apellido: string } }[];
  recuperados: { socio: { id: number; nombre: string; apellido: string } }[];
  totalIngresos: number;
  totalRevenue: number;
  sociosActivos: number;
}

/** Estado de deuda del socio respecto al grace period. */
export type EstadoDeuda = 'grace' | 'moroso';

/** Estado de deuda del socio respecto al grace period y pagos parciales. */
export type MotivoDeuda = 'vencida' | 'saldo-pendiente' | 'ambos';

/** Fila de la vista de deudores. */
export interface DeudorRow {
  socio: Socio;
  plan: Plan | null;
  membresiaId: number;
  fechaVencimiento: string;
  diasAtraso: number;
  estado: EstadoDeuda;
  ultimoPago: number;
  ultimoIngreso: string | null;
  saldoPendiente: number;
  fechaLimitePago: string | null;
  motivoDeuda: MotivoDeuda;
}

/** Reporte de período con KPIs + comparativa delta vs período anterior. */
export interface ReportePeriodo {
  desde: string;
  hasta: string;
  altas: number;
  bajas: number;
  retenidos: number;
  ingresosTotal: number;
  revenueTotal: number;
  revenueEfectivo: number;
  revenueTransferencia: number;
  revenueOtro: number;
  pagaronATiempo: number;
  totalVencidos: number;
  delta: {
    altas: number | null;
    bajas: number | null;
    revenueTotal: number | null;
    ingresosTotal: number | null;
  };
  ingresosPorDia: { fecha: string; ingresos: number; revenue: number }[];
}

/** Tipo de premio del sorteo. */
export type TipoPremio =
  | 'membresia-gratis'
  | 'descuento'
  | 'bonificacion-mes'
  | 'producto'
  | 'custom';

/** Canal donde se difunde el sorteo. */
export type CanalSorteo = 'tiktok' | 'whatsapp' | 'instagram' | 'presencial';

/** Estado del sorteo. */
export type EstadoSorteo = 'borrador' | 'activo' | 'finalizado' | 'cancelado';

/** Config JSON por tipo de premio. */
export type SorteoConfig =
  | { tipo: 'membresia-gratis'; planId: number }
  | { tipo: 'descuento'; porcentaje: number }
  | { tipo: 'bonificacion-mes'; planId: number }
  | { tipo: 'producto'; descripcion: string }
  | { tipo: 'custom'; descripcion: string };

export interface Sorteo {
  id: number;
  nombre: string;
  tipoPremio: TipoPremio;
  canal: CanalSorteo;
  config: SorteoConfig;
  estado: EstadoSorteo;
  ganadorSocioId: number | null;
  fechaSorteo: string | null;
  participantes: number;
  createdAt: string;
}

/** Sorteo con datos del ganador incluidos para render directo. */
export interface SorteoConGanador extends Sorteo {
  ganadorNombre: string | null;
  ganadorApellido: string | null;
}

/** Participante elegible: socio al día. */
export interface SorteoParticipante {
  socioId: number;
  nombre: string;
  apellido: string;
  dni: string;
  planNombre: string;
}

/** Fila enriquecida del historial de pagos — membresia + nombre del plan. */
export interface PagoRow {
  id: number;
  planNombre: string | null;
  planPrecioActual: number | null;
  fechaInicio: string;
  fechaVencimiento: string;
  precioPagado: number;
  metodoPago: MetodoPago;
  createdAt: string;
}

/** Estado de conexión y último backup de Google Drive. */
export interface BackupStatus {
  connected: boolean;
  email: string | null;
  lastBackupDate: string | null;
  lastBackupResult: 'success' | 'error' | null;
  lastBackupError: string | null;
}

/** Resultado de importar un archivo de backup. */
export interface ImportBackupResult {
  success: boolean;
  backupPath?: string;
  error?: string;
}

/** Detalle completo de un socio para la página /socios/:id. */
export interface SocioDetail {
  socio: Socio;
  membresiaActual: Membresia | null;
  planActual: Plan | null;
  estado: EstadoIngreso;
  diasVencida: number;
  totalPagado: number;
  /** ISO YYYY-MM-DD — primera fecha_inicio de membresías, o socios.created_at si nunca tuvo. */
  socioDesde: string;
  cantidadMembresias: number;
  /** ISO datetime del último ingreso, o null si nunca vino. */
  ultimoIngreso: string | null;
  ingresosUltimos30Dias: number;
  historialPagos: PagoRow[];
  historialIngresos: Ingreso[];
}
