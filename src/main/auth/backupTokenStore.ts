import Store from 'electron-store';

interface TokenSchema {
  accessToken: string | null;
  refreshToken: string | null;
  expiryDate: number | null;
  email: string | null;
}

export interface BackupTokenStore {
  getTokens(): TokenSchema;
  setTokens(tokens: Partial<TokenSchema>): void;
  clear(): void;
  isConnected(): boolean;
}

export class ElectronBackupTokenStore implements BackupTokenStore {
  private readonly store: Store<TokenSchema>;

  constructor() {
    this.store = new Store<TokenSchema>({
      name: 'backup-tokens',
      defaults: {
        accessToken: null,
        refreshToken: null,
        expiryDate: null,
        email: null,
      },
    });
  }

  getTokens(): TokenSchema {
    return {
      accessToken: this.store.get('accessToken') ?? null,
      refreshToken: this.store.get('refreshToken') ?? null,
      expiryDate: this.store.get('expiryDate') ?? null,
      email: this.store.get('email') ?? null,
    };
  }

  setTokens(tokens: Partial<TokenSchema>): void {
    if (tokens.accessToken !== undefined) this.store.set('accessToken', tokens.accessToken);
    if (tokens.refreshToken !== undefined) this.store.set('refreshToken', tokens.refreshToken);
    if (tokens.expiryDate !== undefined) this.store.set('expiryDate', tokens.expiryDate);
    if (tokens.email !== undefined) this.store.set('email', tokens.email);
  }

  clear(): void {
    this.store.set('accessToken', null);
    this.store.set('refreshToken', null);
    this.store.set('expiryDate', null);
    this.store.set('email', null);
  }

  isConnected(): boolean {
    return this.store.get('refreshToken') !== null;
  }
}

export class InMemoryBackupTokenStore implements BackupTokenStore {
  private tokens: TokenSchema = {
    accessToken: null,
    refreshToken: null,
    expiryDate: null,
    email: null,
  };

  getTokens(): TokenSchema {
    return { ...this.tokens };
  }

  setTokens(tokens: Partial<TokenSchema>): void {
    this.tokens = { ...this.tokens, ...tokens };
  }

  clear(): void {
    this.tokens = { accessToken: null, refreshToken: null, expiryDate: null, email: null };
  }

  isConnected(): boolean {
    return this.tokens.refreshToken !== null;
  }
}
