import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { CrmAnalytics, CrmLead, CrmPipeline, CrmStage, CrmTag } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  FormField,
  Input,
  Modal,
  NotificationBanner,
  PageHeader,
  Select,
  Textarea,
} from '@manacommunityapp/ui-kit';
import { MetricCard, SkeletonList } from '../components/StitchUi';
import {
  CRM_ACTIVE_STAGES,
  CRM_SOURCES,
  CRM_STAGE_META,
  crmApi,
  formatLakhs,
} from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmPipelinePage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [analytics, setAnalytics] = useState<CrmAnalytics | null>(null);
  const [tags, setTags] = useState<CrmTag[]>([]);
  const [pipelines, setPipelines] = useState<CrmPipeline[]>([]);
  const [agents, setAgents] = useState<string[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [pipelineFilter, setPipelineFilter] = useState('');
  const [showLost, setShowLost] = useState(false);

  // Create lead modal
  const [createOpen, setCreateOpen] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState('PORTAL');
  const [leadType, setLeadType] = useState('APARTMENT');
  const [budgetLakhs, setBudgetLakhs] = useState('');
  const [projectName, setProjectName] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<boolean | null>(null);

  // Mark lost modal
  const [lostLead, setLostLead] = useState<CrmLead | null>(null);
  const [lostReason, setLostReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [page, ana, tagList, agentList, due, pipeList] = await Promise.all([
        crmApi.getLeads({
          size: 100,
          projectName: projectFilter || undefined,
          pipelineId: pipelineFilter ? Number(pipelineFilter) : undefined,
        }),
        loads.load('the summary figures', crmApi.getAnalytics(), null),
        loads.load('tags', crmApi.getTags(), []),
        loads.load('agents', crmApi.getAgents(), []),
        loads.load('due follow-ups', crmApi.getDueFollowUps(0, 1), ({ totalElements: 0 } as { totalElements: number })),
        loads.load('pipelines', crmApi.getPipelines(), []),
      ]);
      setLeads(page.content ?? []);
      setAnalytics(ana);
      setTags(tagList);
      setAgents(agentList);
      setPipelines(pipeList);
      setDueCount(due.totalElements ?? 0);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load CRM pipeline.');
    } finally {
      setLoading(false);
    }
  }, [projectFilter, pipelineFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (tagFilter && !(l.tags ?? []).some((t) => String(t.id) === tagFilter)) return false;
      if (!q) return true;
      return (
        l.leadName.toLowerCase().includes(q) ||
        (l.phone ?? '').toLowerCase().includes(q) ||
        (l.email ?? '').toLowerCase().includes(q) ||
        (l.assignedTo ?? '').toLowerCase().includes(q)
      );
    });
  }, [leads, search, tagFilter]);

  async function handleCheckDuplicate() {
    if (!phone.trim() && !email.trim()) return;
    try {
      const res = await crmApi.checkDuplicate({
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });
      setDuplicateWarning(res.duplicate);
    } catch {
      setDuplicateWarning(null);
    }
  }

  async function handleCreateLead(e: FormEvent) {
    e.preventDefault();
    if (!leadName.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const dup = phone.trim() || email.trim()
        ? await crmApi.checkDuplicate({
            phone: phone.trim() || undefined,
            email: email.trim() || undefined,
          }).catch(() => ({ duplicate: false }))
        : { duplicate: false };
      if (dup.duplicate && duplicateWarning !== true) {
        setDuplicateWarning(true);
        setBusy(false);
        return;
      }
      const budget = Number(budgetLakhs) || 0;
      await crmApi.createLead({
        leadName: leadName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        source,
        leadType,
        budgetLakhs: budget,
        budgetDisplay: budget > 0 ? `₹${budget} L` : undefined,
        projectName: projectName.trim() || undefined,
        pipelineId: pipelineFilter ? Number(pipelineFilter) : undefined,
        assignedTo: assignedTo.trim() || undefined,
      });
      setCreateOpen(false);
      setLeadName('');
      setPhone('');
      setEmail('');
      setBudgetLakhs('');
      setProjectName('');
      setAssignedTo('');
      setDuplicateWarning(null);
      setNotice('Lead created and added to pipeline.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create lead.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveStage(lead: CrmLead, nextStage: CrmStage) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await crmApi.updateStage(lead.id, nextStage);
      setNotice(`${lead.leadName} moved to ${CRM_STAGE_META[nextStage].label}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move lead stage.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkLost(e: FormEvent) {
    e.preventDefault();
    if (!lostLead) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await crmApi.updateStage(lostLead.id, 'LOST', lostReason.trim() || undefined);
      setNotice(`${lostLead.leadName} marked as Lost.`);
      setLostLead(null);
      setLostReason('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark lead lost.');
    } finally {
      setBusy(false);
    }
  }

  const columnsToRender: CrmStage[] = showLost ? [...CRM_ACTIVE_STAGES, 'LOST'] : CRM_ACTIVE_STAGES;

  return (
    <div className="space-y-4">
      <PageHeader
        title="CPOS Sales & Rental CRM"
        description="Track buyer and tenant leads from initial inquiry through site visits, deal approvals, and closing."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowLost((v) => !v)}>
              {showLost ? 'Hide Lost' : 'Show Lost'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" onClick={() => { setDuplicateWarning(null); setCreateOpen(true); }}>
              + New Lead
            </Button>
          </div>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total leads" value={analytics?.totalLeads ?? leads.length} icon="real_estate_agent" iconTone="primary" />
        <MetricCard
          label="Weighted forecast"
          value={countOf(problems, formatLakhs(analytics?.forecast?.weightedRevenueLakhs ?? 0), 'the summary figures')}
          icon="trending_up"
          iconTone="success"
        />
        <MetricCard label="Hot leads" value={countOf(problems, analytics?.hotLeads ?? 0, 'the summary figures')} icon="local_fire_department" iconTone="warning" />
        <MetricCard label="Due follow-ups" value={countOf(problems, dueCount, 'due follow-ups')} icon="schedule" iconTone="info" />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-60 flex-1">
            <Input
              placeholder="Search leads by name, phone, email, or agent…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-48">
            <Select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
            >
              <option value="">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Input
              aria-label="Filter by project"
              placeholder="Project (e.g. Phase 1)"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            />
          </div>
          {pipelines.length > 0 ? (
            <div className="w-48">
              <Select
                aria-label="Select pipeline"
                value={pipelineFilter}
                onChange={(e) => setPipelineFilter(e.target.value)}
              >
                <option value="">Default Pipeline</option>
                {pipelines.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {loading ? (
        <SkeletonList rows={5} label="Loading CRM pipeline…" />
      ) : filteredLeads.length === 0 ? (
        <EmptyState
          title="No leads match your filters"
          description="Create a new lead or clear the search/tag filter."
          action={
            <Button onClick={() => setCreateOpen(true)}>Create First Lead</Button>
          }
        />
      ) : (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-3">
          {columnsToRender.map((stage) => {
            const stageLeads = filteredLeads.filter((l) => l.stage === stage);
            const meta = CRM_STAGE_META[stage];
            const stageIndex = CRM_ACTIVE_STAGES.indexOf(stage);
            const nextStage =
              stageIndex >= 0 && stageIndex < CRM_ACTIVE_STAGES.length - 1
                ? CRM_ACTIVE_STAGES[stageIndex + 1]
                : null;
            const totalLakhs = stageLeads.reduce((s, l) => s + (l.budgetLakhs || 0), 0);

            return (
              <section key={stage} className="flex flex-col gap-3 rounded-xl border border-[#DCE2F2] bg-[#E8EDF8]/65 p-4">
                <div className="flex items-center justify-between border-b border-[#DCE2F2] pb-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={meta.badge}>{meta.label}</Badge>
                    <span className="font-mono text-xs font-semibold text-[#0D0D2B] tabular-nums">{stageLeads.length}</span>
                  </div>
                  <span className="font-mono text-xs font-medium text-[#5B6084] tabular-nums">{formatLakhs(totalLakhs)}</span>
                </div>

                {stageLeads.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#5B6084]">No leads in {meta.label}</p>
                ) : (
                  <div className="space-y-3">
                    {stageLeads.map((lead) => (
                      <article
                        key={lead.id}
                        data-lead-card={lead.leadName}
                        className="rounded-lg border border-[#DCE2F2] bg-white p-3.5 transition-colors hover:border-[#4F46E5]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              to={`/cpos/crm/leads/${lead.id}`}
                              className="font-semibold text-[#4F46E5] hover:underline"
                            >
                              {lead.leadName}
                            </Link>
                            <p className="text-xs text-[#5B6084]">
                              {lead.phone || lead.email || 'No contact'} · {lead.source}
                            </p>
                          </div>
                          <Badge variant={lead.aiScore >= 70 ? 'success' : lead.aiScore >= 45 ? 'warning' : 'default'}>
                            Score {lead.aiScore}
                          </Badge>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#5B6084]">
                          <span className="font-mono font-medium text-[#0D0D2B] tabular-nums">{formatLakhs(lead.budgetLakhs)}</span>
                          {lead.unitNumber ? <Badge variant="info">Unit {lead.unitNumber}</Badge> : null}
                          {lead.projectName ? <Badge variant="default">{lead.projectName}</Badge> : null}
                          {lead.assignedTo ? <span>· {lead.assignedTo}</span> : null}
                          {lead.daysInStage >= 7 && lead.stage !== 'CLOSED' && lead.stage !== 'LOST' ? (
                            <Badge variant="danger">Stale {lead.daysInStage}d</Badge>
                          ) : null}
                          {lead.approvalStatus === 'PENDING_APPROVAL' ? (
                            <Badge variant="warning">Pending Approval</Badge>
                          ) : lead.approvalStatus === 'APPROVED' ? (
                            <Badge variant="success">Approved</Badge>
                          ) : lead.approvalStatus === 'REJECTED' ? (
                            <Badge variant="danger">Rejected</Badge>
                          ) : null}
                        </div>

                        {lead.tags && lead.tags.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {lead.tags.map((tag) => (
                              <span
                                key={tag.id}
                                className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                                style={{ backgroundColor: `${tag.color}22`, color: tag.color }}
                              >
                                {tag.name}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Link
                            to={`/cpos/crm/leads/${lead.id}`}
                            className="rounded-lg border border-[#DCE2F2] bg-white px-2.5 py-1 text-xs font-semibold text-[#0D0D2B] hover:bg-[#F8FAFF]"
                          >
                            View 360°
                          </Link>
                          {nextStage ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void handleMoveStage(lead, nextStage)}
                            >
                              Move → {CRM_STAGE_META[nextStage].label}
                            </Button>
                          ) : null}
                          {lead.stage !== 'CLOSED' && lead.stage !== 'LOST' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => {
                                setLostLead(lead);
                                setLostReason('');
                              }}
                            >
                              Mark Lost
                            </Button>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Create Lead Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create CRM Lead"
        description="Checks for duplicate phone or email before adding the lead."
      >
        <form className="space-y-3" onSubmit={handleCreateLead}>
          <FormField label="Lead Name" required>
            <Input
              placeholder="e.g. Karthik Reddy"
              required
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Phone">
              <Input
                placeholder="+91 9876543210"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setDuplicateWarning(null);
                }}
              />
            </FormField>
            <FormField label="Email">
              <Input
                type="email"
                placeholder="buyer@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setDuplicateWarning(null);
                }}
              />
            </FormField>
          </div>

          <div className="flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" onClick={() => void handleCheckDuplicate()}>
              Check Duplicate
            </Button>
            {duplicateWarning === true ? (
              <span className="text-xs font-semibold text-amber-700">
                Duplicate lead found with this phone/email. Click Create Lead again to proceed anyway.
              </span>
            ) : duplicateWarning === false ? (
              <span className="text-xs font-semibold text-emerald-700">No duplicate found.</span>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Source">
              <Select value={source} onChange={(e) => setSource(e.target.value)}>
                {CRM_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Property / Deal Type">
              <Select value={leadType} onChange={(e) => setLeadType(e.target.value)}>
                <option value="APARTMENT">APARTMENT</option>
                <option value="VILLA">VILLA</option>
                <option value="RENTAL">RENTAL</option>
                <option value="SALE">SALE</option>
                <option value="COMMERCIAL">COMMERCIAL</option>
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Budget (₹ Lakhs)">
              <Input
                type="number"
                min="0"
                placeholder="150"
                value={budgetLakhs}
                onChange={(e) => setBudgetLakhs(e.target.value)}
              />
            </FormField>
            <FormField label="Project Name">
              <Input
                placeholder="e.g. Phase 1"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
              />
            </FormField>
            <FormField label="Assign Agent">
              <Input
                list="crm-agent-options"
                placeholder="Agent full name"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
              />
              <datalist id="crm-agent-options">
                {agents.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Creating…' : 'Create Lead'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Mark Lost Modal */}
      <Modal
        open={Boolean(lostLead)}
        onClose={() => setLostLead(null)}
        title={`Mark ${lostLead?.leadName ?? ''} as Lost`}
      >
        <form className="space-y-3" onSubmit={handleMarkLost}>
          <FormField label="Reason">
            <Textarea
              placeholder="e.g. Bought elsewhere or budget mismatch"
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLostLead(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              Confirm Mark Lost
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
