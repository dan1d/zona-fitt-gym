import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import type { Result } from '@shared/types/ipc';
import { initDb } from './db/init';
import { closeDb, getDb } from './db/connection';
import { createAuthService } from './services/auth.service';
import { ElectronSessionStore } from './auth/electronStoreSession';
import { registerAuthIpc } from './ipc/auth.ipc';
import { registerSociosIpc } from './ipc/socios.ipc';
import { registerPlanesIpc } from './ipc/planes.ipc';
import { registerMembresiasIpc } from './ipc/membresias.ipc';
import { registerVencimientosIpc } from './ipc/vencimientos.ipc';
import { registerIngresosIpc } from './ipc/ingresos.ipc';
import { registerMetricasIpc } from './ipc/metricas.ipc';
import { registerSettingsIpc } from './ipc/settings.ipc';
import { registerReportesIpc } from './ipc/reportes.ipc';
import { registerPagosIpc } from './ipc/pagos.ipc';
import { registerDeudoresIpc } from './ipc/deudores.ipc';
import { registerSorteosIpc } from './ipc/sorteos.ipc';
import { registerWrappedIpc } from './ipc/wrapped.ipc';
import { registerBackupIpc } from './ipc/backup.ipc';
import { ElectronBackupTokenStore } from './auth/backupTokenStore';
import { startBackupScheduler, stopBackupScheduler } from './scheduler/backupScheduler';

const GDRIVE_CLIENT_ID = import.meta.env.MAIN_VITE_GDRIVE_CLIENT_ID ?? '';
const GDRIVE_CLIENT_SECRET = import.meta.env.MAIN_VITE_GDRIVE_CLIENT_SECRET ?? '';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0A0A0A',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow = win;
  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function registerIpc(): void {
  ipcMain.handle('app:ping', async (): Promise<Result<'pong'>> => {
    return { ok: true, data: 'pong' };
  });

  const db = getDb();
  const authService = createAuthService({
    db,
    sessionStore: new ElectronSessionStore(),
  });
  registerAuthIpc(ipcMain, authService);
  registerSociosIpc(ipcMain, db);
  registerPlanesIpc(ipcMain, db);
  registerMembresiasIpc(ipcMain, db);
  registerVencimientosIpc(ipcMain, db);
  registerIngresosIpc(ipcMain, db);
  registerMetricasIpc(ipcMain, db);
  registerSettingsIpc(ipcMain, db);
  registerReportesIpc(ipcMain, db);
  registerPagosIpc(ipcMain, db);
  registerDeudoresIpc(ipcMain, db);
  registerSorteosIpc(ipcMain, db);
  registerWrappedIpc(ipcMain, db);

  const backupTokenStore = new ElectronBackupTokenStore();
  const dbPath = join(app.getPath('userData'), 'zonafitt.db');
  registerBackupIpc(ipcMain, {
    clientId: GDRIVE_CLIENT_ID,
    clientSecret: GDRIVE_CLIENT_SECRET,
    tokenStore: backupTokenStore,
    dbPath,
    getWindow: () => mainWindow,
  });

  startBackupScheduler({
    clientId: GDRIVE_CLIENT_ID,
    clientSecret: GDRIVE_CLIENT_SECRET,
    tokenStore: backupTokenStore,
    dbPath,
  });
}

void app.whenReady().then(() => {
  initDb();
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  stopBackupScheduler();
  closeDb();
});
