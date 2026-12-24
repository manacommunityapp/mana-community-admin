import { useCallback, useEffect, useState } from 'react';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { KycStatusRecord } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);

export default function KycReviewPage() {
  const [items, setItems] = useState<KycStatusRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await hubApi.getPendingKycReviews());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load pending KYC reviews.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(id: number, decision: 'VERIFIED' | 'REJECTED') {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await hubApi.reviewKycRequest(id, decision, decision === 'REJECTED' ? 'Rejected by community admin' : undefined);
      setNotice(`KYC request #${id} marked ${decision}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit KYC review.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="KYC Verification Queue"
        description="Review member identity and residency document submissions."
        actions={<Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading pending KYC reviews" /></div> : items.length === 0 ? (
        <EmptyState title="Queue is clear" description="No pending KYC verifications require review." />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id ?? item.userId}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">User #{item.userId}</span>
                    <Badge>{item.idType || item.verificationType || 'DOCUMENT'}</Badge>
                    <Badge variant="warning">{item.status || 'PENDING'}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">ID ending: {item.idNumberLast4 || '****'}</p>
                </div>
                {item.id ? (
                  <div className="flex gap-2">
                    <Button size="sm" disabled={busyId === item.id} onClick={() => void decide(item.id!, 'VERIFIED')}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={busyId === item.id} onClick={() => void decide(item.id!, 'REJECTED')}>Reject</Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
