import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createHubApi, type AutomationTrustCheckDecision } from '@manacommunityapp/api-sdk';
import type { CommunityNoticeSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);
const automationApi = createAutomationApi();

export default function NoticesPage() {
  const [notices, setNotices] = useState<CommunityNoticeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [trustCheck, setTrustCheck] = useState<AutomationTrustCheckDecision | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [pinned, setPinned] = useState(false);
  const [requiresAck, setRequiresAck] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setNotices(await hubApi.getAllAdminNotices());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load community notices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function formatWithAi() {
    if (!title.trim() || !content.trim()) return;
    setAiBusy(true);
    setError('');
    try {
      const formatted = await automationApi.formatStatutoryNotice({
        title: title.trim(),
        draftBody: content.trim(),
        priority,
      });
      setTitle(formatted.data.formattedTitle);
      setContent(formatted.data.formattedBody);
      if (formatted.data.requiresAcknowledgement) setRequiresAck(true);
      setTrustCheck(
        automationApi.evaluateTrustCheck({
          actionKey: 'notice-broadcast',
          summary: `Broadcast statutory notice: ${formatted.data.formattedTitle}`,
          broadcastsToCommunity: true,
        }),
      );
      setStatusMsg(formatted.status === 'success'
        ? 'AI statutory formatting applied. Review Trust Check before publishing.'
        : 'AI is unavailable, so the standard circular template was applied. Check the wording and the reference number before publishing.');
    } finally {
      setAiBusy(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      await hubApi.createNotice({
        title: title.trim(),
        content: content.trim(),
        priority,
        pinned,
        requiresAcknowledgement: requiresAck,
      });
      setTitle('');
      setContent('');
      setPinned(false);
      setRequiresAck(false);
      setTrustCheck(null);
      setStatusMsg('Announcement published.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish announcement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Community Announcements"
        description="Publish official notices, urgent broadcasts, and circulars requiring resident acknowledgement."
        actions={<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {statusMsg ? <NotificationBanner variant="success">{statusMsg}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">Publish new announcement</h2>
          <form className="space-y-3" onSubmit={publish}>
            <Input required placeholder="Announcement title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea required rows={3} placeholder="Details for residents..." value={content} onChange={(e) => setContent(e.target.value)} />
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <select className="rounded-lg border border-slate-300 bg-white px-3 py-1.5" value={priority} onChange={(e) => setPriority(e.target.value as 'NORMAL' | 'HIGH' | 'URGENT')}>
                <option value="NORMAL">Normal priority</option>
                <option value="HIGH">High priority</option>
                <option value="URGENT">Urgent alert</option>
              </select>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin notice</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={requiresAck} onChange={(e) => setRequiresAck(e.target.checked)} /> Require acknowledgement</label>
            </div>
            {trustCheck ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <span>Human-in-the-Loop Trust Check</span>
                  <Badge variant="warning">{trustCheck.riskLevel} RISK</Badge>
                </div>
                <p>{trustCheck.reasons.join(' ')}</p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={aiBusy || !title.trim() || !content.trim()} onClick={() => void formatWithAi()}>
                {aiBusy ? 'Formatting…' : 'AI Statutory Formatter'}
              </Button>
              <Button type="submit" size="sm" disabled={saving}>{saving ? 'Publishing…' : 'Publish announcement'}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading notices" /></div> : notices.length === 0 ? (
        <EmptyState title="No announcements" description="No community notices have been published yet." />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <Card key={n.id}>
              <CardContent className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{n.title}</h3>
                    {n.priority === 'URGENT' ? <Badge variant="danger">Urgent</Badge> : n.priority === 'HIGH' ? <Badge variant="warning">High</Badge> : null}
                    {n.pinned ? <Badge variant="info">Pinned</Badge> : null}
                  </div>
                  <span className="text-xs text-slate-500">{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ''}</span>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{n.content}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
