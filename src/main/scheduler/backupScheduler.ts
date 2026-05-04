import type { BackupTokenStore } from '../auth/backupTokenStore';
import { restoreClient } from '../services/backupAuth.service';
import { prepareBackupFile, getBackupFilename, cleanupTempFile } from '../services/backup.service';
import { getBackupFolderId, uploadBackup, deleteOldBackups } from '../services/gdrive.service';
import { createGDriveClient } from '../services/gdriveAdapter.service';

const BACKUP_HOUR = 22;
const CHECK_INTERVAL_MS = 60_000;

let intervalId: ReturnType<typeof setInterval> | null = null;
let lastBackupDay: string | null = null;

export interface SchedulerDeps {
  clientId: string;
  clientSecret: string;
  tokenStore: BackupTokenStore;
  dbPath: string;
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function startBackupScheduler(deps: SchedulerDeps): void {
  if (intervalId) return;

  intervalId = setInterval(() => {
    void checkAndRunBackup(deps);
  }, CHECK_INTERVAL_MS);
}

export function stopBackupScheduler(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

async function checkAndRunBackup(deps: SchedulerDeps): Promise<void> {
  const now = new Date();
  const today = getBackupFilename(now).replace('.db', '');

  if (now.getHours() !== BACKUP_HOUR) return;
  if (lastBackupDay === today) return;
  if (!deps.tokenStore.isConnected()) return;

  const client = restoreClient(deps.clientId, deps.clientSecret, deps.tokenStore);
  if (!client) return;

  try {
    const os = await import('node:os');
    const path = await import('node:path');
    const Database = (await import('better-sqlite3')).default;

    const db = new Database(deps.dbPath, { readonly: true });
    const tempDir = path.join(os.tmpdir(), 'zonafitt-backup');
    const tempFile = prepareBackupFile(db, deps.dbPath, tempDir);
    db.close();

    try {
      const driveClient = createGDriveClient(client);
      const folderId = await getBackupFolderId(driveClient);
      const fileName = getBackupFilename(now);
      await uploadBackup(driveClient, tempFile, folderId, fileName);
      await deleteOldBackups(driveClient, folderId, 7);
      lastBackupDay = today;
      deps.onSuccess?.();
    } finally {
      cleanupTempFile(tempFile);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    deps.onError?.(msg);
  }
}
