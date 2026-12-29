import { useState } from 'react';
import { api } from './lib/api';
import { EVENT_TYPES, eventDraft, eventRequest, type AdminEvent, type EventDraft } from './lib/eventForms';
import { NotificationBanner } from '@manacommunityapp/ui-kit';
import { Check, Field, FormDialog, controlClass } from './lib/FormDialog';
import { statusLabel } from './lib/statusLabel';

export default function EventDialog({ event, onClose, onSaved }: { event: AdminEvent | null; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(() => eventDraft(event));
  const isDraft = event?.status === 'DRAFT';
  const choosesStatus = !event || isDraft;
  const [publish, setPublish] = useState(!isDraft);
  const text = (key: keyof EventDraft, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}><input className={controlClass} type={type} min={type === 'number' ? 0 : undefined} value={draft[key]} onChange={(change) => setDraft((current) => ({ ...current, [key]: change.target.value }))} /></Field>
  );
  const online = draft.locationType === 'ONLINE';
  return (
    <FormDialog size="lg" title={event ? `Edit ${event.title}` : 'Add an event'} onClose={onClose}
      action={!choosesStatus ? 'Save changes' : publish ? 'Publish event' : 'Save as draft'}
      onSubmit={async () => {
        const body = eventRequest(draft, choosesStatus ? (publish ? 'PUBLISHED' : 'DRAFT') : null, event);
        if (event) await api.put(`/events/${event.id}`, body);
        else await api.post('/events', body);
        onSaved(`${draft.title.trim()} was ${choosesStatus && publish ? 'published' : 'saved'}.`);
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {text('title', 'Title')}
        <Field label="Type">
          <select className={controlClass} value={draft.type} onChange={(change) => setDraft((current) => ({ ...current, type: change.target.value }))}>
            {EVENT_TYPES.map((type) => <option key={type} value={type}>{statusLabel(type)}</option>)}
          </select>
        </Field>
        <Field label="Description" className="sm:col-span-2"><textarea className={controlClass} rows={3} value={draft.description} onChange={(change) => setDraft((current) => ({ ...current, description: change.target.value }))} /></Field>
        {text('startDate', 'First day', 'date')}
        {text('endDate', 'Last day (optional)', 'date')}
        {text('startTime', 'Starts at', 'time')}
        {text('endTime', 'Ends at', 'time')}
        <Field label="Held">
          <select className={controlClass} value={draft.locationType} onChange={(change) => setDraft((current) => ({ ...current, locationType: change.target.value }))}>
            <option value="IN_PERSON">In person</option><option value="ONLINE">Online</option>
          </select>
        </Field>
        {online ? null : text('venue', 'Venue')}
        {text('location', online ? 'Meeting link' : 'Address')}
        {online ? null : text('city', 'City')}
        {text('capacity', 'Places', 'number', 'Leave empty for no limit.')}
        {text('registrationDeadline', 'Last day to register', 'date')}
        <Field label="Entry">
          <select className={controlClass} value={draft.priceType} onChange={(change) => setDraft((current) => ({ ...current, priceType: change.target.value }))}>
            <option value="FREE">Free</option><option value="PAID">Paid</option>
          </select>
        </Field>
        {draft.priceType === 'PAID' ? <>
          {text('price', 'Price in rupees')}
          {text('upiId', 'UPI ID for payments')}
          {text('paymentInstructions', 'How to pay')}
        </> : null}
        {text('category', 'Category')}
        {text('organizerName', 'Organiser')}
        {text('organizerContact', 'Organiser contact')}
      </div>
      {event && !isDraft && (event.registrationCount || event.attendees) ? <NotificationBanner>Everyone who registered is told about the change.</NotificationBanner> : null}
      {choosesStatus ? <Check label="Publish now, so residents can see it" checked={publish} onChange={setPublish} /> : null}
    </FormDialog>
  );
}
