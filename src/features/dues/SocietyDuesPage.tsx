import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { localDate, localMonth } from '../../lib/dates';
import { downloadFile } from '../../lib/downloadFile';
import { Check, Field, FormDialog, controlClass, errorText } from '../../lib/FormDialog';
import { inr } from '../../lib/formValues';
import { statusLabel } from '../../lib/statusLabel';
import {
  CHARGES, PAYMENT_MODES, chargesDraft, dueStatus, filterDues, generateMessage, generateRequest, outstandingOf, paymentRequest, scheduleRequest,
  type Arrears, type ArrearsRow, type BillingSchedule, type ChargesDraft, type Due, type DuesSummary, type GenerateResult,
} from './duesForms';

const BASE = '/finance/maintenance';
const STEP = 50;
type Notice = { variant: 'success' | 'warning' | 'info' | 'error'; text: string };
const STATUS_VARIANT = { PAID: 'success', OVERDUE: 'danger', PARTIAL: 'warning', PENDING: 'default' } as const;

function ChargeFields({ draft, onChange }: { draft: ChargesDraft; onChange(draft: ChargesDraft): void }) {
  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      {CHARGES.map(({ key, label }) => <Field key={key} label={`${label} (₹)`}><input className={controlClass} inputMode="decimal" value={draft[key]} onChange={(event) => onChange({ ...draft, [key]: event.target.value })} /></Field>)}
      <Field label="Days to pay"><input className={controlClass} type="number" min={0} value={draft.dueDays} onChange={(event) => onChange({ ...draft, dueDays: event.target.value })} /></Field>
    </div>
    <Check label="Add GST where the law asks for it" checked={draft.applyGst} onChange={(applyGst) => onChange({ ...draft, applyGst })} />
    <Check label="Bill vacant flats too" checked={draft.includeVacantFlats} onChange={(includeVacantFlats) => onChange({ ...draft, includeVacantFlats })} />
    {draft.includeVacantFlats ? <Field label="Email of the person who pays for vacant flats"><input className={controlClass} type="email" value={draft.vacantFlatsPayerEmail} onChange={(event) => onChange({ ...draft, vacantFlatsPayerEmail: event.target.value })} /></Field> : null}
  </>;
}

function GenerateDialog({ schedule, onClose, onDone }: { schedule: BillingSchedule | null; onClose(): void; onDone(notice: Notice): void }) {
  const [draft, setDraft] = useState(() => chargesDraft(schedule));
  const [month, setMonth] = useState(localMonth());
  const [reference, setReference] = useState('');
  const [checked, setChecked] = useState(false);
  return (
    <FormDialog size="lg" title="Make bills" action="Make the bills" disabled={!checked} onClose={onClose}
      onSubmit={async () => {
        const result = await api.post<GenerateResult>(`${BASE}/dues/generate`, generateRequest(draft, month, reference), { timeoutMs: 120_000 });
        onDone(generateMessage(result, month));
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Month"><input className={controlClass} type="month" value={month} onChange={(event) => { setMonth(event.target.value); setChecked(false); }} /></Field>
        <Field label="Name of an extra charge" hint="Only for a second bill in the same month, such as painting."><input className={controlClass} value={reference} onChange={(event) => { setReference(event.target.value); setChecked(false); }} /></Field>
      </div>
      <ChargeFields draft={draft} onChange={(next) => { setDraft(next); setChecked(false); }} />
      <Check label="I checked the amounts. Every flat with a resident gets a bill." checked={checked} onChange={setChecked} />
    </FormDialog>
  );
}

function ScheduleDialog({ schedule, onClose, onDone }: { schedule: BillingSchedule | null; onClose(): void; onDone(notice: Notice): void }) {
  const [draft, setDraft] = useState(() => chargesDraft(schedule));
  const [day, setDay] = useState(String(schedule?.dayOfMonth ?? 1));
  const [enabled, setEnabled] = useState(schedule?.enabled ?? true);
  return (
    <FormDialog size="lg" title="Monthly bills" description="Bills are made by themselves on this day every month." action="Save" onClose={onClose}
      onSubmit={async () => {
        await api.put(`${BASE}/billing-schedule`, scheduleRequest(draft, day, enabled));
        onDone({ variant: 'success', text: enabled ? `Bills will be made on day ${day} of every month.` : 'Automatic bills are switched off.' });
      }}>
      <Check label="Make bills automatically" checked={enabled} onChange={setEnabled} />
      <Field label="Day of the month (1 to 28)"><input className={controlClass} type="number" min={1} max={28} value={day} onChange={(event) => setDay(event.target.value)} /></Field>
      <ChargeFields draft={draft} onChange={setDraft} />
    </FormDialog>
  );
}

function PaymentDialog({ due, onClose, onDone }: { due: Due; onClose(): void; onDone(notice: Notice): void }) {
  const [amount, setAmount] = useState(String(outstandingOf(due)));
  const [mode, setMode] = useState('CASH');
  return (
    <FormDialog title={`Payment from ${due.unitNumber || due.ownerName || 'resident'}`} description="For money already received outside the app." action="Record payment" onClose={onClose}
      onSubmit={async () => {
        const result = await api.post<{ receiptNumber?: string; outstanding?: number }>(`${BASE}/dues/${due.id}/pay`, paymentRequest(due, amount, mode));
        onDone({ variant: 'success', text: `Payment recorded${result.receiptNumber ? `, receipt ${result.receiptNumber}` : ''}.${result.outstanding ? ` ${inr(result.outstanding)} is still to pay.` : ''}` });
      }}>
      <Field label="Amount received (₹)" hint={`${inr(outstandingOf(due))} is still to pay.`}><input className={controlClass} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
      <Field label="Paid by"><select className={controlClass} value={mode} onChange={(event) => setMode(event.target.value)}>{PAYMENT_MODES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
    </FormDialog>
  );
}

export default function SocietyDuesPage() {
  const [dues, setDues] = useState<Due[]>([]);
  const [summary, setSummary] = useState<DuesSummary | null>(null);
  const [arrears, setArrears] = useState<Arrears | null>(null);
  const [schedule, setSchedule] = useState<BillingSchedule | null>(null);
  const [scheduleKnown, setScheduleKnown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tab, setTab] = useState<'bills' | 'arrears'>('bills');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(STEP);
  const [dialog, setDialog] = useState<{ kind: 'generate' | 'schedule' | 'remind' } | { kind: 'pay'; due: Due } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [list, totals, late, plan] = await Promise.allSettled([
      api.get<{ content?: Due[] }>(`${BASE}/dues`, { params: { page: 0, size: 5000 } }),
      api.get<DuesSummary>(`${BASE}/summary`),
      api.get<Arrears>(`${BASE}/arrears`),
      api.get<BillingSchedule | null>(`${BASE}/billing-schedule`),
    ]);
    if (list.status === 'fulfilled') setDues([...(list.value.content ?? [])].sort((a, b) => b.id - a.id));
    if (totals.status === 'fulfilled') setSummary(totals.value);
    if (late.status === 'fulfilled') setArrears(late.value);
    if (plan.status === 'fulfilled') setSchedule(plan.value || null);
    // Without knowing the current settings, saving would overwrite them.
    setScheduleKnown(plan.status === 'fulfilled');
    const failed = [list, totals, late, plan].find((result) => result.status === 'rejected');
    setError(failed?.status === 'rejected' ? errorText(failed.reason) : '');
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  function done(result: Notice) {
    setDialog(null);
    setNotice(result);
    void load();
  }
  async function download(due: Due, kind: 'invoices' | 'receipt') {
    setBusyId(due.id);
    setNotice(null);
    try {
      await downloadFile(`${BASE}/${kind}/${due.id}/pdf`, `${kind === 'receipt' ? 'receipt' : 'invoice'}-${due.id}.pdf`, `${BASE}/summary`);
    } catch (cause) {
      setNotice({ variant: 'error', text: errorText(cause) });
    } finally {
      setBusyId(null);
    }
  }

  const today = localDate();
  const filtered = filterDues(dues, status, search, today);
  const unpaid = dues.filter((due) => dueStatus(due, today) !== 'PAID').length;
  const columns: DataTableColumn<Due>[] = [
    { key: 'unit', header: 'Flat', cell: (due) => <span className="font-medium">{due.unitNumber || '—'}</span> },
    { key: 'owner', header: 'Resident', cell: (due) => due.ownerName || '—' },
    { key: 'month', header: 'Month', cell: (due) => due.month || '—' },
    { key: 'amount', header: 'Billed', cell: (due) => inr(due.amount) },
    { key: 'outstanding', header: 'To pay', cell: (due) => inr(outstandingOf(due)) },
    { key: 'due', header: 'Due by', cell: (due) => due.dueDate?.slice(0, 10) || '—' },
    { key: 'status', header: 'Status', cell: (due) => { const value = dueStatus(due, today); return <Badge variant={STATUS_VARIANT[value]}>{value === 'PARTIAL' ? 'Part paid' : statusLabel(value)}</Badge>; } },
    { key: 'actions', header: 'Actions', cell: (due) => {
      const paid = dueStatus(due, today) === 'PAID';
      const who = `${due.unitNumber || due.ownerName || due.id} ${due.month || ''}`.trim();
      return <div className="flex flex-wrap gap-1">
        {!paid ? <Button size="sm" variant="outline" aria-label={`Record payment for ${who}`} onClick={() => { setNotice(null); setDialog({ kind: 'pay', due }); }}>Record payment</Button> : null}
        <Button size="sm" variant="ghost" disabled={busyId === due.id} aria-label={`Download invoice for ${who}`} onClick={() => void download(due, 'invoices')}>Invoice</Button>
        {paid ? <Button size="sm" variant="ghost" disabled={busyId === due.id} aria-label={`Download receipt for ${who}`} onClick={() => void download(due, 'receipt')}>Receipt</Button> : null}
      </div>;
    } },
  ];
  const arrearsColumns: DataTableColumn<ArrearsRow>[] = [
    { key: 'flat', header: 'Flat', cell: (row) => <span className="font-medium">{row.flatNumber || '—'}</span> },
    { key: 'name', header: 'Resident', cell: (row) => row.residentName || '—' },
    { key: 'bills', header: 'Unpaid bills', cell: (row) => row.openInvoices },
    { key: 'notDue', header: 'Not yet due', cell: (row) => inr(row.notYetDue) },
    { key: 'd30', header: '1–30 days late', cell: (row) => inr(row.days1To30) },
    { key: 'd60', header: '31–60', cell: (row) => inr(row.days31To60) },
    { key: 'd90', header: '61–90', cell: (row) => inr(row.days61To90) },
    { key: 'over', header: 'Over 90', cell: (row) => inr(row.over90Days) },
    { key: 'total', header: 'Total', cell: (row) => <span className="font-medium">{inr(row.outstanding)}</span> },
  ];

  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading society dues" /></div>;
  return (
    <div className="space-y-5">
      <PageHeader title="Society dues" description="Maintenance bills for every flat, what was paid and what is late."
        actions={<div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => { setNotice(null); setDialog({ kind: 'generate' }); }}>Make bills</Button>
          <Button size="sm" variant="outline" disabled={!scheduleKnown} onClick={() => { setNotice(null); setDialog({ kind: 'schedule' }); }}>Monthly bills</Button>
          <Button size="sm" variant="outline" disabled={unpaid === 0} onClick={() => { setNotice(null); setDialog({ kind: 'remind' }); }}>Send reminders</Button>
        </div>} />
      {notice ? <NotificationBanner variant={notice.variant}>{notice.text}</NotificationBanner> : null}
      {error ? <NotificationBanner variant="error"><span className="flex flex-wrap items-center gap-3">Some of this page did not load: {error} <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button></span></NotificationBanner> : null}
      {summary ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Still to be paid" value={inr(summary.totalDue)} />
          <StatCard label="Paid" value={inr(summary.totalPaid)} />
          <StatCard label="Waiting for payment" value={summary.pendingCount ?? 0} />
          <StatCard label="Overdue bills" value={summary.overdueCount ?? 0} />
        </div>
      ) : null}
      {scheduleKnown ? <p className="text-sm text-slate-600">{schedule?.enabled ? `Bills are made automatically on day ${schedule.dayOfMonth} of every month.` : 'Bills are not made automatically. Set this under Monthly bills.'}</p> : null}
      <div className="flex flex-wrap items-end gap-3">
        <Button size="sm" variant={tab === 'bills' ? 'primary' : 'outline'} aria-pressed={tab === 'bills'} onClick={() => setTab('bills')}>Bills</Button>
        <Button size="sm" variant={tab === 'arrears' ? 'primary' : 'outline'} aria-pressed={tab === 'arrears'} onClick={() => setTab('arrears')}>Who owes what</Button>
        {tab === 'bills' ? <>
          <Field label="Status"><select className={controlClass} value={status} onChange={(event) => { setStatus(event.target.value); setShown(STEP); }}>
            {[['ALL', 'All'], ['PENDING', 'Pending'], ['PARTIAL', 'Part paid'], ['OVERDUE', 'Overdue'], ['PAID', 'Paid']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Search"><input className={controlClass} type="search" placeholder="Flat, name or month" value={search} onChange={(event) => { setSearch(event.target.value); setShown(STEP); }} /></Field>
        </> : null}
      </div>
      <Card><CardContent className="p-0">
        {tab === 'bills'
          ? <DataTable caption="Maintenance bills" columns={columns} rows={filtered.slice(0, shown)} getRowId={(due) => due.id} emptyState={<EmptyState title={dues.length ? 'No bills match' : 'No bills yet'} description={dues.length ? 'Try another status or search.' : 'Make the first bills with the button above.'} />} />
          : <DataTable caption="Unpaid amounts by resident" columns={arrearsColumns} rows={arrears?.rows ?? []} getRowId={(row) => row.residentId} emptyState={<EmptyState title={arrears ? 'Nobody owes anything' : 'Not available'} description={arrears ? 'Every bill is paid.' : 'This list did not load.'} />} />}
      </CardContent></Card>
      {tab === 'bills' && filtered.length > shown ? <Button variant="outline" onClick={() => setShown(shown + STEP)}>Show more ({filtered.length - shown} left)</Button> : null}

      {dialog?.kind === 'generate' ? <GenerateDialog schedule={schedule} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.kind === 'schedule' ? <ScheduleDialog schedule={schedule} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.kind === 'pay' ? <PaymentDialog due={dialog.due} onClose={() => setDialog(null)} onDone={done} /> : null}
      {dialog?.kind === 'remind' ? (
        <FormDialog title="Remind everyone who has not paid?" action="Send reminders" onClose={() => setDialog(null)}
          onSubmit={async () => { const result = await api.post<{ sent?: number }>(`${BASE}/dues/remind`, {}, { timeoutMs: 120_000 }); done({ variant: 'success', text: `${result.sent ?? 0} reminder${result.sent === 1 ? '' : 's'} sent.` }); }}>
          <p className="text-sm">One reminder goes out for each of the {unpaid} unpaid bill{unpaid === 1 ? '' : 's'}, including those that are not due yet.</p>
        </FormDialog>
      ) : null}
    </div>
  );
}
