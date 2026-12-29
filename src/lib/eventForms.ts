import { numberField, required, rupees, timeField, wholeNumber } from './formValues.ts';

export interface AdminEvent {
  id: number; title: string; description?: string | null; type?: string | null; category?: string | null; status?: string | null;
  startDate: string; endDate?: string | null; startTime?: string | null; endTime?: string | null;
  locationType?: string | null; location?: string | null; venue?: string | null; city?: string | null;
  priceType?: string | null; price?: number | null; capacity?: number | null; registrationDeadline?: string | null;
  organizerName?: string | null; organizerContact?: string | null; upiId?: string | null; paymentInstructions?: string | null;
  attendees?: number | null; registrationCount?: number | null;
}

export const EVENT_TYPES = ['GENERAL', 'CULTURAL', 'FESTIVAL', 'SPORTS', 'MEETING', 'WORKSHOP', 'CONFERENCE', 'FUNDRAISER', 'PARTY'];

export function eventDraft(event?: AdminEvent | null) {
  return {
    title: event?.title ?? '', description: event?.description ?? '', type: event?.type ?? 'GENERAL', category: event?.category ?? '',
    startDate: event?.startDate?.slice(0, 10) ?? '', endDate: event?.endDate?.slice(0, 10) ?? '',
    startTime: timeField(event?.startTime), endTime: timeField(event?.endTime),
    locationType: event?.locationType ?? 'IN_PERSON', location: event?.location ?? '', venue: event?.venue ?? '', city: event?.city ?? '',
    priceType: event?.priceType ?? 'FREE', price: event?.priceType === 'PAID' ? numberField(event.price) : '', capacity: numberField(event?.capacity),
    registrationDeadline: event?.registrationDeadline?.slice(0, 10) ?? '',
    organizerName: event?.organizerName ?? '', organizerContact: event?.organizerContact ?? '',
    upiId: event?.upiId ?? '', paymentInstructions: event?.paymentInstructions ?? '',
  };
}
export type EventDraft = ReturnType<typeof eventDraft>;

/** The server keeps the old value of anything left out, except an empty end date or last day to register, which it clears. */
export function eventRequest(draft: EventDraft, status: 'DRAFT' | 'PUBLISHED' | null, previous?: AdminEvent | null): Record<string, unknown> {
  const title = required('a title', draft.title);
  if (title.length > 200) throw new Error('The title can be at most 200 characters.');
  const startDate = required('the first day', draft.startDate);
  if (draft.endDate && draft.endDate < startDate) throw new Error('The last day cannot be before the first.');
  if (draft.endTime && !draft.startTime) throw new Error('Enter a start time as well.');
  if ((!draft.endDate || draft.endDate === startDate) && draft.startTime && draft.endTime && draft.endTime <= draft.startTime) throw new Error('The end time must be after the start time.');
  if (draft.registrationDeadline && draft.registrationDeadline > startDate) throw new Error('The last day to register cannot be after the first day of the event.');
  const capacity = wholeNumber('Places', draft.capacity, 1);
  if (capacity === null && previous?.capacity) throw new Error(`Places are set to ${previous.capacity} and can be changed but not emptied.`);
  const paid = draft.priceType === 'PAID';
  const price = paid ? rupees('The price', draft.price) : 0;
  if (paid && !price) throw new Error('Enter a price above 0 for a paid event.');
  return {
    title, description: draft.description.trim(), type: draft.type, category: draft.category.trim(),
    startDate, endDate: draft.endDate, startTime: draft.startTime, endTime: draft.endTime,
    locationType: draft.locationType, location: draft.location.trim(), venue: draft.venue.trim(), city: draft.city.trim(),
    priceType: draft.priceType, price,
    // Two limits on the server; the second would stay at its old value.
    ...(capacity !== null ? { capacity, maxAttendees: capacity } : {}),
    registrationDeadline: draft.registrationDeadline,
    organizerName: draft.organizerName.trim(), organizerContact: draft.organizerContact.trim(),
    ...(paid ? { upiId: draft.upiId.trim(), paymentInstructions: draft.paymentInstructions.trim() } : {}),
    ...(status ? { status } : {}),
  };
}

/** Still to come, or without an end yet. */
export function isUpcoming(event: AdminEvent, today: string): boolean {
  return (event.endDate || event.startDate).slice(0, 10) >= today;
}
