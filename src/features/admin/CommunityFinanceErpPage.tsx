import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';
import { localMonth } from '../../lib/dates';

const ext = createPortalModulesApi(api);
type ErpTab = 'cfbos' | 'cheques' | 'treasury' | 'tds';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function CommunityFinanceErpPage({ canManageBillingRuns = false }: { canManageBillingRuns?: boolean }) {
  const [tab, setTab] = useState<ErpTab>('cfbos');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [summary, setSummary] = useState<PortalRecord>({});
  const [invoices, setInvoices] = useState<PortalRecord[]>([]);
  const [runs, setRuns] = useState<PortalRecord[]>([]);
  const [expenses, setExpenses] = useState<PortalRecord[]>([]);
  const [cheques, setCheques] = useState<PortalRecord[]>([]);
  const [unmatched, setUnmatched] = useState<PortalRecord[]>([]);
  const [funds, setFunds] = useState<PortalRecord[]>([]);
  const [challans, setChallans] = useState<PortalRecord[]>([]);
  const [tdsLiability, setTdsLiability] = useState<PortalRecord>({});

  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmt, setExpenseAmt] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [chequeAmt, setChequeAmt] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.getCfbosDashboardSummary(),
        ext.listCfbosInvoices(),
        canManageBillingRuns ? ext.listCfbosBillingRuns() : Promise.resolve([]),
        ext.listCfbosExpenses(),
        ext.listCheques(),
        ext.listUnmatchedTreasuryItems(),
        ext.listTreasuryFunds(),
        ext.listTdsChallans(),
        ext.getTdsLiability(),
      ]);
      setProblems(findLoadProblems([
        'the finance summary',
        'invoices',
        'billing runs',
        'expenses',
        'cheques',
        'unmatched bank transactions',
        'funds',
        'TDS challans',
        'the TDS liability',
      ], res));
      if (res[0].status === 'fulfilled') setSummary(res[0].value);
      if (res[1].status === 'fulfilled') setInvoices(res[1].value);
      if (res[2].status === 'fulfilled') setRuns(res[2].value);
      if (res[3].status === 'fulfilled') setExpenses(res[3].value);
      if (res[4].status === 'fulfilled') setCheques(res[4].value);
      if (res[5].status === 'fulfilled') setUnmatched(res[5].value);
      if (res[6].status === 'fulfilled') setFunds(res[6].value);
      if (res[7].status === 'fulfilled') setChallans(res[7].value);
      if (res[8].status === 'fulfilled') setTdsLiability(res[8].value);
    } finally {
      setLoading(false);
    }
  }, [canManageBillingRuns]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Finance ERP (CFBOS, Cheques, Treasury & TDS)"
        description="Run monthly maintenance billing cycles, record vendor expenses, clear post-dated cheques, reconcile bank statements, and monitor TDS compliance."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Billed Invoices" value={countOf(problems, invoices.length, 'invoices')} />
        <StatCard label="Billing Runs" value={canManageBillingRuns ? countOf(problems, runs.length, 'billing runs') : 'Platform-managed'} />
        <StatCard label="Unmatched Bank Txns" value={countOf(problems, unmatched.length, 'unmatched bank transactions')} />
        <StatCard label="Pending TDS" value={countOf(problems, `INR ${textOf(tdsLiability, 'totalPending', 'liabilityAmount')}`, 'the TDS liability')} helper={problems.failed.has('the finance summary') ? undefined : `Total Due: INR ${textOf(summary, 'totalReceivable', 'pendingDues')}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['cfbos', 'Billing Runs & Expenses'],
            ['cheques', 'Cheque Clearing'],
            ['treasury', 'Funds & Bank Reconciliation'],
            ['tds', 'TDS Challans & Liability'],
          ] as Array<[ErpTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading finance ERP" /></div> : null}

      {!loading && tab === 'cfbos' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Billing Runs &amp; Invoices</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {canManageBillingRuns ? (
                <Button disabled={busy || problems.failed.has('billing runs')} onClick={() => void runAction('Monthly maintenance billing run generated.', () => ext.generateCfbosBillingRun({ billingPeriod: localMonth() }))}>
                  Generate Current Month Billing Run
                </Button>
              ) : (
                <p className="text-xs text-slate-500">Global billing runs are executed at platform level; society invoices appear below.</p>
              )}
              {(canManageBillingRuns && problems.failed.has('billing runs')) || problems.failed.has('invoices') ? <NotLoaded /> : null}
              {runs.slice(0, 5).map((r, idx) => (
                <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-sm">
                  <span>{textOf(r, 'billingPeriod', 'runName')}</span>
                  <Badge>{textOf(r, 'status')}</Badge>
                </div>
              ))}
              {invoices.slice(0, 5).map((inv, idx) => (
                <div key={'inv-' + String(inv.id ?? idx)} className="flex items-center justify-between rounded-lg bg-slate-50 p-2 text-xs">
                  <span>Invoice #{textOf(inv, 'invoiceNumber', 'id')}</span>
                  <span>INR {textOf(inv, 'amount', 'totalAmount')} · {textOf(inv, 'status')}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Community Expense Register</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Expense description" value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} />
                <Input type="number" placeholder="Amount INR" value={expenseAmt} onChange={(e) => setExpenseAmt(e.target.value)} />
                <Button disabled={busy || !expenseDesc.trim() || problems.failed.has('expenses')} onClick={() => void runAction('Expense recorded.', async () => {
                  await ext.createCfbosExpense({ description: expenseDesc.trim(), amount: Number(expenseAmt) || 0 });
                  setExpenseDesc(''); setExpenseAmt('');
                })}>Log Expense</Button>
              </div>
              {problems.failed.has('expenses') ? <NotLoaded /> : null}
              {expenses.slice(0, 6).map((ex, idx) => (
                <div key={String(ex.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-sm">
                  <span>{textOf(ex, 'description', 'title')}</span>
                  <strong>INR {textOf(ex, 'amount')}</strong>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'cheques' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Log Incoming Cheque</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Cheque number" value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} className="max-w-xs" />
              <Input type="number" placeholder="Amount INR" value={chequeAmt} onChange={(e) => setChequeAmt(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !chequeNo.trim()} onClick={() => void runAction('Cheque registered.', async () => {
                await ext.createCheque({ chequeNumber: chequeNo.trim(), amount: Number(chequeAmt) || 0 });
                setChequeNo(''); setChequeAmt('');
              })}>Record Cheque</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('cheques') ? <NotLoaded /> : cheques.length === 0 ? <EmptyState title="No cheques logged" description="PDC and maintenance cheques appear here." /> : cheques.map((c, idx) => (
              <Card key={String(c.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">Cheque #{textOf(c, 'chequeNumber')}</p><p className="text-xs text-slate-500">INR {textOf(c, 'amount')} · {textOf(c, 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Cheque marked cleared.', () => ext.clearCheque(String(c.id ?? idx)))}>Mark Cleared</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'treasury' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Society Bank & Reserve Funds</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {problems.failed.has('funds') ? <NotLoaded /> : funds.length === 0 ? <EmptyState title="No fund accounts" description="Reserve and sinking fund accounts appear here." /> : funds.map((f, idx) => (
                <div key={String(f.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                  <span>{textOf(f, 'accountName', 'name')}</span>
                  <strong>INR {textOf(f, 'balance', 'currentBalance')}</strong>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Unmatched Bank Reconciliation Lines</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {problems.failed.has('unmatched bank transactions') ? <NotLoaded /> : unmatched.length === 0 ? <EmptyState title="Reconciliation clear" description="All bank statement entries match society receipts." /> : unmatched.map((u, idx) => (
                <div key={String(u.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                  <span>{textOf(u, 'narration', 'reference')}</span>
                  <Badge variant="warning">INR {textOf(u, 'amount')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'tds' && (
        <Card>
          <CardHeader><CardTitle>TDS Deductibles & Challan Filings</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {problems.failed.has('TDS challans') ? <NotLoaded /> : challans.length === 0 ? <EmptyState title="No TDS challans yet" description="Statutory vendor TDS challan filings appear here." /> : challans.map((ch, idx) => (
              <div key={String(ch.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                <span>{textOf(ch, 'challanNumber', 'section')}</span>
                <Badge>INR {textOf(ch, 'amount')}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
