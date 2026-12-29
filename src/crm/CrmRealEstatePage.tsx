import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  CrmLead,
  CrmPipeline,
  CrmPrelaunchRegistration,
  CrmSiteVisit,
  CrmUnit,
} from '@manacommunityapp/types';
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
import { crmApi, formatDateTime, formatLakhs } from './crmApi';
import { CrmNav } from './CrmNav';

type ReTab = 'units' | 'visits' | 'prelaunch' | 'pipelines';

export default function CrmRealEstatePage() {
  const [tab, setTab] = useState<ReTab>('units');
  const [units, setUnits] = useState<CrmUnit[]>([]);
  const [visits, setVisits] = useState<CrmSiteVisit[]>([]);
  const [prelaunch, setPrelaunch] = useState<CrmPrelaunchRegistration[]>([]);
  const [pipelines, setPipelines] = useState<CrmPipeline[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Unit form
  const [unitProject, setUnitProject] = useState('Phase 1');
  const [unitTower, setUnitTower] = useState('Tower B');
  const [unitFloor, setUnitFloor] = useState('4');
  const [unitNumber, setUnitNumber] = useState('');
  const [unitConfig, setUnitConfig] = useState('3BHK');
  const [unitSqft, setUnitSqft] = useState('1650');
  const [unitPrice, setUnitPrice] = useState('145');
  const [linkLeadId, setLinkLeadId] = useState('');

  // Site visit form
  const [visitLeadId, setVisitLeadId] = useState('');
  const [visitUnitId, setVisitUnitId] = useState('');
  const [visitAgent, setVisitAgent] = useState('Asha Rao');
  const [visitAt, setVisitAt] = useState('');
  const [visitNotes, setVisitNotes] = useState('');

  // Pre-launch form
  const [plProject, setPlProject] = useState('Phase 2 Sky');
  const [plName, setPlName] = useState('');
  const [plPhone, setPlPhone] = useState('');
  const [plEmail, setPlEmail] = useState('');
  const [plConfig, setPlConfig] = useState('3BHK');
  const [plBudget, setPlBudget] = useState('175');

  // Custom pipeline form
  const [pipeName, setPipeName] = useState('');
  const [pipeProject, setPipeProject] = useState('');
  const [pipeType, setPipeType] = useState('SALE');
  const [pipeStagesCsv, setPipeStagesCsv] = useState('NEW, QUALIFIED, SITE_VISIT, TOKEN_BOOKED, CLOSED');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [uList, vList, pList, pipeList, lPage] = await Promise.all([
        crmApi.getUnits(),
        crmApi.getSiteVisits(),
        crmApi.getPrelaunchRegistrations(),
        crmApi.getPipelines(),
        crmApi.getLeads({ size: 100 }),
      ]);
      setUnits(uList);
      setVisits(vList);
      setPrelaunch(pList);
      setPipelines(pipeList);
      const lRows = lPage.content ?? [];
      setLeads(lRows);
      if (!linkLeadId && lRows[0]?.id) setLinkLeadId(String(lRows[0].id));
      if (!visitLeadId && lRows[0]?.id) setVisitLeadId(String(lRows[0].id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load real estate CRM workspace.');
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateUnit(e: FormEvent) {
    e.preventDefault();
    if (!unitNumber.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.createUnit({
        projectName: unitProject.trim(),
        tower: unitTower.trim(),
        floorNumber: Number(unitFloor) || 1,
        unitNumber: unitNumber.trim(),
        configuration: unitConfig,
        carpetAreaSqft: Number(unitSqft) || 1400,
        basePriceLakhs: Number(unitPrice) || 100,
      });
      setUnitNumber('');
      setNotice('Unit added to inventory.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create unit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkUnit(unitId: number) {
    if (!linkLeadId) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.linkUnitToLead(Number(linkLeadId), unitId);
      setNotice('Unit soft-held and linked to lead.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link unit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseUnit(unitId: number) {
    setBusy(true);
    setError('');
    try {
      await crmApi.releaseUnit(unitId);
      setNotice('Unit released back to Available.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not release unit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleScheduleVisit(e: FormEvent) {
    e.preventDefault();
    if (!visitLeadId || !visitAt) return;
    setBusy(true);
    setError('');
    try {
      const unitObj = units.find((u) => String(u.id) === visitUnitId);
      await crmApi.scheduleSiteVisit(Number(visitLeadId), {
        unitId: unitObj?.id,
        unitNumber: unitObj?.unitNumber,
        projectName: unitObj?.projectName,
        agentName: visitAgent.trim(),
        scheduledAt: visitAt,
        durationMin: 45,
        notes: visitNotes.trim() || undefined,
      });
      setVisitNotes('');
      setNotice('Site visit scheduled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not schedule site visit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVisitStatus(visitId: number, status: string) {
    setBusy(true);
    setError('');
    try {
      await crmApi.updateSiteVisitStatus(visitId, status);
      setNotice(`Site visit marked ${status}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update visit.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterPrelaunch(e: FormEvent) {
    e.preventDefault();
    if (!plName.trim() || !plPhone.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.registerPrelaunch({
        projectName: plProject.trim(),
        fullName: plName.trim(),
        phone: plPhone.trim(),
        email: plEmail.trim() || undefined,
        preferredConfig: plConfig,
        budgetLakhs: Number(plBudget) || 0,
      });
      setPlName('');
      setPlPhone('');
      setPlEmail('');
      setNotice('Pre-launch interest registered.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register pre-launch lead.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConvertPrelaunch(regId: number) {
    setBusy(true);
    setError('');
    try {
      const lead = await crmApi.convertPrelaunchToLead(regId);
      setNotice(`Converted pre-launch registration into CRM lead "${lead.leadName}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not convert registration.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePipeline(e: FormEvent) {
    e.preventDefault();
    if (!pipeName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const keys = pipeStagesCsv
        .split(',')
        .map((s) => s.trim().toUpperCase().replace(/\s+/g, '_'))
        .filter(Boolean);
      const stages = keys.map((key, idx) => ({
        key,
        label: key.replace(/_/g, ' '),
        probabilityPct: Math.round(((idx + 1) / Math.max(1, keys.length)) * 100),
      }));
      await crmApi.createPipeline({
        name: pipeName.trim(),
        projectName: pipeProject.trim() || undefined,
        pipelineType: pipeType,
        defaultPipeline: false,
        stages,
      });
      setPipeName('');
      setPipeProject('');
      setNotice('Custom project pipeline created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create pipeline.');
    } finally {
      setBusy(false);
    }
  }

  const unitCols: DataTableColumn<CrmUnit>[] = [
    { key: 'unitNumber', header: 'Unit', cell: (r) => <span className="font-semibold">{r.unitNumber}</span> },
    { key: 'projectName', header: 'Project / Tower', cell: (r) => `${r.projectName} · ${r.tower} (F${r.floorNumber})` },
    { key: 'configuration', header: 'Config', cell: (r) => `${r.configuration} · ${r.carpetAreaSqft} sq.ft` },
    { key: 'basePriceLakhs', header: 'Base Price', cell: (r) => formatLakhs(r.basePriceLakhs) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'AVAILABLE' ? 'success' : r.status === 'SOFT_HOLD' ? 'warning' : 'danger'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Link / Hold',
      align: 'right',
      cell: (r) =>
        r.status === 'AVAILABLE' ? (
          <Button size="sm" variant="outline" disabled={busy || !linkLeadId} onClick={() => r.id && void handleLinkUnit(r.id)}>
            Soft-Hold for Lead
          </Button>
        ) : r.status === 'SOFT_HOLD' ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => r.id && void handleReleaseUnit(r.id)}>
            Release Hold
          </Button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  const visitCols: DataTableColumn<CrmSiteVisit>[] = [
    { key: 'leadName', header: 'Lead', cell: (r) => <span className="font-semibold">{r.leadName || `Lead #${r.leadId}`}</span> },
    { key: 'unitNumber', header: 'Project / Unit', cell: (r) => `${r.projectName || '—'} · ${r.unitNumber || 'General'}` },
    { key: 'agentName', header: 'Agent', cell: (r) => r.agentName || '—' },
    { key: 'scheduledAt', header: 'Scheduled Slot', cell: (r) => formatDateTime(r.scheduledAt) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'COMPLETED' ? 'success' : r.status === 'NO_SHOW' ? 'danger' : 'info'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (r) =>
        r.status === 'SCHEDULED' && r.id ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleVisitStatus(r.id!, 'COMPLETED')}>
              Completed
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void handleVisitStatus(r.id!, 'NO_SHOW')}>
              No-Show
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  const prelaunchCols: DataTableColumn<CrmPrelaunchRegistration>[] = [
    { key: 'fullName', header: 'Buyer', cell: (r) => <span className="font-semibold">{r.fullName}</span> },
    { key: 'projectName', header: 'Project' },
    { key: 'phone', header: 'Contact', cell: (r) => `${r.phone}${r.email ? ` · ${r.email}` : ''}` },
    { key: 'preferredConfig', header: 'Config', cell: (r) => r.preferredConfig || '—' },
    { key: 'budgetLakhs', header: 'Budget', cell: (r) => formatLakhs(r.budgetLakhs) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => <Badge variant={r.status === 'CONVERTED' ? 'success' : 'info'}>{r.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Convert',
      align: 'right',
      cell: (r) =>
        r.status !== 'CONVERTED' && r.id ? (
          <Button size="sm" disabled={busy} onClick={() => void handleConvertPrelaunch(r.id!)}>
            Convert to Lead
          </Button>
        ) : (
          <span className="text-xs text-emerald-700 font-medium">Lead #{r.convertedLeadId}</span>
        ),
    },
  ];

  async function runAction(request: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request();
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete that action.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Real Estate CRM Modules"
        description="Unit inventory soft-holds, site visit calendar with conflict detection, pre-launch interest, and custom project pipelines."
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['units', `Unit Inventory (${units.length})`],
            ['visits', `Site Visit Calendar (${visits.length})`],
            ['prelaunch', `Pre-Launch (${prelaunch.length})`],
            ['pipelines', `Custom Pipelines (${pipelines.length})`],
          ] as Array<[ReTab, string]>
        ).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === 'units' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-slate-900">Add Property Unit</h2>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">Target Lead for Soft-Hold:</span>
                  <Select aria-label="Target lead for soft-hold" value={linkLeadId} onChange={(e) => setLinkLeadId(e.target.value)}>
                    {leads.map((l) => (
                      <option key={l.id} value={String(l.id)}>
                        {l.leadName}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <form className="grid gap-3 sm:grid-cols-4" onSubmit={handleCreateUnit}>
                <FormField label="Project"><Input value={unitProject} onChange={(e) => setUnitProject(e.target.value)} required /></FormField>
                <FormField label="Tower"><Input value={unitTower} onChange={(e) => setUnitTower(e.target.value)} required /></FormField>
                <FormField label="Unit Number" required><Input placeholder="e.g. B-403" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} required /></FormField>
                <FormField label="Price (₹ Lakhs)"><Input type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required /></FormField>
                <FormField label="Floor"><Input type="number" value={unitFloor} onChange={(e) => setUnitFloor(e.target.value)} /></FormField>
                <FormField label="Configuration"><Input value={unitConfig} onChange={(e) => setUnitConfig(e.target.value)} /></FormField>
                <FormField label="Area (sq.ft)"><Input type="number" value={unitSqft} onChange={(e) => setUnitSqft(e.target.value)} /></FormField>
                <div className="flex items-end"><Button type="submit" disabled={busy}>Add Unit</Button></div>
              </form>
            </CardContent>
          </Card>
          <DataTable columns={unitCols} rows={units} loading={loading} getRowId={(r) => r.id ?? r.unitNumber} />
        </div>
      ) : null}

      {tab === 'visits' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Schedule Site Visit (Conflict-Checked)</h2>
              <form className="grid gap-3 sm:grid-cols-5" onSubmit={handleScheduleVisit}>
                <FormField label="Lead">
                  <Select aria-label="Visit lead" value={visitLeadId} onChange={(e) => setVisitLeadId(e.target.value)}>
                    {leads.map((l) => <option key={l.id} value={String(l.id)}>{l.leadName}</option>)}
                  </Select>
                </FormField>
                <FormField label="Unit (optional)">
                  <Select aria-label="Visit unit" value={visitUnitId} onChange={(e) => setVisitUnitId(e.target.value)}>
                    <option value="">General Tour</option>
                    {units.map((u) => <option key={u.id} value={String(u.id)}>{u.unitNumber}</option>)}
                  </Select>
                </FormField>
                <FormField label="Agent"><Input value={visitAgent} onChange={(e) => setVisitAgent(e.target.value)} required /></FormField>
                <FormField label="Date & Time" required><Input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} required /></FormField>
                <FormField label="Notes"><Input placeholder="Cab pickup / family visit" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} /></FormField>
                <div className="sm:col-span-5 flex justify-end"><Button type="submit" disabled={busy}>Schedule Site Visit</Button></div>
              </form>
            </CardContent>
          </Card>
          <DataTable columns={visitCols} rows={visits} loading={loading} getRowId={(r) => r.id ?? `${r.leadId}-${r.scheduledAt}`} />
        </div>
      ) : null}

      {tab === 'prelaunch' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Register Pre-Launch Interest</h2>
              <form className="grid gap-3 sm:grid-cols-3" onSubmit={handleRegisterPrelaunch}>
                <FormField label="Project Name"><Input value={plProject} onChange={(e) => setPlProject(e.target.value)} required /></FormField>
                <FormField label="Full Name" required><Input placeholder="e.g. Sneha Rao" value={plName} onChange={(e) => setPlName(e.target.value)} required /></FormField>
                <FormField label="Phone" required><Input placeholder="+91 9822001122" value={plPhone} onChange={(e) => setPlPhone(e.target.value)} required /></FormField>
                <FormField label="Email"><Input type="email" value={plEmail} onChange={(e) => setPlEmail(e.target.value)} /></FormField>
                <FormField label="Preferred Config"><Input value={plConfig} onChange={(e) => setPlConfig(e.target.value)} /></FormField>
                <FormField label="Budget (₹ L)"><Input type="number" value={plBudget} onChange={(e) => setPlBudget(e.target.value)} /></FormField>
                <div className="sm:col-span-3 flex justify-end"><Button type="submit" disabled={busy}>Register Pre-Launch Buyer</Button></div>
              </form>
            </CardContent>
          </Card>
          <DataTable columns={prelaunchCols} rows={prelaunch} loading={loading} getRowId={(r) => r.id ?? r.phone} />
        </div>
      ) : null}

      {tab === 'pipelines' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-semibold text-slate-900">Create Custom / Project-Scoped Pipeline</h2>
              <form className="grid gap-3 sm:grid-cols-3" onSubmit={handleCreatePipeline}>
                <FormField label="Pipeline Name" required><Input placeholder="e.g. Phase 2 Under-Construction" value={pipeName} onChange={(e) => setPipeName(e.target.value)} required /></FormField>
                <FormField label="Project Scope"><Input placeholder="e.g. Phase 2" value={pipeProject} onChange={(e) => setPipeProject(e.target.value)} /></FormField>
                <FormField label="Type">
                  <Select aria-label="Pipeline type" value={pipeType} onChange={(e) => setPipeType(e.target.value)}>
                    <option value="SALE">SALE</option>
                    <option value="RENTAL">RENTAL</option>
                    <option value="PRE_LAUNCH">PRE_LAUNCH</option>
                    <option value="COMMERCIAL">COMMERCIAL</option>
                  </Select>
                </FormField>
                <FormField label="Stages (comma-separated)" className="sm:col-span-3">
                  <Input value={pipeStagesCsv} onChange={(e) => setPipeStagesCsv(e.target.value)} required />
                </FormField>
                <div className="sm:col-span-3 flex justify-end"><Button type="submit" disabled={busy}>Create Pipeline</Button></div>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {pipelines.map((p) => (
              <Card key={p.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.pipelineType}{p.projectName ? ` · Project: ${p.projectName}` : ''}</div>
                    </div>
                    {p.id ? (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void runAction(() => crmApi.deletePipeline(p.id!))}>
                        Delete
                      </Button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.stages.map((st) => (
                      <Badge key={st.key} variant="info">{st.label} ({st.probabilityPct}%)</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
