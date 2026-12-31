import { useCallback, useEffect, useState } from 'react';
import { AddGeneratorForm, AddWaterTankForm } from './EquipmentForms';
import { percentFull } from '../../lib/equipment';
import { statusLabel } from '../../lib/statusLabel';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';
import { MetricCard, ModuleTabs, SkeletonList, StatusPill } from '../../components/StitchUi';

const ext = createPortalModulesApi(api);
type MaintTab = 'assets' | 'generators-water' | 'projects' | 'amc';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function CommunityMaintenancePage() {
  const [tab, setTab] = useState<MaintTab>('assets');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [assets, setAssets] = useState<PortalRecord[]>([]);
  const [genOverview, setGenOverview] = useState<PortalRecord>({});
  const [generators, setGenerators] = useState<PortalRecord[]>([]);
  const [waterOverview, setWaterOverview] = useState<PortalRecord>({});
  const [waterTanks, setWaterTanks] = useState<PortalRecord[]>([]);
  const [projects, setProjects] = useState<PortalRecord[]>([]);
  const [amcs, setAmcs] = useState<PortalRecord[]>([]);

  const [projectTitle, setProjectTitle] = useState('');
  const [projectBudget, setProjectBudget] = useState('');
  const [amcVendor, setAmcVendor] = useState('');
  const [amcExpiry, setAmcExpiry] = useState('');
  const [amcAsset, setAmcAsset] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listMaintenanceAssets(),
        ext.getGeneratorOverview(),
        ext.listGenerators(),
        ext.getWaterMaintenanceOverview(),
        ext.listWaterTanks(),
        ext.listCommunityProjects(),
        ext.listAmcContracts(),
      ]);
      setProblems(
        findLoadProblems(
          [
            'scheduled assets',
            'the generator summary',
            'generators',
            'the water summary',
            'water tanks',
            'projects',
            'AMC contracts',
          ],
          res,
        ),
      );
      if (res[0].status === 'fulfilled') setAssets(res[0].value);
      if (res[1].status === 'fulfilled') setGenOverview(res[1].value);
      if (res[2].status === 'fulfilled') setGenerators(res[2].value);
      if (res[3].status === 'fulfilled') setWaterOverview(res[3].value);
      if (res[4].status === 'fulfilled') setWaterTanks(res[4].value);
      if (res[5].status === 'fulfilled') setProjects(res[5].value);
      if (res[6].status === 'fulfilled') setAmcs(res[6].value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
      return true;
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Maintenance &amp; operations</h1>
          <p className="text-sm text-[#5B6084]">
            Monitor DG sets, water tanks, preventive asset schedules, capital projects, and vendor AMC contracts.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading || busy}>
          Refresh
        </Button>
      </header>

      <ModuleTabs
        label="Maintenance operations sections"
        items={[
          { label: 'Assets & schedule', active: tab === 'assets', onClick: () => setTab('assets') },
          { label: 'Generators & water', active: tab === 'generators-water', onClick: () => setTab('generators-water') },
          { label: 'Capital projects', active: tab === 'projects', onClick: () => setTab('projects') },
          { label: 'AMC contracts', active: tab === 'amc', onClick: () => setTab('amc') },
        ]}
      />

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Scheduled assets"
          value={countOf(problems, assets.length, 'scheduled assets')}
          icon="build"
          iconTone="primary"
        />
        <MetricCard
          label="DG sets"
          value={countOf(problems, generators.length, 'generators')}
          meta={
            generators.length && !problems.failed.has('the generator summary')
              ? `Fuel in tanks: ${textOf(genOverview, 'fuelPercentage')}%`
              : undefined
          }
          metaTone="success"
          icon="bolt"
          iconTone="warning"
        />
        <MetricCard
          label="Water tanks"
          value={countOf(problems, waterTanks.length, 'water tanks')}
          meta={
            waterTanks.length && !problems.failed.has('the water summary')
              ? `Water stored: ${textOf(waterOverview, 'currentStoragePercentage')}%`
              : undefined
          }
          metaTone="info"
          icon="water_drop"
          iconTone="info"
        />
        <MetricCard
          label="Active AMCs & projects"
          value={countOf(problems, amcs.length + projects.length, 'AMC contracts', 'projects')}
          icon="assignment"
          iconTone="success"
        />
      </section>

      {loading ? <SkeletonList rows={4} label="Loading engineering & asset maintenance" /> : null}

      {!loading && tab === 'assets' ? (
        problems.failed.has('scheduled assets') ? (
          <NotLoaded />
        ) : assets.length === 0 ? (
          <div className="rounded-xl border border-[#DCE2F2] bg-white p-8">
            <EmptyState title="No maintenance items" description="Assets scheduled for preventive servicing appear here." />
          </div>
        ) : (
          <section className="overflow-hidden rounded-xl border border-[#DCE2F2] bg-white">
            <header className="flex items-center justify-between border-b border-[#DCE2F2] p-5">
              <h2 className="text-base font-semibold text-[#0D0D2B]">Asset maintenance schedule</h2>
              <span className="text-xs text-[#5B6084] tabular-nums">{assets.length} assets</span>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead className="border-b border-[#DCE2F2] bg-[#F8FAFF]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                      Asset
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                      Next service
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-[#5B6084]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE2F2]">
                  {assets.map((a, idx) => (
                    <tr key={String(a.id ?? idx)} className="hover:bg-[#F8FAFF]">
                      <td className="px-4 py-3 text-sm font-semibold text-[#0D0D2B]">
                        {textOf(a, 'assetName', 'name')}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#5B6084] tabular-nums">
                        {textOf(a, 'nextServiceDate', 'scheduledDate')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusPill tone="info">{textOf(a, 'status')}</StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      ) : null}

      {!loading && tab === 'generators-water' ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="border-[#DCE2F2] shadow-none">
            <CardHeader>
              <CardTitle>Diesel Generators (DG Fleet)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {problems.failed.has('generators') ? (
                <NotLoaded />
              ) : generators.length === 0 ? (
                <EmptyState title="No generators registered" description="Add your community's DG sets below." />
              ) : (
                generators.map((g, idx) => (
                  <div
                    key={String(g.id ?? idx)}
                    className="flex items-center justify-between rounded-lg border border-[#DCE2F2] bg-[#F8FAFF] p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#0D0D2B]">{textOf(g, 'name', 'code')}</p>
                      <p className="text-xs text-[#5B6084] tabular-nums">
                        Fuel: {percentFull(g, 'currentFuelLiters', 'fuelTankCapacityLiters') ?? 'not recorded'}
                      </p>
                    </div>
                    <StatusPill tone="neutral">{statusLabel(textOf(g, 'status'))}</StatusPill>
                  </div>
                ))
              )}
              <AddGeneratorForm
                disabled={busy || problems.failed.has('generators')}
                onAdd={(generator) =>
                  runAction('Generator added.', () => api.post('/v1/generator-maintenance/generators', generator))
                }
              />
            </CardContent>
          </Card>

          <Card className="border-[#DCE2F2] shadow-none">
            <CardHeader>
              <CardTitle>Water Tanks &amp; Sump Monitoring</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {problems.failed.has('water tanks') ? (
                <NotLoaded />
              ) : waterTanks.length === 0 ? (
                <EmptyState title="No water tanks registered" description="Add your overhead tanks and sumps below." />
              ) : (
                waterTanks.map((w, idx) => (
                  <div
                    key={String(w.id ?? idx)}
                    className="flex items-center justify-between rounded-lg border border-[#DCE2F2] bg-[#F8FAFF] p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#0D0D2B]">{textOf(w, 'name', 'tankName')}</p>
                      <p className="text-xs text-[#5B6084] tabular-nums">
                        Level: {percentFull(w, 'currentLevelLiters', 'capacityLiters') ?? 'not recorded'}
                      </p>
                    </div>
                    <StatusPill tone="info">Sensor {textOf(w, 'sensorStatus').toLowerCase()}</StatusPill>
                  </div>
                ))
              )}
              <AddWaterTankForm
                disabled={busy || problems.failed.has('water tanks')}
                onAdd={(tank) =>
                  runAction('Water tank added.', () => api.post('/v1/water-maintenance/tanks', tank))
                }
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'projects' ? (
        <div className="space-y-4">
          <Card className="border-[#DCE2F2] shadow-none">
            <CardHeader>
              <CardTitle>Launch Community Project</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input
                placeholder="Project title (e.g. Solar Rooftop Phase 2)"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                className="max-w-sm"
              />
              <Input
                type="number"
                placeholder="Budget INR"
                value={projectBudget}
                onChange={(e) => setProjectBudget(e.target.value)}
                className="max-w-xs"
              />
              <Button
                disabled={busy || !projectTitle.trim()}
                onClick={() =>
                  void runAction('Project created.', async () => {
                    await ext.createCommunityProject({ title: projectTitle.trim(), budget: Number(projectBudget) || 0 });
                    setProjectTitle('');
                    setProjectBudget('');
                  })
                }
              >
                Create Project
              </Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {projects.map((p, idx) => (
              <Card key={String(p.id ?? idx)} className="border-[#DCE2F2] shadow-none">
                <CardContent className="flex items-center justify-between p-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#0D0D2B]">{textOf(p, 'title', 'name')}</p>
                    <p className="font-mono text-xs text-[#5B6084] tabular-nums">
                      Budget ₹{textOf(p, 'budget')}
                    </p>
                  </div>
                  <StatusPill tone="info">{textOf(p, 'status')}</StatusPill>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {!loading && tab === 'amc' ? (
        <div className="space-y-4">
          <Card className="border-[#DCE2F2] shadow-none">
            <CardHeader>
              <CardTitle>Register AMC Contract</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input
                placeholder="Asset / System (e.g. Schindler Lift Bank A)"
                value={amcAsset}
                onChange={(e) => setAmcAsset(e.target.value)}
                className="max-w-sm"
              />
              <Input
                placeholder="Vendor name"
                value={amcVendor}
                onChange={(e) => setAmcVendor(e.target.value)}
                className="max-w-xs"
              />
              <Input type="date" aria-label="Contract ends on" value={amcExpiry} onChange={(e) => setAmcExpiry(e.target.value)} className="max-w-44" />
              <Button
                disabled={busy || !amcAsset.trim()}
                onClick={() =>
                  void runAction('AMC contract added.', async () => {
                    await ext.createAmcContract({ itemName: amcAsset.trim(), amcVendor: amcVendor.trim() || undefined, amcExpiry: amcExpiry || undefined, scope: 'SOCIETY' });
                    setAmcAsset('');
                    setAmcVendor('');
                    setAmcExpiry('');
                  })
                }
              >
                Add AMC
              </Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {amcs.map((a, idx) => (
              <Card key={String(a.id ?? idx)} className="border-[#DCE2F2] shadow-none">
                <CardContent className="flex items-center justify-between p-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#0D0D2B]">{textOf(a, 'itemName', 'title')}</p>
                    <p className="text-xs text-[#5B6084]">{textOf(a, 'amcVendor')}</p>
                  </div>
                  <StatusPill tone="info">{a.amcExpiry ? `Ends ${String(a.amcExpiry)}` : 'No end date'}</StatusPill>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
