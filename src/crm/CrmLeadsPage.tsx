import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { CrmImportResult, CrmLead, CrmStage, CrmTag } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  FormField,
  Input,
  Modal,
  NotificationBanner,
  PageHeader,
  Select,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import {
  CRM_ALL_STAGES,
  CRM_STAGE_META,
  crmApi,
  downloadTextFile,
  formatLakhs,
} from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmLeadsPage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [tags, setTags] = useState<CrmTag[]>([]);
  const [agents, setAgents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  // Tag modal
  const [tagsOpen, setTagsOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#0F766E');

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState<CrmImportResult | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [page, tagList, agentList] = await Promise.all([
        crmApi.getLeads({
          stage: stageFilter !== 'ALL' ? (stageFilter as CrmStage) : undefined,
          size: 100,
        }),
        loads.load('tags', crmApi.getTags(), []),
        loads.load('agents', crmApi.getAgents(), []),
      ]);
      setLeads(page.content ?? []);
      setTags(tagList);
      setAgents(agentList);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load leads.');
    } finally {
      setLoading(false);
    }
  }, [stageFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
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

  async function handleAssign(leadId: number, agentName: string) {
    if (!agentName) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.assignLead(leadId, agentName);
      setNotice(`Assigned lead to ${agentName}.`);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to assign lead.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!newTagName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.createTag(newTagName.trim(), newTagColor);
      setNewTagName('');
      setNotice('Tag created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tag.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTag(tagId: number) {
    setBusy(true);
    setError('');
    try {
      await crmApi.deleteTag(tagId);
      setNotice('Tag deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete tag.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCsvImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setImportResult(null);
    try {
      const result = await crmApi.importLeadsCsv(file);
      setImportResult(result);
      setNotice(`Imported ${result.created} leads (${result.duplicates} duplicates skipped).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  async function handleExportCsv() {
    setBusy(true);
    setError('');
    try {
      const csv = await crmApi.exportLeadsCsv(stageFilter !== 'ALL' ? stageFilter : undefined);
      downloadTextFile('crm-leads.csv', csv);
      setNotice('CRM leads exported to CSV.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<CrmLead>[] = [
    {
      key: 'leadName',
      header: 'Lead',
      cell: (row) => (
        <div>
          <Link to={`/cpos/crm/leads/${row.id}`} className="font-semibold text-emerald-800 hover:underline">
            {row.leadName}
          </Link>
          <div className="text-xs text-slate-500">
            {row.phone || '—'} {row.email ? `· ${row.email}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      cell: (row) => {
        const meta = CRM_STAGE_META[row.stage];
        return <Badge variant={meta.badge}>{meta.label}</Badge>;
      },
    },
    {
      key: 'source',
      header: 'Source',
      cell: (row) => <span className="text-xs font-medium text-slate-700">{row.source}</span>,
    },
    {
      key: 'budgetLakhs',
      header: 'Budget',
      cell: (row) => <span className="font-medium">{formatLakhs(row.budgetLakhs)}</span>,
    },
    {
      key: 'aiScore',
      header: 'Score',
      cell: (row) => (
        <Badge variant={row.aiScore >= 70 ? 'success' : row.aiScore >= 45 ? 'warning' : 'default'}>
          {row.aiScore}
        </Badge>
      ),
    },
    {
      key: 'tags',
      header: 'Tags',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.tags ?? []).length === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            (row.tags ?? []).map((t) => (
              <span
                key={t.id}
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: `${t.color}22`, color: t.color }}
              >
                {t.name}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'assignedTo',
      header: 'Assigned Agent',
      cell: (row) => (
        <Select
          aria-label={`Assign agent for ${row.leadName}`}
          value={row.assignedTo ?? ''}
          disabled={busy}
          onChange={(e) => void handleAssign(row.id, e.target.value)}
        >
          <option value="">Unassigned</option>
          {agents.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (row) => (
        <Link
          to={`/cpos/crm/leads/${row.id}`}
          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          Open 360°
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads Directory"
        description="Search, segment by tags, import CSV lists, assign agents, and export pipeline data."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setTagsOpen(true)}>
              Manage Tags
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setImportResult(null); setImportOpen(true); }}>
              Import CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExportCsv()} disabled={busy}>
              Export CSV
            </Button>
          </div>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-56 flex-1">
            <Input
              placeholder="Search name, phone, email, agent…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-44">
            <Select aria-label="Filter stage" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="ALL">All Stages</option>
              {CRM_ALL_STAGES.map((st) => (
                <option key={st} value={st}>
                  {CRM_STAGE_META[st].label}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Select aria-label="Filter tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
              <option value="">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        getRowId={(r) => r.id}
        emptyState="No leads match your current filter."
      />

      {/* Manage Tags Modal */}
      <Modal open={tagsOpen} onClose={() => setTagsOpen(false)} title="Lead Tags">
        <div className="space-y-4">
          <form className="flex items-end gap-2" onSubmit={handleCreateTag}>
            <FormField label="Tag Name" className="flex-1">
              <Input
                placeholder="e.g. NRI, Investor, Hot"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Color">
              <Input
                type="color"
                value={newTagColor}
                onChange={(e) => setNewTagColor(e.target.value)}
                className="w-16 p-1"
              />
            </FormField>
            <Button type="submit" disabled={busy}>
              Add Tag
            </Button>
          </form>

          <div className="space-y-2">
            {tags.length === 0 ? (
              <p className="text-sm text-slate-500">No tags defined yet.</p>
            ) : (
              tags.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span
                    className="rounded px-2 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: `${t.color}22`, color: t.color }}
                  >
                    {t.name}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void handleDeleteTag(t.id)} disabled={busy}>
                    Delete
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk Import Leads (CSV)"
        description="Upload a CSV with columns: lead_name, phone, email, source, stage, budget_l, assigned_to. Duplicates by phone or email are automatically skipped."
      >
        <div className="space-y-4">
          <FormField label="Select CSV File">
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="CSV file"
              onChange={(e) => void handleCsvImport(e)}
              className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
            />
          </FormField>

          {importResult ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-900">
                Created: {importResult.created} · Duplicates Skipped: {importResult.duplicates} · Errors: {importResult.errors}
              </p>
              {importResult.errorMessages?.length ? (
                <ul className="mt-2 list-disc pl-5 text-xs text-red-700">
                  {importResult.errorMessages.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
