import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CrmLead, CrmTag } from '@manacommunityapp/types';
import {
  Button,
  Card,
  CardContent,
  DataTable,
  FormField,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import {
  CRM_ALL_STAGES,
  CRM_SOURCES,
  CRM_STAGE_META,
  crmApi,
  downloadTextFile,
  formatLakhs,
} from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

interface ReportField {
  key: string;
  label: string;
  value: (lead: CrmLead) => string;
}

const REPORT_FIELDS: ReportField[] = [
  { key: 'leadName', label: 'Lead Name', value: (l) => l.leadName },
  { key: 'phone', label: 'Phone', value: (l) => l.phone ?? '—' },
  { key: 'email', label: 'Email', value: (l) => l.email ?? '—' },
  { key: 'stage', label: 'Stage', value: (l) => CRM_STAGE_META[l.stage]?.label ?? l.stage },
  { key: 'source', label: 'Source', value: (l) => l.source },
  { key: 'leadType', label: 'Type', value: (l) => l.leadType },
  { key: 'budgetLakhs', label: 'Budget', value: (l) => formatLakhs(l.budgetLakhs) },
  { key: 'assignedTo', label: 'Assigned Agent', value: (l) => l.assignedTo ?? 'Unassigned' },
  { key: 'aiScore', label: 'AI Score', value: (l) => String(l.aiScore) },
  { key: 'daysInStage', label: 'Days in Stage', value: (l) => String(l.daysInStage) },
  { key: 'approvalStatus', label: 'Approval', value: (l) => l.approvalStatus ?? '—' },
  { key: 'tags', label: 'Tags', value: (l) => (l.tags ?? []).map((t) => t.name).join(', ') || '—' },
];

export default function CrmReportsPage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [tags, setTags] = useState<CrmTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [error, setError] = useState('');

  const [selectedCols, setSelectedCols] = useState<string[]>([
    'leadName',
    'phone',
    'stage',
    'source',
    'budgetLakhs',
    'assignedTo',
    'aiScore',
  ]);
  const [stageFilter, setStageFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [tagFilter, setTagFilter] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [minScore, setMinScore] = useState('');
  const [serverSummary, setServerSummary] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [page, tagList] = await Promise.all([
        crmApi.getLeads({ size: 100 }),
        loads.load('tags', crmApi.getTags(), []),
      ]);
      setLeads(page.content ?? []);
      setTags(tagList);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load leads for report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const budgetMin = Number(minBudget) || 0;
    const scoreMin = Number(minScore) || 0;
    return leads.filter((l) => {
      if (stageFilter !== 'ALL' && l.stage !== stageFilter) return false;
      if (sourceFilter !== 'ALL' && l.source !== sourceFilter) return false;
      if (tagFilter && !(l.tags ?? []).some((t) => String(t.id) === tagFilter)) return false;
      if (budgetMin > 0 && l.budgetLakhs < budgetMin) return false;
      if (scoreMin > 0 && l.aiScore < scoreMin) return false;
      return true;
    });
  }, [leads, stageFilter, sourceFilter, tagFilter, minBudget, minScore]);

  const activeFields = useMemo(
    () => REPORT_FIELDS.filter((f) => selectedCols.includes(f.key)),
    [selectedCols],
  );

  const columns: DataTableColumn<CrmLead>[] = activeFields.map((f) => ({
    key: f.key,
    header: f.label,
    cell: (row) => f.value(row),
  }));

  function toggleCol(key: string) {
    setSelectedCols((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key],
    );
  }

  async function handleRunServerQuery() {
    setBusy(true);
    setError('');
    try {
      const res = await crmApi.runCustomReport({
        stages: stageFilter !== 'ALL' ? [stageFilter] : undefined,
        sources: sourceFilter !== 'ALL' ? [sourceFilter] : undefined,
        tagId: tagFilter ? Number(tagFilter) : undefined,
        minBudgetLakhs: minBudget ? Number(minBudget) : undefined,
        minScore: minScore ? Number(minScore) : undefined,
      });
      setLeads(res.rows ?? []);
      setServerSummary(
        `Server Query: ${res.totalMatched} matched · Total Budget ${formatLakhs(res.totalBudgetLakhs)} · Avg Score ${res.avgScore.toFixed(1)}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Server query failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleExportCustomCsv() {
    const esc = (v: string) => (v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v);
    const header = activeFields.map((f) => esc(f.label)).join(',');
    const rows = filtered.map((l) => activeFields.map((f) => esc(f.value(l))).join(','));
    downloadTextFile('crm-custom-report.csv', [header, ...rows].join('\n'));
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Custom CRM Report Builder"
        description="Choose columns and filter by stage, source, tag, budget, or AI score, then export to CSV."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleRunServerQuery()} disabled={busy || loading}>
              Run Server Query
            </Button>
            <Button size="sm" onClick={handleExportCustomCsv} disabled={filtered.length === 0}>
              Export Filtered CSV ({filtered.length})
            </Button>
          </div>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {serverSummary ? <NotificationBanner variant="success">{serverSummary}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-4 p-4">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-900">1. Select Report Columns</h2>
            <div className="flex flex-wrap gap-2">
              {REPORT_FIELDS.map((f) => {
                const checked = selectedCols.includes(f.key);
                return (
                  <label
                    key={f.key}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      checked ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCol(f.key)}
                    />
                    {f.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-900">2. Filters</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <FormField label="Stage">
                <Select aria-label="Report stage" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
                  <option value="ALL">All Stages</option>
                  {CRM_ALL_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {CRM_STAGE_META[st].label}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Source">
                <Select aria-label="Report source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                  <option value="ALL">All Sources</option>
                  {CRM_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Tag">
                <Select aria-label="Report tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                  <option value="">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Min Budget (₹ L)">
                <Input type="number" min="0" value={minBudget} onChange={(e) => setMinBudget(e.target.value)} placeholder="0" />
              </FormField>
              <FormField label="Min AI Score">
                <Input type="number" min="0" max="100" value={minScore} onChange={(e) => setMinScore(e.target.value)} placeholder="0" />
              </FormField>
            </div>
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        getRowId={(r) => r.id}
        emptyState="No leads match these report filters."
      />
    </div>
  );
}
