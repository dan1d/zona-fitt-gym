import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryBackupTokenStore } from '../../../src/main/auth/backupTokenStore';
import { disconnect, restoreClient } from '../../../src/main/services/backupAuth.service';

const FAKE_CLIENT_ID = 'fake-client-id.apps.googleusercontent.com';
const FAKE_CLIENT_SECRET = 'fake-client-secret';

describe('backupAuthService', () => {
  let tokenStore: InMemoryBackupTokenStore;

  beforeEach(() => {
    tokenStore = new InMemoryBackupTokenStore();
  });

  describe('restoreClient', () => {
    it('returns null when no refresh token is stored', () => {
      const client = restoreClient(FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, tokenStore);
      expect(client).toBeNull();
    });

    it('returns an OAuth2Client when refresh token exists', () => {
      tokenStore.setTokens({
        refreshToken: 'stored-refresh-token',
        accessToken: 'stored-access-token',
        expiryDate: Date.now() + 3600_000,
      });

      const client = restoreClient(FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, tokenStore);
      expect(client).not.toBeNull();
      expect(client!.credentials.refresh_token).toBe('stored-refresh-token');
    });
  });

  describe('disconnect', () => {
    it('clears all stored tokens', () => {
      tokenStore.setTokens({
        refreshToken: 'some-token',
        accessToken: 'some-access',
        email: 'test@gmail.com',
      });

      disconnect(tokenStore);

      expect(tokenStore.isConnected()).toBe(false);
      expect(tokenStore.getTokens().refreshToken).toBeNull();
      expect(tokenStore.getTokens().email).toBeNull();
    });
  });
});

describe('InMemoryBackupTokenStore', () => {
  let store: InMemoryBackupTokenStore;

  beforeEach(() => {
    store = new InMemoryBackupTokenStore();
  });

  it('starts disconnected', () => {
    expect(store.isConnected()).toBe(false);
  });

  it('becomes connected after setting refresh token', () => {
    store.setTokens({ refreshToken: 'token' });
    expect(store.isConnected()).toBe(true);
  });

  it('getTokens returns all fields', () => {
    store.setTokens({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiryDate: 12345,
      email: 'test@test.com',
    });
    expect(store.getTokens()).toEqual({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiryDate: 12345,
      email: 'test@test.com',
    });
  });

  it('clear resets all fields', () => {
    store.setTokens({ refreshToken: 'token', email: 'x@y.com' });
    store.clear();
    expect(store.getTokens()).toEqual({
      accessToken: null,
      refreshToken: null,
      expiryDate: null,
      email: null,
    });
  });

  it('setTokens merges partial updates', () => {
    store.setTokens({ accessToken: 'a', refreshToken: 'r' });
    store.setTokens({ email: 'e@e.com' });
    expect(store.getTokens().accessToken).toBe('a');
    expect(store.getTokens().email).toBe('e@e.com');
  });
});
