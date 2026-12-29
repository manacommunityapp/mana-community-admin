import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, type AutomationTrustCheckDecision } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import NoticeFields from './NoticeFields';
import { api } from './lib/api';
import { FormDialog } from './lib/FormDialog';
import { noticeDraft, noticeRequest, type Notice } from './lib/notices';
import { statusLabel } from './lib/statusLabel';

const automationApi = createAutomationApi();

function EditNotice({ notice, onClose, onSaved }: { notice: Notice; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(() => noticeDraft(notice));
  return (
    <FormDialog size="lg" title="Edit announcement" action="Save changes" onClose={onClose}
      onSubmit={async () => { await api.put(`/v1/notices/${notice.id}`, noticeRequest(draft, notice)); onSaved('The announcement was saved.'); }}>
      <NoticeFields draft={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
    </FormDialog>
  );
}

export default function NoticesPage({ userId }: { userId: number }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [editing, setEditing] = useState<Notice | null>(null);
  const [deleting, setDeleting] = useState<Notice | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [trustCheck, setTrustCheck] = useState<AutomationTrustCheckDecision | null>(null);

  const [draft, setDraft] = useState(() => noticeDraft());
  const change = (patch: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...patch }));
  const filled = Boolean(draft.title.trim() && draft.body.trim());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setNotices((await api.get<Notice[] | null>('/v1/notices/all')) ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load community notices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function formatWithAi() {
    if (!filled) return;
    setAiBusy(true);
    setError('');
    try {
      const formatted = await automationApi.formatStatutoryNotice({
        title: draft.title.trim(),
        draftBody: draft.body.trim(),
        priority: draft.priority === 'URGENT' || draft.priority === 'HIGH' ? draft.priority : 'NORMAL',
      });
      change({ title: formatted.data.formattedTitle, body: formatted.data.formattedBody, ...(formatted.data.requiresAcknowledgement ? { requiresAcknowledgement: true } : {}) });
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
    if (!filled) return;
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      await api.post('/v1/notices', noticeRequest(draft));
      setDraft(noticeDraft());
      setTrustCheck(null);
      setStatusMsg('Announcement published.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish announcement.');
    } finally {
      setSaving(false);
    }
  }

  function saved(text: string) {
    setEditing(null);
    setDeleting(null);
    setStatusMsg(text);
    void load();
  }

  async function togglePin(notice: Notice) {
    setBusyId(notice.id);
    setError('');
    setStatusMsg('');
    try {
      const updated = await api.patch<Notice>(`/v1/notices/${notice.id}/pin`);
      setNotices((current) => current.map((item) => (item.id === notice.id ? { ...item, ...updated } : item)));
      setStatusMsg(updated.pinned ? 'The announcement is pinned to the top.' : 'The announcement is no longer pinned.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change the pin.');
    } finally {
      setBusyId(null);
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
            <NoticeFields draft={draft} onChange={change} />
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
              <Button type="button" variant="outline" size="sm" disabled={aiBusy || !filled} onClick={() => void formatWithAi()}>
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
                    {n.status && n.status !== 'PUBLISHED' ? <Badge>{statusLabel(n.status)}</Badge> : null}
                  </div>
                  <span className="text-xs text-slate-500">{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ''}</span>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{n.body}</p>
                <div className="flex flex-wrap gap-2">
                  {n.authorId === userId ? <Button size="sm" variant="outline" aria-label={`Edit ${n.title}`} onClick={() => { setStatusMsg(''); setEditing(n); }}>Edit</Button> : null}
                  <Button size="sm" variant="outline" disabled={busyId === n.id} aria-label={`${n.pinned ? 'Unpin' : 'Pin'} ${n.title}`} onClick={() => void togglePin(n)}>{n.pinned ? 'Unpin' : 'Pin'}</Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${n.title}`} onClick={() => { setStatusMsg(''); setDeleting(n); }}>Delete</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {editing ? <EditNotice key={editing.id} notice={editing} onClose={() => setEditing(null)} onSaved={saved} /> : null}
      {deleting ? (
        <FormDialog danger title={`Delete ${deleting.title}?`} action="Delete announcement" onClose={() => setDeleting(null)}
          onSubmit={async () => { await api.delete(`/v1/notices/${deleting.id}`); saved('The announcement was deleted.'); }}>
          <p className="text-sm">Residents can no longer read it. It cannot be brought back.</p>
        </FormDialog>
      ) : null}
    </div>
  );
}
