import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Usuario } from '@shared/types/models';
import type { Result } from '@shared/types/ipc';
import type { AuthService } from '../services/auth.service';
import { safe } from './_result';

const loginSchema = z.object({
  username: z.string().min(1, 'Usuario requerido'),
  password: z.string().min(1, 'Contraseña requerida'),
});

const changePasswordSchema = z.object({
  userId: z.number().int().positive(),
  current: z.string().min(1, 'Contraseña actual requerida'),
  next: z.string(),
});

export interface AuthHandlers {
  'auth:login': (input: unknown) => Promise<Result<Usuario>>;
  'auth:logout': () => Promise<Result<undefined>>;
  'auth:currentUser': () => Promise<Result<Usuario | null>>;
  'auth:changePassword': (input: unknown) => Promise<Result<undefined>>;
}

export function createAuthHandlers(auth: AuthService): AuthHandlers {
  return {
    'auth:login': safe(async (input: unknown) => {
      const { username, password } = loginSchema.parse(input);
      return auth.login(username, password);
    }),

    'auth:logout': safe(async () => {
      auth.logout();
      return undefined;
    }),

    'auth:currentUser': safe(async () => auth.currentUser()),

    'auth:changePassword': safe(async (input: unknown) => {
      const { userId, current, next } = changePasswordSchema.parse(input);
      await auth.changePassword(userId, current, next);
      return undefined;
    }),
  };
}

/** Wire real de los handlers en ipcMain — usado desde src/main/index.ts. */
export function registerAuthIpc(ipcMain: IpcMain, auth: AuthService): void {
  const handlers = createAuthHandlers(auth);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
