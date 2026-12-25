import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAutomationApi,
  createEcosystemApi,
  type AutomationLeaseEscalationResult,
  type AutomationTenantKycResult,
  type AutomationTrustCheckDecision,
} from '@manacommunityapp/api-sdk';
import type { CposLeaseSummary, CposOccupancySummary, CposPropertySummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);
const automationApi = createAutomationApi();
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Please try again.');

export default function CposPropertiesPage({ communityId = 1 }: { communityId?: number }) {
  const [properties, setProperties] = useState<CposPropertySummary[]>([]);
  const [leases, setLeases] = useState<CposLeaseSummary[]>([]);
  const [occupancy, setOccupancy] = useState<CposOccupancySummary | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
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
      const [propsList, occ, leaseList] = await Promise.all([
        eco.getCposProperties(communityId).catch(() => []),
        eco.getCposOccupancy(communityId).catch(() => null),
        eco.getCposLeases().catch(() => []),
      ]);
      setProperties(Array.isArray(propsList) ? propsList : []);
      setOccupancy(occ);
      setLeases(Array.isArray(leaseList) ? leaseList : []);
    } finally {
      setLoading(false);
    }
  }, [communityId]);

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
    if (!code.trim() || !title.trim()) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await eco.createCposProperty({
        propertyCode: code.trim(),
        title: title.trim(),
        price: price ? Number(price) : undefined,
        communityId,
      });
      setCode('');
      setTitle('');
      setPrice('');
      setNotice('CPOS property unit registered.');
      await load();
    } catch (cause) {
      setError(`Could not register the property. ${errorText(cause)}`);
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

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Units" value={String(occupancy?.totalUnits ?? 'Unavailable')} />
        <StatCard label="Occupied" value={String(occupancy?.occupiedUnits ?? 'Unavailable')} />
        <StatCard label="Vacant" value={String(occupancy?.vacantUnits ?? 'Unavailable')} />
      </div>

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Register property unit</h2>
        <form className="grid gap-3 sm:grid-cols-4" onSubmit={addProperty}>
          <Input required placeholder="Property code (e.g. TW-A-402)" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input required placeholder="Unit title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input type="number" placeholder="Price ₹" value={price} onChange={(e) => setPrice(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy}>Add property</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading CPOS properties" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Property Inventory ({properties.length})</h2>
            {properties.length === 0 ? <EmptyState title="No properties" description="Register a unit above." /> : properties.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{p.propertyCode}</strong> · {p.title}</span>
                <Badge>{p.occupancyStatus || 'AVAILABLE'}</Badge>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Active Leases ({leases.length})</h2>
            {leases.length === 0 ? <p className="text-sm text-slate-500">No active lease agreements.</p> : leases.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{l.tenantName}</strong> {l.unitNumber ? `· ${l.unitNumber}` : ''}</span>
                <Badge variant="success">{l.status || 'ACTIVE'}</Badge>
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
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <div className="flex items-center justify-between font-semibold"><span>KYC Verdict</span><Badge variant={!aiFallback && kycResult.kycVerdict === 'CLEARED' ? 'success' : 'warning'}>{aiFallback ? 'NOT SCREENED' : kycResult.kycVerdict}</Badge></div>
              <p className="text-slate-600">{kycResult.summary}</p>
            </div>
            <div className="rounded-lg border p-3 text-sm space-y-1">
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
