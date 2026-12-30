import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { createCommunityFinanceApi, type CommunityFinanceSummary } from '@manacommunityapp/api-sdk';
import { EmptyState, NotificationBanner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { MetricCard, ModuleTabs, SkeletonList } from './components/StitchUi';

const financeApi = createCommunityFinanceApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
function amount(value: number | null | undefined): string {
  return money.format(Number(value ?? 0));
}

function bucketBarColor(period: string, index: number): string {
  const lower = period.toLowerCase();
  if (lower.includes('90+') || lower.includes('90 ') || index >= 3) return 'bg-[#DC2626]';
  if (lower.includes('61') || lower.includes('31') || index >= 1) return 'bg-[#B45309]';
  return 'bg-[#0369A1]';
}

export default function FinancePage() {
  const [summary, setSummary] = useState<CommunityFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    financeApi
      .getSummary()
      .then((result) => {
        if (active) {
          setSummary(result);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load community finance summary.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const buckets = summary?.agingBuckets ?? [];

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Finance dashboard</h1>
          <p className="text-sm text-[#5B6084]">
            Community billing, collections, expenses, and receivables aging breakdown.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/reports"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#DCE2F2] bg-white px-4 py-2 text-sm font-semibold text-[#0D0D2B] hover:bg-[#F8FAFF]"
          >
            Income &amp; expense report
          </Link>
          <Link
            to="/society-dues"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4338CA]"
          >
            Manage society dues
          </Link>
        </div>
      </header>

      <ModuleTabs
        label="Finance sections"
        items={[
          { label: 'Finance dashboard', to: '/finance' },
          { label: 'Society dues', to: '/society-dues' },
          { label: 'ERP, cheques & TDS', to: '/finance-erp' },
          { label: 'Bank reconciliation', to: '/brs' },
          { label: 'Audit & reports', to: '/reports' },
        ]}
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      {loading ? (
        <SkeletonList rows={5} label="Loading community finance summary" />
      ) : summary ? (
        <>
          {/* Primary Financial Metrics */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Total billed"
              value={amount(summary.totalBilled)}
              meta={`${summary.totalInvoices} invoices`}
              icon="receipt_long"
              iconTone="primary"
            />
            <MetricCard
              label="Collected"
              value={amount(summary.totalCollected)}
              meta={`${summary.collectionPercent}% collected`}
              metaTone="success"
              icon="payments"
              iconTone="success"
            />
            <MetricCard
              label="Outstanding"
              value={amount(summary.totalOutstanding)}
              meta={`${summary.pendingInvoices} pending invoices`}
              metaTone="warning"
              icon="schedule"
              iconTone="warning"
            />
            <MetricCard
              label="Overdue"
              value={<span className="text-[#DC2626]">{amount(summary.totalOverdue)}</span>}
              meta={`Pending expenses: ${amount(summary.pendingExpenses)}`}
              metaTone="error"
              icon="warning"
              iconTone="error"
            />
          </section>

          {/* Aging Buckets Progress + Breakdown Table */}
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <section className="flex flex-col gap-4 rounded-xl border border-[#DCE2F2] bg-white p-5 lg:col-span-5 lg:p-6">
              <header className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0D0D2B]">Receivables aging buckets</h2>
                <span className="text-xs text-[#5B6084]">INR (₹)</span>
              </header>
              {buckets.length === 0 ? (
                <EmptyState title="No aging data" description="There are no outstanding invoice buckets to display." />
              ) : (
                <div className="flex flex-col gap-4">
                  {buckets.map((bucket, index) => {
                    const widthPct = Math.max(4, Math.min(100, Number(bucket.percentage ?? 0)));
                    return (
                      <div key={bucket.period} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="text-[#0D0D2B]">
                            {bucket.period}{' '}
                            <span className="text-xs text-[#5B6084]">({bucket.count} invoices)</span>
                          </span>
                          <span className="font-mono text-xs font-medium text-[#0D0D2B] tabular-nums">
                            {amount(bucket.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE2F2]">
                          <div
                            className={`h-full rounded-full ${bucketBarColor(bucket.period, index)}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="flex flex-col overflow-hidden rounded-xl border border-[#DCE2F2] bg-white lg:col-span-7">
              <header className="flex items-center justify-between border-b border-[#DCE2F2] p-5">
                <h2 className="text-base font-semibold text-[#0D0D2B]">Outstanding balance breakdown</h2>
                <span className="text-xs text-[#5B6084]">Share of receivables</span>
              </header>
              {buckets.length === 0 ? (
                <div className="p-6">
                  <EmptyState title="No aging data" description="No outstanding balance records to break down." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] border-collapse text-left">
                    <thead className="border-b border-[#DCE2F2] bg-[#F8FAFF]">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                          Aging period
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                          Invoices
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                          Share
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                          Outstanding
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE2F2]">
                      {buckets.map((bucket) => (
                        <tr key={bucket.period} className="hover:bg-[#F8FAFF]">
                          <td className="px-4 py-3 text-sm font-semibold text-[#0D0D2B]">{bucket.period}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#5B6084] tabular-nums">
                            {bucket.count}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#5B6084] tabular-nums">
                            {bucket.percentage}%
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-medium text-[#0D0D2B] tabular-nums">
                            {amount(bucket.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : !error ? (
        <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
          <EmptyState title="Finance summary unavailable" description="No summary data was returned for this community." />
        </div>
      ) : null}
    </div>
  );
}
