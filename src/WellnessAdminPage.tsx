import { useCallback, useEffect, useState } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { WellnessClusterSummary, WellnessSwapSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function WellnessAdminPage({ canTriggerOrders = false, canReviewSwaps = false, canManageClusters = false }: {
  canTriggerOrders?: boolean;
  canReviewSwaps?: boolean;
  canManageClusters?: boolean;
}) {
  const [swaps, setSwaps] = useState<WellnessSwapSummary[]>([]);
  const [clusters, setClusters] = useState<WellnessClusterSummary[]>([]);
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [triggering, setTriggering] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pending, cls] = await Promise.all([
        canReviewSwaps ? eco.getPendingWellnessSwaps() : Promise.resolve([]),
        eco.getWellnessClusters(),
      ]);
      setSwaps(Array.isArray(pending) ? pending : []);
      setClusters(Array.isArray(cls) ? cls : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load wellness basket review queue.');
    } finally {
      setLoading(false);
    }
  }, [canReviewSwaps]);

  useEffect(() => { void load(); }, [load]);

  async function approveSwap(id: number) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await eco.approveWellnessSwap(id);
      setSwaps((cur) => cur.filter((s) => s.id !== id));
      setNotice(`Approved menu swap #${id}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not approve menu swap.');
    } finally {
      setBusyId(null);
    }
  }

  async function rejectSwap(id: number) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await eco.rejectWellnessSwap(id, reasons[id]?.trim() || 'Rejected by dietitian review');
      setSwaps((cur) => cur.filter((s) => s.id !== id));
      setNotice(`Rejected menu swap #${id}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reject menu swap.');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleCluster(cluster: WellnessClusterSummary) {
    const nextStatus = cluster.status === 'ACTIVE' ? 'PENDING' : 'ACTIVE';
    setBusyId(cluster.id);
    setError('');
    setNotice('');
    try {
      const updated = await eco.updateWellnessClusterStatus(cluster.id, nextStatus);
      setClusters((cur) => cur.map((c) => (c.id === cluster.id ? updated : c)));
      setNotice(`Cluster "${cluster.societyName}" set to ${updated.status}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update cluster status.');
    } finally {
      setBusyId(null);
    }
  }

  async function triggerDailyOrders() {
    setTriggering(true);
    setError('');
    setNotice('');
    try {
      const res = await eco.triggerWellnessDailyOrders();
      setNotice(`Generated ${res.ordersGenerated} wellness basket delivery orders for ${res.targetDate}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not trigger daily wellness orders.');
    } finally {
      setTriggering(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wellness Basket & Dietitian Review"
        description="Review pending weekly menu swap requests and society delivery cluster activation for your community."
        actions={
          <div className="flex flex-wrap gap-2">
            {canTriggerOrders ? (
              <Button size="sm" disabled={triggering} onClick={() => void triggerDailyOrders()}>
                {triggering ? 'Generating orders…' : 'Trigger daily orders'}
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
          </div>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading ? <Spinner label="Loading wellness basket administration" /> : (
        <>
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Society Delivery Clusters ({clusters.length})</h2>
            {clusters.length === 0 ? (
              <EmptyState title="No clusters found" description="A cluster is created automatically when the first resident in this society subscribes." />
            ) : (
              <div className="space-y-2">
                {clusters.map((cluster) => (
                  <div key={cluster.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                    <div>
                      <p className="font-medium">{cluster.societyName} ({cluster.city})</p>
                      <p className="text-xs text-slate-600">
                        {cluster.currentSubscriberCount} / {cluster.activationThreshold} subscribers · Window {cluster.deliveryStartTime}–{cluster.deliveryEndTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={cluster.status === 'ACTIVE' ? 'success' : 'warning'}>{cluster.status}</Badge>
                      {canManageClusters ? (
                        <Button size="sm" variant="outline" disabled={busyId === cluster.id} onClick={() => void toggleCluster(cluster)}>
                          {cluster.status === 'ACTIVE' ? 'Set Pending' : 'Activate'}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Pending Menu Swap Requests{canReviewSwaps ? ` (${swaps.length})` : ''}</h2>
            {!canReviewSwaps ? (
              <p className="text-sm text-slate-600">Menu swaps are reviewed by the Mana Fresh dietitian, not by the society office.</p>
            ) : swaps.length === 0 ? (
              <EmptyState title="No pending swaps" description="All requested menu swaps in your society have been reviewed." />
            ) : (
              <div className="space-y-3">
                {swaps.map((swap) => (
                  <div key={swap.id} className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{swap.deliveryDate} · User #{swap.userId}</p>
                        <p className="text-xs text-slate-600">{swap.originalProductName} → {swap.requestedProductName}</p>
                      </div>
                      <Badge variant="warning">{swap.status}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        placeholder="Rejection reason (optional)"
                        value={reasons[swap.id] ?? ''}
                        onChange={(e) => setReasons((cur) => ({ ...cur, [swap.id]: e.target.value }))}
                      />
                      <Button size="sm" disabled={busyId === swap.id} onClick={() => void approveSwap(swap.id)}>Approve</Button>
                      <Button size="sm" variant="outline" disabled={busyId === swap.id} onClick={() => void rejectSwap(swap.id)}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent></Card>
        </>
      )}
    </div>
  );
}
