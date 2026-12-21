import { useEffect, useState } from 'react';
import { createCommunityFinanceReportsApi, type CommunityIncomeExpenseReport } from '@manacommunityapp/api-sdk';
import { Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const reportsApi = createCommunityFinanceReportsApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
function amount(value: number | null | undefined): string { return money.format(Number(value ?? 0)); }
type ReportLine = { id: string; label: string; amount: number };
const lineColumns: DataTableColumn<ReportLine>[] = [
  { key: 'label', header: 'Account group' },
  { key: 'amount', header: 'Amount', cell: (line) => amount(line.amount) },
];

export default function ReportsPage() {
  const [report, setReport] = useState<CommunityIncomeExpenseReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    reportsApi.getIncomeExpenseReport()
      .then((result) => { if (active) { setReport(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the community report.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const income: ReportLine[] = report ? [
    { id: 'maintenance', label: 'Maintenance collections', amount: report.maintenanceCollections },
    { id: 'amenity', label: 'Amenity bookings', amount: report.amenityBookings },
    { id: 'interest', label: 'Interest earned', amount: report.interestEarned },
    { id: 'other-income', label: 'Other income', amount: report.otherIncome },
  ] : [];
  const expenses: ReportLine[] = report ? [
    { id: 'security', label: 'Security', amount: report.securityExpenses },
    { id: 'housekeeping', label: 'Housekeeping', amount: report.housekeepingExpenses },
    { id: 'utilities', label: 'Electricity and power', amount: report.electricityPowerExpenses },
    { id: 'repairs', label: 'Repairs and maintenance', amount: report.repairsMaintenanceExpenses },
    { id: 'administration', label: 'Administration', amount: report.administrativeExpenses },
  ] : [];
  return (
    <div className="space-y-5">
      <PageHeader title="Reports" description={report?.period || 'Income and expenditure statement for this community.'} />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community report" /></div> : report ? <>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total income" value={amount(report.totalIncome)} />
          <StatCard label="Total expenditure" value={amount(report.totalExpenditure)} />
          <StatCard label="Surplus / deficit" value={amount(report.netSurplusDeficit)} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5"><h2 className="font-semibold">Income</h2><DataTable caption="Income breakdown" columns={lineColumns} rows={income} getRowId={(line) => line.id} emptyState={<EmptyState title="No income rows" description="No income categories were returned." />} /></CardContent></Card>
          <Card><CardContent className="space-y-3 p-5"><h2 className="font-semibold">Expenditure</h2><DataTable caption="Expenditure breakdown" columns={lineColumns} rows={expenses} getRowId={(line) => line.id} emptyState={<EmptyState title="No expense rows" description="No expense categories were returned." />} /></CardContent></Card>
        </div>
      </> : !error ? <EmptyState title="Report unavailable" description="No income and expenditure data was returned." /> : null}
    </div>
  );
}
