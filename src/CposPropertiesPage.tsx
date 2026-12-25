import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { CposLeaseSummary, CposOccupancySummary, CposPropertySummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function CposPropertiesPage({ communityId = 1 }: { communityId?: number }) {
  const [properties, setProperties] = useState<CposPropertySummary[]>([]);
  const [leases, setLeases] = useState<CposLeaseSummary[]>([]);
  const [occupancy, setOccupancy] = useState<CposOccupancySummary>({ totalUnits: 0, occupiedUnits: 0, vacantUnits: 0 });
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [propsList, occ, leaseList] = await Promise.all([
        eco.getCposProperties(communityId).catch(() => []),
        eco.getCposOccupancy(communityId).catch(() => ({ totalUnits: 0, occupiedUnits: 0, vacantUnits: 0 })),
        eco.getCposLeases().catch(() => []),
      ]);
      setProperties(Array.isArray(propsList) ? propsList : []);
      setOccupancy(occ || { totalUnits: 0, occupiedUnits: 0, vacantUnits: 0 });
      setLeases(Array.isArray(leaseList) ? leaseList : []);
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  async function addProperty(event: FormEvent) {
    event.preventDefault();
    if (!code.trim() || !title.trim()) return;
    setBusy(true);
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
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Units" value={String(occupancy.totalUnits ?? properties.length)} />
        <StatCard label="Occupied" value={String(occupancy.occupiedUnits ?? 0)} />
        <StatCard label="Vacant" value={String(occupancy.vacantUnits ?? 0)} />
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
    </div>
  );
}
