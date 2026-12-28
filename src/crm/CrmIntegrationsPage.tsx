import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { CrmInboundConfig } from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  FormField,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  Textarea,
} from '@manacommunityapp/ui-kit';
import { crmApi } from './crmApi';
import { CrmNav } from './CrmNav';

export default function CrmIntegrationsPage() {
  const [config, setConfig] = useState<CrmInboundConfig | null>(null);
  const [agentsText, setAgentsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form builder settings
  const [formHeading, setFormHeading] = useState('Schedule a Property Tour');
  const [portalTag, setPortalTag] = useState('WEBSITE_FORM');
  const [testName, setTestName] = useState('Ananya Rao');
  const [testPhone, setTestPhone] = useState('+91 9845011223');
  const [testBudget, setTestBudget] = useState('165');

  // Auto-WhatsApp & Indian portal email parser
  const [autoWaEnabled, setAutoWaEnabled] = useState(false);
  const [autoWaTemplate, setAutoWaTemplate] = useState('crm_lead_welcome');
  const [rawPortalEmail, setRawPortalEmail] = useState('');
  const [emailPortalHint, setEmailPortalHint] = useState('99ACRES');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const cfg = await crmApi.getIntegrationConfig();
      setConfig(cfg);
      setAgentsText((cfg.agentPool ?? []).join(', '));
      setAutoWaEnabled(Boolean(cfg.autoWhatsappEnabled));
      if (cfg.autoWhatsappTemplate) setAutoWaTemplate(cfg.autoWhatsappTemplate);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load integration config.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const embedSnippet = useMemo(() => {
    const apiKey = config?.apiKey ?? 'YOUR_PORTAL_KEY';
    return `<form id="mana-crm-form">
  <h3>${formHeading}</h3>
  <input name="name" placeholder="Full Name" required />
  <input name="phone" placeholder="Phone Number" required />
  <input name="email" type="email" placeholder="Email" />
  <input name="budgetLakhs" type="number" placeholder="Budget (INR Lakhs)" />
  <button type="submit">Request Callback</button>
</form>
<script>
document.getElementById('mana-crm-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await fetch('/api/v1/cpos/crm/leads/inbound', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Portal-Key': '${apiKey}' },
    body: JSON.stringify({ ...data, budgetLakhs: Number(data.budgetLakhs || 0), portal: '${portalTag}' })
  });
});
</script>`;
  }, [config?.apiKey, formHeading, portalTag]);

  async function handleSavePool(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const agents = agentsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await crmApi.updateAgentPool(agents);
      setConfig(updated);
      setNotice('Round-robin agent pool updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update agent pool.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTestInbound(e: FormEvent) {
    e.preventDefault();
    if (!config?.apiKey || !testName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const lead = await crmApi.submitInboundLead(config.apiKey, {
        name: testName.trim(),
        phone: testPhone.trim() || undefined,
        budgetLakhs: Number(testBudget) || 0,
        portal: portalTag,
        propertyType: 'APARTMENT',
      });
      setNotice(`Inbound test lead "${lead.leadName}" created (assigned to ${lead.assignedTo || 'unassigned'}).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inbound webhook test failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAutoWhatsapp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const updated = await crmApi.updateAutoWhatsapp(autoWaEnabled, autoWaTemplate.trim() || 'crm_lead_welcome');
      setConfig(updated);
      setNotice(`Auto-WhatsApp welcome ${updated.autoWhatsappEnabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Auto-WhatsApp setting.');
    } finally {
      setBusy(false);
    }
  }

  async function handleParsePortalEmail(e: FormEvent) {
    e.preventDefault();
    if (!rawPortalEmail.trim()) return;
    setBusy(true);
    setError('');
    try {
      const lead = await crmApi.parsePortalEmail(rawPortalEmail, emailPortalHint);
      setRawPortalEmail('');
      setNotice(`Parsed ${emailPortalHint} email into lead "${lead.leadName}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse portal email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Portal Integrations & Web Lead Capture"
        description="Configure round-robin agent assignment, manage your inbound webhook key, and generate embeddable web capture forms."
      />

      <CrmNav />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading || !config ? (
        <div className="grid min-h-48 place-items-center">
          <Spinner label="Loading integration settings…" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Inbound Portal Key" value={config.apiKey} />
            <StatCard label="Agents in Pool" value={config.agentPool.length} />
            <StatCard label="Total Portal Leads" value={config.totalInboundLeads} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">Inbound Webhook & Round-Robin Pool</h2>
                  <Badge variant="info">POST /api/v1/cpos/crm/leads/inbound</Badge>
                </div>

                <form className="space-y-3" onSubmit={handleSavePool}>
                  <FormField
                    label="Agent Pool (comma-separated)"
                    hint="Inbound leads rotate sequentially across these agents."
                  >
                    <Input
                      value={agentsText}
                      onChange={(e) => setAgentsText(e.target.value)}
                      placeholder="Asha Rao, Ravi Sharma, Priya Nair"
                    />
                  </FormField>
                  <Button type="submit" disabled={busy}>
                    Save Agent Pool
                  </Button>
                </form>

                <div className="border-t border-slate-200 pt-3">
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">Test Inbound Lead Capture</h3>
                  <form className="grid gap-2 sm:grid-cols-3" onSubmit={handleTestInbound}>
                    <Input value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="Name *" required />
                    <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Phone" />
                    <Input type="number" value={testBudget} onChange={(e) => setTestBudget(e.target.value)} placeholder="Budget L" />
                    <div className="sm:col-span-3">
                      <Button type="submit" variant="outline" size="sm" disabled={busy}>
                        Send Test Inbound Lead
                      </Button>
                    </div>
                  </form>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Web Lead Capture Form Builder</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Form Title">
                    <Input value={formHeading} onChange={(e) => setFormHeading(e.target.value)} />
                  </FormField>
                  <FormField label="Portal / Source Tag">
                    <Input value={portalTag} onChange={(e) => setPortalTag(e.target.value)} />
                  </FormField>
                </div>
                <FormField label="Embeddable HTML Snippet">
                  <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-emerald-200">
                    {embedSnippet}
                  </pre>
                </FormField>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Auto-WhatsApp on Inbound Lead</h2>
                <form className="space-y-3" onSubmit={handleSaveAutoWhatsapp}>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoWaEnabled}
                      onChange={(e) => setAutoWaEnabled(e.target.checked)}
                    />
                    Automatically send WhatsApp welcome message to new inbound prospects
                  </label>
                  <FormField label="WhatsApp Template Name">
                    <Input value={autoWaTemplate} onChange={(e) => setAutoWaTemplate(e.target.value)} />
                  </FormField>
                  <Button type="submit" disabled={busy}>Save WhatsApp Automation</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold text-slate-900">Indian Portal & Social Lead Email Parser</h2>
                <form className="space-y-3" onSubmit={handleParsePortalEmail}>
                  <FormField label="Portal / Ad Connector">
                    <Select aria-label="Portal parser source" value={emailPortalHint} onChange={(e) => setEmailPortalHint(e.target.value)}>
                      <option value="99ACRES">99acres</option>
                      <option value="MAGICBRICKS">MagicBricks</option>
                      <option value="HOUSING">Housing.com</option>
                      <option value="INDIAMART">IndiaMART</option>
                      <option value="FACEBOOK_AD">Facebook Lead Ads</option>
                      <option value="INSTAGRAM_AD">Instagram Ads</option>
                      <option value="GOOGLE_ADS">Google Ads</option>
                    </Select>
                  </FormField>
                  <FormField label="Paste Lead Notification Email">
                    <Textarea
                      rows={3}
                      placeholder="Name: Rahul Verma&#10;Phone: +91 9812345678&#10;Budget: 145 Lakhs"
                      value={rawPortalEmail}
                      onChange={(e) => setRawPortalEmail(e.target.value)}
                      required
                    />
                  </FormField>
                  <Button type="submit" variant="outline" disabled={busy}>Parse & Capture Lead</Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
