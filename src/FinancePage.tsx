import { useEffect, useState } from 'react';
import { createCommunityFinanceApi, type CommunityFinanceSummary } from '@manacommunityapp/api-sdk';
import { Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const financeApi = createCommunityFinanceApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
function amount(value: number | null | undefined): string { return money.format(Number(value ?? 0)); }

export default function FinancePage() {
  const [summary, setSummary] = useState<CommunityFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    financeApi.getSummary()
      .then((result) => { if (active) { setSummary(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load community finance summary.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const columns: DataTableColumn<NonNullable<CommunityFinanceSummary['agingBuckets']>[number]>[] = [
    { key: 'period', header: 'Aging period' },
    { key: 'amount', header: 'Outstanding', cell: (bucket) => amount(bucket.amount) },
    { key: 'count', header: 'Invoices' },
    { key: 'percentage', header: 'Share', cell: (bucket) => `${bucket.percentage}%` },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Finance" description="Community billing, collections, expenses, and outstanding balances." />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community finance summary" /></div> : summary ? <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total billed" value={amount(summary.totalBilled)} />
          <StatCard label="Collected" value={amount(summary.totalCollected)} />
          <StatCard label="Outstanding" value={amount(summary.totalOutstanding)} />
          <StatCard label="Overdue" value={amount(summary.totalOverdue)} />
          <StatCard label="Collection rate" value={`${summary.collectionPercent}%`} />
          <StatCard label="Invoices" value={summary.totalInvoices} />
          <StatCard label="Pending invoices" value={summary.pendingInvoices} />
          <StatCard label="Pending expenses" value={amount(summary.pendingExpenses)} />
        </div>
        <Card><CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">Outstanding balance aging</h2>
          <DataTable caption="Outstanding invoice aging buckets" columns={columns} rows={summary.agingBuckets || []} getRowId={(bucket) => bucket.period} emptyState={<EmptyState title="No aging data" description="There are no outstanding invoice buckets to display." />} />
        </CardContent></Card>
      </> : !error ? <EmptyState title="Finance summary unavailable" description="No summary data was returned for this community." /> : null}
    </div>
  );
}
