import type { ErrorCode } from './errors';
import type {
  BackupStatus,
  ImportBackupResult,
  CanalSorteo,
  CheckMembresiaResult,
  DashboardKPIs,
  DeudorRow,
  Ingreso,
  IngresoConSocio,
  Membresia,
  Pago,
  Plan,
  ReportePeriodo,
  Socio,
  SocioDetail,
  SorteoConGanador,
  SorteoConfig,
  SorteoParticipante,
  TipoPremio,
  Usuario,
  VencimientoRow,
  WrappedHighlights,
} from './models';
import type { SocioInput } from '../schemas/socio';
import type {
  CreateMembresiaInput,
  ListVencimientosInput,
  RenovarMembresiaInput,
} from '../schemas/membresia';
import type { RegistrarIngresoInput } from '../schemas/ingreso';

export type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

export interface PlanInputDto {
  nombre: string;
  duracionDias: number;
  precio: number;
}

export interface IpcApi {
  app: {
    ping: () => Promise<Result<'pong'>>;
  };
  auth: {
    login: (input: { username: string; password: string }) => Promise<Result<Usuario>>;
    logout: () => Promise<Result<undefined>>;
    currentUser: () => Promise<Result<Usuario | null>>;
    changePassword: (input: {
      userId: number;
      current: string;
      next: string;
    }) => Promise<Result<undefined>>;
  };
  socios: {
    create: (input: SocioInput) => Promise<Result<Socio>>;
    update: (input: { id: number; data: SocioInput }) => Promise<Result<Socio>>;
    get: (input: { id: number }) => Promise<Result<Socio | null>>;
    list: (input: { query?: string; includeInactive?: boolean }) => Promise<Result<Socio[]>>;
    deactivate: (input: { id: number }) => Promise<Result<undefined>>;
    detail: (input: { id: number }) => Promise<Result<SocioDetail | null>>;
  };
  planes: {
    list: (input?: { includeInactive?: boolean }) => Promise<Result<Plan[]>>;
    get: (input: { id: number }) => Promise<Result<Plan | null>>;
    create: (input: PlanInputDto) => Promise<Result<Plan>>;
    update: (input: { id: number; data: PlanInputDto }) => Promise<Result<Plan>>;
    toggleActive: (input: { id: number }) => Promise<Result<Plan>>;
  };
  membresias: {
    create: (input: CreateMembresiaInput) => Promise<Result<Membresia>>;
    renovar: (input: RenovarMembresiaInput) => Promise<Result<Membresia>>;
    getCurrent: (input: { socioId: number }) => Promise<Result<Membresia | null>>;
    history: (input: { socioId: number }) => Promise<Result<Membresia[]>>;
  };
  vencimientos: {
    list: (input?: Partial<ListVencimientosInput>) => Promise<Result<VencimientoRow[]>>;
  };
  ingresos: {
    checkStatus: (input: { socioId: number }) => Promise<Result<CheckMembresiaResult>>;
    registrar: (input: RegistrarIngresoInput) => Promise<Result<Ingreso>>;
    listHoy: () => Promise<Result<IngresoConSocio[]>>;
  };
  metricas: {
    dashboard: (input?: { hoy?: string }) => Promise<Result<DashboardKPIs>>;
  };
  settings: {
    get: (input: { key: string }) => Promise<Result<string | null>>;
    set: (input: { key: string; value: string }) => Promise<Result<undefined>>;
    getGracePeriod: () => Promise<Result<number>>;
  };
  reportes: {
    periodo: (input: { desde: string; hasta: string }) => Promise<Result<ReportePeriodo>>;
  };
  pagos: {
    create: (input: {
      membresiaId: number;
      monto: number;
      metodoPago?: 'efectivo' | 'transferencia' | 'otro';
      nota?: string;
    }) => Promise<Result<Pago>>;
    byMembresia: (input: { membresiaId: number }) => Promise<Result<Pago[]>>;
  };
  deudores: {
    list: () => Promise<Result<DeudorRow[]>>;
  };
  sorteos: {
    create: (input: {
      nombre: string;
      tipoPremio: TipoPremio;
      canal: CanalSorteo;
      config: SorteoConfig;
    }) => Promise<Result<SorteoConGanador>>;
    list: (input?: { estado?: string }) => Promise<Result<SorteoConGanador[]>>;
    get: (input: { id: number }) => Promise<Result<SorteoConGanador | null>>;
    eligible: () => Promise<Result<SorteoParticipante[]>>;
    run: (input: { id: number }) => Promise<Result<SorteoConGanador>>;
    cancel: (input: { id: number }) => Promise<Result<SorteoConGanador>>;
  };
  wrapped: {
    highlights: (input: { anio: number }) => Promise<Result<WrappedHighlights>>;
  };
  backup: {
    connect: () => Promise<Result<string>>;
    disconnect: () => Promise<Result<undefined>>;
    status: () => Promise<Result<BackupStatus>>;
    runNow: () => Promise<Result<undefined>>;
    import: () => Promise<Result<ImportBackupResult>>;
  };
}

declare global {
  interface Window {
    api: IpcApi;
  }
}
