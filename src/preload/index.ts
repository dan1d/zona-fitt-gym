import { contextBridge, ipcRenderer } from 'electron';
import type { IpcApi } from '@shared/types/ipc';

const api: IpcApi = {
  app: {
    ping: () => ipcRenderer.invoke('app:ping'),
  },
  auth: {
    login: (input) => ipcRenderer.invoke('auth:login', input),
    logout: () => ipcRenderer.invoke('auth:logout'),
    currentUser: () => ipcRenderer.invoke('auth:currentUser'),
    changePassword: (input) => ipcRenderer.invoke('auth:changePassword', input),
  },
  socios: {
    create: (input) => ipcRenderer.invoke('socios:create', input),
    update: (input) => ipcRenderer.invoke('socios:update', input),
    get: (input) => ipcRenderer.invoke('socios:get', input),
    list: (input) => ipcRenderer.invoke('socios:list', input),
    deactivate: (input) => ipcRenderer.invoke('socios:deactivate', input),
    detail: (input) => ipcRenderer.invoke('socios:detail', input),
  },
  planes: {
    list: (input) => ipcRenderer.invoke('planes:list', input ?? {}),
    get: (input) => ipcRenderer.invoke('planes:get', input),
    create: (input) => ipcRenderer.invoke('planes:create', input),
    update: (input) => ipcRenderer.invoke('planes:update', input),
    toggleActive: (input) => ipcRenderer.invoke('planes:toggleActive', input),
  },
  membresias: {
    create: (input) => ipcRenderer.invoke('membresias:create', input),
    renovar: (input) => ipcRenderer.invoke('membresias:renovar', input),
    getCurrent: (input) => ipcRenderer.invoke('membresias:getCurrent', input),
    history: (input) => ipcRenderer.invoke('membresias:history', input),
  },
  vencimientos: {
    list: (input) => ipcRenderer.invoke('vencimientos:list', input ?? {}),
  },
  ingresos: {
    checkStatus: (input) => ipcRenderer.invoke('ingresos:checkStatus', input),
    registrar: (input) => ipcRenderer.invoke('ingresos:registrar', input),
    listHoy: () => ipcRenderer.invoke('ingresos:listHoy'),
  },
  metricas: {
    dashboard: (input) => ipcRenderer.invoke('metricas:dashboard', input),
  },
  settings: {
    get: (input) => ipcRenderer.invoke('settings:get', input),
    set: (input) => ipcRenderer.invoke('settings:set', input),
    getGracePeriod: () => ipcRenderer.invoke('settings:getGracePeriod'),
  },
  reportes: {
    periodo: (input) => ipcRenderer.invoke('reportes:periodo', input),
  },
  pagos: {
    create: (input) => ipcRenderer.invoke('pagos:create', input),
    byMembresia: (input) => ipcRenderer.invoke('pagos:byMembresia', input),
  },
  deudores: {
    list: () => ipcRenderer.invoke('deudores:list'),
  },
  sorteos: {
    create: (input) => ipcRenderer.invoke('sorteos:create', input),
    list: (input) => ipcRenderer.invoke('sorteos:list', input ?? {}),
    get: (input) => ipcRenderer.invoke('sorteos:get', input),
    eligible: () => ipcRenderer.invoke('sorteos:eligible'),
    run: (input) => ipcRenderer.invoke('sorteos:run', input),
    cancel: (input) => ipcRenderer.invoke('sorteos:cancel', input),
  },
  wrapped: {
    highlights: (input) => ipcRenderer.invoke('wrapped:highlights', input),
  },
  backup: {
    connect: () => ipcRenderer.invoke('backup:connect'),
    disconnect: () => ipcRenderer.invoke('backup:disconnect'),
    status: () => ipcRenderer.invoke('backup:status'),
    runNow: () => ipcRenderer.invoke('backup:runNow'),
    import: () => ipcRenderer.invoke('backup:import'),
  },
};

try {
  contextBridge.exposeInMainWorld('api', api);
} catch (err) {
  console.error('preload: contextBridge.exposeInMainWorld failed', err);
  throw err;
}
