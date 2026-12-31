import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { Field, FormDialog, controlClass } from '../../lib/FormDialog';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';

const ext = createPortalModulesApi(api);
type AccessTab = 'join-requests' | 'moderation' | 'roles-settings' | 'bulk-import';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

/** Turning somebody down needs a reason: it is what they are told. */
function RejectDialog({ request, onClose, onDone }: { request: { id: string; name: string }; onClose(): void; onDone(): void }) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog danger title={`Reject the request from ${request.name}?`} action="Reject request" disabled={!reason.trim()} onClose={onClose}
      onSubmit={async () => { await api.post(`/admin/join-requests/${request.id}/reject`, { reason: reason.trim() }); onDone(); }}>
      <Field label="Reason" hint="They see this, so say what to do next."><textarea className={controlClass} rows={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
    </FormDialog>
  );
}

export default function CommunityAccessModerationPage() {
  const [rejecting, setRejecting] = useState<{ id: string; name: string } | null>(null);
  const [tab, setTab] = useState<AccessTab>('join-requests');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [joinRequests, setJoinRequests] = useState<PortalRecord[]>([]);
  const [reports, setReports] = useState<PortalRecord[]>([]);
  const [rolePresets, setRolePresets] = useState<PortalRecord[]>([]);
  const [settings, setSettings] = useState<PortalRecord>({});
  const [bulkJson, setBulkJson] = useState('[{"fullName":"Asha Rao","email":"asha@example.com","unitNumber":"A-101"}]');
  const [about, setAbout] = useState({ name: '', description: '', address: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listJoinRequests(),
        ext.listModerationReports(),
        ext.listRolePresets(),
        ext.getCommunitySettings(),
      ]);
      setProblems(findLoadProblems([
        'join requests',
        'moderation reports',
        'role presets',
        'community settings',
      ], res));
      if (res[0].status === 'fulfilled') setJoinRequests(res[0].value);
      if (res[1].status === 'fulfilled') setReports(res[1].value);
      if (res[2].status === 'fulfilled') setRolePresets(res[2].value);
      if (res[3].status === 'fulfilled') {
        setSettings(res[3].value);
        const saved = res[3].value;
        setAbout({ name: String(saved.name ?? ''), description: String(saved.description ?? ''), address: String(saved.address ?? '') });
      }
    } finally {
      setLoading(false);
    }
  }, []);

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
        title="Join Approvals, Moderation, Roles & Bulk Onboarding"
        description="Approve resident join requests, resolve reported content, install RBAC role presets, configure society rules, and bulk upload members."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['join-requests', 'Join Requests'],
            ['moderation', 'Content Moderation'],
            ['roles-settings', 'Role Presets & Settings'],
            ['bulk-import', 'Bulk Member Upload'],
          ] as Array<[AccessTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community access controls" /></div> : null}

      {!loading && tab === 'join-requests' && (
        <div className="grid gap-3 md:grid-cols-2">
          {problems.failed.has('join requests') ? <NotLoaded /> : joinRequests.length === 0 ? <EmptyState title="No pending join requests" description="Resident flat verification requests appear here." /> : joinRequests.map((req, idx) => {
            const id = String(req.id ?? idx);
            return (
              <Card key={id}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(req, 'fullName', 'userName')}</p><p className="text-xs text-slate-500">Flat: {[req.block, req.flatNo].filter(Boolean).join('-') || '-'}{req.note ? ` · ${String(req.note)}` : ''}</p></div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Join request approved.', () => ext.approveJoinRequest(id))}>Approve</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting({ id, name: textOf(req, 'fullName', 'userName') })}>Reject</Button>
                </div>
              </CardContent></Card>
            );
          })}
        </div>
      )}

      {!loading && tab === 'moderation' && (
        <div className="grid gap-3 md:grid-cols-2">
          {problems.failed.has('moderation reports') ? <NotLoaded /> : reports.length === 0 ? <EmptyState title="No moderation reports" description="Flagged posts and member complaints appear here." /> : reports.map((r, idx) => {
            const id = String(r.id ?? idx);
            return (
              <Card key={id}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(r, 'reason', 'targetType')}</p><p className="text-xs text-slate-500">{textOf(r, 'description', 'status')}</p></div>
                <Button size="sm" disabled={busy} onClick={() => void runAction('Report resolved.', () => ext.resolveModerationReport(id, { action: 'RESOLVED' }))}>Resolve</Button>
              </CardContent></Card>
            );
          })}
        </div>
      )}

      {!loading && tab === 'roles-settings' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>RBAC Role Presets</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {problems.failed.has('role presets') ? <NotLoaded /> : rolePresets.length === 0 ? <EmptyState title="No role presets" description="Standard RWA & Guard role templates appear here." /> : rolePresets.map((rp, idx) => {
                const name = textOf(rp, 'name', 'presetName');
                return (
                  <div key={String(rp.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                    <span>{name}</span>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(`Installed preset ${name}.`, () => ext.installRolePreset(name))}>Install</Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Community details</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xs text-slate-500">Invite code: <strong>{textOf(settings, 'inviteCode')}</strong></p>
              <Input aria-label="Community name" value={about.name} onChange={(e) => setAbout({ ...about, name: e.target.value })} placeholder="Community name" />
              <Input aria-label="Address" value={about.address} onChange={(e) => setAbout({ ...about, address: e.target.value })} placeholder="Address" />
              <Input aria-label="Description" value={about.description} onChange={(e) => setAbout({ ...about, description: e.target.value })} placeholder="Short description" />
              <Button disabled={busy || !about.name.trim() || problems.failed.has('community settings')} onClick={() => void runAction('Community settings saved.', () => ext.updateCommunitySettings({ name: about.name.trim(), description: about.description.trim(), address: about.address.trim() }))}>Save Settings</Button>
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'bulk-import' && (
        <Card>
          <CardHeader><CardTitle>Bulk Member Directory Import (JSON Batch)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <textarea className="min-h-36 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs" value={bulkJson} onChange={(e) => setBulkJson(e.target.value)} />
            <Button disabled={busy} onClick={() => void runAction('Members uploaded.', () => ext.bulkUploadMembers({ members: JSON.parse(bulkJson) }))}>Upload Batch</Button>
          </CardContent>
        </Card>
      )}
      {rejecting ? <RejectDialog request={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); void runAction('Join request rejected.', async () => undefined); }} /> : null}
    </div>
  );
}
