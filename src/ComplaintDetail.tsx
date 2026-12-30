import { useEffect, useState, type FormEvent } from 'react';
import {
  createAccessControlApi,
  createCommunityComplaintsApi,
  type CommunityComplaintDetail,
  type CommunityComplaintWorkingStatus,
} from '@manacommunityapp/api-sdk';
import { Button, Modal, NotificationBanner, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { Field, controlClass } from './lib/FormDialog';
import { PersonPicker, type Person } from './lib/PersonPicker';
import { takesTickets } from './lib/ticketStaff';
import { SkeletonList, StatusPill, type StitchStatusTone } from './components/StitchUi';

const complaints = createCommunityComplaintsApi(api);
const people = createAccessControlApi(api);

const workingStatuses: CommunityComplaintWorkingStatus[] = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'];
function label(value: string) {
  return value.replaceAll('_', ' ');
}
function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Unable to update the ticket.';
}

function ticketTone(status: string, slaStatus?: string | null): StitchStatusTone {
  if (slaStatus === 'BREACHED') return 'error';
  if (slaStatus === 'AT_RISK' || slaStatus === 'DUE_SOON') return 'warning';
  if (status === 'RESOLVED' || status === 'CLOSED') return 'success';
  if (status === 'REJECTED') return 'error';
  if (status === 'ON_HOLD') return 'warning';
  return 'info';
}

export interface ComplaintDetailProps {
  id: number;
  userId: number;
  onClose?: () => void;
  onUpdated: () => void;
  embedded?: boolean;
}

export function ComplaintDetailPanel({ id, userId, onUpdated }: Omit<ComplaintDetailProps, 'onClose' | 'embedded'>) {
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
    setLoading(true);
    setError('');
    complaints
      .getComplaint(id)
      .then((result) => {
        if (!active) return;
        setDetail(result);
        if (workingStatuses.includes(result.status as CommunityComplaintWorkingStatus)) {
          setStatus(result.status as CommunityComplaintWorkingStatus);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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
      if (workingStatuses.includes(fresh.status as CommunityComplaintWorkingStatus)) {
        setStatus(fresh.status as CommunityComplaintWorkingStatus);
      }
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

  if (loading) return <SkeletonList rows={4} label="Loading ticket details" />;

  return (
    <div className="flex flex-col gap-5">
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {detail ? (
        <>
          <header className="flex flex-col gap-3 border-b border-[#DCE2F2] pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-[#5B6084]">{detail.ticketNumber}</span>
                <StatusPill tone={ticketTone(detail.status, detail.slaStatus)}>
                  {detail.slaStatus === 'BREACHED' ? 'SLA breached' : label(detail.status)}
                </StatusPill>
                {detail.priority ? <StatusPill tone="neutral">{detail.priority}</StatusPill> : null}
              </div>
              <h2 className="font-headline text-lg font-semibold text-[#0D0D2B]">{detail.subject}</h2>
              <p className="text-xs text-[#5B6084]">
                Reported by {detail.raisedByName || 'Resident'} · Assigned to {detail.assignedToName || 'Unassigned'}
              </p>
            </div>
          </header>

          <div className="space-y-2 rounded-lg border border-[#DCE2F2] bg-[#F8FAFF] p-4">
            <h3 className="text-xs font-semibold text-[#5B6084]">Description</h3>
            <p className="whitespace-pre-wrap text-sm text-[#0D0D2B]">{detail.description}</p>
            {detail.holdReason ? (
              <p className="pt-2 text-xs text-[#92400E]">
                <strong>Hold reason:</strong> {detail.holdReason}
              </p>
            ) : null}
            {detail.adminRemarks ? (
              <p className="pt-1 text-xs text-[#5B6084]">
                <strong>Latest update:</strong> {detail.adminRemarks}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {canPlan ? (
              <div className="space-y-3 rounded-lg border border-[#DCE2F2] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#0D0D2B]">
                  {detail.assignedToName ? 'Reassign ticket' : 'Assign ticket'}
                </h3>
                <PersonPicker
                  label="Staff member"
                  value={assignee}
                  onChange={setAssignee}
                  nobody="No staff member found with this name."
                  find={async (query) => (await people.searchPeople(query)).filter(takesTickets)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy || !assignee} onClick={() => void assign(assignee!.id)}>
                    Assign ticket
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void assign(userId)}>
                    Assign to me
                  </Button>
                </div>
                {detail.assignedToName ? (
                  <form
                    className="flex flex-wrap items-end gap-2 border-t border-[#DCE2F2] pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save(() => api.patch(`/helpdesk/${id}/schedule`, { scheduledAt: visit }));
                    }}
                  >
                    <Field label="Schedule visit" hint="Resident is notified of this slot.">
                      <input
                        type="datetime-local"
                        className={controlClass}
                        value={visit}
                        onChange={(event) => setVisit(event.target.value)}
                      />
                    </Field>
                    <Button type="submit" size="sm" variant="outline" disabled={busy || !visit}>
                      Confirm visit
                    </Button>
                  </form>
                ) : null}
              </div>
            ) : null}

            {canUpdateStatus ? (
              <form
                className="space-y-3 rounded-lg border border-[#DCE2F2] bg-white p-4"
                onSubmit={(event) => void updateStatus(event)}
              >
                <h3 className="text-sm font-semibold text-[#0D0D2B]">Update status</h3>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#0D0D2B]">
                  <span>Ticket status</span>
                  <select
                    className="min-h-[40px] rounded-lg border border-[#DCE2F2] bg-white px-3 py-2 text-sm font-normal text-[#0D0D2B] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                    value={status}
                    onChange={(event) => setStatus(event.target.value as CommunityComplaintWorkingStatus)}
                    disabled={busy}
                  >
                    {workingStatuses.map((value) => (
                      <option key={value} value={value}>
                        {label(value)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#0D0D2B]">
                  <span>{status === 'ON_HOLD' ? 'Reason for hold (required)' : 'Remarks'}</span>
                  <textarea
                    className="w-full rounded-lg border border-[#DCE2F2] bg-white p-2.5 text-sm font-normal text-[#0D0D2B] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                    required={status === 'ON_HOLD'}
                    maxLength={2000}
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                    disabled={busy}
                    rows={3}
                  />
                </label>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || status === detail.status || (status === 'ON_HOLD' && !remarks.trim())}
                >
                  Save status
                </Button>
              </form>
            ) : null}
          </div>

          {/* Conversation Thread */}
          <div className="space-y-3 border-t border-[#DCE2F2] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6084]">
              Activity &amp; conversation
            </h3>
            {detail.comments?.length ? (
              <div className="flex flex-col gap-2.5">
                {detail.comments.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-lg border border-[#DCE2F2] bg-[#F8FAFF] p-3.5 text-sm"
                  >
                    <p className="text-xs font-semibold text-[#0D0D2B]">
                      {entry.authorName || 'Community member'}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[#0D0D2B]">{entry.message}</p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#5B6084]">No comments yet.</p>
            )}

            <form className="space-y-3 pt-2" onSubmit={(event) => void addComment(event)}>
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#0D0D2B]">
                <span>Add reply or update</span>
                <textarea
                  className="w-full rounded-lg border border-[#DCE2F2] bg-white p-3 text-sm font-normal text-[#0D0D2B] placeholder:text-[#5B6084] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                  required
                  maxLength={5000}
                  rows={3}
                  placeholder="Write an update for the resident or maintenance team…"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  disabled={busy}
                />
              </label>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={busy || !comment.trim()}>
                  Post update
                </Button>
              </div>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function ComplaintDetail({ id, userId, onClose, onUpdated, embedded }: ComplaintDetailProps) {
  if (embedded) {
    return <ComplaintDetailPanel id={id} userId={userId} onUpdated={onUpdated} />;
  }
  return (
    <Modal open onClose={() => { if (onClose) onClose(); }} size="lg" title="Ticket details">
      <ComplaintDetailPanel id={id} userId={userId} onUpdated={onUpdated} />
    </Modal>
  );
}
