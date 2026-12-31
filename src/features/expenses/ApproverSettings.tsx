import { useState } from 'react';
import { Button, Input, NotificationBanner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { statusLabel } from '../../lib/statusLabel';
import { MOST_STEPS, roleName, rolesWithoutSpare, rupees, stepsRequest, type ApprovalSteps } from './expenseApprovals';

const FIELD = 'min-h-[40px] rounded-lg border border-[#DCE2F2] bg-white px-3 text-sm text-[#0D0D2B]';

/** Shows who approves the society's expenses, and lets an administrator change it. */
export function ApproverSettings({ setup, onSaved }: { setup: ApprovalSteps; onSaved(): Promise<void> }) {
  const [draft, setDraft] = useState<{ steps: string[]; below: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!draft || saving) return;
    setError('');
    setSaving(true);
    try {
      await api.put('/expenses/approval-steps', stepsRequest(draft.steps, draft.below, setup.roles));
      await onSaved();
      setDraft(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the approvers.');
    } finally {
      setSaving(false);
    }
  }

  const noSpare = rolesWithoutSpare(draft?.steps ?? setup.steps, setup.roles);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#DCE2F2] bg-white p-5" aria-label="Who approves expenses">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0D0D2B]">Who approves expenses</h2>
          <p className="mt-1 text-sm text-[#5B6084]">
            {setup.steps.length === 0
              ? 'Nobody is chosen yet, so accounting expenses cannot be recorded.'
              : `${statusLabel(setup.steps.map(roleName).join(', then '))}.${setup.autoApproveBelow ? ` Anything below ${rupees(setup.autoApproveBelow)} is approved without asking.` : ''}`}
          </p>
          <p className="mt-1 text-xs text-[#5B6084]">The person who records an expense cannot approve it, and each step needs a different person.</p>
        </div>
        {setup.mayChange && !draft ? (
          <Button size="sm" variant="outline" onClick={() => setDraft({ steps: setup.steps.length ? [...setup.steps] : [''], below: setup.autoApproveBelow ? String(setup.autoApproveBelow) : '' })}>
            {setup.steps.length ? 'Change' : 'Choose approvers'}
          </Button>
        ) : null}
      </header>

      {noSpare.length ? (
        <NotificationBanner variant="warning">
          Too few people are {noSpare.map(roleName).join(' or ')}. If one of them records an expense, nobody is left to approve it. Choose another approver, or give the role to one more person.
        </NotificationBanner>
      ) : null}

      {draft ? (
        <div className="flex flex-col gap-3 border-t border-[#DCE2F2] pt-3">
          {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
          {draft.steps.map((role, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-14 text-[#5B6084]">Step {index + 1}</span>
              <select aria-label={`Approver for step ${index + 1}`} className={FIELD} value={role} disabled={saving}
                onChange={(event) => setDraft({ ...draft, steps: draft.steps.map((item, at) => (at === index ? event.target.value : item)) })}>
                <option value="">Choose who approves</option>
                {setup.roles.filter((item) => item.people > 0 || item.role === role).map((item) => (
                  <option key={item.role} value={item.role}>{roleName(item.role)} ({item.people})</option>
                ))}
              </select>
              {draft.steps.length > 1 ? (
                <Button size="sm" variant="ghost" disabled={saving} aria-label={`Remove step ${index + 1}`} onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, at) => at !== index) })}>Remove</Button>
              ) : null}
            </div>
          ))}
          <label className="flex flex-wrap items-center gap-2 text-sm text-[#5B6084]">
            Approve without asking below INR
            <Input type="number" min="1" className="max-w-[140px]" placeholder="Never" value={draft.below} disabled={saving} onChange={(event) => setDraft({ ...draft, below: event.target.value })} />
          </label>
          <p className="text-xs text-[#5B6084]">This applies to every new society expense. Expenses already waiting finish with the approvers they started with.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save approvers'}</Button>
            {draft.steps.length < MOST_STEPS ? <Button size="sm" variant="outline" disabled={saving} onClick={() => setDraft({ ...draft, steps: [...draft.steps, ''] })}>Add a step</Button> : null}
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => { setDraft(null); setError(''); }}>Cancel</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
