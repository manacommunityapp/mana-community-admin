/** "UNDER_RENOVATION" becomes "Under renovation". */
export function statusLabel(status: string): string {
  const words = status.replace(/_/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
