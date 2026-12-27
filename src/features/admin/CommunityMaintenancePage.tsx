import { useCallback, useEffect, useState } from 'react';
import { AddGeneratorForm, AddWaterTankForm } from './EquipmentForms';
import { percentFull } from '../../lib/equipment';
import { statusLabel } from '../../lib/statusLabel';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { LoadProblemsBanner, NotLoaded } from '../../lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from '../../lib/loadProblems';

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
      setProblems(findLoadProblems([
        'scheduled assets',
        'the generator summary',
        'generators',
        'the water summary',
        'water tanks',
        'projects',
        'AMC contracts',
      ], res));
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

  useEffect(() => { void loadAll(); }, [loadAll]);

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
    <div className="space-y-6">
      <PageHeader
        title="Assets, Generators, Water Systems, Projects & AMC"
        description="Monitor DG sets & fuel reserves, water tanks & quality checks, maintenance asset schedules, capital projects, and vendor AMCs."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Scheduled Assets" value={countOf(problems, assets.length, 'scheduled assets')} />
        <StatCard label="DG Sets" value={countOf(problems, generators.length, 'generators')} helper={generators.length && !problems.failed.has('the generator summary') ? `Fuel in tanks: ${textOf(genOverview, 'fuelPercentage')}%` : undefined} />
        <StatCard label="Water Tanks" value={countOf(problems, waterTanks.length, 'water tanks')} helper={waterTanks.length && !problems.failed.has('the water summary') ? `Water stored: ${textOf(waterOverview, 'currentStoragePercentage')}%` : undefined} />
        <StatCard label="Active AMCs & Projects" value={countOf(problems, amcs.length + projects.length, 'AMC contracts', 'projects')} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['assets', 'Asset Maintenance'],
            ['generators-water', 'Generators & Water'],
            ['projects', 'Capital Projects'],
            ['amc', 'AMC Contracts'],
          ] as Array<[MaintTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading engineering & asset maintenance" /></div> : null}

      {!loading && tab === 'assets' && (
        <div className="grid gap-3 md:grid-cols-2">
          {problems.failed.has('scheduled assets') ? <NotLoaded /> : assets.length === 0 ? <EmptyState title="No maintenance items" description="Assets scheduled for preventive servicing appear here." /> : assets.map((a, idx) => (
            <Card key={String(a.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
              <div><p className="font-semibold">{textOf(a, 'assetName', 'name')}</p><p className="text-xs text-slate-500">Next service: {textOf(a, 'nextServiceDate', 'scheduledDate')}</p></div>
              <Badge>{textOf(a, 'status')}</Badge>
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'generators-water' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Diesel Generators (DG Fleet)</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {problems.failed.has('generators') ? <NotLoaded /> : generators.length === 0 ? <EmptyState title="No generators registered" description="Add your community's DG sets below." /> : generators.map((g, idx) => (
                <div key={String(g.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                  <div><p className="font-semibold">{textOf(g, 'name', 'code')}</p><p className="text-xs text-slate-500">Fuel: {percentFull(g, 'currentFuelLiters', 'fuelTankCapacityLiters') ?? 'not recorded'}</p></div>
                  <Badge>{statusLabel(textOf(g, 'status'))}</Badge>
                </div>
              ))}
              <AddGeneratorForm disabled={busy || problems.failed.has('generators')} onAdd={(generator) => runAction('Generator added.', () => api.post('/v1/generator-maintenance/generators', generator))} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Water Tanks & Sump Monitoring</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {problems.failed.has('water tanks') ? <NotLoaded /> : waterTanks.length === 0 ? <EmptyState title="No water tanks registered" description="Add your overhead tanks and sumps below." /> : waterTanks.map((w, idx) => (
                <div key={String(w.id ?? idx)} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                  <div><p className="font-semibold">{textOf(w, 'name', 'tankName')}</p><p className="text-xs text-slate-500">Level: {percentFull(w, 'currentLevelLiters', 'capacityLiters') ?? 'not recorded'}</p></div>
                  <Badge variant="info">Sensor {textOf(w, 'sensorStatus').toLowerCase()}</Badge>
                </div>
              ))}
              <AddWaterTankForm disabled={busy || problems.failed.has('water tanks')} onAdd={(tank) => runAction('Water tank added.', () => api.post('/v1/water-maintenance/tanks', tank))} />
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'projects' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Launch Community Project</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Project title (e.g. Solar Rooftop Phase 2)" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} className="max-w-sm" />
              <Input type="number" placeholder="Budget INR" value={projectBudget} onChange={(e) => setProjectBudget(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !projectTitle.trim()} onClick={() => void runAction('Project created.', async () => {
                await ext.createCommunityProject({ title: projectTitle.trim(), budget: Number(projectBudget) || 0 });
                setProjectTitle(''); setProjectBudget('');
              })}>Create Project</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {projects.map((p, idx) => (
              <Card key={String(p.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(p, 'title', 'name')}</p><p className="text-xs text-slate-500">Budget INR {textOf(p, 'budget')}</p></div>
                <Badge>{textOf(p, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'amc' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Register AMC Contract</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Asset / System (e.g. Schindler Lift Bank A)" value={amcAsset} onChange={(e) => setAmcAsset(e.target.value)} className="max-w-sm" />
              <Input placeholder="Vendor name" value={amcVendor} onChange={(e) => setAmcVendor(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !amcAsset.trim()} onClick={() => void runAction('AMC contract added.', async () => {
                await ext.createAmcContract({ assetName: amcAsset.trim(), vendorName: amcVendor.trim() });
                setAmcAsset(''); setAmcVendor('');
              })}>Add AMC</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {amcs.map((a, idx) => (
              <Card key={String(a.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(a, 'assetName', 'title')}</p><p className="text-xs text-slate-500">{textOf(a, 'vendorName')}</p></div>
                <Badge variant="success">{textOf(a, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
