import { numberField, required, rupees, timeField, wholeNumber } from '../../lib/formValues.ts';

export interface Category { id: number; name: string; description?: string | null; icon?: string | null; color?: string | null; displayOrder?: number | null; status?: string | null; resourceCount?: number | null }

export interface Facility {
  id: number; name: string; categoryId?: number | null; categoryName?: string | null; description?: string | null;
  capacity?: number | null; location?: string | null; building?: string | null; floor?: string | null;
  openTime?: string | null; closeTime?: string | null; bookingDurationMinutes?: number | null; bufferTimeMinutes?: number | null;
  advanceBookingDays?: number | null; maxBookingsPerFlatPerMonth?: number | null; cancellationHours?: number | null;
  approvalRequired?: boolean | null; paymentRequired?: boolean | null; allowPayLater?: boolean | null; payLaterHours?: number | null;
  allowGuest?: boolean | null; allowWaitlist?: boolean | null; recurringBookingAllowed?: boolean | null;
  termsAndConditions?: string | null; bookingType?: string | null; status?: string | null; activeBookings?: number | null; totalBookings?: number | null;
}

export const BOOKING_TYPES = ['SLOT_BASED', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'];
export const FACILITY_STATUSES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED'];

export function facilityDraft(facility?: Facility | null) {
  return {
    name: facility?.name ?? '', categoryId: numberField(facility?.categoryId), description: facility?.description ?? '',
    building: facility?.building ?? '', floor: facility?.floor ?? '', location: facility?.location ?? '',
    openTime: timeField(facility?.openTime), closeTime: timeField(facility?.closeTime),
    capacity: numberField(facility?.capacity), bookingDurationMinutes: numberField(facility ? facility.bookingDurationMinutes : 60),
    bufferTimeMinutes: numberField(facility?.bufferTimeMinutes), advanceBookingDays: numberField(facility?.advanceBookingDays),
    maxBookingsPerFlatPerMonth: numberField(facility?.maxBookingsPerFlatPerMonth), cancellationHours: numberField(facility?.cancellationHours),
    payLaterHours: numberField(facility?.payLaterHours), termsAndConditions: facility?.termsAndConditions ?? '',
    bookingType: facility?.bookingType ?? 'SLOT_BASED', status: facility?.status ?? 'ACTIVE',
    approvalRequired: facility?.approvalRequired ?? false, paymentRequired: facility?.paymentRequired ?? false,
    allowPayLater: facility?.allowPayLater ?? false, allowGuest: facility?.allowGuest ?? false,
    allowWaitlist: facility?.allowWaitlist ?? false, recurringBookingAllowed: facility?.recurringBookingAllowed ?? false,
  };
}
export type FacilityDraft = ReturnType<typeof facilityDraft>;

const NUMBERS: { key: 'capacity' | 'bookingDurationMinutes' | 'bufferTimeMinutes' | 'advanceBookingDays' | 'maxBookingsPerFlatPerMonth' | 'cancellationHours' | 'payLaterHours'; label: string; minimum: number }[] = [
  { key: 'capacity', label: 'Capacity', minimum: 1 },
  { key: 'bookingDurationMinutes', label: 'Slot length', minimum: 1 },
  { key: 'bufferTimeMinutes', label: 'Gap between bookings', minimum: 0 },
  { key: 'advanceBookingDays', label: 'Days ahead', minimum: 0 },
  { key: 'maxBookingsPerFlatPerMonth', label: 'Bookings per flat each month', minimum: 1 },
  { key: 'cancellationHours', label: 'Cancellation notice', minimum: 0 },
  { key: 'payLaterHours', label: 'Hours to pay', minimum: 1 },
];

/** The server keeps the old value of anything left out, so emptying a value that was set has to be refused here. */
export function facilityRequest(draft: FacilityDraft, previous?: Facility | null): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: required('a name', draft.name), categoryId: Number(required('a category', draft.categoryId)),
    description: draft.description.trim(), building: draft.building.trim(), floor: draft.floor.trim(), location: draft.location.trim(),
    termsAndConditions: draft.termsAndConditions.trim(), bookingType: draft.bookingType, status: draft.status,
    approvalRequired: draft.approvalRequired, paymentRequired: draft.paymentRequired, allowPayLater: draft.allowPayLater,
    allowGuest: draft.allowGuest, allowWaitlist: draft.allowWaitlist, recurringBookingAllowed: draft.recurringBookingAllowed,
  };
  for (const { key, label, minimum } of NUMBERS) {
    const value = wholeNumber(label, draft[key], minimum);
    if (value !== null) body[key] = value;
    else if (previous?.[key] !== null && previous?.[key] !== undefined) throw new Error(`${label} is set to ${previous[key]} and can be changed but not emptied.`);
  }
  for (const [key, label] of [['openTime', 'Opening time'], ['closeTime', 'Closing time']] as const) {
    if (draft[key]) body[key] = draft[key];
    else if (previous?.[key]) throw new Error(`${label} can be changed but not emptied.`);
  }
  if (draft.openTime && draft.closeTime && draft.closeTime <= draft.openTime) throw new Error('Closing time must be after opening time.');
  return body;
}

export interface Price { id: number; resourceId?: number | null; pricingType: string; amount?: number | null; percentage?: number | null; description?: string | null; isActive?: boolean | null; validFrom?: string | null; validTo?: string | null; dayOfWeek?: string | null; startTime?: string | null; endTime?: string | null }

/** Only the kinds the server uses when it works out what a booking costs. */
export const PRICE_KINDS = [
  { value: 'BASE_HOURLY', label: 'Price per hour', unit: 'amount' },
  { value: 'WEEKEND', label: 'Weekend extra', unit: 'percentage' },
  { value: 'PEAK_HOUR', label: 'Peak hours extra', unit: 'percentage' },
  { value: 'FESTIVAL', label: 'Festival extra', unit: 'percentage' },
  { value: 'TAX', label: 'Tax', unit: 'percentage' },
] as const;
export function priceKind(type: string) { return PRICE_KINDS.find((kind) => kind.value === type); }

export const emptyPrice = { resourceId: '', pricingType: 'BASE_HOURLY', value: '', validFrom: '', validTo: '', startTime: '', endTime: '', description: '' };
export type PriceDraft = typeof emptyPrice;

function dates(from: string, to: string): Record<string, string> {
  if (from && to && to < from) throw new Error('The last day cannot be before the first.');
  return { ...(from ? { validFrom: from } : {}), ...(to ? { validTo: to } : {}) };
}

export function priceRequest(draft: PriceDraft, existing: Price[] = []): Record<string, unknown> {
  const resourceId = Number(required('the facility', draft.resourceId));
  const kind = priceKind(draft.pricingType);
  if (!kind) throw new Error('Choose what the price is for.');
  const value = rupees(kind.unit === 'amount' ? 'The price' : 'The percentage', draft.value);
  if (!value) throw new Error(kind.unit === 'amount' ? 'Enter a price above 0.' : 'Enter a percentage above 0.');
  if (kind.unit === 'percentage' && value > 100) throw new Error('The percentage cannot be above 100.');
  const body: Record<string, unknown> = { resourceId, pricingType: kind.value, [kind.unit]: value, description: draft.description.trim() || kind.label, isActive: true };
  if (kind.value === 'PEAK_HOUR') {
    if (!draft.startTime || !draft.endTime || draft.endTime <= draft.startTime) throw new Error('Enter when the peak hours start and end.');
    Object.assign(body, { startTime: draft.startTime, endTime: draft.endTime });
  }
  if (kind.value === 'FESTIVAL' && !(draft.validFrom && draft.validTo)) throw new Error('Enter the first and last day of the festival.');
  // Two hourly prices, or two taxes, for the same facility: the server would use whichever it reads last.
  if (['BASE_HOURLY', 'TAX'].includes(kind.value) && !draft.validFrom && !draft.validTo
    && existing.some((price) => price.resourceId === resourceId && price.pricingType === kind.value && price.isActive !== false && !price.validFrom && !price.validTo)) {
    throw new Error(`This facility already has ${kind.value === 'TAX' ? 'a tax' : 'a price per hour'}. Switch that one off first.`);
  }
  return { ...body, ...dates(draft.validFrom, draft.validTo) };
}

export function describePrice(price: Price): string {
  const kind = priceKind(price.pricingType);
  return kind?.unit === 'percentage' || (!price.amount && price.percentage) ? `${price.percentage ?? 0}%` : `₹${price.amount ?? 0} per hour`;
}

export interface Rule { id: number; resourceId?: number | null; ruleType: string; ruleKey?: string | null; ruleValue?: string | null; ruleOperator?: string | null; description?: string | null; isActive?: boolean | null; priority?: number | null; validFrom?: string | null; validTo?: string | null }

type RuleInput = 'none' | 'number' | 'amount' | 'hours' | 'limit-or-closed' | 'gender' | 'age' | 'repeat';
export const RULE_KINDS: { value: string; label: string; input: RuleInput; ask?: string }[] = [
  { value: 'MEMBERS_ONLY', label: 'Only residents with a flat', input: 'none' },
  { value: 'MAX_BOOKINGS', label: 'Most open bookings per person here', input: 'number', ask: 'Bookings' },
  { value: 'CAPACITY_LIMIT', label: 'Most open bookings per person, all facilities', input: 'number', ask: 'Bookings' },
  { value: 'GUESTS_ALLOWED', label: 'Most guests', input: 'number', ask: 'Guests (0 for none)' },
  { value: 'AGE_RESTRICTION', label: 'Age limit', input: 'age', ask: 'Age' },
  { value: 'GENDER_RESTRICTION', label: 'Reserved for', input: 'gender' },
  { value: 'TIME_RESTRICTION', label: 'Bookable hours', input: 'hours' },
  { value: 'WEEKDAY_RULE', label: 'Weekdays', input: 'limit-or-closed', ask: 'Longest booking in hours' },
  { value: 'WEEKEND_RULE', label: 'Weekends', input: 'limit-or-closed', ask: 'Longest booking in hours' },
  { value: 'FESTIVAL_RULE', label: 'Festival days', input: 'limit-or-closed', ask: 'Longest booking in hours' },
  { value: 'RECURRING_RULE', label: 'Repeat bookings', input: 'repeat', ask: 'Most dates in one repeat (0 for no repeat bookings)' },
  { value: 'DEPOSIT_REQUIRED', label: 'Deposit before confirming', input: 'amount', ask: 'Deposit in rupees' },
  { value: 'COMMITTEE_APPROVAL', label: 'Committee approves each booking', input: 'none' },
  { value: 'SECURITY_APPROVAL', label: 'Security approves each booking', input: 'none' },
];
export function ruleKind(type: string) { return RULE_KINDS.find((kind) => kind.value === type); }

export const emptyRule = { resourceId: '', ruleType: 'MEMBERS_ONLY', value: '', operator: '>=', closed: false, from: '', to: '', validFrom: '', validTo: '', description: '' };
export type RuleDraft = typeof emptyRule;

export function ruleRequest(draft: RuleDraft): Record<string, unknown> {
  const resourceId = Number(required('the facility', draft.resourceId));
  const kind = ruleKind(draft.ruleType);
  if (!kind) throw new Error('Choose a rule.');
  let ruleValue = 'true';
  let ruleOperator: string | undefined;
  switch (kind.input) {
    case 'number':
    case 'age':
    case 'repeat': {
      const value = wholeNumber(kind.input === 'age' ? 'Age' : 'The number', draft.value, ['GUESTS_ALLOWED', 'RECURRING_RULE'].includes(kind.value) ? 0 : 1);
      if (value === null) throw new Error('Enter a number.');
      ruleValue = kind.input === 'repeat' && value === 0 ? 'closed' : String(value);
      if (kind.input === 'age') ruleOperator = draft.operator;
      break;
    }
    case 'amount': {
      const value = rupees('The deposit', draft.value);
      if (!value) throw new Error('Enter a deposit above 0.');
      ruleValue = String(value);
      break;
    }
    case 'gender':
      ruleValue = required('who it is for', draft.value);
      break;
    case 'limit-or-closed': {
      if (draft.closed) { ruleValue = 'closed'; break; }
      const hours = Number(draft.value.trim() || NaN);
      if (!(hours > 0 && hours <= 24)) throw new Error('Enter the longest booking in hours, or tick closed.');
      ruleValue = String(hours);
      break;
    }
    case 'hours':
      if (!draft.from || !draft.to || draft.to <= draft.from) throw new Error('Enter when the hours start and end.');
      ruleValue = `${draft.from}-${draft.to}`;
      break;
  }
  // Without dates the server ignores a festival rule.
  if (kind.value === 'FESTIVAL_RULE' && !(draft.validFrom && draft.validTo)) throw new Error('Enter the first and last day of the festival.');
  return {
    resourceId, ruleType: kind.value, ruleKey: kind.value.toLowerCase(), ruleValue, ...(ruleOperator ? { ruleOperator } : {}),
    description: draft.description.trim() || undefined, isActive: true, ...dates(draft.validFrom, draft.validTo),
  };
}

export function describeRule(rule: Rule): string {
  const kind = ruleKind(rule.ruleType);
  const value = rule.ruleValue ?? '';
  switch (kind?.input) {
    case 'none': return 'Yes';
    case 'amount': return `₹${value}`;
    case 'age': return rule.ruleOperator === '<=' || rule.ruleOperator === '<' ? `Up to ${value}` : `${value} and over`;
    case 'repeat': return value === 'closed' ? 'Not allowed' : `At most ${value} dates`;
    case 'limit-or-closed': return value === 'closed' ? 'Closed' : `At most ${value} hours`;
    default: return value === 'closed' ? 'Closed' : value || '—';
  }
}

/** Switching a rule on or off: the server replaces the other fields, so they go back unchanged. */
export function ruleToggle(rule: Rule): Record<string, unknown> {
  return { ruleType: rule.ruleType, ruleKey: rule.ruleKey, ruleValue: rule.ruleValue, ruleOperator: rule.ruleOperator, description: rule.description, isActive: rule.isActive === false };
}
export function priceToggle(price: Price): Record<string, unknown> {
  return { pricingType: price.pricingType, description: price.description, dayOfWeek: price.dayOfWeek, isActive: price.isActive === false };
}

export interface Slot { dayOfWeek?: string | null; startTime: string; endTime: string; label?: string | null }
export const WEEK_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

/** Checks the fixed times the way the server does, so the message names the two that clash. */
export function slotsRequest(slots: Slot[]): Record<string, unknown>[] {
  const rows = slots.map((slot) => ({ dayOfWeek: slot.dayOfWeek || null, startTime: timeField(slot.startTime), endTime: timeField(slot.endTime), label: slot.label?.trim() || null }));
  rows.forEach((row, index) => {
    if (!row.startTime || !row.endTime || row.endTime <= row.startTime) throw new Error(`Time ${index + 1} needs an end after its start.`);
    const clash = rows.slice(0, index).find((other) => (!other.dayOfWeek || !row.dayOfWeek || other.dayOfWeek === row.dayOfWeek) && row.startTime < other.endTime && other.startTime < row.endTime);
    if (clash) throw new Error(`${row.startTime}–${row.endTime} overlaps ${clash.startTime}–${clash.endTime}.`);
  });
  return rows;
}
