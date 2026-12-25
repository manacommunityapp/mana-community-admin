import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CrmDripSequence, CrmDripStep, CrmEmailCampaign, CrmEmailTemplate } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  FormField,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  Textarea,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { CRM_ACTIVE_STAGES, CRM_SOURCES, crmApi, formatDateTime } from './crmApi';
import { CrmNav } from './CrmNav';

export default function CrmDripAndCampaignsPage() {
  const [sequences, setSequences] = useState<CrmDripSequence[]>([]);
  const [templates, setTemplates] = useState<CrmEmailTemplate[]>([]);
  const [campaigns, setCampaigns] = useState<CrmEmailCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Drip builder
  const [seqName, setSeqName] = useState('');
  const [triggerStage, setTriggerStage] = useState('NEW');
  const [steps, setSteps] = useState<CrmDripStep[]>([
    { delayDays: 0, subject: 'Welcome to Mana Community', bodyHtml: '<p>Hi {{name}}, thanks for inquiring!</p>' },
  ]);

  // Template form
  const [tplName, setTplName] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');

  // Bulk campaign form
  const [campSubject, setCampSubject] = useState('');
  const [campBody, setCampBody] = useState('');
  const [campStage, setCampStage] = useState('');
  const [campSource, setCampSource] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [seqs, tpls, camps] = await Promise.all([
        crmApi.getDripSequences(),
        crmApi.getEmailTemplates(),
        crmApi.getEmailCampaigns(),
      ]);
      setSequences(seqs);
      setTemplates(tpls);
      setCampaigns(camps);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load drip sequences & campaigns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateSequence(e: FormEvent) {
    e.preventDefault();
    if (!seqName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.createDripSequence({
        name: seqName.trim(),
        triggerStage,
        active: true,
        steps,
      });
      setSeqName('');
      setNotice('Email drip sequence created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create drip sequence.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSequence(id: number) {
    setBusy(true);
    setError('');
    try {
      await crmApi.deleteDripSequence(id);
      setNotice('Drip sequence deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete sequence.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTemplate(e: FormEvent) {
    e.preventDefault();
    if (!tplName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.createEmailTemplate({
        name: tplName.trim(),
        subject: tplSubject.trim(),
        body: tplBody,
      });
      setTplName('');
      setTplSubject('');
      setTplBody('');
      setNotice('Email template saved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save template.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendCampaign(e: FormEvent) {
    e.preventDefault();
    if (!campSubject.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await crmApi.sendBulkEmailCampaign({
        subject: campSubject.trim(),
        bodyHtml: campBody,
        filterStage: campStage || undefined,
        filterSource: campSource || undefined,
      });
      setCampSubject('');
      setCampBody('');
      setNotice(`Bulk campaign sent to ${res.sentCount} lead(s).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send bulk campaign.');
    } finally {
      setBusy(false);
    }
  }

  const campaignCols: DataTableColumn<CrmEmailCampaign>[] = [
    { key: 'subject', header: 'Subject', cell: (r) => <span className="font-semibold">{r.subject}</span> },
    { key: 'filterStage', header: 'Stage Filter', cell: (r) => r.filterStage || 'All' },
    { key: 'filterSource', header: 'Source Filter', cell: (r) => r.filterSource || 'All' },
    { key: 'sentCount', header: 'Sent', cell: (r) => <Badge variant="success">{r.sentCount}</Badge> },
    { key: 'sentAt', header: 'Sent At', cell: (r) => formatDateTime(r.sentAt) },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Drip Sequences, Email Templates & Campaigns"
        description="Automate stage-triggered email drip follow-ups, manage templates, and launch segmented bulk campaigns."
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Drip Sequence Builder */}
        <Card>
          <CardContent className="space-y-4 p-4">
            <h2 className="font-semibold text-slate-900">Create Email Drip Sequence</h2>
            <form className="space-y-3" onSubmit={handleCreateSequence}>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Sequence Name" required>
                  <Input
                    placeholder="e.g. New Buyer Nurture"
                    value={seqName}
                    onChange={(e) => setSeqName(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Trigger Stage">
                  <Select aria-label="Trigger stage" value={triggerStage} onChange={(e) => setTriggerStage(e.target.value)}>
                    {CRM_ACTIVE_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Sequence Steps
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSteps((prev) => [
                        ...prev,
                        { delayDays: prev.length * 3, subject: 'Project Brochure', bodyHtml: '<p>Details attached.</p>' },
                      ])
                    }
                  >
                    + Add Step
                  </Button>
                </div>

                {steps.map((st, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-slate-200 p-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <FormField label="Delay (days)">
                        <Input
                          type="number"
                          min="0"
                          value={st.delayDays}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setSteps((prev) => prev.map((x, i) => (i === idx ? { ...x, delayDays: val } : x)));
                          }}
                        />
                      </FormField>
                      <FormField label="Subject" className="sm:col-span-2">
                        <Input
                          value={st.subject}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSteps((prev) => prev.map((x, i) => (i === idx ? { ...x, subject: val } : x)));
                          }}
                          required
                        />
                      </FormField>
                    </div>
                    <FormField label="Email HTML">
                      <Textarea
                        rows={2}
                        value={st.bodyHtml}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) => prev.map((x, i) => (i === idx ? { ...x, bodyHtml: val } : x)));
                        }}
                        required
                      />
                    </FormField>
                  </div>
                ))}
              </div>

              <Button type="submit" disabled={busy}>
                Save Drip Sequence
              </Button>
            </form>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h3 className="text-sm font-semibold text-slate-800">Active Sequences</h3>
              {sequences.length === 0 ? (
                <p className="text-xs text-slate-500">No drip sequences configured.</p>
              ) : (
                sequences.map((seq) => (
                  <div key={seq.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <div className="font-semibold text-slate-900">{seq.name}</div>
                      <div className="text-xs text-slate-500">
                        Trigger: {seq.triggerStage} · {seq.steps.length} step(s)
                      </div>
                    </div>
                    {seq.id ? (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void handleDeleteSequence(seq.id!)}>
                        Delete
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Bulk Email Campaign + Templates */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Launch Bulk Email Campaign</h2>
              <form className="space-y-3" onSubmit={handleSendCampaign}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Filter Stage">
                    <Select aria-label="Campaign stage filter" value={campStage} onChange={(e) => setCampStage(e.target.value)}>
                      <option value="">All Stages</option>
                      {CRM_ACTIVE_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Filter Source">
                    <Select aria-label="Campaign source filter" value={campSource} onChange={(e) => setCampSource(e.target.value)}>
                      <option value="">All Sources</option>
                      {CRM_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
                <FormField label="Campaign Subject" required>
                  <Input
                    placeholder="e.g. Weekend Tower B Open House Invite"
                    value={campSubject}
                    onChange={(e) => setCampSubject(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="HTML Content" required>
                  <Textarea
                    rows={3}
                    placeholder="<p>Hi {{name}}, join us this Saturday!</p>"
                    value={campBody}
                    onChange={(e) => setCampBody(e.target.value)}
                    required
                  />
                </FormField>
                <Button type="submit" disabled={busy}>
                  Send Bulk Campaign
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Email Templates ({templates.length})</h2>
              <form className="space-y-2" onSubmit={handleCreateTemplate}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    placeholder="Template name *"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Email subject *"
                    value={tplSubject}
                    onChange={(e) => setTplSubject(e.target.value)}
                    required
                  />
                </div>
                <Textarea
                  rows={2}
                  placeholder="Template body (supports {{leadName}}, {{agentName}}) *"
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  Save Template
                </Button>
              </form>
              {templates.length > 0 ? (
                <div className="space-y-1.5 pt-2">
                  {templates.map((t) => (
                    <div key={t.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-1.5 text-xs">
                      <span className="font-medium text-slate-800">{t.name} — {t.subject}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-semibold text-slate-900">Campaign History</h2>
          <DataTable columns={campaignCols} rows={campaigns} loading={loading} getRowId={(r) => r.id} />
        </CardContent>
      </Card>
    </div>
  );
}
