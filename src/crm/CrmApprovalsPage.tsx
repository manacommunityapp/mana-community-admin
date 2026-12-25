import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { CrmLead } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  DataTable,
  FormField,
  Input,
  Modal,
  NotificationBanner,
  PageHeader,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { CRM_STAGE_META, crmApi, formatLakhs } from './crmApi';
import { CrmNav } from './CrmNav';

export default function CrmApprovalsPage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [rejectLead, setRejectLead] = useState<CrmLead | null>(null);
  const [comment, setComment] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setLeads(await crmApi.getLeadsAwaitingApproval());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load approval queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleApprove(lead: CrmLead) {
    setBusy(true);
    setError('');
    try {
      await crmApi.approveOrRejectLead(lead.id, true, 'Approved by manager');
      setNotice(`${lead.leadName} approved and moved to Negotiation.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectLead) return;
    setBusy(true);
    setError('');
    try {
      await crmApi.approveOrRejectLead(rejectLead.id, false, comment.trim() || 'Rejected');
      setNotice(`${rejectLead.leadName} rejected.`);
      setRejectLead(null);
      setComment('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<CrmLead>[] = [
    {
      key: 'leadName',
      header: 'Lead',
      cell: (r) => (
        <Link to={`/cpos/crm/leads/${r.id}`} className="font-semibold text-emerald-800 hover:underline">
          {r.leadName}
        </Link>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      cell: (r) => <Badge variant={CRM_STAGE_META[r.stage].badge}>{CRM_STAGE_META[r.stage].label}</Badge>,
    },
    { key: 'budgetLakhs', header: 'Deal Value', cell: (r) => formatLakhs(r.budgetLakhs) },
    { key: 'assignedTo', header: 'Agent', cell: (r) => r.assignedTo || 'Unassigned' },
    { key: 'approvalReason', header: 'Reason', cell: (r) => r.approvalReason || '—' },
    {
      key: 'actions',
      header: 'Decision',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" disabled={busy} onClick={() => void handleApprove(r)}>
            Approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={busy}
            onClick={() => {
              setRejectLead(r);
              setComment('');
            }}
          >
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Deal Approval Queue"
        description="Review deals requesting manager sign-off before advancing beyond Qualified."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <DataTable
        columns={columns}
        rows={leads}
        loading={loading}
        getRowId={(r) => r.id}
        emptyState="No leads currently awaiting approval."
      />

      <Modal open={Boolean(rejectLead)} onClose={() => setRejectLead(null)} title={`Reject ${rejectLead?.leadName ?? ''}`}>
        <form className="space-y-3" onSubmit={handleReject}>
          <FormField label="Rejection Comment">
            <Input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="e.g. Discount exceeds approved slab"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectLead(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              Confirm Reject
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
