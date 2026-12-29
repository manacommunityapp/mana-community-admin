import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CrmBroker, CrmBrokerCommission, CrmBrokerPortalSummary, CrmLead } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  FormField,
  Input,
  Modal,
  NotificationBanner,
  PageHeader,
  Select,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { crmApi, formatLakhs } from './crmApi';
import { CrmNav } from './CrmNav';
import { LoadProblemsBanner } from '../lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from '../lib/loadProblems';

export default function CrmBrokersPage() {
  const [brokers, setBrokers] = useState<CrmBroker[]>([]);
  const [commissions, setCommissions] = useState<CrmBrokerCommission[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create broker
  const [brokerName, setBrokerName] = useState('');
  const [firmName, setFirmName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [commissionRate, setCommissionRate] = useState('2.0');

  // Link broker to lead
  const [linkBrokerId, setLinkBrokerId] = useState('');
  const [linkLeadId, setLinkLeadId] = useState('');

  // Reject commission modal
  const [rejectItem, setRejectItem] = useState<CrmBrokerCommission | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Payout modal
  const [payoutItem, setPayoutItem] = useState<CrmBrokerCommission | null>(null);
  const [payoutRef, setPayoutRef] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('NEFT');

  // Broker Self-Service Portal preview
  const [portalSummary, setPortalSummary] = useState<CrmBrokerPortalSummary | null>(null);
  const [portalLeadName, setPortalLeadName] = useState('');
  const [portalLeadPhone, setPortalLeadPhone] = useState('');
  const [portalLeadBudget, setPortalLeadBudget] = useState('150');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [bList, cList, lPage] = await Promise.all([
        crmApi.getBrokers(),
        loads.load('commissions', crmApi.getCommissions(), []),
        loads.load('leads', crmApi.getLeads({ size: 100 }), ({ content: [] } as { content: CrmLead[] })),
      ]);
      setBrokers(bList);
      setCommissions(cList);
      setLeads(lPage.content ?? []);
      if (!linkBrokerId && bList[0]?.id) setLinkBrokerId(String(bList[0].id));
      if (!linkLeadId && lPage.content?.[0]?.id) setLinkLeadId(String(lPage.content[0].id));
      if (bList[0]?.id) {
        crmApi.getBrokerPortalSummary(bList[0].id).then(setPortalSummary).catch(() => setPortalSummary(null));
      }
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load brokers.');
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateBroker(e: FormEvent) {
    e.preventDefault();
    if (!brokerName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.createBroker({
        brokerName: brokerName.trim(),
        firmName: firmName.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        commissionRate: Number(commissionRate) || 2,
      });
      setBrokerName('');
      setFirmName('');
      setPhone('');
      setEmail('');
      setNotice('Broker registered.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create broker.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkBroker(e: FormEvent) {
    e.preventDefault();
    if (!linkBrokerId || !linkLeadId) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.linkBrokerToLead(Number(linkBrokerId), Number(linkLeadId));
      setNotice('Broker linked to lead and commission entry generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link broker to lead.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveCommission(id: number) {
    setBusy(true);
    setError('');
    try {
      await crmApi.approveCommission(id);
      setNotice('Commission approved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve commission.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectCommission(e: FormEvent) {
    e.preventDefault();
    if (!rejectItem || !rejectReason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.rejectCommission(rejectItem.id, rejectReason.trim());
      setRejectItem(null);
      setRejectReason('');
      setNotice('Commission rejected.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject commission.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayoutCommission(e: FormEvent) {
    e.preventDefault();
    if (!payoutItem) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.payoutCommission(payoutItem.id, {
        paymentReference: payoutRef.trim() || undefined,
        paymentMethod: payoutMethod,
      });
      setPayoutItem(null);
      setPayoutRef('');
      setNotice('Commission payout settled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payout.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBrokerPortalSubmit(e: FormEvent) {
    e.preventDefault();
    const targetBrokerId = portalSummary?.broker?.id ?? (linkBrokerId ? Number(linkBrokerId) : undefined);
    if (!targetBrokerId || !portalLeadName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.submitBrokerPortalLead(targetBrokerId, {
        leadName: portalLeadName.trim(),
        phone: portalLeadPhone.trim() || undefined,
        budgetLakhs: Number(portalLeadBudget) || 0,
      });
      setPortalLeadName('');
      setPortalLeadPhone('');
      setNotice('Broker referral submitted via self-service portal.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit referral.');
    } finally {
      setBusy(false);
    }
  }

  const brokerCols: DataTableColumn<CrmBroker>[] = [
    { key: 'brokerName', header: 'Broker', cell: (r) => <span className="font-semibold">{r.brokerName}</span> },
    { key: 'firmName', header: 'Firm', cell: (r) => r.firmName || '—' },
    { key: 'phone', header: 'Phone', cell: (r) => r.phone || '—' },
    { key: 'commissionRate', header: 'Rate', cell: (r) => `${r.commissionRate}%` },
    { key: 'closedLeads', header: 'Closed Deals', cell: (r) => r.closedLeads ?? 0 },
    { key: 'totalCommissionLakhs', header: 'Total Earned', cell: (r) => formatLakhs(r.totalCommissionLakhs) },
  ];

  const commCols: DataTableColumn<CrmBrokerCommission>[] = [
    { key: 'brokerName', header: 'Broker', cell: (r) => <span className="font-semibold">{r.brokerName}</span> },
    { key: 'leadName', header: 'Lead' },
    { key: 'budgetLakhs', header: 'Deal Value', cell: (r) => formatLakhs(r.budgetLakhs) },
    { key: 'commissionLakhs', header: 'Commission', cell: (r) => formatLakhs(r.commissionLakhs) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (r) =>
        r.status === 'PENDING' ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleApproveCommission(r.id)}>
              Approve
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setRejectItem(r);
                setRejectReason('');
              }}
            >
              Reject
            </Button>
          </div>
        ) : r.status === 'APPROVED' ? (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              setPayoutItem(r);
              setPayoutRef('');
            }}
          >
            Record Payout
          </Button>
        ) : (
          <span className="text-xs text-slate-500">{r.glVoucherNumber || r.status}</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Brokers & Commissions"
        description="Manage channel partners, link deals to brokers, and approve commission claims."
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="font-semibold text-slate-900">Register Channel Partner</h2>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleCreateBroker}>
              <FormField label="Broker Name" required>
                <Input value={brokerName} onChange={(e) => setBrokerName(e.target.value)} placeholder="e.g. Suresh Gupta" required />
              </FormField>
              <FormField label="Firm Name">
                <Input value={firmName} onChange={(e) => setFirmName(e.target.value)} placeholder="e.g. Apex Realty" />
              </FormField>
              <FormField label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 9811122233" />
              </FormField>
              <FormField label="Commission Rate (%)">
                <Input type="number" step="0.1" value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} />
              </FormField>
              <FormField label="Email" className="sm:col-span-2">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="broker@firm.example" />
              </FormField>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" disabled={busy}>
                  Add Broker
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="font-semibold text-slate-900">Link Broker to Lead</h2>
            <form className="space-y-3" onSubmit={handleLinkBroker}>
              <FormField label="Broker">
                <Select aria-label="Select broker" value={linkBrokerId} onChange={(e) => setLinkBrokerId(e.target.value)}>
                  {brokers.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.brokerName} ({b.commissionRate}%)
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="CRM Lead">
                <Select aria-label="Select lead" value={linkLeadId} onChange={(e) => setLinkLeadId(e.target.value)}>
                  {leads.map((l) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.leadName} ({formatLakhs(l.budgetLakhs)})
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" disabled={busy || !linkBrokerId || !linkLeadId}>
                  Link Broker & Compute Commission
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-semibold text-slate-900">Registered Brokers</h2>
          <DataTable columns={brokerCols} rows={brokers} loading={loading} getRowId={(r) => r.id ?? r.brokerName} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-semibold text-slate-900">Commission Ledger</h2>
          <DataTable columns={commCols} rows={commissions} loading={loading} getRowId={(r) => r.id} />
        </CardContent>
      </Card>

      {portalSummary ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-slate-900">
                  Broker Self-Service Portal — {portalSummary.broker.brokerName}
                </h2>
                <p className="text-xs text-slate-500">
                  Active Referrals: {portalSummary.activeReferrals} · Pending: {formatLakhs(portalSummary.pendingCommissionLakhs)} · Approved: {formatLakhs(portalSummary.approvedCommissionLakhs)} · Paid: {formatLakhs(portalSummary.paidCommissionLakhs)}
                </p>
              </div>
            </div>
            <form className="grid gap-2 sm:grid-cols-4" onSubmit={handleBrokerPortalSubmit}>
              <Input placeholder="Referral Name *" value={portalLeadName} onChange={(e) => setPortalLeadName(e.target.value)} required />
              <Input placeholder="Phone" value={portalLeadPhone} onChange={(e) => setPortalLeadPhone(e.target.value)} />
              <Input type="number" placeholder="Budget (₹ L)" value={portalLeadBudget} onChange={(e) => setPortalLeadBudget(e.target.value)} />
              <Button type="submit" variant="outline" disabled={busy}>Submit Referral Lead</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Modal open={Boolean(payoutItem)} onClose={() => setPayoutItem(null)} title="Record Commission Payout">
        <form className="space-y-3" onSubmit={handlePayoutCommission}>
          <FormField label="Payment Method">
            <Select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)}>
              <option value="NEFT">NEFT</option>
              <option value="RTGS">RTGS</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">CHEQUE</option>
            </Select>
          </FormField>
          <FormField label="UTR / Payment Reference" required>
            <Input value={payoutRef} onChange={(e) => setPayoutRef(e.target.value)} placeholder="e.g. UTR99887766" required />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPayoutItem(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>Settle Payout</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(rejectItem)} onClose={() => setRejectItem(null)} title="Reject Commission Claim">
        <form className="space-y-3" onSubmit={handleRejectCommission}>
          <FormField label="Reason" required>
            <Input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Direct walk-in lead before broker intro"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectItem(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              Reject Commission
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
