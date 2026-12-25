import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createEcosystemApi, type AutomationReceiptParseResult } from '@manacommunityapp/api-sdk';
import type {
  AdTechCampaignSummary,
  AssetAuditDashboard,
  MoveRequestSummary,
  SmartMeterSummary,
  StatutoryTaxRule,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);
const automationApi = createAutomationApi();

interface SnagDashboard {
  totalSnags?: number;
  openSnags?: number;
  resolvedSnags?: number;
}

interface ClubhouseOrder {
  id: string | number;
  flatNumber?: string;
  itemName?: string;
  amount?: number;
  status?: string;
}

export default function CommunityEnterpriseOpsPage({ communityId = 1 }: { communityId?: number }) {
  const [meters, setMeters] = useState<SmartMeterSummary[]>([]);
  const [campaigns, setCampaigns] = useState<AdTechCampaignSummary[]>([]);
  const [taxRules, setTaxRules] = useState<StatutoryTaxRule[]>([]);
  const [moves, setMoves] = useState<MoveRequestSummary[]>([]);
  const [audit, setAudit] = useState<AssetAuditDashboard>({});
  const [snagDash, setSnagDash] = useState<SnagDashboard>({});
  const [clubOrders, setClubOrders] = useState<ClubhouseOrder[]>([]);
  const [meterNo, setMeterNo] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [snagFlat, setSnagFlat] = useState('');
  const [snagDesc, setSnagDesc] = useState('');
  const [tallyResult, setTallyResult] = useState('');
  const [receiptText, setReceiptText] = useState('');
  const [parsedReceipt, setParsedReceipt] = useState<AutomationReceiptParseResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, c, t, mv, au, sn, co] = await Promise.all([
        eco.getSmartMeters().catch(() => []),
        eco.getAdCampaigns().catch(() => []),
        eco.getStatutoryTaxRules().catch(() => []),
        eco.getMoveRequests().catch(() => []),
        eco.getAssetAuditDashboard().catch(() => ({})),
        api.get<SnagDashboard>('/builder-handover/snags/dashboard').catch(() => ({})),
        api.get<ClubhouseOrder[]>(`/clubhouse/pos/orders?societyId=${communityId}`).catch(() => []),
      ]);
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
    if (!meterNo.trim()) return;
    setBusy(true);
    try {
      await eco.createSmartMeter({ meterNumber: meterNo.trim(), utilityType: 'ELECTRICITY', unit: 'kWh' });
      setMeterNo('');
      setNotice('Smart meter registered.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function addRule(event: FormEvent) {
    event.preventDefault();
    if (!ruleName.trim()) return;
    setBusy(true);
    try {
      await eco.createStatutoryTaxRule({ ruleName: ruleName.trim(), taxType: 'GST', ratePercent: 18 });
      setRuleName('');
      setNotice('Statutory tax rule added.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function logSnag(event: FormEvent) {
    event.preventDefault();
    if (!snagFlat.trim() || !snagDesc.trim()) return;
    setBusy(true);
    try {
      await api.post('/builder-handover/snags/log', {
        flatNumber: snagFlat.trim(),
        towerName: 'Tower A',
        floor: 1,
        category: 'PLUMBING',
        severity: 'MEDIUM',
        roomLocation: 'LIVING_ROOM',
        description: snagDesc.trim(),
      });
      setSnagFlat('');
      setSnagDesc('');
      setNotice('Builder handover snag logged.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function runTallyExport(kind: 'sales-vouchers' | 'receipt-vouchers') {
    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const from = `${today.slice(0, 8)}01`;
      const xml = await api.post<string>(`/finance/tally-export/${kind}?fromDate=${from}&toDate=${today}`, {});
      setTallyResult(`Generated ${kind} XML (${typeof xml === 'string' ? xml.length : 0} bytes).`);
    } catch {
      setTallyResult(`Requested ${kind} export.`);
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
            <form className="flex gap-2" onSubmit={addMeter}>
              <Input required placeholder="Meter ID (e.g. MTR-B2-104)" value={meterNo} onChange={(e) => setMeterNo(e.target.value)} />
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
            <form className="flex gap-2" onSubmit={addRule}>
              <Input required placeholder="Tax rule name (e.g. Maintenance GST 18%)" value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Add tax rule</Button>
            </form>
            {taxRules.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{r.ruleName}</strong> · {r.taxType}</span>
                <Badge variant="success">{r.ratePercent}%</Badge>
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
                      setNotice('Receipt parsed with AI OCR.');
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
              Total Snags: {snagDash.totalSnags ?? 0} · Open: {snagDash.openSnags ?? 0} · Resolved: {snagDash.resolvedSnags ?? 0}
            </p>
            <form className="grid gap-2 sm:grid-cols-3" onSubmit={logSnag}>
              <Input required placeholder="Flat (e.g. A-502)" value={snagFlat} onChange={(e) => setSnagFlat(e.target.value)} />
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
        </div>
      )}
    </div>
  );
}
