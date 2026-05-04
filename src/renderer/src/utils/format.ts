/** YYYY-MM-DD → DD/MM/YYYY */
export function formatFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const datePart = iso.includes('T') ? iso.split('T')[0]! : iso.split(' ')[0]!;
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return datePart;
  return `${d}/${m}/${y}`;
}

/** YYYY-MM-DD HH:MM:SS → DD/MM/YYYY HH:MM */
export function formatFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const datePart = iso.includes('T') ? iso.split('T')[0]! : iso.split(' ')[0]!;
  const timePart = iso.includes('T')
    ? iso.split('T')[1]?.slice(0, 5)
    : iso.split(' ')[1]?.slice(0, 5);
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y} ${timePart ?? ''}`.trim();
}

/** HH:MM from an ISO timestamp */
export function formatHora(iso: string): string {
  const t = iso.includes('T') ? iso.split('T')[1]! : (iso.split(' ')[1] ?? iso);
  return t.slice(0, 5);
}

/** Number → $1.234 (ARS locale) */
export function formatARS(n: number | null | undefined): string {
  if (n == null) return '—';
  return `$${n.toLocaleString('es-AR')}`;
}
