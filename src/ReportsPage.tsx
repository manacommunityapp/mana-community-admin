import { useEffect, useState } from 'react';
import { createCommunityFinanceReportsApi, type CommunityIncomeExpenseReport } from '@manacommunityapp/api-sdk';
import { EmptyState, NotificationBanner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { MetricCard, ModuleTabs, SkeletonList, StatusPill } from './components/StitchUi';

const reportsApi = createCommunityFinanceReportsApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
function amount(value: number | null | undefined): string {
  return money.format(Number(value ?? 0));
}

type ReportLine = { id: string; label: string; amount: number };

function LedgerTable({
  title,
  badgeLabel,
  badgeTone,
  rows,
  emptyDescription,
}: {
  title: string;
  badgeLabel: string;
  badgeTone: 'success' | 'info';
  rows: ReportLine[];
  emptyDescription: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#DCE2F2] bg-white">
      <header className="flex items-center justify-between border-b border-[#DCE2F2] p-5">
        <h2 className="text-base font-semibold text-[#0D0D2B]">{title}</h2>
        <StatusPill tone={badgeTone}>{badgeLabel}</StatusPill>
      </header>
      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState title="No entries" description={emptyDescription} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-[#DCE2F2] bg-[#F8FAFF]">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                  Account group
                </th>
                <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                  Amount (INR)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE2F2]">
              {rows.map((line) => (
                <tr key={line.id} className="hover:bg-[#F8FAFF]">
                  <td className="px-4 py-3 text-sm font-medium text-[#0D0D2B]">{line.label}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-medium text-[#0D0D2B] tabular-nums">
                    {amount(line.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function ReportsPage() {
  const [report, setReport] = useState<CommunityIncomeExpenseReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    reportsApi
      .getIncomeExpenseReport()
      .then((result) => {
        if (active) {
          setReport(result);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load the community report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const income: ReportLine[] = report
    ? [
        { id: 'maintenance', label: 'Maintenance collections', amount: report.maintenanceCollections },
        { id: 'amenity', label: 'Amenity bookings', amount: report.amenityBookings },
        { id: 'interest', label: 'Interest earned', amount: report.interestEarned },
        { id: 'other-income', label: 'Other income', amount: report.otherIncome },
      ]
    : [];
  const expenses: ReportLine[] = report
    ? [
        { id: 'security', label: 'Security', amount: report.securityExpenses },
        { id: 'housekeeping', label: 'Housekeeping', amount: report.housekeepingExpenses },
        { id: 'utilities', label: 'Electricity and power', amount: report.electricityPowerExpenses },
        { id: 'repairs', label: 'Repairs and maintenance', amount: report.repairsMaintenanceExpenses },
        { id: 'administration', label: 'Administration', amount: report.administrativeExpenses },
      ]
    : [];

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Audit &amp; reports</h1>
        <p className="text-sm text-[#5B6084]">
          {report?.period || 'Income and expenditure statement for this community.'}
        </p>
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
        <SkeletonList rows={5} label="Loading community report" />
      ) : report ? (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <MetricCard
              label="Total income"
              value={amount(report.totalIncome)}
              icon="trending_up"
              iconTone="success"
            />
            <MetricCard
              label="Total expenditure"
              value={amount(report.totalExpenditure)}
              icon="receipt"
              iconTone="info"
            />
            <MetricCard
              label="Surplus / deficit"
              value={amount(report.netSurplusDeficit)}
              meta={Number(report.netSurplusDeficit ?? 0) >= 0 ? 'Net surplus' : 'Net deficit'}
              metaTone={Number(report.netSurplusDeficit ?? 0) >= 0 ? 'success' : 'error'}
              icon="account_balance"
              iconTone={Number(report.netSurplusDeficit ?? 0) >= 0 ? 'success' : 'error'}
            />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <LedgerTable
              title="Income breakdown"
              badgeLabel="Income"
              badgeTone="success"
              rows={income}
              emptyDescription="No income categories were returned."
            />
            <LedgerTable
              title="Expenditure breakdown"
              badgeLabel="Expense"
              badgeTone="info"
              rows={expenses}
              emptyDescription="No expense categories were returned."
            />
          </div>
        </>
      ) : !error ? (
        <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
          <EmptyState title="Report unavailable" description="No income and expenditure data was returned." />
        </div>
      ) : null}
    </div>
  );
}
