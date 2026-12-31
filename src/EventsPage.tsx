import { useState } from 'react';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import EventDialog from './EventDialog';
import LiveStreamManager from './LiveStreamManager';
import { api } from './lib/api';
import { localDate } from './lib/dates';
import { isUpcoming, type AdminEvent } from './lib/eventForms';
import { FormDialog } from './lib/FormDialog';
import { timeField } from './lib/formValues';
import { statusLabel } from './lib/statusLabel';
import { useList } from './lib/useList';

function starts(event: AdminEvent): string {
  const date = new Date(`${event.startDate.slice(0, 10)}T00:00:00`);
  const day = Number.isNaN(date.getTime()) ? event.startDate : date.toLocaleDateString(undefined, { dateStyle: 'medium' });
  return event.startTime ? `${day}, ${timeField(event.startTime)}` : day;
}

export default function EventsPage({ canManage }: { canManage: boolean }) {
  // Drafts and past events are only for those who run events.
  const events = useList<AdminEvent>(canManage ? '/events/all' : '/events');
  const [view, setView] = useState<'upcoming' | 'past'>('upcoming');
  const [streaming, setStreaming] = useState<AdminEvent | null>(null);
  const [dialog, setDialog] = useState<{ kind: 'edit'; event: AdminEvent | null } | { kind: 'cancel' | 'delete'; event: AdminEvent } | null>(null);
  const [message, setMessage] = useState('');

  const today = localDate();
  const rows = events.rows.filter((event) => isUpcoming(event, today) === (view === 'upcoming'))
    .sort((a, b) => (view === 'upcoming' ? a.startDate.localeCompare(b.startDate) : b.startDate.localeCompare(a.startDate)));

  function saved(text: string) {
    setDialog(null);
    setMessage(text);
    void events.reload();
  }

  const columns: DataTableColumn<AdminEvent>[] = [
    { key: 'title', header: 'Event', cell: (event) => <span className="font-medium">{event.title}</span> },
    { key: 'date', header: 'Starts', cell: starts },
    { key: 'type', header: 'Type', cell: (event) => event.category || (event.type ? statusLabel(event.type) : '—') },
    { key: 'location', header: 'Location', cell: (event) => event.venue || event.location || '—' },
    { key: 'attendance', header: 'Attendance', cell: (event) => `${event.attendees ?? 0}${event.capacity ? ` / ${event.capacity}` : ''}` },
    { key: 'status', header: 'Status', cell: (event) => (event.status ? <Badge variant={event.status === 'CANCELLED' ? 'danger' : event.status === 'DRAFT' ? 'warning' : 'success'}>{statusLabel(event.status)}</Badge> : '—') },
    ...(canManage ? [{ key: 'actions', header: 'Actions', cell: (event: AdminEvent) => (
      <div className="flex flex-wrap gap-1">
        {event.status !== 'CANCELLED' ? <Button size="sm" variant="outline" aria-label={`Edit ${event.title}`} onClick={() => { setMessage(''); setDialog({ kind: 'edit', event }); }}>Edit</Button> : null}
        {event.status !== 'DRAFT' && event.status !== 'CANCELLED' ? <Button size="sm" variant="outline" aria-label={`Manage live stream for ${event.title}`} onClick={() => setStreaming(event)}>Live stream</Button> : null}
        {event.status === 'DRAFT' ? <Button size="sm" variant="ghost" aria-label={`Delete ${event.title}`} onClick={() => setDialog({ kind: 'delete', event })}>Delete</Button>
          : event.status !== 'CANCELLED' && view === 'upcoming' ? <Button size="sm" variant="ghost" aria-label={`Cancel ${event.title}`} onClick={() => setDialog({ kind: 'cancel', event })}>Cancel event</Button> : null}
      </div>) }] : []),
  ];

  if (streaming) return <LiveStreamManager owner={{ kind: 'event', id: streaming.id }} name={streaming.title} onBack={() => setStreaming(null)} />;
  return (
    <div className="space-y-5">
      <PageHeader title="Events" description="What is planned in your community, and who can see it."
        actions={canManage ? <Button size="sm" onClick={() => { setMessage(''); setDialog({ kind: 'edit', event: null }); }}>Add event</Button> : undefined} />
      {canManage ? (
        <div className="flex gap-2">
          {(['upcoming', 'past'] as const).map((id) => <Button key={id} size="sm" variant={view === id ? 'primary' : 'outline'} aria-pressed={view === id} onClick={() => setView(id)}>{statusLabel(id)}</Button>)}
        </div>
      ) : null}
      {message ? <NotificationBanner variant="success">{message}</NotificationBanner> : null}
      {events.error ? <NotificationBanner variant="error">{events.error}</NotificationBanner> : null}
      <Card><CardContent className="p-0">
        {events.loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community events" /></div> : events.error ? null
          : <DataTable caption={`${statusLabel(view)} community events`} columns={columns} rows={rows} getRowId={(event) => event.id} emptyState={<EmptyState title={view === 'upcoming' ? 'No upcoming events' : 'No past events'} description={view === 'upcoming' && canManage ? 'Events you add here can be joined by residents.' : 'There is nothing to show here yet.'} />} />}
      </CardContent></Card>
      {dialog?.kind === 'edit' ? <EventDialog event={dialog.event} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'cancel' ? (
        <FormDialog danger title={`Cancel ${dialog.event.title}?`} action="Cancel the event" onClose={() => setDialog(null)}
          onSubmit={async () => { await api.put(`/events/${dialog.event.id}`, { title: dialog.event.title, status: 'CANCELLED' }); saved(`${dialog.event.title} was cancelled.`); }}>
          <p className="text-sm">Everyone who registered is told that it is cancelled. Money already paid has to be returned separately.</p>
        </FormDialog>
      ) : null}
      {dialog?.kind === 'delete' ? (
        <FormDialog danger title={`Delete ${dialog.event.title}?`} action="Delete draft" onClose={() => setDialog(null)}
          onSubmit={async () => { await api.delete(`/events/${dialog.event.id}`); saved(`${dialog.event.title} was deleted.`); }}>
          <p className="text-sm">This draft was never published. It cannot be brought back.</p>
        </FormDialog>
      ) : null}
    </div>
  );
}
