import bcrypt from 'bcrypt';

/**
 * Cost 12 ≈ 300ms por hash en hardware moderno. Balance entre brute-force
 * resistance y UX del login. Si subís/bajás, actualizá el regex del test.
 */
const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
