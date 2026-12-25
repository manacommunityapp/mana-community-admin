import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type {
  AdTechCampaignSummary,
  AssetAuditDashboard,
  MoveRequestSummary,
  SmartMeterSummary,
  StatutoryTaxRule,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function CommunityEnterpriseOpsPage() {
  const [meters, setMeters] = useState<SmartMeterSummary[]>([]);
  const [campaigns, setCampaigns] = useState<AdTechCampaignSummary[]>([]);
  const [taxRules, setTaxRules] = useState<StatutoryTaxRule[]>([]);
  const [moves, setMoves] = useState<MoveRequestSummary[]>([]);
  const [audit, setAudit] = useState<AssetAuditDashboard>({});
  const [meterNo, setMeterNo] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, c, t, mv, au] = await Promise.all([
        eco.getSmartMeters().catch(() => []),
        eco.getAdCampaigns().catch(() => []),
        eco.getStatutoryTaxRules().catch(() => []),
        eco.getMoveRequests().catch(() => []),
        eco.getAssetAuditDashboard().catch(() => ({})),
      ]);
      setMeters(Array.isArray(m) ? m : []);
      setCampaigns(Array.isArray(c) ? c : []);
      setTaxRules(Array.isArray(t) ? t : []);
      setMoves(Array.isArray(mv) ? mv : []);
      setAudit(au || {});
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <div className="space-y-5">
      <PageHeader
        title="IoT, AdTech & Statutory Compliance"
        description="Monitor smart utility meters, community ad campaigns, GST/TDS tax rules, move-ins, and asset audits."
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
            {moves.length > 0 ? <p className="text-xs text-slate-500">Pending Move Requests: {moves.length}</p> : null}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
