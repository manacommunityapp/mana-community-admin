import { useEffect, useState } from 'react';
import { createCommunityComplaintsApi, type CommunityComplaintSummary } from '@manacommunityapp/api-sdk';
import { Button, EmptyState, cn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import ComplaintDetail, { ComplaintDetailPanel } from './ComplaintDetail';
import { SkeletonList, StatusPill, type StitchStatusTone } from './components/StitchUi';

const complaintsApi = createCommunityComplaintsApi(api);
const PAGE_SIZE = 20;
const STATUSES = ['ALL', 'OPEN', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'REJECTED'] as const;

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusPillTone(ticket: CommunityComplaintSummary): StitchStatusTone {
  if (ticket.slaStatus === 'BREACHED') return 'error';
  if (ticket.slaStatus === 'AT_RISK' || ticket.slaStatus === 'DUE_SOON') return 'warning';
  if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') return 'success';
  if (ticket.status === 'REJECTED') return 'error';
  if (ticket.status === 'ON_HOLD') return 'warning';
  return 'info';
}

export default function ComplaintsPage({ userId }: { userId: number }) {
  const [items, setItems] = useState<CommunityComplaintSummary[]>([]);
  const [status, setStatus] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileModalId, setMobileModalId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    complaintsApi
      .getComplaints({ page, size: PAGE_SIZE, status })
      .then((result) => {
        if (!active) return;
        setItems(result.content);
        setTotalElements(result.totalElements);
        setTotalPages(result.totalPages);
        setSelectedId((prev) => {
          if (prev && result.content.some((t) => t.id === prev)) return prev;
          return result.content[0]?.id ?? null;
        });
        setError('');
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load community complaints.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, status, revision]);

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Complaints queue</h1>
          <p className="text-sm text-[#5B6084]">
            Triage {totalElements.toLocaleString('en-IN')} resident ticket{totalElements === 1 ? '' : 's'}, monitor SLA deadlines, and update resolution threads.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setRevision((v) => v + 1)} disabled={loading}>
          Refresh
        </Button>
      </header>

      {/* Status Pill Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Ticket status filter">
        {STATUSES.map((value) => {
          const active = status === value;
          const labelText =
            value === 'ALL'
              ? 'All tickets'
              : value
                  .replaceAll('_', ' ')
                  .toLowerCase()
                  .replace(/^\w/, (c) => c.toUpperCase());
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setPage(0);
                setStatus(value);
              }}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]',
                active
                  ? 'bg-[#4F46E5] text-white'
                  : 'border border-[#DCE2F2] bg-white text-[#5B6084] hover:text-[#0D0D2B]',
              )}
            >
              {labelText}
            </button>
          );
        })}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE2F2] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => setRevision((v) => v + 1)}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading ? (
        <SkeletonList rows={5} label="Loading community complaints" />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
          <EmptyState
            title="No complaints found"
            description="No tickets match this status for the active community."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Ticket Queue (5 cols) */}
          <section
            aria-label="Ticket queue"
            className="overflow-hidden rounded-xl border border-[#DCE2F2] bg-white lg:col-span-5"
          >
            <div className="divide-y divide-[#DCE2F2]">
              {items.map((ticket) => {
                const isSelected = ticket.id === selectedId;
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(ticket.id);
                      if (window.innerWidth < 1024) setMobileModalId(ticket.id);
                    }}
                    className={cn(
                      'flex w-full flex-col gap-1.5 p-4 text-left transition-colors',
                      isSelected
                        ? 'border-l-4 border-l-[#4F46E5] bg-[#F8FAFF]'
                        : 'hover:bg-[#F8FAFF]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#5B6084] tabular-nums">
                        {ticket.ticketNumber} · {formatDate(ticket.createdAt)}
                      </span>
                      <StatusPill tone={statusPillTone(ticket)}>
                        {ticket.slaStatus === 'BREACHED'
                          ? 'SLA breached'
                          : ticket.status.replaceAll('_', ' ')}
                      </StatusPill>
                    </div>
                    <h2 className="text-sm font-semibold text-[#0D0D2B]">{ticket.subject}</h2>
                    <p className="text-xs text-[#5B6084]">
                      {[ticket.category, ticket.assignedToName || 'Unassigned', ticket.raisedByName]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </button>
                );
              })}
            </div>

            {totalPages > 1 ? (
              <footer className="flex items-center justify-between border-t border-[#DCE2F2] px-4 py-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-[#5B6084] tabular-nums">
                  Page {page + 1} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
                >
                  Next
                </Button>
              </footer>
            ) : null}
          </section>

          {/* Ticket Detail & Conversation Split Pane (7 cols on lg+) */}
          <section
            aria-label="Selected ticket detail"
            className="hidden rounded-xl border border-[#DCE2F2] bg-white p-5 lg:col-span-7 lg:block lg:p-6"
          >
            {selectedId !== null ? (
              <ComplaintDetailPanel
                key={selectedId}
                id={selectedId}
                userId={userId}
                onUpdated={() => setRevision((value) => value + 1)}
              />
            ) : (
              <EmptyState title="Select a ticket" description="Choose a ticket from the queue to view details." />
            )}
          </section>
        </div>
      )}

      {mobileModalId !== null ? (
        <ComplaintDetail
          key={`modal-${mobileModalId}`}
          id={mobileModalId}
          userId={userId}
          onClose={() => setMobileModalId(null)}
          onUpdated={() => setRevision((value) => value + 1)}
        />
      ) : null}
    </div>
  );
}
