const OFFSET_MS = 3 * 60 * 60 * 1000;

function argNow(): Date {
  return new Date(Date.now() - OFFSET_MS);
}

export function todayARG(): string {
  return argNow().toISOString().slice(0, 10);
}

export function nowARG(): string {
  return argNow().toISOString().slice(0, 19).replace('T', ' ');
}

export const SQL_NOW = "datetime('now', '-3 hours')";
