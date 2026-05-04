const OFFSET_MS = 3 * 60 * 60 * 1000;

export function todayARG(): string {
  return new Date(Date.now() - OFFSET_MS).toISOString().slice(0, 10);
}
