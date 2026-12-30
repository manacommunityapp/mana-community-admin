import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createHubApi, type GovernanceProposal, type GovernanceProposalCategory } from '@manacommunityapp/api-sdk';
import type { GovernanceMeetingSummary } from '@manacommunityapp/types';
import { Button, EmptyState, Input, NotificationBanner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { ModuleTabs, SkeletonList, StatusPill } from './components/StitchUi';

const hubApi = createHubApi(api);
const CATEGORIES: GovernanceProposalCategory[] = ['GOVERNANCE', 'FINANCE', 'INFRASTRUCTURE', 'SECURITY', 'AMENITIES'];

export default function GovernancePage() {
  const [proposals, setProposals] = useState<GovernanceProposal[]>([]);
  const [meetings, setMeetings] = useState<GovernanceMeetingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GovernanceProposalCategory>('GOVERNANCE');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [propsList, meetList] = await Promise.all([
        hubApi.getGovernanceProposals(),
        hubApi.getGovernanceMeetings(),
      ]);
      setProposals(propsList);
      setMeetings(meetList);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load association governance.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await hubApi.createGovernanceProposal({ title: title.trim(), description: description.trim(), category });
      setTitle('');
      setDescription('');
      setNotice('Governance proposal created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create proposal.');
    } finally {
      setSaving(false);
    }
  }

  async function support(proposalId: number) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await hubApi.supportGovernanceProposal(proposalId);
      setNotice('Your support has been recorded.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record your support.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Governance &amp; voting</h1>
          <p className="text-sm text-[#5B6084]">
            Raise and support RWA/society proposals, and follow AGM and committee meetings.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      </header>

      <ModuleTabs
        label="Governance and notices sections"
        items={[
          { label: 'Notices & publishing', to: '/notices' },
          { label: 'Governance & voting', to: '/governance' },
          { label: 'Elections, bylaws & polls', to: '/governance-ext' },
        ]}
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      <section className="rounded-xl border border-[#DCE2F2] bg-white p-5 lg:p-6">
        <header className="mb-4 border-b border-[#DCE2F2] pb-3">
          <h2 className="text-base font-semibold text-[#0D0D2B]">New resolution / proposal</h2>
          <p className="text-xs text-[#5B6084]">Proposals require community quorum before moving to committee review.</p>
        </header>
        <form className="grid gap-3 md:grid-cols-3" onSubmit={submitProposal}>
          <Input
            required
            className="md:col-span-2"
            placeholder="Proposal title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select
            aria-label="Category"
            className="min-h-[40px] rounded-lg border border-[#DCE2F2] bg-white px-3 py-2 text-sm text-[#0D0D2B] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            value={category}
            onChange={(e) => setCategory(e.target.value as GovernanceProposalCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <Textarea
            required
            rows={3}
            className="md:col-span-3"
            placeholder="Resolution details and financial/operational impact..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end md:col-span-3">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Submitting…' : 'Create proposal'}
            </Button>
          </div>
        </form>
      </section>

      {loading ? (
        <SkeletonList rows={4} label="Loading governance" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-7">
            <h2 className="text-sm font-semibold text-[#0D0D2B]">Active &amp; recent proposals ({proposals.length})</h2>
            {proposals.length === 0 ? (
              <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
                <EmptyState title="No proposals" description="No governance proposals found." />
              </div>
            ) : (
              proposals.map((p) => {
                const threshold = Math.max(1, Number(p.supportThreshold ?? 1));
                const count = Number(p.supportCount ?? 0);
                const pct = Math.min(100, Math.round((count / threshold) * 100));
                return (
                  <article key={p.id} className="flex flex-col gap-3 rounded-xl border border-[#DCE2F2] bg-white p-5">
                    <header className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#0D0D2B]">{p.title}</h3>
                      <StatusPill tone={p.status === 'APPROVED' ? 'success' : 'info'}>
                        {p.status || 'OPEN'}
                      </StatusPill>
                    </header>
                    {p.description ? <p className="text-sm text-[#5B6084]">{p.description}</p> : null}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#5B6084] tabular-nums">
                        <span>Quorum progress</span>
                        <span>
                          {count} / {threshold} supporters
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE2F2]">
                        <div className="h-full rounded-full bg-[#4F46E5]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <footer className="flex items-center justify-end pt-1">
                      <Button
                        size="sm"
                        variant={p.hasUserSupported ? 'outline' : 'primary'}
                        disabled={saving || p.hasUserSupported}
                        onClick={() => void support(Number(p.id))}
                      >
                        {p.hasUserSupported ? 'Supported' : 'Support proposal'}
                      </Button>
                    </footer>
                  </article>
                );
              })
            )}
          </div>

          <div className="flex flex-col gap-3 lg:col-span-5">
            <h2 className="text-sm font-semibold text-[#0D0D2B]">Committee &amp; AGM meetings ({meetings.length})</h2>
            {meetings.length === 0 ? (
              <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
                <EmptyState title="No meetings" description="No committee meetings scheduled." />
              </div>
            ) : (
              meetings.map((m) => (
                <article key={m.id} className="flex flex-col gap-1.5 rounded-xl border border-[#DCE2F2] bg-white p-5">
                  <header className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#0D0D2B]">{m.title}</h3>
                    <StatusPill tone={m.status === 'COMPLETED' ? 'neutral' : 'success'}>
                      {m.status || 'SCHEDULED'}
                    </StatusPill>
                  </header>
                  <p className="text-xs text-[#5B6084]">
                    {[
                      m.meetingType,
                      m.location,
                      m.scheduledAt
                        ? new Date(m.scheduledAt).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
