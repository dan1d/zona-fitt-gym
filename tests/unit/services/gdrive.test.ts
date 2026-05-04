import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getBackupFolderId,
  uploadBackup,
  listBackupFiles,
  deleteOldBackups,
  type GDriveClient,
  type DriveFile,
} from '../../../src/main/services/gdrive.service';

function makeMockClient(overrides: Partial<GDriveClient> = {}): GDriveClient {
  return {
    listFiles: vi.fn().mockResolvedValue([]),
    createFolder: vi.fn().mockResolvedValue('new-folder-id'),
    uploadFile: vi.fn().mockResolvedValue('new-file-id'),
    deleteFile: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('gdriveService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 4)); // May 4, 2026
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('getBackupFolderId', () => {
    it('returns existing folder id when zonafitt/db path exists', async () => {
      const client = makeMockClient({
        listFiles: vi
          .fn()
          .mockResolvedValueOnce([{ id: 'zonafitt-id', name: 'zonafitt' }])
          .mockResolvedValueOnce([{ id: 'db-folder-id', name: 'db' }]),
      });

      const id = await getBackupFolderId(client);
      expect(id).toBe('db-folder-id');
    });

    it('creates zonafitt folder when it does not exist', async () => {
      const client = makeMockClient({
        listFiles: vi
          .fn()
          .mockResolvedValueOnce([]) // no zonafitt folder
          .mockResolvedValueOnce([]), // no db folder
        createFolder: vi
          .fn()
          .mockResolvedValueOnce('new-zonafitt-id')
          .mockResolvedValueOnce('new-db-id'),
      });

      const id = await getBackupFolderId(client);
      expect(id).toBe('new-db-id');
      expect(client.createFolder).toHaveBeenCalledWith('zonafitt', 'root');
      expect(client.createFolder).toHaveBeenCalledWith('db', 'new-zonafitt-id');
    });

    it('creates only db folder when zonafitt exists but db does not', async () => {
      const client = makeMockClient({
        listFiles: vi
          .fn()
          .mockResolvedValueOnce([{ id: 'zonafitt-id', name: 'zonafitt' }])
          .mockResolvedValueOnce([]), // no db folder
        createFolder: vi.fn().mockResolvedValueOnce('new-db-id'),
      });

      const id = await getBackupFolderId(client);
      expect(id).toBe('new-db-id');
      expect(client.createFolder).toHaveBeenCalledTimes(1);
      expect(client.createFolder).toHaveBeenCalledWith('db', 'zonafitt-id');
    });
  });

  describe('uploadBackup', () => {
    it('uploads file with correct name and parent folder', async () => {
      const client = makeMockClient({
        uploadFile: vi.fn().mockResolvedValue('uploaded-id'),
      });

      const id = await uploadBackup(client, '/tmp/backup.db', 'folder-id', '2026-05-04.db');
      expect(id).toBe('uploaded-id');
      expect(client.uploadFile).toHaveBeenCalledWith(
        '/tmp/backup.db',
        '2026-05-04.db',
        'folder-id',
      );
    });

    it('overwrites existing file with same name', async () => {
      const client = makeMockClient({
        listFiles: vi.fn().mockResolvedValue([{ id: 'old-file-id', name: '2026-05-04.db' }]),
        uploadFile: vi.fn().mockResolvedValue('new-file-id'),
      });

      const id = await uploadBackup(client, '/tmp/backup.db', 'folder-id', '2026-05-04.db');
      expect(client.deleteFile).toHaveBeenCalledWith('old-file-id');
      expect(id).toBe('new-file-id');
    });
  });

  describe('listBackupFiles', () => {
    it('returns files from the folder', async () => {
      const files: DriveFile[] = [
        { id: '1', name: '2026-05-04.db' },
        { id: '2', name: '2026-05-03.db' },
      ];
      const client = makeMockClient({
        listFiles: vi.fn().mockResolvedValue(files),
      });

      const result = await listBackupFiles(client, 'folder-id');
      expect(result).toEqual(files);
    });
  });

  describe('deleteOldBackups', () => {
    it('deletes files older than retainDays', async () => {
      const files: DriveFile[] = [
        { id: '1', name: '2026-05-04.db' }, // today
        { id: '2', name: '2026-05-03.db' }, // 1 day ago
        { id: '3', name: '2026-04-26.db' }, // 8 days ago — should delete
        { id: '4', name: '2026-04-25.db' }, // 9 days ago — should delete
      ];
      const client = makeMockClient({
        listFiles: vi.fn().mockResolvedValue(files),
      });

      const deleted = await deleteOldBackups(client, 'folder-id', 7);
      expect(deleted).toBe(2);
      expect(client.deleteFile).toHaveBeenCalledWith('3');
      expect(client.deleteFile).toHaveBeenCalledWith('4');
      expect(client.deleteFile).not.toHaveBeenCalledWith('1');
      expect(client.deleteFile).not.toHaveBeenCalledWith('2');
    });

    it('does not delete anything when all files are within retainDays', async () => {
      const files: DriveFile[] = [
        { id: '1', name: '2026-05-04.db' },
        { id: '2', name: '2026-05-01.db' },
      ];
      const client = makeMockClient({
        listFiles: vi.fn().mockResolvedValue(files),
      });

      const deleted = await deleteOldBackups(client, 'folder-id', 7);
      expect(deleted).toBe(0);
      expect(client.deleteFile).not.toHaveBeenCalled();
    });

    it('skips files with unparseable names', async () => {
      const files: DriveFile[] = [
        { id: '1', name: '2026-05-04.db' },
        { id: '2', name: 'random-file.txt' },
        { id: '3', name: '2026-04-20.db' }, // 14 days ago — delete
      ];
      const client = makeMockClient({
        listFiles: vi.fn().mockResolvedValue(files),
      });

      const deleted = await deleteOldBackups(client, 'folder-id', 7);
      expect(deleted).toBe(1);
      expect(client.deleteFile).toHaveBeenCalledWith('3');
      expect(client.deleteFile).not.toHaveBeenCalledWith('2');
    });

    it('returns 0 when folder is empty', async () => {
      const client = makeMockClient();
      const deleted = await deleteOldBackups(client, 'folder-id', 7);
      expect(deleted).toBe(0);
    });
  });
});
