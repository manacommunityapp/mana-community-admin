import { useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import type { PageResponse } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

type Booking = {
  id: number;
  bookingNumber: string | null;
  resourceName: string | null;
  bookingDate: string;
  startTime: string | null;
  endTime: string | null;
  status: string;
  approvalStatus: string | null;
  paymentStatus: string | null;
  numberOfGuests: number | null;
};

const statuses = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'CANCELLED', 'REJECTED', 'WAITLISTED', 'NO_SHOW'];
const pageSize = 20;

function readable(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function BookingApprovalsPage({ canApprove }: { canApprove: boolean }) {
  const [result, setResult] = useState<PageResponse<Booking> | null>(null);
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [decision, setDecision] = useState<{ id: number; action: 'approve' | 'reject' } | null>(null);
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), size: String(pageSize) });
    if (status) query.set('status', status);
    api.get<PageResponse<Booking>>(`/resource-booking/bookings?${query}`)
      .then((data) => {
        if (!active) return;
        if (page > 0 && data.content.length === 0 && page >= data.totalPages) {
          setPage(Math.max(0, data.totalPages - 1));
          return;
        }
        setResult(data);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setResult(null);
        setError(cause instanceof Error ? cause.message : 'Could not load bookings.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [status, page, reload]);

  function choose(id: number, action: 'approve' | 'reject') {
    setComments('');
    setDecision({ id, action });
    setNotice('');
    setError('');
  }

  async function submitDecision() {
    if (!decision || !canApprove || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.put<Booking>(`/resource-booking/bookings/${decision.id}/${decision.action}`, {
        comments: comments.trim() || null,
      });
      setNotice(decision.action === 'approve' ? 'Booking approved.' : 'Booking rejected.');
      setReload((value) => value + 1);
    } catch (cause) {
      setNotice('');
      setError(cause instanceof Error ? cause.message : 'Could not submit booking decision.');
      setResult(null);
    } finally {
      setDecision(null);
      setComments('');
      setSaving(false);
    }
  }

  return <div className="space-y-5">
    <PageHeader title="Facility bookings" description="Review the selected community's bookings and requests awaiting approval." actions={<Button variant="outline" disabled={loading || saving} onClick={() => setReload((value) => value + 1)}>Refresh</Button>} />
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <Card><CardContent className="space-y-4 p-5">
      <label className="block max-w-xs space-y-1 text-sm">Booking status
        <select className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={status} disabled={saving} onChange={(event) => {
          setStatus(event.target.value);
          setPage(0);
          setDecision(null);
          setComments('');
        }}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{readable(value)}</option>)}
        </select>
      </label>
      {loading ? <Spinner label="Loading bookings" /> : result && <>
        <h2 className="font-semibold">Bookings ({result.totalElements})</h2>
        {result.content.length === 0 && <p className="text-sm text-slate-500">No matching bookings.</p>}
        {result.content.map((booking) => <article key={booking.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">{booking.resourceName || 'Facility'} · {booking.bookingNumber || '#' + booking.id}</h3>
              <p className="text-sm text-slate-600">{booking.bookingDate} · {booking.startTime?.slice(0, 5) || '—'}–{booking.endTime?.slice(0, 5) || '—'}{booking.numberOfGuests == null ? '' : ` · ${booking.numberOfGuests} guests`}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={booking.status === 'PENDING' ? 'warning' : 'default'}>{readable(booking.status)}</Badge>
              {booking.approvalStatus && <Badge variant="info">{readable(booking.approvalStatus)}</Badge>}
            </div>
          </div>
          {booking.paymentStatus && <p className="text-sm text-slate-600">Payment status: {readable(booking.paymentStatus)}</p>}
          {canApprove && booking.status === 'PENDING' && booking.approvalStatus === 'PENDING' && (
            decision?.id === booking.id ? <div className="space-y-3 border-t border-slate-200 pt-3">
              <label className="space-y-1 text-sm">{decision.action === 'approve' ? 'Approval note (optional)' : 'Rejection reason'}
                <Input value={comments} disabled={saving} maxLength={1000} onChange={(event) => setComments(event.target.value)} />
              </label>
              <div className="flex gap-2">
                <Button size="sm" disabled={saving || (decision.action === 'reject' && !comments.trim())} onClick={() => void submitDecision()}>{saving ? 'Saving…' : decision.action === 'approve' ? 'Confirm approval' : 'Confirm rejection'}</Button>
                <Button size="sm" variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel</Button>
              </div>
            </div> : <div className="flex gap-2">
              <Button size="sm" disabled={saving} onClick={() => choose(booking.id, 'approve')}>Approve</Button>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => choose(booking.id, 'reject')}>Reject</Button>
            </div>
          )}
        </article>)}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-600">Page {page + 1} of {Math.max(1, result.totalPages)}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={saving || page === 0} onClick={() => { setDecision(null); setPage((value) => value - 1); }}>Previous</Button>
            <Button size="sm" variant="outline" disabled={saving || page + 1 >= result.totalPages} onClick={() => { setDecision(null); setPage((value) => value + 1); }}>Next</Button>
          </div>
        </div>
      </>}
    </CardContent></Card>
  </div>;
}
