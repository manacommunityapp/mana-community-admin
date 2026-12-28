import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAutomationApi,
  type AutomationLeaseEscalationResult,
  type AutomationTenantKycResult,
  type AutomationTrustCheckDecision,
} from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner, NotLoaded } from './lib/LoadProblemsBanner';
import { countOf, findLoadProblems, NO_PROBLEMS } from './lib/loadProblems';
import { createPropertiesApi, type Lease, type OccupancyTotals, type PropertyUnit } from './lib/properties';
import { statusLabel } from './lib/statusLabel';

const propertiesApi = createPropertiesApi(api);
const EMPTY_UNIT = { projectName: '', tower: '', floorNumber: '', unitNumber: '', configuration: '', carpetAreaSqft: '', basePriceLakhs: '' };
const automationApi = createAutomationApi();
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Please try again.');

export default function CposPropertiesPage() {
  const [units, setUnits] = useState<PropertyUnit[]>([]);
  const [unitTotal, setUnitTotal] = useState(0);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [occupancy, setOccupancy] = useState<OccupancyTotals | null>(null);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [draft, setDraft] = useState(EMPTY_UNIT);
  const [tenantName, setTenantName] = useState('');
  const [tenantGstin, setTenantGstin] = useState('');
  const [baseRent, setBaseRent] = useState('100000');
  const [escalationPct, setEscalationPct] = useState('10');
  const [kycResult, setKycResult] = useState<AutomationTenantKycResult | null>(null);
  const [rentResult, setRentResult] = useState<AutomationLeaseEscalationResult | null>(null);
  const [trustDecision, setTrustDecision] = useState<AutomationTrustCheckDecision | null>(null);
  const [trustApproved, setTrustApproved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [aiFallback, setAiFallback] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        propertiesApi.listUnits(),
        propertiesApi.occupancy(),
        propertiesApi.listLeases(),
      ]);
      setProblems(findLoadProblems(['units', 'occupancy', 'leases'], results));
      const [unitPage, totals, leaseList] = results;
      if (unitPage.status === 'fulfilled') { setUnits(unitPage.value.units); setUnitTotal(unitPage.value.total); }
      if (totals.status === 'fulfilled') setOccupancy(totals.value);
      if (leaseList.status === 'fulfilled') setLeases(leaseList.value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function runCommercialAi() {
    if (!tenantName.trim() || !tenantGstin.trim()) {
      setError('Enter the tenant name and GSTIN first.');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    setTrustApproved(false);
    try {
      const [kyc, rent] = await Promise.all([
        automationApi.screenCommercialTenantKyc({ tenantName: tenantName.trim(), gstin: tenantGstin.trim() }),
        automationApi.calculateLeaseEscalation({
          currentMonthlyRent: Number(baseRent) || 100000,
          escalationPercentage: Number(escalationPct) || 10,
        }),
      ]);
      setAiFallback(kyc.status !== 'success');
      setKycResult(kyc.data);
      setRentResult(rent.data);
      setTrustDecision(
        automationApi.evaluateTrustCheck({
          actionKey: 'cpos-lease-escalation-and-kyc',
          summary: `Apply lease escalation for ${tenantName}`,
          financialImpactInr: rent.data.netPayableByTenant,
          mutatesLegalOrKyc: true,
        }),
      );
      setNotice(kyc.status === 'success' ? 'Commercial KYC and rent analysis ready.' : 'Rent calculated. KYC screening is unavailable, so the tenant has not been screened.');
    } catch (cause) {
      setError(`Could not run the check. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function addProperty(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await propertiesApi.createUnit({
        projectName: draft.projectName.trim(),
        tower: draft.tower.trim(),
        floorNumber: Number(draft.floorNumber),
        unitNumber: draft.unitNumber.trim(),
        configuration: draft.configuration.trim(),
        carpetAreaSqft: Number(draft.carpetAreaSqft),
        basePriceLakhs: Number(draft.basePriceLakhs),
      });
      setDraft(EMPTY_UNIT);
      setNotice('Unit registered.');
      await load();
    } catch (cause) {
      setError(`Could not register the unit. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="CPOS Properties & Leases"
        description="Unified property inventory, unit occupancy metrics, and tenancy lease agreements."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Units" value={countOf(problems, occupancy?.total ?? '–', 'occupancy')} />
        <StatCard label="Occupied" value={countOf(problems, occupancy?.occupied ?? '–', 'occupancy')} />
        <StatCard label="Vacant" value={countOf(problems, occupancy?.vacant ?? '–', 'occupancy')} />
      </div>

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Register property unit</h2>
        <form className="grid gap-3 sm:grid-cols-4" onSubmit={addProperty}>
          <Input required aria-label="Unit number" placeholder="Unit number (e.g. A-402)" value={draft.unitNumber} onChange={(e) => setDraft({ ...draft, unitNumber: e.target.value })} />
          <Input required aria-label="Tower" placeholder="Tower (e.g. A)" value={draft.tower} onChange={(e) => setDraft({ ...draft, tower: e.target.value })} />
          <Input required aria-label="Floor" type="number" placeholder="Floor" value={draft.floorNumber} onChange={(e) => setDraft({ ...draft, floorNumber: e.target.value })} />
          <Input required aria-label="Project" placeholder="Project or phase" value={draft.projectName} onChange={(e) => setDraft({ ...draft, projectName: e.target.value })} />
          <Input required aria-label="Configuration" placeholder="Configuration (e.g. 3BHK)" value={draft.configuration} onChange={(e) => setDraft({ ...draft, configuration: e.target.value })} />
          <Input required aria-label="Carpet area in square feet" type="number" min="1" placeholder="Carpet area (sq ft)" value={draft.carpetAreaSqft} onChange={(e) => setDraft({ ...draft, carpetAreaSqft: e.target.value })} />
          <Input required aria-label="Price in lakhs" type="number" min="0" step="0.01" placeholder="Price (₹ lakhs)" value={draft.basePriceLakhs} onChange={(e) => setDraft({ ...draft, basePriceLakhs: e.target.value })} />
          <Button type="submit" size="sm" disabled={busy}>Add unit</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading CPOS properties" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Property Inventory{problems.failed.has('units') ? '' : ` (${unitTotal})`}</h2>
            {unitTotal > units.length && units.length ? <p className="text-xs text-slate-500">Showing the first {units.length}.</p> : null}
            <div className="max-h-[32rem] space-y-2 overflow-y-auto">
            {problems.failed.has('units') ? <NotLoaded /> : units.length === 0 ? <EmptyState title="No units" description="Register a unit above." /> : units.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                <span><strong>{p.unitNumber}</strong> · {/^tower/i.test(p.tower) ? p.tower : `Tower ${p.tower}`}</span>
                <Badge>{statusLabel(p.status)}</Badge>
              </div>
            ))}
            </div>
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Active Leases{problems.failed.has('leases') ? '' : ` (${leases.length})`}</h2>
            {problems.failed.has('leases') ? <NotLoaded /> : leases.length === 0 ? <p className="text-sm text-slate-500">No active lease agreements.</p> : leases.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                <span><strong>{l.tenantName}</strong> {l.unitNumber ? `· ${l.unitNumber}` : ''}</span>
                <Badge variant={l.daysToExpiry != null && l.daysToExpiry <= 30 ? 'warning' : 'success'}>{l.endDate ? `Ends ${l.endDate}` : 'Active'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}

      <Card><CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">AI Commercial Copilot (Tenant KYC &amp; Lease Escalation)</h2>
            <p className="text-xs text-slate-500">Runs n8n KYC compliance &amp; GST/TDS escalation workflows with Human-in-the-Loop Trust Check.</p>
          </div>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runCommercialAi()}>Run AI Lease &amp; KYC Check</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Input placeholder="Commercial tenant name" value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
          <Input placeholder="Tenant GSTIN" value={tenantGstin} onChange={(e) => setTenantGstin(e.target.value)} />
          <Input type="number" placeholder="Current rent ₹" value={baseRent} onChange={(e) => setBaseRent(e.target.value)} />
          <Input type="number" placeholder="Escalation %" value={escalationPct} onChange={(e) => setEscalationPct(e.target.value)} />
        </div>
        {kycResult && rentResult ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-3 text-sm space-y-1">
              <div className="flex items-center justify-between font-semibold"><span>KYC Verdict</span><Badge variant={!aiFallback && kycResult.kycVerdict === 'CLEARED' ? 'success' : 'warning'}>{aiFallback ? 'NOT SCREENED' : kycResult.kycVerdict}</Badge></div>
              <p className="text-slate-600">{kycResult.summary}</p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 text-sm space-y-1">
              <div className="flex items-center justify-between font-semibold"><span>Net Payable (incl. GST − TDS)</span><Badge variant="info">₹{rentResult.netPayableByTenant.toLocaleString()}</Badge></div>
              <p className="text-slate-600">Escalated: ₹{rentResult.escalatedMonthlyRent.toLocaleString()} · GST: ₹{rentResult.gstAmount.toLocaleString()} · TDS: ₹{rentResult.tdsDeduction.toLocaleString()}</p>
            </div>
          </div>
        ) : null}
        {trustDecision ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Human-in-the-Loop Trust Check · {trustDecision.riskLevel} RISK</span>
              {trustApproved ? <Badge variant="success">Approved by Admin</Badge> : (
                <Button size="sm" onClick={() => { setTrustApproved(true); setNotice('Commercial AI terms approved via Trust Check.'); }}>Approve AI recommendation</Button>
              )}
            </div>
            <p>{trustDecision.reasons.join(' ')}</p>
          </div>
        ) : null}
      </CardContent></Card>
    </div>
  );
}
