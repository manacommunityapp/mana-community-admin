import { inr, numberField, required, rupees, wholeNumber } from '../../lib/formValues.ts';

export interface Due { id: number; unitNumber?: string | null; ownerName?: string | null; amount?: number | null; paidAmount?: number | null; outstanding?: number | null; dueDate?: string | null; status?: string | null; paidDate?: string | null; month?: string | null }
export interface DuesSummary { totalDue?: number | null; totalPaid?: number | null; pendingCount?: number | null; overdueCount?: number | null }
export interface ArrearsRow { residentId: number; residentName?: string | null; flatNumber?: string | null; openInvoices: number; outstanding: number; notYetDue: number; days1To30: number; days31To60: number; days61To90: number; over90Days: number; oldestDueDate?: string | null }
export interface Arrears { totalOutstanding: number; totalOverdue: number; rows: ArrearsRow[] }
export interface BillingSchedule {
  dayOfMonth?: number | null; maintenancePerSqft?: number | null; flatRate?: number | null; sinkingFund?: number | null; waterCharges?: number | null;
  parkingCharges?: number | null; applyGst?: boolean | null; dueDays?: number | null; includeVacantFlats?: boolean | null; vacantFlatsPayerEmail?: string | null; enabled?: boolean | null;
}
export interface GenerateResult { generated?: number; failed?: number; status?: string; message?: string; unbilledFlats?: string[] }

export const PAYMENT_MODES = [
  { value: 'CASH', label: 'Cash' }, { value: 'CHEQUE', label: 'Cheque' }, { value: 'BANK_TRANSFER', label: 'Bank transfer' }, { value: 'UPI', label: 'UPI' },
];

export const CHARGES = [
  { key: 'maintenancePerSqft', label: 'Maintenance for each sq ft' },
  { key: 'flatRate', label: 'Maintenance for each flat' },
  { key: 'sinkingFund', label: 'Sinking fund' },
  { key: 'waterCharges', label: 'Water' },
  { key: 'parkingCharges', label: 'Parking' },
] as const;
type ChargeKey = (typeof CHARGES)[number]['key'];

export function chargesDraft(schedule?: BillingSchedule | null) {
  return {
    maintenancePerSqft: numberField(schedule?.maintenancePerSqft), flatRate: numberField(schedule?.flatRate), sinkingFund: numberField(schedule?.sinkingFund),
    waterCharges: numberField(schedule?.waterCharges), parkingCharges: numberField(schedule?.parkingCharges),
    applyGst: schedule?.applyGst ?? true, dueDays: numberField(schedule ? schedule.dueDays : 15),
    includeVacantFlats: schedule?.includeVacantFlats ?? false, vacantFlatsPayerEmail: schedule?.vacantFlatsPayerEmail ?? '',
  };
}
export type ChargesDraft = ReturnType<typeof chargesDraft>;

function chargesRequest(draft: ChargesDraft): Record<string, unknown> {
  const charges = {} as Record<ChargeKey, number>;
  for (const { key, label } of CHARGES) charges[key] = rupees(label, draft[key]) ?? 0;
  if (!Object.values(charges).some((value) => value > 0)) throw new Error('Enter at least one charge above 0.');
  const dueDays = wholeNumber('Days to pay', draft.dueDays, 0);
  if (dueDays === null) throw new Error('Enter how many days residents have to pay.');
  const email = draft.vacantFlatsPayerEmail.trim();
  if (draft.includeVacantFlats && !email) throw new Error('Enter the email of the person who pays for vacant flats.');
  return { ...charges, applyGst: draft.applyGst, dueDays, includeVacantFlats: draft.includeVacantFlats, vacantFlatsPayerEmail: draft.includeVacantFlats ? email : null };
}

export function generateRequest(draft: ChargesDraft, month: string, reference: string): Record<string, unknown> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Choose a month.');
  return { month, ...chargesRequest(draft), ...(reference.trim() ? { additionalChargeReference: reference.trim() } : {}) };
}

/** The server replaces every setting, so all of them go. */
export function scheduleRequest(draft: ChargesDraft, dayOfMonth: string, enabled: boolean): Record<string, unknown> {
  const day = wholeNumber('The billing day', dayOfMonth, 1);
  if (day === null || day > 28) throw new Error('Choose a billing day between 1 and 28.');
  return { dayOfMonth: day, ...chargesRequest(draft), enabled };
}

export function generateMessage(result: GenerateResult, month: string): { variant: 'success' | 'warning' | 'info'; text: string } {
  if (result.status === 'ALREADY_GENERATED') return { variant: 'info', text: `Bills for ${month} already exist, so no new ones were made. To charge something extra, give it a name.` };
  const unbilled = result.unbilledFlats?.length ? ` No bill for ${result.unbilledFlats.slice(0, 10).join(', ')}${result.unbilledFlats.length > 10 ? ` and ${result.unbilledFlats.length - 10} more` : ''}: nobody is linked to these flats.` : '';
  const made = `${result.generated ?? 0} bill${result.generated === 1 ? '' : 's'} made for ${month}.`;
  if (result.failed) return { variant: 'warning', text: `${made} ${result.failed} failed. Make the bills again to retry only those.${unbilled}` };
  return { variant: unbilled ? 'warning' : 'success', text: made + unbilled };
}

export function outstandingOf(due: Due): number {
  return due.outstanding ?? Math.max(0, (due.amount ?? 0) - (due.paidAmount ?? 0));
}

export function paymentRequest(due: Due, amount: string, mode: string): Record<string, unknown> {
  const value = rupees('The amount', required('the amount', amount));
  if (!value) throw new Error('Enter an amount above 0.');
  if (value > outstandingOf(due)) throw new Error(`Only ${inr(outstandingOf(due))} is still to pay.`);
  return { paymentMode: mode, amount: value };
}

/** An unpaid bill past its day counts as overdue, even before the server marks it. */
export function dueStatus(due: Due, today: string): 'PAID' | 'OVERDUE' | 'PARTIAL' | 'PENDING' {
  if (due.status?.toUpperCase() === 'PAID' || outstandingOf(due) <= 0) return 'PAID';
  if (due.status?.toUpperCase() === 'OVERDUE' || (due.dueDate && due.dueDate.slice(0, 10) < today)) return 'OVERDUE';
  return (due.paidAmount ?? 0) > 0 ? 'PARTIAL' : 'PENDING';
}

export function filterDues(dues: Due[], status: string, search: string, today: string): Due[] {
  const text = search.trim().toLowerCase();
  return dues.filter((due) => (status === 'ALL' || dueStatus(due, today) === status)
    && (!text || [due.unitNumber, due.ownerName, due.month].some((value) => value?.toLowerCase().includes(text))));
}
