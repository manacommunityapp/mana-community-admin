import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { GovernanceMeetingSummary, GovernanceProposalSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);

export default function GovernancePage() {
  const [proposals, setProposals] = useState<GovernanceProposalSummary[]>([]);
  const [meetings, setMeetings] = useState<GovernanceMeetingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [propsList, meetList] = await Promise.all([
        hubApi.getGovernanceProposals().catch(() => []),
        hubApi.getGovernanceMeetings().catch(() => []),
      ]);
      setProposals(propsList);
      setMeetings(meetList);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load association governance.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await hubApi.createGovernanceProposal({ title: title.trim(), description: description.trim() });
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

  async function vote(proposalId: number, choice: 'YES' | 'NO' | 'ABSTAIN') {
    setSaving(true);
    setError('');
    try {
      await hubApi.castGovernanceVote(proposalId, choice);
      setNotice(`Vote (${choice}) recorded.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record vote.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Association Governance & Voting"
        description="Manage RWA/society resolutions, secret ballot proposals, and AGM/committee meetings."
        actions={<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">New resolution / proposal</h2>
          <form className="space-y-3" onSubmit={submitProposal}>
            <Input required placeholder="Proposal title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea required rows={3} placeholder="Resolution details and financial/operational impact..." value={description} onChange={(e) => setDescription(e.target.value)} />
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Submitting…' : 'Create proposal'}</Button>
          </form>
        </CardContent>
      </Card>

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading governance" /></div> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-semibold">Active & recent proposals</h2>
            {proposals.length === 0 ? <EmptyState title="No proposals" description="No governance proposals found." /> : proposals.map((p) => (
              <Card key={p.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{p.title}</span>
                    <Badge>{p.status || 'OPEN'}</Badge>
                  </div>
                  {p.description ? <p className="text-sm text-slate-600">{p.description}</p> : null}
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <Button size="sm" variant="outline" disabled={saving} onClick={() => void vote(p.id, 'YES')}>Yes ({p.yesVotes ?? 0})</Button>
                    <Button size="sm" variant="outline" disabled={saving} onClick={() => void vote(p.id, 'NO')}>No ({p.noVotes ?? 0})</Button>
                    <Button size="sm" variant="outline" disabled={saving} onClick={() => void vote(p.id, 'ABSTAIN')}>Abstain ({p.abstainVotes ?? 0})</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold">Committee & AGM meetings</h2>
            {meetings.length === 0 ? <EmptyState title="No meetings" description="No committee meetings scheduled." /> : meetings.map((m) => (
              <Card key={m.id}>
                <CardContent className="space-y-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{m.title}</span>
                    <Badge>{m.status || 'SCHEDULED'}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">{[m.meetingType, m.location, m.scheduledAt ? new Date(m.scheduledAt).toLocaleString() : ''].filter(Boolean).join(' · ')}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
