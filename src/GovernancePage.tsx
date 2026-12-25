import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createHubApi, type GovernanceProposal, type GovernanceProposalCategory } from '@manacommunityapp/api-sdk';
import type { GovernanceMeetingSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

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

  useEffect(() => { void load(); }, [load]);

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
    <div className="space-y-5">
      <PageHeader
        title="Association Governance"
        description="Raise and support RWA/society proposals, and follow AGM and committee meetings."
        actions={<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">New resolution / proposal</h2>
          <form className="space-y-3" onSubmit={submitProposal}>
            <Input required placeholder="Proposal title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select aria-label="Category" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value as GovernanceProposalCategory)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
            </select>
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
                    <Button size="sm" variant="outline" disabled={saving || p.hasUserSupported} onClick={() => void support(Number(p.id))}>
                      {p.hasUserSupported ? 'Supported' : 'Support'}
                    </Button>
                    <span className="text-xs text-slate-500">{p.supportCount} of {p.supportThreshold} supporters needed</span>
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
