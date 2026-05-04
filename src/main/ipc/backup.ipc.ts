import type { IpcMain, BrowserWindow } from 'electron';
import type { OAuth2Client } from 'google-auth-library';
import type { Result } from '@shared/types/ipc';
import type { BackupStatus, ImportBackupResult } from '@shared/types/models';
import type { BackupTokenStore } from '../auth/backupTokenStore';
import { safe } from './_result';
import {
  createOAuth2Client,
  getAuthUrl,
  exchangeCodeForTokens,
  restoreClient,
  startLoopbackServer,
  disconnect as disconnectAuth,
} from '../services/backupAuth.service';
import { prepareBackupFile, getBackupFilename, cleanupTempFile } from '../services/backup.service';
import { getBackupFolderId, uploadBackup, deleteOldBackups } from '../services/gdrive.service';
import { createGDriveClient } from '../services/gdriveAdapter.service';
import { importBackupFile } from '../services/importBackup.service';
import { AppError } from '@shared/types/errors';

export interface BackupIpcDeps {
  clientId: string;
  clientSecret: string;
  tokenStore: BackupTokenStore;
  dbPath: string;
  getWindow: () => BrowserWindow | null;
}

export interface BackupHandlers {
  'backup:connect': (input: unknown) => Promise<Result<string>>;
  'backup:disconnect': (input: unknown) => Promise<Result<undefined>>;
  'backup:status': (input: unknown) => Promise<Result<BackupStatus>>;
  'backup:runNow': (input: unknown) => Promise<Result<undefined>>;
  'backup:import': (input: unknown) => Promise<Result<ImportBackupResult>>;
}

let lastBackupDate: string | null = null;
let lastBackupResult: 'success' | 'error' | null = null;
let lastBackupError: string | null = null;

export function resetBackupState(): void {
  lastBackupDate = null;
  lastBackupResult = null;
  lastBackupError = null;
}

export function createBackupHandlers(deps: BackupIpcDeps): BackupHandlers {
  const { clientId, clientSecret, tokenStore, dbPath } = deps;

  return {
    'backup:connect': safe(async () => {
      const client = createOAuth2Client(clientId, clientSecret);
      const authUrl = getAuthUrl(client);

      const codePromise = startLoopbackServer();

      const { shell } = await import('electron');
      void shell.openExternal(authUrl);

      const code = await codePromise;
      const email = await exchangeCodeForTokens(client, code, tokenStore);
      return email ?? 'connected';
    }),

    'backup:disconnect': safe(async () => {
      disconnectAuth(tokenStore);
      resetBackupState();
      return undefined;
    }),

    'backup:status': safe(async () => {
      const tokens = tokenStore.getTokens();
      return {
        connected: tokenStore.isConnected(),
        email: tokens.email,
        lastBackupDate,
        lastBackupResult,
        lastBackupError,
      };
    }),

    'backup:runNow': safe(async () => {
      const client = restoreClient(clientId, clientSecret, tokenStore);
      if (!client) {
        throw new AppError('BACKUP_NOT_CONNECTED', 'Google Drive no está conectado');
      }

      try {
        await runBackup(client, dbPath);
        lastBackupDate = new Date().toISOString();
        lastBackupResult = 'success';
        lastBackupError = null;
      } catch (err) {
        lastBackupDate = new Date().toISOString();
        lastBackupResult = 'error';
        lastBackupError = err instanceof Error ? err.message : 'Error desconocido';
        throw new AppError('BACKUP_FAILED', lastBackupError);
      }
      return undefined;
    }),

    'backup:import': safe(async () => {
      const { dialog } = await import('electron');
      const win = deps.getWindow();
      const dialogResult = await dialog.showOpenDialog(win ?? {}, {
        title: 'Importar backup de Zona Fitt',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
        properties: ['openFile'],
      });

      if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
        return { success: false, error: 'Importación cancelada' };
      }

      const filePath = dialogResult.filePaths[0]!;
      const path = await import('node:path');
      const { app } = await import('electron');
      const backupDir = path.join(app.getPath('userData'), 'backups');

      const result = importBackupFile(filePath, dbPath, backupDir);
      if (!result.success) {
        throw new AppError('IMPORT_FAILED', result.error ?? 'Error al importar backup');
      }
      return result;
    }),
  };
}

async function runBackup(client: OAuth2Client, dbPath: string): Promise<void> {
  const os = await import('node:os');
  const path = await import('node:path');
  const Database = (await import('better-sqlite3')).default;

  const db = new Database(dbPath, { readonly: true });
  const tempDir = path.join(os.tmpdir(), 'zonafitt-backup');
  const tempFile = prepareBackupFile(db, dbPath, tempDir);
  db.close();

  try {
    const driveClient = createGDriveClient(client);
    const folderId = await getBackupFolderId(driveClient);
    const fileName = getBackupFilename();
    await uploadBackup(driveClient, tempFile, folderId, fileName);
    await deleteOldBackups(driveClient, folderId, 7);
  } finally {
    cleanupTempFile(tempFile);
  }
}

export function registerBackupIpc(ipcMain: IpcMain, deps: BackupIpcDeps): void {
  const handlers = createBackupHandlers(deps);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
