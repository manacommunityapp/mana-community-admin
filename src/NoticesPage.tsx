import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, type AutomationTrustCheckDecision } from '@manacommunityapp/api-sdk';
import { Badge, Button, EmptyState, NotificationBanner } from '@manacommunityapp/ui-kit';
import NoticeFields from './NoticeFields';
import { api } from './lib/api';
import { FormDialog } from './lib/FormDialog';
import { noticeDraft, noticeRequest, type Notice } from './lib/notices';
import { statusLabel } from './lib/statusLabel';
import { ModuleTabs, SkeletonList, StatusPill } from './components/StitchUi';

const automationApi = createAutomationApi();

function EditNotice({ notice, onClose, onSaved }: { notice: Notice; onClose(): void; onSaved(message: string): void }) {
  const [draft, setDraft] = useState(() => noticeDraft(notice));
  return (
    <FormDialog
      size="lg"
      title="Edit announcement"
      action="Save changes"
      onClose={onClose}
      onSubmit={async () => {
        await api.put(`/v1/notices/${notice.id}`, noticeRequest(draft, notice));
        onSaved('The announcement was saved.');
      }}
    >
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

  useEffect(() => {
    void load();
  }, [load]);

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
      change({
        title: formatted.data.formattedTitle,
        body: formatted.data.formattedBody,
        ...(formatted.data.requiresAcknowledgement ? { requiresAcknowledgement: true } : {}),
      });
      setTrustCheck(
        automationApi.evaluateTrustCheck({
          actionKey: 'notice-broadcast',
          summary: `Broadcast statutory notice: ${formatted.data.formattedTitle}`,
          broadcastsToCommunity: true,
        }),
      );
      setStatusMsg(
        formatted.status === 'success'
          ? 'AI statutory formatting applied. Review Trust Check before publishing.'
          : 'AI is unavailable, so the standard circular template was applied. Check the wording and the reference number before publishing.',
      );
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
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Governance &amp; announcements</h1>
          <p className="text-sm text-[#5B6084]">
            Publish official community notices, urgent broadcasts, and circulars requiring resident acknowledgement.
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
      {statusMsg ? (
        <NotificationBanner variant="success" onDismiss={() => setStatusMsg('')}>
          {statusMsg}
        </NotificationBanner>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Draft & Publish Notice Form (7 cols) */}
        <section className="flex flex-col gap-4 rounded-xl border border-[#DCE2F2] bg-white p-5 lg:col-span-7 lg:p-6">
          <header className="border-b border-[#DCE2F2] pb-3">
            <h2 className="text-base font-semibold text-[#0D0D2B]">Draft &amp; publish notice</h2>
            <p className="text-xs text-[#5B6084]">
              Publishing sends notifications and updates the community bulletin for selected audiences.
            </p>
          </header>

          <form className="flex flex-col gap-4" onSubmit={publish}>
            <NoticeFields draft={draft} onChange={change} />
            {trustCheck ? (
              <div className="space-y-1 rounded-lg border border-[#DCE2F2] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                <div className="flex items-center gap-2 font-semibold">
                  <span>Human-in-the-Loop Trust Check</span>
                  <Badge variant="warning">{trustCheck.riskLevel} RISK</Badge>
                </div>
                <p>{trustCheck.reasons.join(' ')}</p>
              </div>
            ) : null}
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[#DCE2F2] pt-3">
              <Button type="button" variant="outline" size="sm" disabled={aiBusy || !filled} onClick={() => void formatWithAi()}>
                {aiBusy ? 'Formatting…' : 'AI Statutory Formatter'}
              </Button>
              <Button type="submit" size="sm" disabled={saving || !filled}>
                {saving ? 'Publishing…' : 'Publish notice'}
              </Button>
            </footer>
          </form>
        </section>

        {/* Published Announcements Feed (5 cols) */}
        <section className="flex flex-col gap-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0D0D2B]">
              Published notices ({notices.length})
            </h2>
          </div>

          {loading ? (
            <SkeletonList rows={4} label="Loading notices" />
          ) : notices.length === 0 ? (
            <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
              <EmptyState title="No announcements" description="No community notices have been published yet." />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {notices.map((n) => (
                <article
                  key={n.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-[#DCE2F2] bg-white p-4 lg:p-5"
                >
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#0D0D2B]">{n.title}</h3>
                      {n.priority === 'URGENT' ? (
                        <StatusPill tone="error">Urgent</StatusPill>
                      ) : n.priority === 'HIGH' ? (
                        <StatusPill tone="warning">High</StatusPill>
                      ) : null}
                      {n.pinned ? <StatusPill tone="info">Pinned</StatusPill> : null}
                      {n.status && n.status !== 'PUBLISHED' ? (
                        <StatusPill tone="neutral">{statusLabel(n.status)}</StatusPill>
                      ) : null}
                    </div>
                    <span className="font-mono text-xs text-[#5B6084] tabular-nums">
                      {n.createdAt
                        ? new Date(n.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''}
                    </span>
                  </header>
                  <p className="whitespace-pre-wrap text-sm text-[#5B6084]">{n.body}</p>
                  <footer className="flex flex-wrap items-center gap-2 border-t border-[#DCE2F2] pt-2.5">
                    {n.authorId === userId ? (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Edit ${n.title}`}
                        onClick={() => {
                          setStatusMsg('');
                          setEditing(n);
                        }}
                      >
                        Edit
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === n.id}
                      aria-label={`${n.pinned ? 'Unpin' : 'Pin'} ${n.title}`}
                      onClick={() => void togglePin(n)}
                    >
                      {n.pinned ? 'Unpin' : 'Pin'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[#DC2626] hover:bg-[#FEF2F2]"
                      aria-label={`Delete ${n.title}`}
                      onClick={() => {
                        setStatusMsg('');
                        setDeleting(n);
                      }}
                    >
                      Delete
                    </Button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {editing ? <EditNotice key={editing.id} notice={editing} onClose={() => setEditing(null)} onSaved={saved} /> : null}
      {deleting ? (
        <FormDialog
          danger
          title={`Delete ${deleting.title}?`}
          action="Delete announcement"
          onClose={() => setDeleting(null)}
          onSubmit={async () => {
            await api.delete(`/v1/notices/${deleting.id}`);
            saved('The announcement was deleted.');
          }}
        >
          <p className="text-sm text-[#5B6084]">Residents can no longer read it. It cannot be brought back.</p>
        </FormDialog>
      ) : null}
    </div>
  );
}
