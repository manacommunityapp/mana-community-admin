import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CrmLeaderboardEntry, CrmSalesTarget } from '@manacommunityapp/types';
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
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { crmApi, formatLakhs } from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmLeaderboardPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [leaderboard, setLeaderboard] = useState<CrmLeaderboardEntry[]>([]);
  const [targets, setTargets] = useState<CrmSalesTarget[]>([]);
  const [agents, setAgents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [agentName, setAgentName] = useState('');
  const [targetLeadsClosed, setTargetLeadsClosed] = useState('5');
  const [targetRevenueLakhs, setTargetRevenueLakhs] = useState('500');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [lb, tgt, agentList] = await Promise.all([
        crmApi.getLeaderboard(month, year),
        crmApi.getSalesTargets(month, year),
        loads.load('agents', crmApi.getAgents(), []),
      ]);
      setLeaderboard(lb);
      setTargets(tgt);
      setAgents(agentList);
      if (!agentName && agentList.length > 0) setAgentName(agentList[0]);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load leaderboard & targets.');
    } finally {
      setLoading(false);
    }
  }, [month, year]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveTarget(e: FormEvent) {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await crmApi.upsertSalesTarget({
        agentName: agentName.trim(),
        month,
        year,
        targetLeadsClosed: Number(targetLeadsClosed) || 0,
        targetRevenueLakhs: Number(targetRevenueLakhs) || 0,
      });
      setNotice(`Saved monthly target for ${agentName.trim()}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save sales target.');
    } finally {
      setBusy(false);
    }
  }

  const lbColumns: DataTableColumn<CrmLeaderboardEntry>[] = [
    { key: 'rank', header: 'Rank', cell: (r) => <Badge variant={r.rank === 1 ? 'success' : 'default'}>#{r.rank}</Badge> },
    { key: 'agent', header: 'Agent', cell: (r) => <span className="font-semibold">{r.agent}</span> },
    { key: 'closedLeads', header: 'Closed Deals' },
    { key: 'revenueLakhs', header: 'Revenue', cell: (r) => formatLakhs(r.revenueLakhs) },
    { key: 'score', header: 'Score', cell: (r) => <Badge variant="info">{r.score}</Badge> },
  ];

  const targetColumns: DataTableColumn<CrmSalesTarget>[] = [
    { key: 'agentName', header: 'Agent', cell: (r) => <span className="font-semibold">{r.agentName}</span> },
    {
      key: 'leadsProgress',
      header: 'Deals Closed',
      cell: (r) => `${r.actualLeadsClosed} / ${r.targetLeadsClosed} (${r.closedPct}%)`,
    },
    {
      key: 'revenueProgress',
      header: 'Revenue Target',
      cell: (r) => `${formatLakhs(r.actualRevenueLakhs)} / ${formatLakhs(r.targetRevenueLakhs)} (${r.revenuePct}%)`,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Agent Leaderboard & Sales Targets"
        description="Track monthly agent quotas, closed revenue rankings, and conversion attainment."
        actions={
          <div className="flex items-center gap-2">
            <Select
              aria-label="Month"
              value={String(month)}
              onChange={(e) => setMonth(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={String(m)}>
                  Month {m}
                </option>
              ))}
            </Select>
            <Input
              aria-label="Year"
              type="number"
              className="w-24"
              value={String(year)}
              onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
            />
          </div>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="font-semibold text-slate-900">Agent Leaderboard</h2>
            <DataTable
              columns={lbColumns}
              rows={leaderboard}
              loading={loading}
              getRowId={(r) => `${r.rank}-${r.agent}`}
              emptyState="No closed deals recorded for this period."
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-4">
            <h2 className="font-semibold text-slate-900">Set Monthly Sales Target</h2>
            <form className="grid gap-3 sm:grid-cols-3" onSubmit={handleSaveTarget}>
              <FormField label="Agent" required>
                <Input
                  list="target-agents"
                  placeholder="Agent name"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  required
                />
                <datalist id="target-agents">
                  {agents.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </FormField>
              <FormField label="Target Deals">
                <Input
                  type="number"
                  min="0"
                  value={targetLeadsClosed}
                  onChange={(e) => setTargetLeadsClosed(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Target Revenue (₹ L)">
                <Input
                  type="number"
                  min="0"
                  value={targetRevenueLakhs}
                  onChange={(e) => setTargetRevenueLakhs(e.target.value)}
                  required
                />
              </FormField>
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" disabled={busy}>
                  Save Target
                </Button>
              </div>
            </form>

            <h3 className="text-sm font-semibold text-slate-800">Current Period Targets</h3>
            <DataTable
              columns={targetColumns}
              rows={targets}
              loading={loading}
              getRowId={(r) => r.id}
              emptyState="No sales targets configured for this month."
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
