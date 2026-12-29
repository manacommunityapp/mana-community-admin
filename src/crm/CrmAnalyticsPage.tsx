import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { CrmAnalytics, CrmLead } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { CRM_STAGE_META, crmApi, formatLakhs } from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmAnalyticsPage() {
  const [analytics, setAnalytics] = useState<CrmAnalytics | null>(null);
  const [staleLeads, setStaleLeads] = useState<CrmLead[]>([]);
  const [staleDays, setStaleDays] = useState('7');
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [ana, stale] = await Promise.all([
        crmApi.getAnalytics(),
        loads.load('stale leads', crmApi.getStaleLeads(Number(staleDays) || 7), []),
      ]);
      setAnalytics(ana);
      setStaleLeads(stale);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load CRM analytics.');
    } finally {
      setLoading(false);
    }
  }, [staleDays]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const maxHourCount = Math.max(
    1,
    ...(analytics?.hourlyActivity ?? []).map((h) => h.count),
  );

  const staleColumns: DataTableColumn<CrmLead>[] = [
    {
      key: 'leadName',
      header: 'Lead',
      cell: (r) => (
        <Link to={`/cpos/crm/leads/${r.id}`} className="font-semibold text-emerald-800 hover:underline">
          {r.leadName}
        </Link>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      cell: (r) => <Badge variant={CRM_STAGE_META[r.stage].badge}>{CRM_STAGE_META[r.stage].label}</Badge>,
    },
    { key: 'daysInStage', header: 'Days Inactive', cell: (r) => <Badge variant="danger">{r.daysInStage}d</Badge> },
    { key: 'assignedTo', header: 'Assigned Agent', cell: (r) => r.assignedTo || 'Unassigned' },
    { key: 'budgetLakhs', header: 'Budget', cell: (r) => formatLakhs(r.budgetLakhs) },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="CRM Analytics & Sales Forecast"
        description="Conversion funnel, call outcome performance, hourly activity heatmap, weighted pipeline forecast, and rotting-deal alerts."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      {loading || !analytics ? (
        <div className="grid min-h-48 place-items-center">
          <Spinner label="Loading CRM analytics…" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Total Leads" value={analytics.totalLeads} />
            <StatCard label="Conversion Rate" value={`${analytics.overallConversionPct}%`} />
            <StatCard label="Avg Days to Close" value={analytics.avgDaysTotal.toFixed(1)} />
            <StatCard label="Hot Leads" value={analytics.hotLeads} />
            <StatCard
              label="Weighted Forecast"
              value={formatLakhs(analytics.forecast?.weightedRevenueLakhs ?? 0)}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Pipeline Funnel */}
            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Pipeline Funnel</h2>
                <div className="space-y-2">
                  {analytics.funnel.map((f) => (
                    <div key={f.stage} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium text-slate-700">
                        <span>{f.stage}</span>
                        <span>
                          {f.count} ({f.pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.min(100, f.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Sales Forecast */}
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Probability-Weighted Forecast</h2>
                  <Badge variant="success">
                    {analytics.forecast?.totalPipelineLeads ?? 0} active deals
                  </Badge>
                </div>
                <div className="space-y-2">
                  {(analytics.forecast?.byStage ?? []).map((sf) => (
                    <div
                      key={sf.stage}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-slate-900">{sf.stage}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          {sf.leads} leads · {sf.probabilityPct}% prob
                        </span>
                      </div>
                      <span className="font-semibold text-emerald-800">
                        {formatLakhs(sf.weightedRevenueLakhs)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Call Outcome Breakdown */}
            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Call Outcome Breakdown</h2>
                {(analytics.callOutcomes ?? []).length === 0 ? (
                  <p className="text-sm text-slate-500">No calls logged yet.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(analytics.callOutcomes ?? []).map((c) => (
                      <div key={c.outcome} className="rounded-lg border border-slate-200 p-3 text-center">
                        <div className="text-xs font-semibold text-slate-500">{c.outcome}</div>
                        <div className="mt-1 text-2xl font-bold text-slate-900">{c.count}</div>
                      </div>
                    ))}
                  </div>
                )}

                <h3 className="pt-2 text-sm font-semibold text-slate-800">Lead Sources</h3>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(analytics.sourceBreakdown).map(([src, cnt]) => (
                    <Badge key={src} variant="default">
                      {src}: {cnt}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Hourly Activity Heatmap */}
            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Hourly Activity Heatmap (24h)</h2>
                <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                  {(analytics.hourlyActivity ?? []).map((h) => {
                    const intensity = h.count / maxHourCount;
                    const bg =
                      h.count === 0
                        ? 'bg-slate-100 text-slate-400'
                        : intensity >= 0.66
                          ? 'bg-emerald-700 text-white'
                          : intensity >= 0.33
                            ? 'bg-emerald-400 text-slate-900'
                            : 'bg-emerald-100 text-emerald-900';
                    return (
                      <div
                        key={h.hour}
                        className={`rounded-md p-2 text-center text-xs font-semibold ${bg}`}
                        title={`${String(h.hour).padStart(2, '0')}:00 — ${h.count} activities`}
                      >
                        <div>{String(h.hour).padStart(2, '0')}h</div>
                        <div className="text-[11px] opacity-85">{h.count}</div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Deal Rotting / Stale Leads */}
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">Deal Rotting Alerts (Stale Leads)</h2>
                  <p className="text-xs text-slate-500">
                    Active deals with no updates for the selected inactivity threshold.
                  </p>
                </div>
                <div className="w-40">
                  <Select
                    aria-label="Stale threshold days"
                    value={staleDays}
                    onChange={(e) => setStaleDays(e.target.value)}
                  >
                    <option value="3">3+ days stale</option>
                    <option value="7">7+ days stale</option>
                    <option value="14">14+ days stale</option>
                  </Select>
                </div>
              </div>
              <DataTable
                columns={staleColumns}
                rows={staleLeads}
                getRowId={(r) => r.id}
                emptyState="No rotting deals for this threshold."
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
