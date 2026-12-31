import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAutomationApi,
  createEcosystemApi,
  createNodApi,
  NOD_PORTAL_PROFILES,
  type AutomationReceiptParseResult,
  type SmartMeterUtility,
  type TaxRuleVersion,
} from '@manacommunityapp/api-sdk';
import type {
  AdTechCampaignSummary,
  AssetAuditDashboard,
  MoveRequestSummary,
  SmartMeterSummary,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NodControlPanel, NotificationBanner, PageHeader, Spinner, StatCard, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { downloadText, financialYear, gstPercent, localIsoDate } from './lib/enterpriseOps';

const eco = createEcosystemApi(api);
const automationApi = createAutomationApi();
const nodApi = createNodApi({ portal: 'community-admin' });
const nodProfile = NOD_PORTAL_PROFILES['community-admin'];
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Please try again.');
const selectClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const SNAG_CATEGORIES = ['PLUMBING', 'ELECTRICAL', 'CIVIL', 'PAINTING', 'CARPENTRY', 'WATERPROOFING', 'FLOORING', 'GLASS_ALUMINUM', 'HVAC', 'FIRE_SAFETY', 'ELEVATOR', 'LANDSCAPING'];
const SNAG_SEVERITIES = ['CRITICAL', 'MAJOR', 'MINOR', 'COSMETIC'];
const SNAG_ROOMS = ['LIVING_ROOM', 'MASTER_BEDROOM', 'BEDROOM_2', 'BEDROOM_3', 'KITCHEN', 'BATHROOM_MASTER', 'BATHROOM_COMMON', 'BALCONY', 'UTILITY', 'ENTRANCE_FOYER', 'CORRIDOR', 'PARKING', 'TERRACE', 'COMMON_AREA', 'STAIRCASE', 'LOBBY'];
const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');

interface SnagDashboard {
  totalSnags?: number;
  openBlockers?: number;
  byStatus?: Record<string, number>;
}

interface ClubhouseOrder {
  id: string | number;
  flatNumber?: string;
  itemName?: string;
  amount?: number;
  status?: string;
}

export default function CommunityEnterpriseOpsPage({ communityId = 1, canPublishTaxRules = false }: { communityId?: number; canPublishTaxRules?: boolean }) {
  const [meters, setMeters] = useState<SmartMeterSummary[]>([]);
  const [campaigns, setCampaigns] = useState<AdTechCampaignSummary[]>([]);
  const [taxRules, setTaxRules] = useState<TaxRuleVersion[]>([]);
  const [moves, setMoves] = useState<MoveRequestSummary[]>([]);
  const [audit, setAudit] = useState<AssetAuditDashboard>({});
  const [snagDash, setSnagDash] = useState<SnagDashboard>({});
  const [clubOrders, setClubOrders] = useState<ClubhouseOrder[]>([]);
  const [meterNo, setMeterNo] = useState('');
  const [meterFlat, setMeterFlat] = useState('');
  const [meterType, setMeterType] = useState<SmartMeterUtility>('ELECTRICITY');
  const [gstRate, setGstRate] = useState('18');
  const [ruleFrom, setRuleFrom] = useState(localIsoDate());
  const [gazetteRef, setGazetteRef] = useState('');
  const [snagFlat, setSnagFlat] = useState('');
  const [snagDesc, setSnagDesc] = useState('');
  const [snagTower, setSnagTower] = useState('');
  const [snagFloor, setSnagFloor] = useState('');
  const [snagCategory, setSnagCategory] = useState('PLUMBING');
  const [snagSeverity, setSnagSeverity] = useState('MAJOR');
  const [snagRoom, setSnagRoom] = useState('LIVING_ROOM');
  const [tallyResult, setTallyResult] = useState('');
  const [receiptText, setReceiptText] = useState('');
  const [parsedReceipt, setParsedReceipt] = useState<AutomationReceiptParseResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const missing: string[] = [];
      const orElse = <T,>(name: string, request: Promise<T>, fallback: T) =>
        request.catch(() => { missing.push(name); return fallback; });
      const [m, c, t, mv, au, sn, co] = await Promise.all([
        orElse('smart meters', eco.getSmartMeters(), []),
        orElse('ad campaigns', eco.getAdCampaigns(), []),
        orElse('tax rules', eco.getStatutoryTaxRules(), []),
        orElse('move requests', eco.getMoveRequests(), []),
        orElse('assets', eco.getAssetAuditDashboard(), {}),
        orElse('snags', api.get<SnagDashboard>('/builder-handover/snags/dashboard'), {}),
        orElse('clubhouse orders', api.get<ClubhouseOrder[]>(`/clubhouse/pos/orders?societyId=${communityId}`), []),
      ]);
      setFailed(missing);
      setMeters(Array.isArray(m) ? m : []);
      setCampaigns(Array.isArray(c) ? c : []);
      setTaxRules(Array.isArray(t) ? t : []);
      setMoves(Array.isArray(mv) ? mv : []);
      setAudit(au || {});
      setSnagDash(sn || {});
      setClubOrders(Array.isArray(co) ? co : []);
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  async function addMeter(event: FormEvent) {
    event.preventDefault();
    if (!meterNo.trim() || !meterFlat.trim()) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await eco.createSmartMeter({ meterNumber: meterNo.trim(), utilityType: meterType, flatNumber: meterFlat.trim() });
      setMeterNo('');
      setMeterFlat('');
      setNotice('Smart meter registered.');
      await load();
    } catch (cause) {
      setError(`Could not register the meter. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function addRule(event: FormEvent) {
    event.preventDefault();
    const rate = Number(gstRate);
    if (!gazetteRef.trim() || !ruleFrom || !Number.isFinite(rate) || rate < 0 || rate > 100) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await eco.createStatutoryTaxRule({
        ruleFamily: 'GST_MAINTENANCE',
        fyCode: financialYear(ruleFrom),
        effectiveFrom: ruleFrom,
        gazetteRef: gazetteRef.trim(),
        ruleSpec: { gstRateBps: Math.round(rate * 100) },
      });
      setGazetteRef('');
      setNotice(`Maintenance GST of ${rate}% published from ${ruleFrom}.`);
      await load();
    } catch (cause) {
      setError(`Could not publish the tax rule. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function logSnag(event: FormEvent) {
    event.preventDefault();
    if (!snagFlat.trim() || !snagTower.trim() || !snagDesc.trim()) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.post('/builder-handover/snags/log', {
        flatNumber: snagFlat.trim(),
        towerName: snagTower.trim(),
        floor: Number(snagFloor),
        category: snagCategory,
        severity: snagSeverity,
        roomLocation: snagRoom,
        description: snagDesc.trim(),
      });
      setSnagFlat('');
      setSnagDesc('');
      setNotice('Builder handover snag logged.');
      await load();
    } catch (cause) {
      setError(`Could not log the snag. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runTallyExport(kind: 'sales-vouchers' | 'receipt-vouchers') {
    setBusy(true);
    setTallyResult('');
    setError('');
    try {
      const to = localIsoDate();
      const from = `${to.slice(0, 8)}01`;
      const xml = await api.post<string>(`/finance/tally-export/${kind}`, {}, { params: { fromDate: from, toDate: to } });
      if (typeof xml !== 'string' || !xml.trim()) throw new Error('The server returned an empty file.');
      const fileName = `tally-${kind}-${from}-to-${to}.xml`;
      downloadText(fileName, xml, 'application/xml');
      setTallyResult(`Downloaded ${fileName}.`);
    } catch (cause) {
      setError(`Could not export Tally ${kind.replace('-', ' ')}. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="IoT, AdTech & Statutory Compliance"
        description="Monitor smart utility meters, community ad campaigns, GST/TDS tax rules, builder handover snags, clubhouse POS, and Tally exports."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {failed.length > 0 ? <NotificationBanner variant="warning">Could not load: {failed.join(', ')}. Figures shown for these are not real.</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Smart Meters" value={String(meters.length)} />
        <StatCard label="AdTech Campaigns" value={String(campaigns.length)} />
        <StatCard label="Tax Rules" value={String(taxRules.length)} />
        <StatCard label="Tracked Assets" value={String(audit.totalAssets ?? 0)} />
      </div>

      {loading ? <Spinner label="Loading enterprise ops" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">IoT Smart Meters</h2>
            <form className="grid gap-2 sm:grid-cols-2" onSubmit={addMeter}>
              <Input required placeholder="Meter ID (e.g. MTR-B2-104)" value={meterNo} onChange={(e) => setMeterNo(e.target.value)} />
              <Input required placeholder="Flat (e.g. B2-104)" value={meterFlat} onChange={(e) => setMeterFlat(e.target.value)} />
              <select aria-label="Meter type" className={selectClass} value={meterType} onChange={(e) => setMeterType(e.target.value as SmartMeterUtility)}>
                <option value="ELECTRICITY">Electricity</option>
                <option value="WATER">Water</option>
                <option value="GAS">Gas</option>
              </select>
              <Button size="sm" type="submit" disabled={busy}>Register meter</Button>
            </form>
            {meters.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{m.meterNumber}</strong> · {m.utilityType}</span>
                <Badge>{m.lastReading ?? 0} {m.unit || ''}</Badge>
              </div>
            ))}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Statutory Accounting & Tax Rules</h2>
            {canPublishTaxRules ? (<>
            <form className="grid gap-2 sm:grid-cols-2" onSubmit={addRule}>
              <Input required type="number" min="0" max="100" step="0.01" aria-label="Maintenance GST rate %" placeholder="Maintenance GST %" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
              <Input required type="date" aria-label="Effective from" value={ruleFrom} onChange={(e) => setRuleFrom(e.target.value)} />
              <Input required placeholder="Gazette / circular reference" value={gazetteRef} onChange={(e) => setGazetteRef(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Publish GST rule</Button>
            </form>
            <p className="text-xs text-slate-500">Publishing replaces the current maintenance GST rule from that date, for every community on the platform.</p>
            </>) : <p className="text-xs text-slate-500">GST rules apply to every community and are published by the platform team.</p>}
            {taxRules.map((r) => (
              <div key={r.ruleVersionId} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{r.ruleFamily.replaceAll('_', ' ')}</strong> · {r.fyCode} v{r.versionNo} · from {r.effectiveFrom}{r.effectiveTo ? ` to ${r.effectiveTo}` : ''}</span>
                {gstPercent(r) ? <Badge variant="success">{gstPercent(r)}</Badge> : null}
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void runTallyExport('sales-vouchers')}>Export Tally Sales XML</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void runTallyExport('receipt-vouchers')}>Export Tally Receipts XML</Button>
            </div>
            {tallyResult ? <p className="text-xs text-emerald-700">{tallyResult}</p> : null}
            <div className="space-y-2 border-t pt-3">
              <div className="text-xs font-semibold text-slate-700">AI Receipt OCR Parser</div>
              <Textarea rows={2} placeholder="Paste receipt text or vendor bill summary..." value={receiptText} onChange={(e) => setReceiptText(e.target.value)} />
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !receiptText.trim()}
                onClick={() =>
                  void (async () => {
                    setBusy(true);
                    try {
                      const res = await automationApi.parseReceipt({ rawText: receiptText.trim() });
                      setParsedReceipt(res.data);
                      setNotice(res.status === 'success' ? 'Receipt read by AI. Check the figures before using them.' : 'AI is unavailable, so this is a rough guess: GST is assumed to be 18%. Check every figure.');
                    } finally {
                      setBusy(false);
                    }
                  })()
                }
              >
                AI Parse Receipt
              </Button>
              {parsedReceipt ? (
                <p className="text-xs text-indigo-800">
                  Parsed: <strong>{parsedReceipt.merchantName}</strong> · ₹{parsedReceipt.totalAmount.toLocaleString()} (GST ₹{parsedReceipt.taxAmount.toLocaleString()}) · {parsedReceipt.category}
                </p>
              ) : null}
            </div>
            {moves.length > 0 ? <p className="text-xs text-slate-500">Pending Move Requests: {moves.length}</p> : null}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Builder Handover &amp; Snag Tracking</h2>
            <p className="text-xs text-slate-500">
              Total Snags: {snagDash.totalSnags ?? 0} · Possession blockers: {snagDash.openBlockers ?? 0} · Closed: {snagDash.byStatus?.CLOSED ?? 0}
            </p>
            <form className="grid gap-2 sm:grid-cols-3" onSubmit={logSnag}>
              <Input required placeholder="Flat (e.g. A-502)" value={snagFlat} onChange={(e) => setSnagFlat(e.target.value)} />
              <Input required placeholder="Tower" value={snagTower} onChange={(e) => setSnagTower(e.target.value)} />
              <Input required type="number" min="0" placeholder="Floor" value={snagFloor} onChange={(e) => setSnagFloor(e.target.value)} />
              <select aria-label="Snag category" className={selectClass} value={snagCategory} onChange={(e) => setSnagCategory(e.target.value)}>
                {SNAG_CATEGORIES.map((v) => <option key={v} value={v}>{label(v)}</option>)}
              </select>
              <select aria-label="Snag severity" className={selectClass} value={snagSeverity} onChange={(e) => setSnagSeverity(e.target.value)}>
                {SNAG_SEVERITIES.map((v) => <option key={v} value={v}>{label(v)}</option>)}
              </select>
              <select aria-label="Room" className={selectClass} value={snagRoom} onChange={(e) => setSnagRoom(e.target.value)}>
                {SNAG_ROOMS.map((v) => <option key={v} value={v}>{label(v)}</option>)}
              </select>
              <Input required placeholder="Snag issue summary" value={snagDesc} onChange={(e) => setSnagDesc(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Log snag</Button>
            </form>
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Clubhouse POS Orders ({clubOrders.length})</h2>
            {clubOrders.length === 0 ? (
              <p className="text-sm text-slate-600">No recent clubhouse tab orders.</p>
            ) : (
              clubOrders.slice(0, 5).map((ord) => (
                <div key={ord.id} className="flex items-center justify-between rounded border p-2.5 text-sm">
                  <span>{ord.flatNumber || 'Flat'} · {ord.itemName || `Order #${ord.id}`}</span>
                  <Badge>{ord.status || 'RECORDED'}</Badge>
                </div>
              ))
            )}
          </CardContent></Card>

          <NodControlPanel
            client={nodApi}
            appId={nodProfile.id}
            portalName={nodProfile.name}
            skillName={nodProfile.skill}
            defaultWorkflow={nodProfile.defaultWorkflows[0]}
            guardrails={nodProfile.guardrails}
          />
        </div>
      )}
    </div>
  );
}
