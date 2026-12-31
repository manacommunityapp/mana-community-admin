import { useCallback, useEffect, useState } from 'react';
import { createCommunityAdminApi, createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { PersonPicker, type Person } from '../../lib/PersonPicker';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';

const ext = createPortalModulesApi(api);
const communityAdminApi = createCommunityAdminApi(api);
type EvAdminTab = 'venues' | 'tasks' | 'volunteers';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function CommunityEventAdminPage({ communityId }: { communityId: number }) {
  const [tab, setTab] = useState<EvAdminTab>('venues');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [venues, setVenues] = useState<PortalRecord[]>([]);
  const [tasks, setTasks] = useState<PortalRecord[]>([]);
  const [volunteers, setVolunteers] = useState<PortalRecord[]>([]);

  const [venueName, setVenueName] = useState('');
  const [venueCap, setVenueCap] = useState('100');
  const [taskTitle, setTaskTitle] = useState('');
  const [volunteer, setVolunteer] = useState<Person | null>(null);
  const [volunteerRole, setVolunteerRole] = useState('COORDINATOR');
  const [events, setEvents] = useState<PortalRecord[]>([]);
  const [eventId, setEventId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listEventVenues(),
        ext.listEventTasks(),
        ext.listEventVolunteers(),
        api.get<PortalRecord[]>('/events'),
      ]);
      setProblems(findLoadProblems([
        'event venues',
        'event tasks',
        'volunteers',
        'events',
      ], res));
      if (res[0].status === 'fulfilled') setVenues(res[0].value);
      if (res[1].status === 'fulfilled') setTasks(res[1].value);
      if (res[2].status === 'fulfilled') setVolunteers(res[2].value);
      if (res[3].status === 'fulfilled') setEvents(Array.isArray(res[3].value) ? res[3].value : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  const eventSelect = (
    <select aria-label="Event" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={eventId} onChange={(e) => setEventId(e.target.value)}>
      <option value="">{events.length === 0 ? 'No upcoming events' : 'Choose an event'}</option>
      {events.map((event) => <option key={String(event.id)} value={String(event.id)}>{textOf(event, 'title', 'name')}</option>)}
    </select>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Event Venues, Tasks & Volunteers Console"
        description="Configure event halls & capacities, track organizer checklists, and check in community event volunteers."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Venues" value={countOf(problems, venues.length, 'event venues')} />
        <StatCard label="Checklist Tasks" value={countOf(problems, tasks.length, 'event tasks')} />
        <StatCard label="Volunteers" value={countOf(problems, volunteers.length, 'volunteers')} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === 'venues' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('venues')}>Venues</Button>
        <Button variant={tab === 'tasks' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('tasks')}>Event Tasks</Button>
        <Button variant={tab === 'volunteers' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('volunteers')}>Volunteers</Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading event console" /></div> : null}

      {!loading && tab === 'venues' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Event Venue</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Venue name (e.g. Amphitheatre Lawn)" value={venueName} onChange={(e) => setVenueName(e.target.value)} className="max-w-sm" />
              <Input type="number" placeholder="Capacity" value={venueCap} onChange={(e) => setVenueCap(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !venueName.trim()} onClick={() => void runAction('Event venue saved.', async () => {
                await ext.createEventVenue({ name: venueName.trim(), capacity: Number(venueCap) || 100 });
                setVenueName('');
              })}>Add Venue</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('event venues') ? <NotLoaded /> : venues.length === 0 ? <EmptyState title="No event venues configured" description="Clubhouse halls, lawns, and auditoriums appear here." /> : venues.map((v, idx) => (
              <Card key={String(v.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(v, 'name')}</p><p className="text-xs text-slate-500">Capacity: {textOf(v, 'capacity')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Venue deleted.', () => ext.deleteEventVenue(String(v.id ?? idx)))}>Delete</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'tasks' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Organizer Task</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {eventSelect}
              <Input placeholder="Task title (e.g. Sound Check & Chairs)" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="max-w-md" />
              <Button disabled={busy || !eventId || !taskTitle.trim()} onClick={() => void runAction('Task added.', async () => {
                await ext.createEventTask({ eventId: Number(eventId), title: taskTitle.trim() });
                setTaskTitle('');
              })}>Add Task</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {tasks.map((t, idx) => (
              <Card key={String(t.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p>{textOf(t, 'title', 'name')}</p><p className="text-xs text-slate-500">{textOf(t, 'eventTitle')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Task toggled.', () => ext.toggleEventTask(String(t.id ?? idx)))}>{t.done ? 'Done' : 'Mark done'}</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'volunteers' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Assign Event Volunteer</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {eventSelect}
              <PersonPicker label="Name or email of the resident" value={volunteer} onChange={setVolunteer}
                find={async (query) => (await communityAdminApi.getMembers(communityId, { search: query })).content.map((member) => ({ id: member.id, name: member.fullName || member.email }))} />
              <Input aria-label="What they will do" placeholder="What they will do" value={volunteerRole} onChange={(e) => setVolunteerRole(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !eventId || !volunteer} onClick={() => volunteer && void runAction('Volunteer registered.', async () => {
                await ext.createEventVolunteer({ eventId: Number(eventId), userId: volunteer.id, userName: volunteer.name, role: volunteerRole.trim() || 'COORDINATOR' });
                setVolunteer(null);
              })}>Add Volunteer</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {volunteers.map((vol, idx) => (
              <Card key={String(vol.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(vol, 'userName', 'name')}</p><p className="text-xs text-slate-500">{textOf(vol, 'role', 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Volunteer checked in.', () => ext.checkInEventVolunteer(String(vol.id ?? idx)))}>Check In</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
