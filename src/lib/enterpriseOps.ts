/** Today (or the given moment) as YYYY-MM-DD in the user's own time zone. */
export function localIsoDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Indian financial year (April to March) for an ISO date, e.g. 2027-01-10 -> 2026-27. */
export function financialYear(isoDate: string): string {
  const [year, month] = isoDate.split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function gstPercent(rule: { ruleSpec?: Record<string, unknown> | null }): string | null {
  const bps = rule.ruleSpec?.gstRateBps;
  return typeof bps === 'number' ? `${bps / 100}%` : null;
}

export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
