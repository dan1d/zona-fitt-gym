import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../../src/main/auth/password';

/**
 * bcrypt con cost 12. El prefijo `$2[aby]$12$` prueba que el cost está hardcodeado
 * sin hacer comparaciones frágiles del hash completo.
 */
describe('password util', () => {
  describe('hashPassword', () => {
    it('produce un hash bcrypt con cost 12', async () => {
      const hash = await hashPassword('admin1234');
      expect(hash).toMatch(/^\$2[aby]\$12\$/);
    });

    it('es no-determinista (salt aleatorio)', async () => {
      const a = await hashPassword('admin1234');
      const b = await hashPassword('admin1234');
      expect(a).not.toBe(b);
    });

    it('acepta passwords con caracteres especiales (UTF-8)', async () => {
      const hash = await hashPassword('pásswörd-ñ-🔑');
      expect(hash).toMatch(/^\$2[aby]\$12\$/);
    });
  });

  describe('verifyPassword', () => {
    it('retorna true con la password correcta', async () => {
      const hash = await hashPassword('admin1234');
      await expect(verifyPassword(hash, 'admin1234')).resolves.toBe(true);
    });

    it('retorna false con la password incorrecta', async () => {
      const hash = await hashPassword('admin1234');
      await expect(verifyPassword(hash, 'wrong')).resolves.toBe(false);
    });

    it('retorna false contra string vacío', async () => {
      const hash = await hashPassword('admin1234');
      await expect(verifyPassword(hash, '')).resolves.toBe(false);
    });

    it('es case-sensitive', async () => {
      const hash = await hashPassword('Admin1234');
      await expect(verifyPassword(hash, 'admin1234')).resolves.toBe(false);
    });
  });
});
