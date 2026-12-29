import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type {
  CrmCallOutcome,
  CrmCostSheet,
  CrmDocument,
  CrmEmailTemplate,
  CrmLead,
  CrmStage,
  CrmTag,
  CrmUnit,
} from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  FormField,
  Input,
  Modal,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from '@manacommunityapp/ui-kit';
import {
  CRM_ACTIVE_STAGES,
  CRM_STAGE_META,
  crmApi,
  formatDateTime,
  formatLakhs,
} from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmLeadDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const leadId = Number(id);

  const [lead, setLead] = useState<CrmLead | null>(null);
  const [documents, setDocuments] = useState<CrmDocument[]>([]);
  const [tags, setTags] = useState<CrmTag[]>([]);
  const [templates, setTemplates] = useState<CrmEmailTemplate[]>([]);
  const [units, setUnits] = useState<CrmUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Activity form
  const [activityType, setActivityType] = useState('NOTE');
  const [activityNote, setActivityNote] = useState('');

  // Follow-up form
  const [followUpAt, setFollowUpAt] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');

  // Call log modal
  const [callOpen, setCallOpen] = useState(false);
  const [callOutcome, setCallOutcome] = useState<CrmCallOutcome>('CONNECTED');
  const [callDuration, setCallDuration] = useState('5');
  const [callNotes, setCallNotes] = useState('');
  const [callCallbackAt, setCallCallbackAt] = useState('');

  // SMS modal
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsMessage, setSmsMessage] = useState('');

  // Email modal
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Approval modal
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalReason, setApprovalReason] = useState('');

  // Cost Sheet modal
  const [costSheetOpen, setCostSheetOpen] = useState(false);
  const [costBasePrice, setCostBasePrice] = useState('');
  const [costFloorRise, setCostFloorRise] = useState('3.5');
  const [costSheet, setCostSheet] = useState<CrmCostSheet | null>(null);

  // Site Visit modal
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitAt, setVisitAt] = useState('');
  const [visitNotes, setVisitNotes] = useState('');

  const loadAll = useCallback(async () => {
    if (!Number.isFinite(leadId)) return;
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [leadData, docList, tagList, tplList, unitList] = await Promise.all([
        crmApi.getLead(leadId),
        loads.load('documents', crmApi.getDocuments(leadId), []),
        loads.load('tags', crmApi.getTags(), []),
        loads.load('email templates', crmApi.getEmailTemplates(), []),
        loads.load('units', crmApi.getUnits(), []),
      ]);
      setLead(leadData);
      setDocuments(docList);
      setTags(tagList);
      setTemplates(tplList);
      setUnits(unitList);
      setEmailTo(leadData.email ?? '');
      setCostBasePrice(leadData.budgetLakhs ? String(leadData.budgetLakhs) : '120');
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load lead details.');
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleStageChange(stage: CrmStage) {
    if (!lead) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await crmApi.updateStage(lead.id, stage);
      setNotice(`Stage updated to ${CRM_STAGE_META[stage].label}.`);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stage update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddActivity(e: FormEvent) {
    e.preventDefault();
    if (!lead || !activityNote.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.addActivity(lead.id, activityType, activityNote.trim());
      setActivityNote('');
      setNotice('Activity logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log activity.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSetFollowUp(e: FormEvent) {
    e.preventDefault();
    if (!lead || !followUpAt) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.setFollowUp(lead.id, followUpAt, followUpNote.trim() || undefined);
      setNotice('Follow-up reminder scheduled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not schedule follow-up.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogCall(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.logCall(lead.id, {
        outcome: callOutcome,
        durationMin: Number(callDuration) || 0,
        notes: callNotes.trim() || undefined,
        followUpAt: callCallbackAt || undefined,
      });
      setCallOpen(false);
      setCallNotes('');
      setCallCallbackAt('');
      setNotice('Call logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log call.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendSms(e: FormEvent) {
    e.preventDefault();
    if (!lead || !smsMessage.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.sendLeadSms(lead.id, smsMessage.trim());
      setSmsOpen(false);
      setSmsMessage('');
      setNotice('SMS delivered and logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send SMS.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendEmail(e: FormEvent) {
    e.preventDefault();
    if (!lead || !emailSubject.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.sendLeadEmail(lead.id, {
        to: emailTo.trim() || undefined,
        subject: emailSubject.trim(),
        body: emailBody,
      });
      setEmailOpen(false);
      setNotice('Email sent and logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestApproval(e: FormEvent) {
    e.preventDefault();
    if (!lead || !approvalReason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.requestApproval(lead.id, approvalReason.trim());
      setApprovalOpen(false);
      setApprovalReason('');
      setNotice('Approval request submitted to managers.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request approval.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleTag(tag: CrmTag, attached: boolean) {
    if (!lead) return;
    setBusy(true);
    setError('');
    try {
      if (attached) await crmApi.removeTagFromLead(lead.id, tag.id);
      else await crmApi.addTagToLead(lead.id, tag.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update tag.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadDoc(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !lead) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.uploadDocument(lead.id, file);
      setNotice('Document uploaded to vault.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  async function handleDeleteDoc(docId: number) {
    if (!lead) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.deleteDocument(lead.id, docId);
      setNotice('Document removed.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkUnit(unitIdStr: string) {
    if (!lead || !unitIdStr) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.linkUnitToLead(lead.id, Number(unitIdStr));
      setNotice('Unit linked and soft-held for this lead.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link unit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateCostSheet(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    setBusy(true);
    setError('');
    try {
      const res = await crmApi.generateCostSheet(lead.id, {
        basePriceLakhs: Number(costBasePrice) || undefined,
        floorRiseLakhs: Number(costFloorRise) || 0,
      });
      setCostSheet(res);
      setNotice('Cost sheet and payment plan generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate cost sheet.');
    } finally {
      setBusy(false);
    }
  }

  async function handleScheduleVisit(e: FormEvent) {
    e.preventDefault();
    if (!lead || !visitAt) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.scheduleSiteVisit(lead.id, {
        unitId: lead.unitId ?? undefined,
        unitNumber: lead.unitNumber ?? undefined,
        projectName: lead.projectName ?? undefined,
        agentName: lead.assignedTo ?? undefined,
        scheduledAt: visitAt,
        notes: visitNotes.trim() || undefined,
      });
      setVisitOpen(false);
      setVisitNotes('');
      setNotice('Site visit scheduled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Site visit conflict or error.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-64 place-items-center">
        <Spinner label="Loading lead 360° profile…" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="space-y-4">
        <CrmNav />
        <NotificationBanner variant="error">{error || 'Lead not found.'}</NotificationBanner>
        <Button variant="outline" onClick={() => navigate('/cpos/crm/leads')}>
          Back to Leads
        </Button>
      </div>
    );
  }

  const stageMeta = CRM_STAGE_META[lead.stage];

  return (
    <div className="space-y-4">
      <PageHeader
        title={lead.leadName}
        description={`${lead.leadType} · Source: ${lead.source} · Budget: ${formatLakhs(lead.budgetLakhs)} · AI Score: ${lead.aiScore}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/cpos/crm/leads"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              ← All Leads
            </Link>
            <Button size="sm" variant="outline" onClick={() => setCallOpen(true)}>
              Log Call
            </Button>
            <Button size="sm" variant="outline" onClick={() => setVisitOpen(true)}>
              Schedule Visit
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setCostSheet(null); setCostSheetOpen(true); }}>
              Cost Sheet
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEmailOpen(true)}>
              Send Email
            </Button>
            <Button size="sm" variant="outline" onClick={() => setSmsOpen(true)}>
              Send SMS
            </Button>
            {!lead.approvalStatus || lead.approvalStatus === 'REJECTED' ? (
              <Button size="sm" onClick={() => setApprovalOpen(true)}>
                Request Approval
              </Button>
            ) : null}
          </div>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {/* Stage & Approval Strip */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={stageMeta.badge}>{stageMeta.label}</Badge>
              {lead.approvalStatus === 'PENDING_APPROVAL' ? (
                <Badge variant="warning">Pending Approval: {lead.approvalReason}</Badge>
              ) : lead.approvalStatus === 'APPROVED' ? (
                <Badge variant="success">Approved {lead.approvalComment ? `— ${lead.approvalComment}` : ''}</Badge>
              ) : lead.approvalStatus === 'REJECTED' ? (
                <Badge variant="danger">Rejected {lead.approvalComment ? `— ${lead.approvalComment}` : ''}</Badge>
              ) : null}
            </div>
            <div className="text-xs text-slate-500">
              {lead.phone || 'No phone'} · {lead.email || 'No email'} · Assigned: {lead.assignedTo || 'Unassigned'}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {CRM_ACTIVE_STAGES.map((st) => (
              <Button
                key={st}
                size="sm"
                variant={lead.stage === st ? 'primary' : 'outline'}
                disabled={busy || lead.stage === st}
                onClick={() => void handleStageChange(st)}
              >
                {CRM_STAGE_META[st].label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Left 2 columns: Timeline + Log Activity */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Log Activity</h2>
              <form className="flex flex-wrap gap-2" onSubmit={handleAddActivity}>
                <div className="w-36">
                  <Select
                    aria-label="Activity type"
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                  >
                    <option value="NOTE">Note</option>
                    <option value="VISIT">Site Visit</option>
                    <option value="OFFER">Offer</option>
                    <option value="WHATSAPP">WhatsApp</option>
                  </Select>
                </div>
                <div className="min-w-52 flex-1">
                  <Input
                    placeholder="Record conversation, visit feedback, or offer details…"
                    value={activityNote}
                    onChange={(e) => setActivityNote(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  Add Activity
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Activity Timeline</h2>
              {(lead.activities ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No activities recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {(lead.activities ?? []).map((act) => (
                    <div key={act.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="default">{act.activityType}</Badge>
                          {act.callOutcome ? <Badge variant="info">{act.callOutcome}</Badge> : null}
                        </div>
                        <span className="text-xs text-slate-500">{formatDateTime(act.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-800">{act.note}</p>
                      {act.createdBy ? (
                        <p className="mt-1 text-xs text-slate-500">By {act.createdBy}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: Tags, Follow-up, Document Vault */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Linked Property Unit</h2>
              {lead.unitNumber ? (
                <p className="text-xs font-semibold text-emerald-800">
                  Soft-Held: Unit {lead.unitNumber} {lead.projectName ? `(${lead.projectName})` : ''}
                </p>
              ) : null}
              <Select
                aria-label="Link available unit"
                value={lead.unitId ? String(lead.unitId) : ''}
                disabled={busy}
                onChange={(e) => void handleLinkUnit(e.target.value)}
              >
                <option value="">Select available unit to soft-hold…</option>
                {units
                  .filter((u) => u.status === 'AVAILABLE' || u.id === lead.unitId)
                  .map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.unitNumber} · {u.projectName} ({formatLakhs(u.basePriceLakhs)})
                    </option>
                  ))}
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Lead Tags</h2>
              {tags.length === 0 ? (
                <p className="text-xs text-slate-500">Create tags on the Leads page first.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => {
                    const attached = (lead.tags ?? []).some((lt) => lt.id === t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleTag(t, attached)}
                        className="rounded-full border px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-80"
                        style={{
                          borderColor: t.color,
                          backgroundColor: attached ? t.color : 'transparent',
                          color: attached ? '#fff' : t.color,
                        }}
                      >
                        {attached ? `✓ ${t.name}` : `+ ${t.name}`}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Follow-up Reminder</h2>
              {lead.followUpAt ? (
                <p className="text-xs font-medium text-emerald-700">
                  Scheduled: {formatDateTime(lead.followUpAt)}
                  {lead.followUpNote ? ` — ${lead.followUpNote}` : ''}
                </p>
              ) : null}
              <form className="space-y-2" onSubmit={handleSetFollowUp}>
                <FormField label="Date & Time">
                  <Input
                    type="datetime-local"
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Note">
                  <Input
                    placeholder="e.g. Confirm site visit cab"
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                  />
                </FormField>
                <Button type="submit" size="sm" disabled={busy}>
                  Schedule Follow-up
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Document Vault</h2>
              <input
                type="file"
                aria-label="Upload lead document"
                onChange={(e) => void handleUploadDoc(e)}
                className="block w-full text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700"
              />
              {documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded.</p>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2.5 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">{doc.fileName}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void handleDeleteDoc(doc.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Call Log Modal */}
      <Modal open={callOpen} onClose={() => setCallOpen(false)} title="Log Phone Call">
        <form className="space-y-3" onSubmit={handleLogCall}>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Outcome">
              <Select
                value={callOutcome}
                onChange={(e) => setCallOutcome(e.target.value as CrmCallOutcome)}
              >
                <option value="CONNECTED">CONNECTED</option>
                <option value="MISSED">MISSED</option>
                <option value="BUSY">BUSY</option>
              </Select>
            </FormField>
            <FormField label="Duration (minutes)">
              <Input
                type="number"
                min="0"
                value={callDuration}
                onChange={(e) => setCallDuration(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Call Notes">
            <Textarea
              placeholder="Summary of the call…"
              value={callNotes}
              onChange={(e) => setCallNotes(e.target.value)}
            />
          </FormField>
          <FormField label="Schedule Callback (optional)">
            <Input
              type="datetime-local"
              value={callCallbackAt}
              onChange={(e) => setCallCallbackAt(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCallOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save Call Log
            </Button>
          </div>
        </form>
      </Modal>

      {/* SMS Modal */}
      <Modal open={smsOpen} onClose={() => setSmsOpen(false)} title={`Send SMS to ${lead.leadName}`}>
        <form className="space-y-3" onSubmit={handleSendSms}>
          <div className="flex flex-wrap gap-2">
            {[
              `Hi ${lead.leadName}, thanks for your interest. Let us know a good time to connect.`,
              `Hello ${lead.leadName}, your site visit is confirmed for tomorrow.`,
            ].map((tpl, i) => (
              <Button key={i} type="button" size="sm" variant="outline" onClick={() => setSmsMessage(tpl)}>
                Quick Template {i + 1}
              </Button>
            ))}
          </div>
          <FormField label="Message">
            <Textarea
              maxLength={320}
              value={smsMessage}
              onChange={(e) => setSmsMessage(e.target.value)}
              placeholder="Type SMS message…"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSmsOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Send SMS
            </Button>
          </div>
        </form>
      </Modal>

      {/* Email Modal */}
      <Modal open={emailOpen} onClose={() => setEmailOpen(false)} title={`Send Email to ${lead.leadName}`}>
        <form className="space-y-3" onSubmit={handleSendEmail}>
          {templates.length > 0 ? (
            <FormField label="Load Template">
              <Select
                defaultValue=""
                onChange={(e) => {
                  const tpl = templates.find((t) => String(t.id) === e.target.value);
                  if (tpl) {
                    setEmailSubject(tpl.subject);
                    setEmailBody(tpl.body);
                  }
                }}
              >
                <option value="">Choose an email template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}
          <FormField label="To Email">
            <Input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="buyer@example.com"
              required
            />
          </FormField>
          <FormField label="Subject">
            <Input
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Property brochure & site visit invite"
              required
            />
          </FormField>
          <FormField label="Body">
            <Textarea
              rows={5}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              placeholder="<p>Dear {{leadName}}, …</p>"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEmailOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Send Email
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approval Request Modal */}
      <Modal
        open={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        title="Request Deal Approval"
        description="Managers must approve before advancing beyond Qualified."
      >
        <form className="space-y-3" onSubmit={handleRequestApproval}>
          <FormField label="Justification / Deal Notes" required>
            <Textarea
              value={approvalReason}
              onChange={(e) => setApprovalReason(e.target.value)}
              placeholder="e.g. High-value 4BHK deal ₹240 L; buyer pre-approved for loan."
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setApprovalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Submit for Approval
            </Button>
          </div>
        </form>
      </Modal>
      {/* Cost Sheet Modal */}
      <Modal open={costSheetOpen} onClose={() => setCostSheetOpen(false)} title={`Cost Sheet — ${lead.leadName}`} size="lg">
        <div className="space-y-4">
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={handleGenerateCostSheet}>
            <FormField label="Base Price (₹ L)">
              <Input type="number" step="0.5" value={costBasePrice} onChange={(e) => setCostBasePrice(e.target.value)} required />
            </FormField>
            <FormField label="Floor Rise (₹ L)">
              <Input type="number" step="0.5" value={costFloorRise} onChange={(e) => setCostFloorRise(e.target.value)} />
            </FormField>
            <div className="flex items-end">
              <Button type="submit" disabled={busy}>Calculate Cost Sheet</Button>
            </div>
          </form>
          {costSheet ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>Base + Floor Rise + Parking: <strong>{formatLakhs(costSheet.taxableValueLakhs)}</strong></div>
                <div>GST ({costSheet.gstPct}%): <strong>{formatLakhs(costSheet.gstLakhs)}</strong></div>
                <div>Stamp Duty ({costSheet.stampDutyPct}%): <strong>{formatLakhs(costSheet.stampDutyLakhs)}</strong></div>
                <div>All-Inclusive Total: <strong className="text-emerald-800">{formatLakhs(costSheet.totalAllInclusiveLakhs)}</strong></div>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <p className="mb-1 text-xs font-semibold uppercase text-slate-600">Milestone Payment Plan</p>
                {costSheet.paymentPlan.map((m) => (
                  <div key={m.milestone} className="flex justify-between text-xs py-0.5">
                    <span>{m.milestone}</span>
                    <span className="font-semibold">{formatLakhs(m.amountLakhs)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      {/* Site Visit Modal */}
      <Modal open={visitOpen} onClose={() => setVisitOpen(false)} title={`Schedule Site Visit — ${lead.leadName}`}>
        <form className="space-y-3" onSubmit={handleScheduleVisit}>
          <FormField label="Date & Time" required>
            <Input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} required />
          </FormField>
          <FormField label="Visit Notes">
            <Input placeholder="e.g. Bring family for Tower B walkthrough" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setVisitOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>Confirm Slot</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
