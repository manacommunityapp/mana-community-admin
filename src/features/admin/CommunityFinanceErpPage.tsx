import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';
import { localMonth } from '../../lib/dates';
import { statusLabel } from '../../lib/statusLabel';

const ext = createPortalModulesApi(api);
type ErpTab = 'cfbos' | 'cheques' | 'treasury' | 'tds';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

interface ApprovalSteps {
  steps: string[];
  roles: Array<{ role: string; people: number }>;
  mayChange: boolean;
}

/** First and last day of a YYYY-MM month. */
function monthPeriod(month: string): PortalRecord {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(year, number, 0).getDate();
  return { billingPeriodStart: `${month}-01`, billingPeriodEnd: `${month}-${String(lastDay).padStart(2, '0')}`, runType: 'REGULAR' };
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
  const [expenseCategories, setExpenseCategories] = useState<PortalRecord[]>([]);
  const [expenseCategoryId, setExpenseCategoryId] = useState('');
  const expenseCategory = expenseCategories.find((category) => String(category.id) === expenseCategoryId);

  const [newCategory, setNewCategory] = useState('');
  const [approval, setApproval] = useState<ApprovalSteps | null>(null);
  const [approver, setApprover] = useState('');

  const loadExpenseSetup = useCallback(async () => {
    const [categories, steps] = await Promise.allSettled([
      api.get<PortalRecord[]>('/cfbos/expenses/categories'),
      api.get<ApprovalSteps>('/expenses/approval-steps'),
    ]);
    if (categories.status === 'fulfilled') setExpenseCategories(Array.isArray(categories.value) ? categories.value.filter((category) => category.isActive !== false) : []);
    if (steps.status === 'fulfilled') setApproval(steps.value);
  }, []);
  useEffect(() => { void loadExpenseSetup(); }, [loadExpenseSetup]);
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
                <Button disabled={busy || problems.failed.has('billing runs')} onClick={() => void runAction('Monthly maintenance billing run generated.', () => ext.generateCfbosBillingRun(monthPeriod(localMonth())))}>
                  Generate Current Month Billing Run
                </Button>
              ) : (
                <p className="text-xs text-slate-500">Global billing runs are executed at platform level; society invoices appear below.</p>
              )}
              {(canManageBillingRuns && problems.failed.has('billing runs')) || problems.failed.has('invoices') ? <NotLoaded /> : null}
              {runs.slice(0, 5).map((r, idx) => (
                <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-sm">
                  <span>{textOf(r, 'billingPeriodStart', 'runNumber')}</span>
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
              {approval && approval.steps.length === 0 ? (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                  <p>Expenses need somebody to approve them. Nobody is chosen for this society yet.</p>
                  {approval.mayChange ? (
                    <div className="flex flex-wrap gap-2">
                      <select aria-label="Who approves expenses" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={approver} onChange={(e) => setApprover(e.target.value)}>
                        <option value="">Choose who approves</option>
                        {approval.roles.filter((item) => item.people > 0).map((item) => <option key={item.role} value={item.role}>{item.role.replace(/_/g, ' ').toLowerCase()} ({item.people})</option>)}
                      </select>
                      <Button size="sm" disabled={busy || !approver} onClick={() => void runAction('Expense approver saved.', async () => {
                        await api.put('/expenses/approval-steps', { steps: [approver] });
                        await loadExpenseSetup();
                      })}>Save approver</Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {expenseCategories.length === 0 ? (
                <div className="flex flex-wrap gap-2">
                  <Input placeholder="First expense category (e.g. Repairs)" maxLength={100} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="max-w-xs" />
                  <Button size="sm" variant="outline" disabled={busy || !newCategory.trim()} onClick={() => void runAction('Expense category added.', async () => {
                    const name = newCategory.trim();
                    // Codes are shared by every society, so the name alone could already be taken.
                    const code = `${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 12)}_${Date.now().toString(36).toUpperCase().slice(-6)}`;
                    await api.post('/cfbos/expenses/categories', { name, code });
                    setNewCategory('');
                    await loadExpenseSetup();
                  })}>Add category</Button>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Expense description" value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} />
                <select aria-label="Expense category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={expenseCategoryId} onChange={(e) => setExpenseCategoryId(e.target.value)}>
                  <option value="">{expenseCategories.length === 0 ? 'No categories set up' : 'Category'}</option>
                  {expenseCategories.map((category) => <option key={String(category.id)} value={String(category.id)}>{textOf(category, 'name')}</option>)}
                </select>
                <Input type="number" placeholder="Amount INR" value={expenseAmt} onChange={(e) => setExpenseAmt(e.target.value)} />
                <Button disabled={busy || approval?.steps.length === 0 || !expenseDesc.trim() || !expenseCategory || !(Number(expenseAmt) > 0) || problems.failed.has('expenses')} onClick={() => void runAction('Expense recorded.', async () => {
                  await ext.createCfbosExpense({
                    description: expenseDesc.trim(),
                    expenseCategoryId: Number(expenseCategoryId),
                    lines: [{ description: expenseDesc.trim(), quantity: 1, rate: Number(expenseAmt), accountId: expenseCategory?.accountId ?? undefined }],
                  });
                  setExpenseDesc(''); setExpenseAmt('');
                })}>Log Expense</Button>
              </div>
              {problems.failed.has('expenses') ? <NotLoaded /> : null}
              {expenses.slice(0, 6).map((ex, idx) => (
                <div key={String(ex.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-sm">
                  <span>{textOf(ex, 'description', 'title')}</span>
                  <span className="flex items-center gap-2"><strong>INR {textOf(ex, 'totalAmount', 'amount')}</strong><Badge>{statusLabel(textOf(ex, 'status'))}</Badge></span>
                </div>
              ))}
              <Link to="/expense-approvals" className="inline-block text-sm font-semibold text-[#4F46E5] hover:underline">Approve or reject waiting expenses</Link>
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
