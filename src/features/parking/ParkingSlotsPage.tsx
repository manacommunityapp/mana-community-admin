import { useState } from 'react';
import { createCommunityAdminApi } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { Field, FormDialog, controlClass } from '../../lib/FormDialog';
import { PersonPicker, type Person } from '../../lib/PersonPicker';
import { statusLabel } from '../../lib/statusLabel';
import { useList } from '../../lib/useList';
import { SLOT_TYPES, filterSlots, slotRequest, type ParkingSlot } from './parkingForms';

const communityAdminApi = createCommunityAdminApi(api);
type Dialog = { kind: 'edit'; slot: ParkingSlot | null } | { kind: 'assign' | 'release' | 'delete'; slot: ParkingSlot };

function SlotDialog({ slot, onClose, onSaved }: { slot: ParkingSlot | null; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState({ slotNumber: slot?.slotNumber ?? '', zone: slot?.zone ?? '', floor: slot?.floor ?? '', slotType: slot?.slotType ?? 'COVERED', notes: slot?.notes ?? '' });
  return (
    <FormDialog title={slot ? `Edit slot ${slot.slotNumber}` : 'Add a parking slot'} action={slot ? 'Save changes' : 'Add slot'} onClose={onClose}
      onSubmit={async () => {
        const body = slotRequest(draft);
        if (slot) await api.put(`/parking/slots/${slot.id}`, body);
        else await api.post('/parking/slots', body);
        onSaved(`Slot ${draft.slotNumber.trim()} was ${slot ? 'saved' : 'added'}.`);
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Slot number"><input className={controlClass} maxLength={20} value={draft.slotNumber} onChange={(event) => setDraft({ ...draft, slotNumber: event.target.value })} /></Field>
        <Field label="Type"><select className={controlClass} value={draft.slotType} onChange={(event) => setDraft({ ...draft, slotType: event.target.value })}>{SLOT_TYPES.map((type) => <option key={type} value={type}>{statusLabel(type)}</option>)}</select></Field>
        <Field label="Zone"><input className={controlClass} maxLength={40} value={draft.zone} onChange={(event) => setDraft({ ...draft, zone: event.target.value })} /></Field>
        <Field label="Floor"><input className={controlClass} maxLength={20} value={draft.floor} onChange={(event) => setDraft({ ...draft, floor: event.target.value })} /></Field>
      </div>
      <Field label="Notes"><input className={controlClass} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></Field>
    </FormDialog>
  );
}

function AssignDialog({ slot, communityId, onClose, onSaved }: { slot: ParkingSlot; communityId: number; onClose(): void; onSaved(message: string): void }) {
  const [person, setPerson] = useState<Person | null>(null);
  return (
    <FormDialog title={`Give slot ${slot.slotNumber} to a resident`} action="Give slot" disabled={!person} onClose={onClose}
      onSubmit={async () => { await api.post(`/parking/slots/${slot.id}/assign`, undefined, { params: { userId: person!.id } }); onSaved(`Slot ${slot.slotNumber} now belongs to ${person!.name}.`); }}>
      <PersonPicker label="Name or email of the resident" value={person} onChange={setPerson}
        find={async (query) => (await communityAdminApi.getMembers(communityId, { search: query })).content.map((member) => ({ id: member.id, name: member.fullName || member.email, detail: [[member.block, member.flatNo].filter(Boolean).join('-'), member.email].filter(Boolean).join(' · ') }))} />
    </FormDialog>
  );
}

export default function ParkingSlotsPage({ communityId }: { communityId: number }) {
  const slots = useList<ParkingSlot>('/parking/slots');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [message, setMessage] = useState('');
  const close = () => setDialog(null);
  const saved = (text: string) => { setDialog(null); setMessage(text); void slots.reload(); };
  const open = (next: Dialog) => { setMessage(''); setDialog(next); };

  const columns: DataTableColumn<ParkingSlot>[] = [
    { key: 'number', header: 'Slot', cell: (slot) => <span className="font-medium">{slot.slotNumber}</span> },
    { key: 'type', header: 'Type', cell: (slot) => (slot.slotType ? statusLabel(slot.slotType) : '—') },
    { key: 'place', header: 'Place', cell: (slot) => [slot.zone, slot.floor].filter(Boolean).join(' · ') || '—' },
    { key: 'owner', header: 'Belongs to', cell: (slot) => slot.assignedToName || '—' },
    { key: 'vehicle', header: 'Vehicle', cell: (slot) => slot.vehicleNumberPlate || '—' },
    { key: 'status', header: 'Status', cell: (slot) => <Badge variant={slot.status === 'AVAILABLE' ? 'success' : 'default'}>{slot.status === 'OCCUPIED' ? 'Taken' : statusLabel(slot.status ?? 'AVAILABLE')}</Badge> },
    { key: 'actions', header: 'Actions', cell: (slot) => (
      <div className="flex flex-wrap gap-1">
        {slot.status === 'OCCUPIED'
          ? <Button size="sm" variant="outline" aria-label={`Free slot ${slot.slotNumber}`} onClick={() => open({ kind: 'release', slot })}>Free</Button>
          : <Button size="sm" variant="outline" aria-label={`Give slot ${slot.slotNumber}`} onClick={() => open({ kind: 'assign', slot })}>Give</Button>}
        <Button size="sm" variant="outline" aria-label={`Edit slot ${slot.slotNumber}`} onClick={() => open({ kind: 'edit', slot })}>Edit</Button>
        {slot.status !== 'OCCUPIED' ? <Button size="sm" variant="ghost" aria-label={`Delete slot ${slot.slotNumber}`} onClick={() => open({ kind: 'delete', slot })}>Delete</Button> : null}
      </div>) },
  ];
  const count = (value: string) => slots.rows.filter((slot) => slot.status === value).length;
  return (
    <div className="space-y-5">
      <PageHeader title="Parking slots" description="Every slot in the community and who it belongs to." actions={<Button size="sm" onClick={() => open({ kind: 'edit', slot: null })}>Add slot</Button>} />
      {message ? <NotificationBanner variant="success">{message}</NotificationBanner> : null}
      {slots.error ? <NotificationBanner variant="error">{slots.error}</NotificationBanner> : null}
      {slots.loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading parking slots" /></div> : slots.error ? null : <>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Slots" value={slots.rows.length} /><StatCard label="Free" value={count('AVAILABLE')} /><StatCard label="Taken" value={count('OCCUPIED')} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Field label="Status"><select className={controlClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            {[['ALL', 'All'], ['AVAILABLE', 'Free'], ['OCCUPIED', 'Taken'], ['RESERVED', 'Reserved'], ['MAINTENANCE', 'Maintenance']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Search"><input type="search" className={controlClass} placeholder="Slot, person or vehicle" value={search} onChange={(event) => setSearch(event.target.value)} /></Field>
        </div>
        <Card><CardContent className="p-0"><DataTable caption="Parking slots" columns={columns} rows={filterSlots(slots.rows, status, search)} getRowId={(slot) => slot.id}
          emptyState={<EmptyState title={slots.rows.length ? 'No slots match' : 'No parking slots yet'} description={slots.rows.length ? 'Try another status or search.' : 'Add the first slot to start giving them to residents.'} />} /></CardContent></Card>
      </>}
      {dialog?.kind === 'edit' ? <SlotDialog slot={dialog.slot} onClose={close} onSaved={saved} /> : null}
      {dialog?.kind === 'assign' ? <AssignDialog slot={dialog.slot} communityId={communityId} onClose={close} onSaved={saved} /> : null}
      {dialog?.kind === 'release' ? <FormDialog title={`Free slot ${dialog.slot.slotNumber}?`} action="Free slot" onClose={close} onSubmit={async () => { await api.post(`/parking/slots/${dialog.slot.id}/release`); saved(`Slot ${dialog.slot.slotNumber} is free.`); }}><p className="text-sm">{dialog.slot.assignedToName || 'The resident'} no longer has this slot.</p></FormDialog> : null}
      {dialog?.kind === 'delete' ? <FormDialog danger title={`Delete slot ${dialog.slot.slotNumber}?`} action="Delete slot" onClose={close} onSubmit={async () => { await api.delete(`/parking/slots/${dialog.slot.id}`); saved(`Slot ${dialog.slot.slotNumber} was deleted.`); }}><p className="text-sm">It cannot be brought back.</p></FormDialog> : null}
    </div>
  );
}
