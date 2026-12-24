import { useEffect, useState } from 'react';
import { createCommunityEventsApi, type CommunityEventSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import LiveStreamManager from './LiveStreamManager';

const eventsApi = createCommunityEventsApi(api);
function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function EventsPage({ canStream }: { canStream: boolean }) {
  const [streaming, setStreaming] = useState<CommunityEventSummary | null>(null);
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    eventsApi.getUpcomingEvents()
      .then((result) => { if (active) { setEvents(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load community events.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const columns: DataTableColumn<CommunityEventSummary>[] = [
    { key: 'title', header: 'Event', cell: (event) => <span className="font-medium">{event.title}</span> },
    { key: 'date', header: 'Starts', cell: (event) => formatDate(event.startDate) },
    { key: 'type', header: 'Type', cell: (event) => event.category || event.type || '—' },
    { key: 'location', header: 'Location', cell: (event) => event.venue || event.location || '—' },
    { key: 'attendance', header: 'Attendance', cell: (event) => `${event.attendees ?? 0}${event.capacity ? ` / ${event.capacity}` : ''}` },
    { key: 'status', header: 'Status', cell: (event) => event.status ? <Badge>{event.status}</Badge> : '—' },
    ...(canStream ? [{ key: 'stream', header: 'Live stream', cell: (event: CommunityEventSummary) => <Button size="sm" variant="outline" aria-label={`Manage live stream for ${event.title}`} onClick={() => setStreaming(event)}>Manage</Button> }] : []),
  ];
  if (streaming) return <LiveStreamManager owner={{ kind: 'event', id: streaming.id }} name={streaming.title} onBack={() => setStreaming(null)} />;
  return (
    <div className="space-y-5">
      <PageHeader title="Events" description="Upcoming events in your active community workspace." />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community events" /></div> : <DataTable caption="Upcoming community events" columns={columns} rows={events} getRowId={(event) => event.id} emptyState={<EmptyState title="No upcoming events" description="There are no upcoming events for the active community." />} />}
      </CardContent></Card>
    </div>
  );
}
