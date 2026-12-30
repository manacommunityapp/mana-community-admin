import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Input, Modal, NotificationBanner, cn } from '@manacommunityapp/ui-kit';
import type { PageResponse } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { ModuleTabs, SkeletonList, StatusPill, type StitchStatusTone } from './components/StitchUi';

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

const QUICK_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED', 'COMPLETED', ''] as const;
const ALL_STATUSES = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'CANCELLED', 'REJECTED', 'WAITLISTED', 'NO_SHOW'];
const pageSize = 20;

function readable(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function bookingTone(status: string): StitchStatusTone {
  if (status === 'CONFIRMED' || status === 'COMPLETED') return 'success';
  if (status === 'PENDING' || status === 'WAITLISTED') return 'warning';
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'NO_SHOW') return 'error';
  return 'info';
}

export default function BookingApprovalsPage({ canApprove }: { canApprove: boolean }) {
  const [result, setResult] = useState<PageResponse<Booking> | null>(null);
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [decision, setDecision] = useState<{ booking: Booking; action: 'approve' | 'reject' } | null>(null);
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
    api
      .get<PageResponse<Booking>>(`/resource-booking/bookings?${query}`)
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
    return () => {
      active = false;
    };
  }, [status, page, reload]);

  function choose(booking: Booking, action: 'approve' | 'reject') {
    setComments('');
    setDecision({ booking, action });
    setNotice('');
    setError('');
  }

  async function submitDecision() {
    if (!decision || !canApprove || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.put<Booking>(`/resource-booking/bookings/${decision.booking.id}/${decision.action}`, {
        comments: comments.trim() || null,
      });
      setNotice(
        decision.action === 'approve'
          ? `Booking ${decision.booking.bookingNumber || '#' + decision.booking.id} approved.`
          : `Booking ${decision.booking.bookingNumber || '#' + decision.booking.id} rejected.`,
      );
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

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Facility bookings</h1>
          <p className="text-sm text-[#5B6084]">
            Review clubhouse, guest suite, and sports court reservations awaiting administrator sign-off.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/facilities"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#DCE2F2] bg-white px-4 py-2 text-sm font-semibold text-[#0D0D2B] hover:bg-[#F8FAFF]"
          >
            Facilities catalog
          </Link>
          <Button variant="outline" disabled={loading || saving} onClick={() => setReload((value) => value + 1)}>
            Refresh
          </Button>
        </div>
      </header>

      <ModuleTabs
        label="Events and facilities sections"
        items={[
          { label: 'Facility bookings', to: '/facility-bookings' },
          { label: 'Facilities catalog', to: '/facilities' },
          { label: 'Community events', to: '/events' },
          { label: 'Event budgets', to: '/event-budgets' },
        ]}
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      {/* Status Filter Pills + Full Select */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Booking status filter">
          {QUICK_STATUSES.map((value) => {
            const active = status === value;
            return (
              <button
                key={value || 'all'}
                type="button"
                disabled={saving}
                onClick={() => {
                  setStatus(value);
                  setPage(0);
                  setDecision(null);
                  setComments('');
                }}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-[#4F46E5] text-white'
                    : 'border border-[#DCE2F2] bg-white text-[#5B6084] hover:text-[#0D0D2B]',
                )}
              >
                {value ? readable(value) : 'All statuses'}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[#5B6084]">
          <span>Status</span>
          <select
            className="min-h-[36px] rounded-lg border border-[#DCE2F2] bg-white px-3 text-xs font-medium text-[#0D0D2B] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            value={status}
            disabled={saving}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
              setDecision(null);
              setComments('');
            }}
          >
            <option value="">All statuses</option>
            {ALL_STATUSES.map((value) => (
              <option key={value} value={value}>
                {readable(value)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <SkeletonList rows={4} label="Loading facility bookings" />
      ) : result ? (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0D0D2B] tabular-nums">
              {result.totalElements} matching booking{result.totalElements === 1 ? '' : 's'}
            </h2>
          </div>

          {result.content.length === 0 ? (
            <div className="rounded-xl border border-[#DCE2F2] bg-white p-10 text-center">
              <p className="text-sm font-semibold text-[#0D0D2B]">No matching bookings</p>
              <p className="mt-1 text-xs text-[#5B6084]">Try switching the status filter above.</p>
            </div>
          ) : (
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {result.content.map((booking) => (
                <article
                  key={booking.id}
                  className="flex h-full flex-col justify-between gap-4 rounded-xl border border-[#DCE2F2] bg-white p-5"
                >
                  <div className="flex flex-col gap-3">
                    <header className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-[#0D0D2B]">
                          {booking.resourceName || 'Facility'}
                        </h3>
                        <p className="font-mono text-xs text-[#5B6084]">
                          {booking.bookingNumber || `#${booking.id}`}
                        </p>
                      </div>
                      <StatusPill tone={bookingTone(booking.status)}>{readable(booking.status)}</StatusPill>
                    </header>

                    <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
                      <dt className="text-[#5B6084]">Date</dt>
                      <dd className="text-right font-mono text-[#0D0D2B] tabular-nums">{booking.bookingDate}</dd>
                      <dt className="text-[#5B6084]">Time slot</dt>
                      <dd className="text-right font-mono text-[#0D0D2B] tabular-nums">
                        {booking.startTime?.slice(0, 5) || '—'}–{booking.endTime?.slice(0, 5) || '—'}
                      </dd>
                      {booking.numberOfGuests != null ? (
                        <>
                          <dt className="text-[#5B6084]">Guests</dt>
                          <dd className="text-right text-[#0D0D2B] tabular-nums">{booking.numberOfGuests}</dd>
                        </>
                      ) : null}
                      {booking.paymentStatus ? (
                        <>
                          <dt className="text-[#5B6084]">Payment</dt>
                          <dd className="text-right font-medium text-[#0D0D2B]">{readable(booking.paymentStatus)}</dd>
                        </>
                      ) : null}
                    </dl>
                  </div>

                  {canApprove && booking.status === 'PENDING' && booking.approvalStatus === 'PENDING' ? (
                    <footer className="flex items-center justify-end gap-2 border-t border-[#DCE2F2] pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-[#DCE2F2] text-[#DC2626] hover:bg-[#FEF2F2]"
                        disabled={saving}
                        onClick={() => choose(booking, 'reject')}
                      >
                        Reject
                      </Button>
                      <Button size="sm" disabled={saving} onClick={() => choose(booking, 'approve')}>
                        Approve
                      </Button>
                    </footer>
                  ) : booking.approvalStatus ? (
                    <footer className="flex items-center justify-between border-t border-[#DCE2F2] pt-3 text-xs text-[#5B6084]">
                      <span>Approval</span>
                      <StatusPill tone="info">{readable(booking.approvalStatus)}</StatusPill>
                    </footer>
                  ) : null}
                </article>
              ))}
            </section>
          )}

          {result.totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE2F2] bg-white px-5 py-3">
              <span className="text-xs text-[#5B6084] tabular-nums">
                Page {page + 1} of {Math.max(1, result.totalPages)}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || page === 0}
                  onClick={() => {
                    setDecision(null);
                    setPage((value) => value - 1);
                  }}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || page + 1 >= result.totalPages}
                  onClick={() => {
                    setDecision(null);
                    setPage((value) => value + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {decision ? (
        <Modal
          open
          onClose={() => {
            if (!saving) setDecision(null);
          }}
          size="sm"
          title={decision.action === 'approve' ? 'Approve facility booking?' : 'Reject facility booking?'}
          description={`${decision.booking.resourceName || 'Facility'} · ${decision.booking.bookingDate}`}
          footer={
            <>
              <Button variant="outline" disabled={saving} onClick={() => setDecision(null)}>
                Cancel
              </Button>
              <Button
                variant={decision.action === 'reject' ? 'danger' : 'primary'}
                disabled={saving || (decision.action === 'reject' && !comments.trim())}
                onClick={() => void submitDecision()}
              >
                {saving ? 'Saving…' : decision.action === 'approve' ? 'Confirm approval' : 'Reject booking'}
              </Button>
            </>
          }
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium text-[#0D0D2B]">
            <span>{decision.action === 'approve' ? 'Approval note (optional)' : 'Rejection reason'}</span>
            <Input
              value={comments}
              disabled={saving}
              maxLength={1000}
              placeholder={
                decision.action === 'approve'
                  ? 'Optional note for the resident'
                  : 'Explain why this booking is unavailable'
              }
              onChange={(event) => setComments(event.target.value)}
            />
          </label>
        </Modal>
      ) : null}
    </div>
  );
}
