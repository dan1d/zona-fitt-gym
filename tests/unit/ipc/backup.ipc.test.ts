import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryBackupTokenStore } from '../../../src/main/auth/backupTokenStore';
import {
  createBackupHandlers,
  resetBackupState,
  type BackupIpcDeps,
} from '../../../src/main/ipc/backup.ipc';

function makeDeps(overrides: Partial<BackupIpcDeps> = {}): BackupIpcDeps {
  return {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    tokenStore: new InMemoryBackupTokenStore(),
    dbPath: '/tmp/test.db',
    getWindow: () => null,
    ...overrides,
  };
}

describe('backup IPC handlers', () => {
  beforeEach(() => {
    resetBackupState();
  });

  describe('backup:status', () => {
    it('returns disconnected status when no tokens', async () => {
      const deps = makeDeps();
      const handlers = createBackupHandlers(deps);

      const res = await handlers['backup:status'](undefined);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.connected).toBe(false);
        expect(res.data.email).toBeNull();
        expect(res.data.lastBackupDate).toBeNull();
      }
    });

    it('returns connected status when tokens exist', async () => {
      const tokenStore = new InMemoryBackupTokenStore();
      tokenStore.setTokens({
        refreshToken: 'token',
        email: 'test@gmail.com',
      });
      const deps = makeDeps({ tokenStore });
      const handlers = createBackupHandlers(deps);

      const res = await handlers['backup:status'](undefined);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.connected).toBe(true);
        expect(res.data.email).toBe('test@gmail.com');
      }
    });
  });

  describe('backup:disconnect', () => {
    it('clears tokens and resets backup state', async () => {
      const tokenStore = new InMemoryBackupTokenStore();
      tokenStore.setTokens({ refreshToken: 'token', email: 'x@y.com' });
      const deps = makeDeps({ tokenStore });
      const handlers = createBackupHandlers(deps);

      const res = await handlers['backup:disconnect'](undefined);
      expect(res.ok).toBe(true);
      expect(tokenStore.isConnected()).toBe(false);

      const status = await handlers['backup:status'](undefined);
      if (status.ok) {
        expect(status.data.connected).toBe(false);
        expect(status.data.lastBackupDate).toBeNull();
      }
    });
  });

  describe('backup:runNow', () => {
    it('returns BACKUP_NOT_CONNECTED when not connected', async () => {
      const deps = makeDeps();
      const handlers = createBackupHandlers(deps);

      const res = await handlers['backup:runNow'](undefined);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('BACKUP_NOT_CONNECTED');
      }
    });
  });
});
