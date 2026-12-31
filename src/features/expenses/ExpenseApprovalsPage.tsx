import { useCallback, useEffect, useState } from 'react';
import { Button, Input, Modal, NotificationBanner } from '@manacommunityapp/ui-kit';
import { SkeletonList, StatusPill } from '../../components/StitchUi';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';
import { statusLabel } from '../../lib/statusLabel';
import { ApproverSettings } from './ApproverSettings';
import { approvalEffect, decidedExpenses, rupees, waitingExpenses, whyNotMine, type AccountingExpense, type ApprovalSteps, type WaitingRequest } from './expenseApprovals';

const SHOWN = 20;

function day(value?: string | null): string {
  return value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not given';
}

export default function ExpenseApprovalsPage({ viewerId, viewerRoles }: { viewerId: number; viewerRoles: string[] }) {
  const [waiting, setWaiting] = useState<WaitingRequest[]>([]);
  const [expenses, setExpenses] = useState<AccountingExpense[]>([]);
  const [setup, setSetup] = useState<ApprovalSteps | null>(null);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<{ request: WaitingRequest; approve: boolean } | null>(null);
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      api.get<WaitingRequest[]>('/cfbos/approvals/pending'),
      api.get<AccountingExpense[]>('/cfbos/expenses'),
      api.get<ApprovalSteps>('/expenses/approval-steps'),
    ]);
    const [requests, recorded, steps] = results;
    setProblems(findLoadProblems(['waiting expenses', 'the expense register', 'the approvers'], results));
    if (requests.status === 'fulfilled') setWaiting(waitingExpenses(requests.value ?? []));
    if (recorded.status === 'fulfilled') setExpenses(recorded.value ?? []);
    if (steps.status === 'fulfilled') setSetup(steps.value);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  function choose(request: WaitingRequest, approve: boolean) {
    setComments('');
    setNotice(null);
    setDecision({ request, approve });
  }

  async function decide() {
    if (!decision || saving) return;
    setSaving(true);
    try {
      const result = await api.post<{ status: string }>('/cfbos/approvals/action', {
        requestId: decision.request.id,
        action: decision.approve ? 'APPROVED' : 'REJECTED',
        comments: comments.trim() || null,
      });
      setNotice({
        variant: 'success',
        text: result.status === 'APPROVED' ? 'Expense approved and added to the books.' : result.status === 'REJECTED' ? 'Expense rejected.' : 'Your approval is saved. The next approver decides now.',
      });
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not save your decision.' });
    } finally {
      setDecision(null);
      setSaving(false);
      await load();
    }
  }

  const byId = new Map(expenses.map((expense) => [expense.id, expense]));
  const decided = decidedExpenses(expenses);
  const titleOf = (request: WaitingRequest) => byId.get(request.entityId)?.description || request.remarks || `Expense ${request.entityId}`;

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Expense approvals</h1>
          <p className="text-sm text-[#5B6084]">Accounting expenses wait here until they are approved. Only then are they added to the society&apos;s books.</p>
        </div>
        <Button variant="outline" disabled={loading || saving} onClick={() => void load()}>Refresh</Button>
      </header>

      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {loading ? <SkeletonList rows={4} label="Loading expense approvals" /> : (
        <>
          {setup ? <ApproverSettings setup={setup} onSaved={load} /> : null}

          <section className="flex flex-col gap-3" aria-label="Waiting for a decision">
            <h2 className="text-base font-semibold text-[#0D0D2B]">Waiting for a decision{problems.failed.has('waiting expenses') ? '' : ` (${waiting.length})`}</h2>
            {problems.failed.has('waiting expenses') ? <NotLoaded /> : waiting.length === 0 ? (
              <p className="rounded-xl border border-[#DCE2F2] bg-white p-6 text-center text-sm text-[#5B6084]">Nothing is waiting. New expenses are recorded under Finance ERP &amp; TDS.</p>
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {waiting.map((request) => {
                  const expense = byId.get(request.entityId);
                  const blocked = whyNotMine(request, viewerId, viewerRoles);
                  return (
                    <li key={request.id} className="flex flex-col gap-3 rounded-xl border border-[#DCE2F2] bg-white p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words font-semibold text-[#0D0D2B]">{titleOf(request)}</h3>
                          <p className="text-xs text-[#5B6084]">{[expense?.expenseNumber, expense?.expenseCategoryName, day(expense?.expenseDate ?? request.submittedAt)].filter(Boolean).join(' · ')}</p>
                        </div>
                        <strong className="shrink-0 tabular-nums text-[#0D0D2B]">{rupees(request.amount)}</strong>
                      </div>
                      <p className="text-sm text-[#5B6084]">
                        Recorded by {request.submittedBy === viewerId ? 'you' : request.submittedByName || 'a member of staff'}
                        {request.totalSteps && request.totalSteps > 1 ? ` · Step ${request.currentStep} of ${request.totalSteps}` : ''}
                      </p>
                      {blocked ? <p className="text-sm text-[#5B6084]">{blocked}</p> : (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" disabled={saving} onClick={() => choose(request, true)}>Approve</Button>
                          <Button size="sm" variant="outline" disabled={saving} onClick={() => choose(request, false)}>Reject</Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3" aria-label="Decided expenses">
            <h2 className="text-base font-semibold text-[#0D0D2B]">Decided</h2>
            {problems.failed.has('the expense register') ? <NotLoaded /> : decided.length === 0 ? <p className="text-sm text-[#5B6084]">No expense has been decided yet.</p> : (
              <ul className="divide-y divide-[#DCE2F2] rounded-xl border border-[#DCE2F2] bg-white">
                {decided.slice(0, SHOWN).map((expense) => (
                  <li key={expense.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-[#0D0D2B]">{expense.description || expense.expenseNumber}</p>
                      <p className="text-xs text-[#5B6084]">{expense.expenseNumber} · {day(expense.expenseDate)}{expense.approval?.rejectionReason ? ` · Reason: ${expense.approval.rejectionReason}` : ''}</p>
                    </div>
                    <span className="flex items-center gap-3"><strong className="tabular-nums">{rupees(expense.totalAmount)}</strong><StatusPill tone={expense.status === 'REJECTED' ? 'error' : 'success'}>{statusLabel(expense.status)}</StatusPill></span>
                  </li>
                ))}
              </ul>
            )}
            {decided.length > SHOWN ? <p className="text-xs text-[#5B6084]">Showing the latest {SHOWN} of {decided.length}.</p> : null}
          </section>
        </>
      )}

      {decision ? (
        <Modal
          open
          size="sm"
          onClose={() => { if (!saving) setDecision(null); }}
          title={decision.approve ? 'Approve this expense?' : 'Reject this expense?'}
          description={`${titleOf(decision.request)} · ${rupees(decision.request.amount)}`}
          footer={
            <>
              <Button variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel</Button>
              <Button variant={decision.approve ? 'primary' : 'danger'} disabled={saving || (!decision.approve && !comments.trim())} onClick={() => void decide()}>
                {saving ? 'Saving…' : decision.approve ? 'Approve expense' : 'Reject expense'}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-sm text-[#5B6084]">{decision.approve ? approvalEffect(decision.request) : 'The expense is not added to the books. It has to be recorded again if it is needed after all.'}</p>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-[#0D0D2B]">
            {decision.approve ? 'Note (optional)' : 'Reason'}
            <Input value={comments} maxLength={500} disabled={saving} onChange={(event) => setComments(event.target.value)} />
          </label>
        </Modal>
      ) : null}
    </div>
  );
}
