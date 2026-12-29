import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CrmWorkflowRule } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  FormField,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { CRM_ACTIVE_STAGES, crmApi } from './crmApi';
import { CrmNav } from './CrmNav';

export default function CrmWorkflowsPage() {
  const [rules, setRules] = useState<CrmWorkflowRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState<CrmWorkflowRule['triggerEvent']>('LEAD_CREATED');
  const [conditionStage, setConditionStage] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [actionType, setActionType] = useState<CrmWorkflowRule['actionType']>('SEND_WHATSAPP');
  const [actionParam, setActionParam] = useState('crm_lead_welcome');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRules(await crmApi.getWorkflowRules());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workflow rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateRule(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError('');
    try {
      const actionConfig: Record<string, unknown> =
        actionType === 'SEND_WHATSAPP'
          ? { template: actionParam.trim() || 'crm_lead_welcome' }
          : actionType === 'ASSIGN_AGENT'
            ? { agentName: actionParam.trim() }
            : { note: actionParam.trim() || 'Auto task created' };

      await crmApi.createWorkflowRule({
        name: name.trim(),
        triggerEvent,
        conditionStage: conditionStage || undefined,
        conditionMinBudgetLakhs: minBudget ? Number(minBudget) : undefined,
        actionType,
        actionConfig,
        active: true,
      });
      setName('');
      setNotice('Workflow automation rule created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workflow rule.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(rule: CrmWorkflowRule) {
    if (!rule.id) return;
    setBusy(true);
    try {
      await crmApi.toggleWorkflowRule(rule.id, !rule.active);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update rule.');
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<CrmWorkflowRule>[] = [
    { key: 'name', header: 'Rule Name', cell: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'triggerEvent', header: 'Trigger', cell: (r) => <Badge variant="info">{r.triggerEvent}</Badge> },
    {
      key: 'conditions',
      header: 'Conditions',
      cell: (r) =>
        [
          r.conditionStage ? `Stage=${r.conditionStage}` : null,
          r.conditionMinBudgetLakhs ? `Budget>=₹${r.conditionMinBudgetLakhs}L` : null,
        ]
          .filter(Boolean)
          .join(', ') || 'Always',
    },
    { key: 'actionType', header: 'Action', cell: (r) => <Badge variant="warning">{r.actionType}</Badge> },
    { key: 'executionCount', header: 'Runs', cell: (r) => r.executionCount ?? 0 },
    {
      key: 'active',
      header: 'Status',
      cell: (r) => <Badge variant={r.active ? 'success' : 'default'}>{r.active ? 'ACTIVE' : 'PAUSED'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (r) =>
        r.id ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleToggle(r)}>
              {r.active ? 'Pause' : 'Activate'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void runAction(() => crmApi.deleteWorkflowRule(r.id!))}
            >
              Delete
            </Button>
          </div>
        ) : null,
    },
  ];

  async function runAction(request: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request();
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete that action.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workflow Automation Rules"
        description="Build trigger → condition → action automations for WhatsApp welcomes, auto-assignment, and follow-up tasks."
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-semibold text-slate-900">Create Automation Rule</h2>
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={handleCreateRule}>
            <FormField label="Rule Name" required>
              <Input placeholder="e.g. High-Budget VIP Alert" value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>
            <FormField label="When (Trigger)">
              <Select
                aria-label="Workflow trigger"
                value={triggerEvent}
                onChange={(e) => setTriggerEvent(e.target.value as CrmWorkflowRule['triggerEvent'])}
              >
                <option value="LEAD_CREATED">LEAD_CREATED</option>
                <option value="STAGE_CHANGED">STAGE_CHANGED</option>
                <option value="SITE_VISIT_SCHEDULED">SITE_VISIT_SCHEDULED</option>
                <option value="STALE_ALERT">STALE_ALERT</option>
              </Select>
            </FormField>
            <FormField label="Stage Condition (optional)">
              <Select aria-label="Condition stage" value={conditionStage} onChange={(e) => setConditionStage(e.target.value)}>
                <option value="">Any Stage</option>
                {CRM_ACTIVE_STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
              </Select>
            </FormField>
            <FormField label="Min Budget ₹ Lakhs (optional)">
              <Input type="number" min="0" value={minBudget} onChange={(e) => setMinBudget(e.target.value)} placeholder="200" />
            </FormField>
            <FormField label="Then (Action)">
              <Select
                aria-label="Workflow action"
                value={actionType}
                onChange={(e) => setActionType(e.target.value as CrmWorkflowRule['actionType'])}
              >
                <option value="SEND_WHATSAPP">SEND_WHATSAPP</option>
                <option value="ASSIGN_AGENT">ASSIGN_AGENT</option>
                <option value="LOG_TASK">LOG_TASK</option>
                <option value="SEND_EMAIL">SEND_EMAIL</option>
              </Select>
            </FormField>
            <FormField label="Action Target (Template / Agent / Note)">
              <Input value={actionParam} onChange={(e) => setActionParam(e.target.value)} />
            </FormField>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" disabled={busy}>Create Workflow Rule</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <DataTable columns={columns} rows={rules} loading={loading} getRowId={(r) => r.id ?? r.name} />
    </div>
  );
}
