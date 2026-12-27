type Row = Record<string, unknown>;

/** How full something is, as "64%", or null when either number is missing. */
export function percentFull(row: Row, level: string, capacity: string): string | null {
  const now = Number(row[level] ?? NaN);
  const full = Number(row[capacity] ?? NaN);
  return Number.isFinite(now) && Number.isFinite(full) && full > 0 ? `${Math.round((now / full) * 100)}%` : null;
}
