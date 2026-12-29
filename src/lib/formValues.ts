/** A whole number from a form field, or null when it is empty. Throws when it is not one. */
export function wholeNumber(label: string, value: string, minimum = 0): number | null {
  const text = value.trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isInteger(number) || number < minimum) throw new Error(`${label} must be a whole number of ${minimum} or more.`);
  return number;
}

/** An amount in rupees from a form field, or null when it is empty. */
export function rupees(label: string, value: string): number | null {
  const text = value.replace(/,/g, '').trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} must be an amount of 0 or more.`);
  if (Math.abs(number * 100 - Math.round(number * 100)) > 1e-6) throw new Error(`${label} can have at most two decimals.`);
  return number;
}

export function required(label: string, value: string): string {
  const text = value.trim();
  if (!text) throw new Error(`Enter ${label}.`);
  return text;
}

/** "06:00:00" becomes "06:00", as time fields need it. */
export function timeField(value?: string | null): string {
  return value ? value.slice(0, 5) : '';
}

export function numberField(value?: number | null): string {
  return value === null || value === undefined ? '' : String(value);
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export function inr(value: number | string | null | undefined): string {
  return money.format(Number(value ?? 0));
}
