import { useEffect, useState, type FormEvent } from 'react';
import { createAccessControlApi, createCommunityComplaintsApi, type CommunityComplaintDetail, type CommunityComplaintWorkingStatus } from '@manacommunityapp/api-sdk';
import { Button, Modal, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { Field, controlClass } from './lib/FormDialog';
import { PersonPicker, type Person } from './lib/PersonPicker';
import { takesTickets } from './lib/ticketStaff';

const complaints = createCommunityComplaintsApi(api);
const people = createAccessControlApi(api);

const workingStatuses: CommunityComplaintWorkingStatus[] = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'];
function label(value: string) { return value.replaceAll('_', ' '); }
function errorMessage(cause: unknown) { return cause instanceof Error ? cause.message : 'Unable to update the ticket.'; }

export default function ComplaintDetail({ id, userId, onClose, onUpdated }: { id: number; userId: number; onClose(): void; onUpdated(): void }) {
  const [detail, setDetail] = useState<CommunityComplaintDetail | null>(null);
  const [status, setStatus] = useState<CommunityComplaintWorkingStatus>('OPEN');
  const [remarks, setRemarks] = useState('');
  const [comment, setComment] = useState('');
  const [assignee, setAssignee] = useState<Person | null>(null);
  const [visit, setVisit] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    complaints.getComplaint(id)
      .then((result) => {
        if (!active) return;
        setDetail(result);
        if (workingStatuses.includes(result.status as CommunityComplaintWorkingStatus)) {
          setStatus(result.status as CommunityComplaintWorkingStatus);
        }
      })
      .catch((cause: unknown) => { if (active) setError(errorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function updateStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || busy || status === detail.status || (status === 'ON_HOLD' && !remarks.trim())) return;
    setBusy(true);
    setError('');
    try {
      setDetail(await complaints.updateComplaintStatus(id, status, remarks.trim() || undefined));
      setRemarks('');
      onUpdated();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comment.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      setDetail(await complaints.addComplaintComment(id, comment.trim()));
      setComment('');
      onUpdated();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save(request: () => Promise<CommunityComplaintDetail>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await request();
      // These answers leave the conversation out, so the ticket is read again.
      const fresh = await complaints.getComplaint(id);
      setDetail(fresh);
      if (workingStatuses.includes(fresh.status as CommunityComplaintWorkingStatus)) setStatus(fresh.status as CommunityComplaintWorkingStatus);
      setAssignee(null);
      setVisit('');
      onUpdated();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const assign = (personId: number) => save(() => api.patch(`/helpdesk/${id}/assign`, { assigneeId: personId }));

  const canPlan = detail && ['OPEN', 'IN_PROGRESS'].includes(detail.status);
  const canUpdateStatus = detail && workingStatuses.includes(detail.status as CommunityComplaintWorkingStatus);
  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} size="lg" title={detail?.ticketNumber || 'Ticket details'} description={detail?.subject}>
      {error ? <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <Spinner label="Loading ticket details" /> : null}
      {detail ? <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-slate-500">Status</dt><dd>{label(detail.status)}</dd></div>
          <div><dt className="text-slate-500">Priority</dt><dd>{detail.priority || '—'}</dd></div>
          <div><dt className="text-slate-500">Raised by</dt><dd>{detail.raisedByName || '—'}</dd></div>
          <div><dt className="text-slate-500">Assigned to</dt><dd>{detail.assignedToName || 'Unassigned'}</dd></div>
        </dl>
        <div><h3 className="mb-1 font-semibold">Description</h3><p className="whitespace-pre-wrap text-sm">{detail.description}</p></div>
        {detail.holdReason ? <div><h3 className="font-semibold">Reason on hold</h3><p className="text-sm">{detail.holdReason}</p></div> : null}
        {detail.adminRemarks ? <div><h3 className="font-semibold">Latest update</h3><p className="text-sm">{detail.adminRemarks}</p></div> : null}
        {canPlan ? <div className="space-y-3 rounded-lg border p-4">
          <h3 className="font-semibold">{detail.assignedToName ? 'Give to someone else' : 'Assign'}</h3>
          <PersonPicker label="Name of a staff member" value={assignee} onChange={setAssignee} nobody="No staff member found with this name."
            find={async (query) => (await people.searchPeople(query)).filter(takesTickets)} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !assignee} onClick={() => void assign(assignee!.id)}>Assign ticket</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void assign(userId)}>Assign to me</Button>
          </div>
          {detail.assignedToName ? <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void save(() => api.patch(`/helpdesk/${id}/schedule`, { scheduledAt: visit })); }}>
            <Field label="Visit on" hint="The resident is told about this time."><input type="datetime-local" className={controlClass} value={visit} onChange={(event) => setVisit(event.target.value)} /></Field>
            <Button type="submit" size="sm" variant="outline" disabled={busy || !visit}>Confirm visit</Button>
          </form> : null}
        </div> : null}
        {canUpdateStatus ? <form className="space-y-3 rounded-lg border p-4" onSubmit={(event) => void updateStatus(event)}>
          <h3 className="font-semibold">Update status</h3>
          <label className="block text-sm">Status<select className="mt-1 block w-full rounded-lg border p-2" value={status} onChange={(event) => setStatus(event.target.value as CommunityComplaintWorkingStatus)} disabled={busy}>{workingStatuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
          <label className="block text-sm">{status === 'ON_HOLD' ? 'Reason for hold (required)' : 'Remarks'}<textarea className="mt-1 block w-full rounded-lg border p-2" required={status === 'ON_HOLD'} maxLength={2000} value={remarks} onChange={(event) => setRemarks(event.target.value)} disabled={busy} rows={3} /></label>
          <Button type="submit" size="sm" disabled={busy || status === detail.status || (status === 'ON_HOLD' && !remarks.trim())}>Save status</Button>
        </form> : null}
        <div className="space-y-3"><h3 className="font-semibold">Conversation</h3>
          {detail.comments?.length ? detail.comments.map((entry) => <div key={entry.id} className="rounded-lg bg-slate-50 p-3 text-sm"><span className="font-medium">{entry.authorName || 'Community member'}</span><p className="mt-1 whitespace-pre-wrap">{entry.message}</p></div>) : <p className="text-sm text-slate-500">No comments yet.</p>}
          <form className="space-y-2" onSubmit={(event) => void addComment(event)}>
            <label className="block text-sm">New comment<textarea className="mt-1 block w-full rounded-lg border p-2" required maxLength={5000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} disabled={busy} /></label>
            <Button type="submit" size="sm" variant="outline" disabled={busy || !comment.trim()}>Add comment</Button>
          </form>
        </div>
      </div> : null}
    </Modal>
  );
}
