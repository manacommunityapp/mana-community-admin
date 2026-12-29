import { useEffect, useState } from 'react';
import { Button, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { Check, Field, FormDialog, controlClass, errorText } from '../../lib/FormDialog';
import { statusLabel } from '../../lib/statusLabel';
import { timeField } from '../../lib/formValues';
import {
  BOOKING_TYPES, FACILITY_STATUSES, PRICE_KINDS, RULE_KINDS, WEEK_DAYS, emptyPrice, emptyRule, facilityDraft, facilityRequest,
  priceKind, priceRequest, ruleKind, ruleRequest, slotsRequest, type Category, type Facility, type FacilityDraft, type Price, type Slot,
} from './facilityForms';

const BASE = '/resource-booking';

export function FacilityDialog({ facility, categories, onClose, onSaved }: { facility: Facility | null; categories: Category[]; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(() => facilityDraft(facility));
  const set = <K extends keyof FacilityDraft>(key: K, value: FacilityDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const text = (key: keyof FacilityDraft, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}><input className={controlClass} type={type} min={type === 'number' ? 0 : undefined} value={String(draft[key])} onChange={(event) => set(key, event.target.value as never)} /></Field>
  );
  return (
    <FormDialog size="lg" title={facility ? `Edit ${facility.name}` : 'Add a facility'} action={facility ? 'Save changes' : 'Add facility'} onClose={onClose}
      onSubmit={async () => {
        const body = facilityRequest(draft, facility);
        if (facility) await api.put(`${BASE}/resources/${facility.id}`, body);
        else await api.post(`${BASE}/resources`, body);
        onSaved(facility ? `${draft.name.trim()} was saved.` : `${draft.name.trim()} was added.`);
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {text('name', 'Name')}
        <Field label="Category">
          <select className={controlClass} value={draft.categoryId} onChange={(event) => set('categoryId', event.target.value)}>
            <option value="">Choose a category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </Field>
        <Field label="Description" className="sm:col-span-2"><textarea className={controlClass} rows={2} value={draft.description} onChange={(event) => set('description', event.target.value)} /></Field>
        {text('building', 'Building')}
        {text('floor', 'Floor')}
        {text('location', 'Location')}
        {text('capacity', 'Capacity (people)', 'number')}
        {text('openTime', 'Opens at', 'time')}
        {text('closeTime', 'Closes at', 'time')}
        <Field label="Booked by">
          <select className={controlClass} value={draft.bookingType} onChange={(event) => set('bookingType', event.target.value)}>
            {BOOKING_TYPES.map((type) => <option key={type} value={type}>{statusLabel(type)}</option>)}
          </select>
        </Field>
        {text('bookingDurationMinutes', 'Slot length (minutes)', 'number')}
        {text('bufferTimeMinutes', 'Gap between bookings (minutes)', 'number')}
        {text('advanceBookingDays', 'Can be booked up to (days ahead)', 'number')}
        {text('maxBookingsPerFlatPerMonth', 'Bookings per flat each month', 'number')}
        {text('cancellationHours', 'Cancel at least (hours before)', 'number')}
        <Field label="Status">
          <select className={controlClass} value={draft.status} onChange={(event) => set('status', event.target.value)}>
            {FACILITY_STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
          </select>
        </Field>
        {draft.allowPayLater ? text('payLaterHours', 'Hours to pay after booking', 'number') : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Check label="Bookings need approval" checked={draft.approvalRequired} onChange={(value) => set('approvalRequired', value)} />
        <Check label="Payment is required" checked={draft.paymentRequired} onChange={(value) => set('paymentRequired', value)} />
        <Check label="Residents may pay later" checked={draft.allowPayLater} onChange={(value) => set('allowPayLater', value)} />
        <Check label="Guests are allowed" checked={draft.allowGuest} onChange={(value) => set('allowGuest', value)} />
        <Check label="Keep a waiting list" checked={draft.allowWaitlist} onChange={(value) => set('allowWaitlist', value)} />
        <Check label="Repeat bookings are allowed" checked={draft.recurringBookingAllowed} onChange={(value) => set('recurringBookingAllowed', value)} />
      </div>
      <Field label="Terms and conditions"><textarea className={controlClass} rows={2} value={draft.termsAndConditions} onChange={(event) => set('termsAndConditions', event.target.value)} /></Field>
    </FormDialog>
  );
}

export function CategoryDialog({ category, onClose, onSaved }: { category: Category | null; onClose(): void; onSaved(message: string): void }) {
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  return (
    <FormDialog title={category ? `Edit ${category.name}` : 'Add a category'} action={category ? 'Save changes' : 'Add category'} disabled={!name.trim()} onClose={onClose}
      onSubmit={async () => {
        const body = { icon: category?.icon, color: category?.color, displayOrder: category?.displayOrder ?? 0, status: category?.status ?? 'ACTIVE', name: name.trim(), description: description.trim() };
        if (category) await api.put(`${BASE}/categories/${category.id}`, body);
        else await api.post(`${BASE}/categories`, body);
        onSaved(`${name.trim()} was saved.`);
      }}>
      <Field label="Name" hint="For example Sports, Halls or Guest rooms."><input className={controlClass} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Description"><textarea className={controlClass} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
    </FormDialog>
  );
}

function FacilitySelect({ facilities, value, onChange }: { facilities: Facility[]; value: string; onChange(value: string): void }) {
  return (
    <Field label="Facility">
      <select className={controlClass} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Choose a facility</option>
        {facilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}
      </select>
    </Field>
  );
}

export function PriceDialog({ facilities, prices, onClose, onSaved }: { facilities: Facility[]; prices: Price[]; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(emptyPrice);
  const set = (key: keyof typeof emptyPrice, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const kind = priceKind(draft.pricingType);
  return (
    <FormDialog title="Add a price" action="Add price" onClose={onClose}
      onSubmit={async () => { await api.post(`${BASE}/pricing`, priceRequest(draft, prices)); onSaved('The price was added.'); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FacilitySelect facilities={facilities} value={draft.resourceId} onChange={(value) => set('resourceId', value)} />
        <Field label="Price for">
          <select className={controlClass} value={draft.pricingType} onChange={(event) => set('pricingType', event.target.value)}>
            {PRICE_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </Field>
        <Field label={kind?.unit === 'amount' ? 'Rupees per hour' : 'Percent'} hint={kind?.unit === 'percentage' ? (kind.value === 'TAX' ? 'Added to the total.' : 'Added on top of the price per hour.') : undefined}>
          <input className={controlClass} inputMode="decimal" value={draft.value} onChange={(event) => set('value', event.target.value)} />
        </Field>
        <Field label="Description"><input className={controlClass} value={draft.description} onChange={(event) => set('description', event.target.value)} /></Field>
        {draft.pricingType === 'PEAK_HOUR' ? <>
          <Field label="Peak hours start"><input className={controlClass} type="time" value={draft.startTime} onChange={(event) => set('startTime', event.target.value)} /></Field>
          <Field label="Peak hours end"><input className={controlClass} type="time" value={draft.endTime} onChange={(event) => set('endTime', event.target.value)} /></Field>
        </> : null}
        <Field label={draft.pricingType === 'FESTIVAL' ? 'First day' : 'First day (optional)'}><input className={controlClass} type="date" value={draft.validFrom} onChange={(event) => set('validFrom', event.target.value)} /></Field>
        <Field label={draft.pricingType === 'FESTIVAL' ? 'Last day' : 'Last day (optional)'}><input className={controlClass} type="date" value={draft.validTo} onChange={(event) => set('validTo', event.target.value)} /></Field>
      </div>
    </FormDialog>
  );
}

export function RuleDialog({ facilities, onClose, onSaved }: { facilities: Facility[]; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(emptyRule);
  const set = (key: keyof typeof emptyRule, value: string | boolean) => setDraft((current) => ({ ...current, [key]: value }));
  const kind = ruleKind(draft.ruleType);
  const closable = kind?.input === 'limit-or-closed';
  return (
    <FormDialog title="Add a booking rule" action="Add rule" onClose={onClose}
      onSubmit={async () => { await api.post(`${BASE}/rules`, ruleRequest(draft)); onSaved('The rule was added.'); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FacilitySelect facilities={facilities} value={draft.resourceId} onChange={(value) => set('resourceId', value)} />
        <Field label="Rule">
          <select className={controlClass} value={draft.ruleType} onChange={(event) => setDraft((current) => ({ ...current, ruleType: event.target.value, value: '', closed: false }))}>
            {RULE_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </Field>
        {kind?.ask && !(closable && draft.closed) ? <Field label={kind.ask}><input className={controlClass} inputMode="decimal" value={draft.value} onChange={(event) => set('value', event.target.value)} /></Field> : null}
        {kind?.input === 'age' ? (
          <Field label="Applies as">
            <select className={controlClass} value={draft.operator} onChange={(event) => set('operator', event.target.value)}>
              <option value=">=">This age and over</option><option value="<=">Up to this age</option>
            </select>
          </Field>
        ) : null}
        {kind?.input === 'gender' ? (
          <Field label="Residents">
            <select className={controlClass} value={draft.value} onChange={(event) => set('value', event.target.value)}>
              <option value="">Choose</option><option value="FEMALE">Women</option><option value="MALE">Men</option>
            </select>
          </Field>
        ) : null}
        {kind?.input === 'hours' ? <>
          <Field label="From"><input className={controlClass} type="time" value={draft.from} onChange={(event) => set('from', event.target.value)} /></Field>
          <Field label="To"><input className={controlClass} type="time" value={draft.to} onChange={(event) => set('to', event.target.value)} /></Field>
        </> : null}
        <Field label={draft.ruleType === 'FESTIVAL_RULE' ? 'First day' : 'First day (optional)'}><input className={controlClass} type="date" value={draft.validFrom} onChange={(event) => set('validFrom', event.target.value)} /></Field>
        <Field label={draft.ruleType === 'FESTIVAL_RULE' ? 'Last day' : 'Last day (optional)'}><input className={controlClass} type="date" value={draft.validTo} onChange={(event) => set('validTo', event.target.value)} /></Field>
      </div>
      {closable ? <Check label="Closed on these days" checked={draft.closed} onChange={(value) => set('closed', value)} /> : null}
      <Field label="Note" hint="For your team."><input className={controlClass} value={draft.description} onChange={(event) => set('description', event.target.value)} /></Field>
    </FormDialog>
  );
}

export function ClosedDayDialog({ facilities, onClose, onSaved }: { facilities: Facility[]; onClose(): void; onSaved(message: string): void }) {
  const [resourceId, setResourceId] = useState('');
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  return (
    <FormDialog title="Close a facility for a day" action="Close for the day" disabled={!resourceId || !date || !reason.trim()} onClose={onClose}
      onSubmit={async () => { await api.post(`${BASE}/blackout`, { resourceId: Number(resourceId), date, reason: reason.trim() }); onSaved('The closed day was added.'); }}>
      <FacilitySelect facilities={facilities} value={resourceId} onChange={setResourceId} />
      <Field label="Day"><input className={controlClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
      <Field label="Reason"><input className={controlClass} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
    </FormDialog>
  );
}

export function SlotsDialog({ facility, onClose, onSaved }: { facility: Facility; onClose(): void; onSaved(message: string): void }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let active = true;
    api.get<Slot[]>(`${BASE}/resources/${facility.id}/slot-settings`)
      .then((rows) => { if (active) setSlots(rows.map((row) => ({ ...row, startTime: timeField(row.startTime), endTime: timeField(row.endTime) }))); })
      .catch((cause: unknown) => { if (active) setProblem(errorText(cause)); });
    return () => { active = false; };
  }, [facility.id]);
  const change = (index: number, patch: Partial<Slot>) => setSlots((rows) => rows && rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <FormDialog size="lg" title={`Booking times for ${facility.name}`} description="Set your own times, or leave the list empty to split the opening hours into equal slots." action="Save times" disabled={!slots} onClose={onClose}
      onSubmit={async () => { await api.put(`${BASE}/resources/${facility.id}/slot-settings`, slotsRequest(slots ?? [])); onSaved(`Booking times for ${facility.name} were saved.`); }}>
      {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> : !slots ? <Spinner label="Loading booking times" /> : <>
        {slots.length === 0 ? <p className="text-sm text-slate-600">No times of your own. Residents see equal slots.</p> : slots.map((slot, index) => (
          <div key={index} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
            <Field label="Day">
              <select className={controlClass} value={slot.dayOfWeek ?? ''} onChange={(event) => change(index, { dayOfWeek: event.target.value })}>
                <option value="">Every day</option>
                {WEEK_DAYS.map((day) => <option key={day} value={day}>{statusLabel(day)}</option>)}
              </select>
            </Field>
            <Field label="Starts"><input className={controlClass} type="time" value={slot.startTime} onChange={(event) => change(index, { startTime: event.target.value })} /></Field>
            <Field label="Ends"><input className={controlClass} type="time" value={slot.endTime} onChange={(event) => change(index, { endTime: event.target.value })} /></Field>
            <Field label="Name"><input className={controlClass} maxLength={60} value={slot.label ?? ''} onChange={(event) => change(index, { label: event.target.value })} /></Field>
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove time ${index + 1}`} onClick={() => setSlots(slots.filter((_, i) => i !== index))}>Remove</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setSlots([...slots, { dayOfWeek: '', startTime: '', endTime: '', label: '' }])}>Add a time</Button>
      </>}
    </FormDialog>
  );
}
