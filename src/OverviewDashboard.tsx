import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  createCommunityAdminApi,
  createCommunityComplaintsApi,
  createCommunityFinanceApi,
  type CommunityComplaintSummary,
  type CommunityFinanceSummary,
  type PageResponse,
  type StoredUser,
} from '@manacommunityapp/api-sdk';
import { Button, NotificationBanner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { MetricCard, SkeletonList, StatusPill, type StitchStatusTone } from './components/StitchUi';

const adminApi = createCommunityAdminApi(api);
const complaintsApi = createCommunityComplaintsApi(api);
const financeApi = createCommunityFinanceApi(api);

const compactMoney = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

interface PendingBookingRow {
  id: number;
  bookingNumber: string | null;
  resourceName: string | null;
  bookingDate: string;
  startTime: string | null;
  status: string;
}

export interface OverviewShortcut {
  label: string;
  href: string;
  description: string;
}

interface OverviewDashboardProps {
  user: StoredUser;
  canMembers: boolean;
  canComplaints: boolean;
  canBookings: boolean;
  canFinance: boolean;
  canReports: boolean;
  shortcuts: readonly OverviewShortcut[];
}

function formatShortDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

interface QueueRow {
  id: string;
  title: string;
  module: string;
  dueLabel: string;
  statusLabel: string;
  tone: StitchStatusTone;
  href: string;
  actionLabel: string;
}

export default function OverviewDashboard({
  user,
  canMembers,
  canComplaints,
  canBookings,
  canFinance,
  canReports,
  shortcuts,
}: OverviewDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [memberCount, setMemberCount] = useState<number>(0);
  const [complaintTotal, setComplaintTotal] = useState<number>(0);
  const [openComplaints, setOpenComplaints] = useState<CommunityComplaintSummary[]>([]);
  const [bookingTotal, setBookingTotal] = useState<number>(0);
  const [pendingBookings, setPendingBookings] = useState<PendingBookingRow[]>([]);
  const [financeSummary, setFinanceSummary] = useState<CommunityFinanceSummary | null>(null);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    const loads = trackLoads();
    const communityId = user.communityId!;

    const [membersRes, complaintsRes, bookingsRes, financeRes] = await Promise.all([
      canMembers
        ? loads.load('members count', adminApi.getMembers(communityId, { page: 0, size: 1 }), null)
        : Promise.resolve(null),
      canComplaints
        ? loads.load('open complaints', complaintsApi.getComplaints({ page: 0, size: 5, status: 'OPEN' }), null)
        : Promise.resolve(null),
      canBookings
        ? loads.load(
            'pending bookings',
            api.get<PageResponse<PendingBookingRow>>('/resource-booking/bookings?page=0&size=5&status=PENDING'),
            null,
          )
        : Promise.resolve(null),
      canFinance
        ? loads.load('finance summary', financeApi.getSummary(), null)
        : Promise.resolve(null),
    ]);

    setMemberCount(membersRes?.totalElements ?? 0);
    setComplaintTotal(complaintsRes?.totalElements ?? 0);
    setOpenComplaints(complaintsRes?.content ?? []);
    setBookingTotal(bookingsRes?.totalElements ?? 0);
    setPendingBookings(bookingsRes?.content ?? []);
    setFinanceSummary(financeRes);
    setProblems(loads.problems());
    setLoading(false);
  }, [user.communityId, canMembers, canComplaints, canBookings, canFinance]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const communityTitle = user.communityName || `Community #${user.communityId}`;

  const queueRows: QueueRow[] = [
    ...openComplaints.slice(0, 4).map((ticket) => {
      const breached = ticket.slaStatus === 'BREACHED';
      const atRisk = ticket.slaStatus === 'AT_RISK' || ticket.slaStatus === 'DUE_SOON';
      return {
        id: `cmp-${ticket.id}`,
        title: `${ticket.ticketNumber} · ${ticket.subject}`,
        module: 'Complaints',
        dueLabel: formatShortDate(ticket.createdAt),
        statusLabel: breached ? 'SLA breached' : atRisk ? 'SLA due soon' : 'Open',
        tone: (breached ? 'error' : atRisk ? 'warning' : 'info') as StitchStatusTone,
        href: '/complaints',
        actionLabel: 'Open ticket',
      };
    }),
    ...pendingBookings.slice(0, 4).map((booking) => ({
      id: `bk-${booking.id}`,
      title: `${booking.resourceName || 'Facility'} · ${booking.bookingNumber || `#${booking.id}`}`,
      module: 'Facility bookings',
      dueLabel: formatShortDate(booking.bookingDate),
      statusLabel: 'Awaiting approval',
      tone: 'warning' as StitchStatusTone,
      href: '/facility-bookings',
      actionLabel: 'Review',
    })),
  ];

  return (
    <div className="flex flex-col gap-5 lg:gap-7">
      {/* Page Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-2xl font-semibold tracking-tight text-[#0D0D2B]">
              Community overview
            </h1>
            <StatusPill tone="success">Live sync</StatusPill>
          </div>
          <p className="text-sm text-[#5B6084]">
            Operational snapshot for {communityTitle} across residents, complaints, facility bookings, and collections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={canReports ? '/reports' : '/analytics'}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#DCE2F2] bg-white px-4 py-2 text-sm font-semibold text-[#0D0D2B] transition-colors hover:bg-[#F8FAFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <span>{canReports ? 'View reports' : 'Analytics'}</span>
          </Link>
          <Link
            to="/notices"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4338CA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              campaign
            </span>
            <span>Publish notice</span>
          </Link>
        </div>
      </header>

      {!loading ? <LoadProblemsBanner problems={problems} onRetry={() => void loadSnapshot()} /> : null}

      {/* Summary Metrics (4 KPI cards) */}
      <section aria-label="Key community metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Active members"
          icon="group"
          iconTone="primary"
          value={
            !canMembers
              ? 'Restricted'
              : loading
                ? '—'
                : countOf(problems, memberCount.toLocaleString('en-IN'), 'members count')
          }
          meta={canMembers ? 'Verified directory' : 'No directory access'}
          metaTone={canMembers ? 'info' : 'neutral'}
        />
        <MetricCard
          label="Open complaints"
          icon="support_agent"
          iconTone="warning"
          value={
            !canComplaints
              ? 'Restricted'
              : loading
                ? '—'
                : countOf(problems, complaintTotal.toLocaleString('en-IN'), 'open complaints')
          }
          meta={
            canComplaints
              ? `${openComplaints.filter((t) => t.slaStatus === 'BREACHED').length} SLA breached`
              : 'Helpdesk disabled'
          }
          metaTone={
            canComplaints && openComplaints.some((t) => t.slaStatus === 'BREACHED') ? 'warning' : 'neutral'
          }
        />
        <MetricCard
          label="Pending bookings"
          icon="event_available"
          iconTone="primary"
          value={
            !canBookings
              ? 'Restricted'
              : loading
                ? '—'
                : countOf(problems, bookingTotal.toLocaleString('en-IN'), 'pending bookings')
          }
          meta={canBookings ? 'Awaiting approval' : 'Bookings disabled'}
          metaTone="neutral"
        />
        <MetricCard
          label="Collections"
          icon="payments"
          iconTone="success"
          value={
            !canFinance
              ? 'Restricted'
              : loading
                ? '—'
                : financeSummary && !problems.failed.has('finance summary')
                  ? compactMoney.format(Number(financeSummary.totalCollected ?? 0))
                  : 'Unavailable'
          }
          meta={
            canFinance && financeSummary && !problems.failed.has('finance summary')
              ? `${financeSummary.collectionPercent ?? 0}% collected`
              : canFinance
                ? 'Finance snapshot'
                : 'Finance restricted'
          }
          metaTone={canFinance && financeSummary ? 'success' : 'neutral'}
        />
      </section>

      {/* Workflow Shortcuts */}
      <section aria-labelledby="shortcuts-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="shortcuts-heading" className="font-body text-lg font-semibold text-[#0D0D2B]">
            Available workflows
          </h2>
          <span className="text-xs text-[#5B6084]">
            Scoped to {user.role || 'Community Admin'} · {shortcuts.length} enabled
          </span>
        </div>

        {shortcuts.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {shortcuts.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className="group flex h-full flex-col justify-between gap-2 rounded-xl border border-[#DCE2F2] bg-white p-5 transition-colors hover:border-[#4F46E5] hover:bg-[#F8FAFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
              >
                <header className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-[#0D0D2B]">{item.label}</span>
                  <span
                    className="material-symbols-outlined text-[20px] text-[#4F46E5] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </header>
                <p className="text-sm text-[#5B6084]">{item.description}</p>
              </Link>
            ))}
          </div>
        ) : (
          <NotificationBanner variant="info">
            No workflows are currently enabled for your account. Ask your community administrator to review your permissions and modules.
          </NotificationBanner>
        )}
      </section>

      {/* Priority Action Queue */}
      <section
        aria-labelledby="queue-heading"
        className="overflow-hidden rounded-xl border border-[#DCE2F2] bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE2F2] p-4 lg:p-5">
          <div>
            <h2 id="queue-heading" className="font-body text-lg font-semibold text-[#0D0D2B]">
              Priority action queue
            </h2>
            <p className="text-xs text-[#5B6084]">
              Open complaints and pending facility bookings requiring administrator review
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => void loadSnapshot()} disabled={loading}>
              Refresh
            </Button>
            {canComplaints ? (
              <Link to="/complaints" className="text-xs font-semibold text-[#4F46E5] hover:underline">
                View all tickets
              </Link>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div className="p-4">
            <SkeletonList rows={3} label="Loading priority queue" />
          </div>
        ) : queueRows.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
            <span className="material-symbols-outlined text-[32px] text-[#047857]" aria-hidden="true">
              task_alt
            </span>
            <p className="text-sm font-semibold text-[#0D0D2B]">Priority queue is clear</p>
            <p className="text-xs text-[#5B6084]">
              No open complaints or pending facility booking requests require immediate action.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead className="border-b border-[#DCE2F2] bg-[#F8FAFF]">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Item
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Module
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2F2]">
                {queueRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-[#F8FAFF]">
                    <td className="px-4 py-3 text-sm font-semibold text-[#0D0D2B]">{row.title}</td>
                    <td className="px-4 py-3 text-sm text-[#5B6084]">{row.module}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#0D0D2B] tabular-nums">{row.dueLabel}</td>
                    <td className="px-4 py-3">
                      <StatusPill tone={row.tone}>{row.statusLabel}</StatusPill>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={row.href} className="text-xs font-semibold text-[#4F46E5] hover:underline">
                        {row.actionLabel}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
