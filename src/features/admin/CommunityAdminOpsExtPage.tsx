import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { localMonth } from '../../lib/dates';

export type AdminOpsExtTab = 'event-budgets' | 'tournament-budgets' | 'brs' | 'inventory' | 'email-gallery';

type AnyRec = Record<string, unknown>;

const TABS: Array<[AdminOpsExtTab, string]> = [
  ['event-budgets', 'Event Budgets'],
  ['tournament-budgets', 'Tournament Budgets'],
  ['brs', 'Bank Recon (BRS)'],
  ['inventory', 'Inventory'],
  ['email-gallery', 'Email Templates'],
];

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

function moneyOf(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'INR 0';
  return `INR ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export default function CommunityAdminOpsExtPage({
  communityId,
  initialTab = 'event-budgets',
}: {
  communityId: number;
  initialTab?: AdminOpsExtTab;
}) {
  const [tab, setTab] = useState<AdminOpsExtTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [eventBudgets, setEventBudgets] = useState<AnyRec[]>([]);
  const [tournamentBudgets, setTournamentBudgets] = useState<AnyRec[]>([]);
  const [brsSessions, setBrsSessions] = useState<AnyRec[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [brsLines, setBrsLines] = useState<AnyRec[]>([]);
  const [brsSummary, setBrsSummary] = useState<AnyRec | null>(null);
  const [products, setProducts] = useState<AnyRec[]>([]);
  const [warehouses, setWarehouses] = useState<AnyRec[]>([]);
  const [categories, setCategories] = useState<AnyRec[]>([]);
  const [locations, setLocations] = useState<AnyRec[]>([]);
  const [branding, setBranding] = useState<AnyRec | null>(null);
  const [templates, setTemplates] = useState<AnyRec[]>([]);
  const [headers, setHeaders] = useState<AnyRec[]>([]);
  const [footers, setFooters] = useState<AnyRec[]>([]);
  const [previewHtml, setPreviewHtml] = useState('');

  // Form states
  const [evId, setEvId] = useState('');
  const [evAmount, setEvAmount] = useState('');
  const [evNotes, setEvNotes] = useState('');

  const [trId, setTrId] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trNotes, setTrNotes] = useState('');

  const [bankName, setBankName] = useState('');
  const [stmtMonth, setStmtMonth] = useState(() => localMonth());
  const [openBal, setOpenBal] = useState('0');
  const [closeBal, setCloseBal] = useState('0');

  const [prodName, setProdName] = useState('');
  const [prodCode, setProdCode] = useState('');
  const [prodType, setProdType] = useState('CONSUMABLE');
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');

  const [brandColor, setBrandColor] = useState('#059669');
  const [supportEmail, setSupportEmail] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        api.get<unknown>('/events/budgets'),
        api.get<unknown>('/sports/budgets'),
        api.get<unknown>('/finance/brs/sessions'),
        api.get<unknown>('/inventory/products'),
        api.get<unknown>('/inventory/warehouses'),
        api.get<unknown>('/inventory/categories'),
        api.get<unknown>('/inventory/locations'),
        api.get<AnyRec>(`/admin/email/communities/${communityId}/branding`),
        api.get<unknown>(`/admin/email/communities/${communityId}/templates`),
        api.get<unknown>(`/admin/email/communities/${communityId}/headers`),
        api.get<unknown>(`/admin/email/communities/${communityId}/footers`),
      ]);

      setEventBudgets(res[0].status === 'fulfilled' ? asList(res[0].value) : []);
      setTournamentBudgets(res[1].status === 'fulfilled' ? asList(res[1].value) : []);
      const sessions = res[2].status === 'fulfilled' ? asList(res[2].value) : [];
      setBrsSessions(sessions);
      if (sessions.length > 0) {
        const firstId = typeof sessions[0].id === 'number' ? sessions[0].id : null;
        setSelectedSessionId((prev) => (prev && sessions.some((s) => s.id === prev) ? prev : firstId));
      } else {
        setSelectedSessionId(null);
      }
      setProducts(res[3].status === 'fulfilled' ? asList(res[3].value) : []);
      setWarehouses(res[4].status === 'fulfilled' ? asList(res[4].value) : []);
      setCategories(res[5].status === 'fulfilled' ? asList(res[5].value) : []);
      setLocations(res[6].status === 'fulfilled' ? asList(res[6].value) : []);
      if (res[7].status === 'fulfilled' && res[7].value) {
        setBranding(res[7].value);
        if (typeof res[7].value.primaryColor === 'string') setBrandColor(res[7].value.primaryColor);
        if (typeof res[7].value.supportEmail === 'string') setSupportEmail(res[7].value.supportEmail);
      } else {
        setBranding(null);
      }
      setTemplates(res[8].status === 'fulfilled' ? asList(res[8].value) : []);
      setHeaders(res[9].status === 'fulfilled' ? asList(res[9].value) : []);
      setFooters(res[10].status === 'fulfilled' ? asList(res[10].value) : []);
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedSessionId) {
      setBrsLines([]);
      setBrsSummary(null);
      return;
    }
    let active = true;
    Promise.allSettled([
      api.get<unknown>(`/finance/brs/sessions/${selectedSessionId}/lines`),
      api.get<AnyRec>(`/finance/brs/sessions/${selectedSessionId}/summary`),
    ]).then(([linesRes, summaryRes]) => {
      if (!active) return;
      setBrsLines(linesRes.status === 'fulfilled' ? asList(linesRes.value) : []);
      setBrsSummary(summaryRes.status === 'fulfilled' ? summaryRes.value : null);
    });
    return () => { active = false; };
  }, [selectedSessionId]);

  async function runAction(successText: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successText });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  const saveEventBudget = (e: FormEvent) => {
    e.preventDefault();
    const idNum = Number(evId);
    if (!idNum || !evAmount) return;
    void runAction('Event budget saved.', async () => {
      await api.put(`/events/budgets/event/${idNum}`, {
        communityId,
        totalPlannedAmount: Number(evAmount),
        notes: evNotes.trim() || undefined,
      });
      setEvId('');
      setEvAmount('');
      setEvNotes('');
    });
  };

  const saveTournamentBudget = (e: FormEvent) => {
    e.preventDefault();
    const idNum = Number(trId);
    if (!idNum || !trAmount) return;
    void runAction('Tournament budget saved.', async () => {
      await api.put(`/sports/budgets/tournament/${idNum}`, {
        communityId,
        totalPlannedAmount: Number(trAmount),
        notes: trNotes.trim() || undefined,
      });
      setTrId('');
      setTrAmount('');
      setTrNotes('');
    });
  };

  const createBrsSession = (e: FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !stmtMonth.trim()) return;
    void runAction('BRS session created.', async () => {
      await api.post('/finance/brs/sessions', {
        bankAccountName: bankName.trim(),
        statementMonth: stmtMonth.trim(),
        openingBalance: Number(openBal) || 0,
        closingBalance: Number(closeBal) || 0,
      });
      setBankName('');
    });
  };

  const createProduct = (e: FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    void runAction('Inventory item created.', async () => {
      await api.post('/inventory/products', {
        name: prodName.trim(),
        defaultCode: prodCode.trim() || undefined,
        type: prodType,
        tracking: 'NONE',
      });
      setProdName('');
      setProdCode('');
    });
  };

  const createWarehouse = (e: FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whCode.trim()) return;
    void runAction('Warehouse created.', async () => {
      await api.post('/inventory/warehouses', {
        name: whName.trim(),
        code: whCode.trim().toUpperCase(),
        receptionSteps: 'ONE_STEP',
        deliverySteps: 'ONE_STEP',
      });
      setWhName('');
      setWhCode('');
    });
  };

  const saveBranding = (e: FormEvent) => {
    e.preventDefault();
    void runAction('Email branding updated.', async () => {
      await api.put(`/admin/email/communities/${communityId}/branding`, {
        primaryColor: brandColor.trim() || undefined,
        supportEmail: supportEmail.trim() || undefined,
      });
    });
  };

  const previewTemplate = async (templateCode: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.post<AnyRec>(`/admin/email/communities/${communityId}/templates/${encodeURIComponent(templateCode)}/preview`, {});
      setPreviewHtml(textOf(res, 'html', 'htmlContent', 'renderedHtml'));
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Preview failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets, Reconciliation, Inventory & Email Gallery"
        description="Manage event and tournament budgets, bank statement reconciliation (BRS), store inventory, and branded email templates."
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Event Budgets" value={eventBudgets.length} helper={`Tournaments: ${tournamentBudgets.length}`} />
        <StatCard label="BRS Sessions" value={brsSessions.length} helper={`Lines loaded: ${brsLines.length}`} />
        <StatCard label="Inventory Items" value={products.length} helper={`Warehouses: ${warehouses.length}`} />
        <StatCard label="Email Templates" value={templates.length} helper={`Headers: ${headers.length} · Footers: ${footers.length}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="grid min-h-40 place-items-center">
          <Spinner label="Loading admin operations" />
        </div>
      ) : null}

      {!loading && tab === 'event-budgets' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create or Update Event Budget</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={saveEventBudget} className="grid gap-3 sm:grid-cols-4">
                <Input type="number" min="1" placeholder="Event ID" value={evId} onChange={(e) => setEvId(e.target.value)} required />
                <Input type="number" min="0" step="0.01" placeholder="Planned Amount (INR)" value={evAmount} onChange={(e) => setEvAmount(e.target.value)} required />
                <Input placeholder="Notes (optional)" value={evNotes} onChange={(e) => setEvNotes(e.target.value)} />
                <Button type="submit" disabled={busy}>Save Budget</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Society Event Budgets</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {eventBudgets.length === 0 ? (
                <EmptyState title="No event budgets yet" description="Planned vs actual budgets for community events appear here." />
              ) : (
                eventBudgets.map((b, idx) => (
                  <div key={String(b.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(b, 'eventTitle')} (Event #{textOf(b, 'eventId')})</p>
                      <p className="text-xs text-slate-500">Planned: {moneyOf(b.totalPlannedAmount)} · Actual: {moneyOf(b.totalActualAmount)} · Variance: {moneyOf(b.variance)}</p>
                    </div>
                    {b.eventId ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Event budget deleted.', () => api.delete(`/events/budgets/event/${String(b.eventId)}`))}>
                        Delete
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'tournament-budgets' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create or Update Tournament Budget</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={saveTournamentBudget} className="grid gap-3 sm:grid-cols-4">
                <Input type="number" min="1" placeholder="Tournament ID" value={trId} onChange={(e) => setTrId(e.target.value)} required />
                <Input type="number" min="0" step="0.01" placeholder="Planned Amount (INR)" value={trAmount} onChange={(e) => setTrAmount(e.target.value)} required />
                <Input placeholder="Notes (optional)" value={trNotes} onChange={(e) => setTrNotes(e.target.value)} />
                <Button type="submit" disabled={busy}>Save Budget</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Sports Tournament Budgets</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {tournamentBudgets.length === 0 ? (
                <EmptyState title="No tournament budgets yet" description="Planned spend vs collected fees for sports tournaments appear here." />
              ) : (
                tournamentBudgets.map((b, idx) => (
                  <div key={String(b.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(b, 'tournamentName')} (Tournament #{textOf(b, 'tournamentId')})</p>
                      <p className="text-xs text-slate-500">Planned: {moneyOf(b.totalPlannedAmount)} · Collected: {moneyOf(b.totalCollectedAmount)} · Variance: {moneyOf(b.variance)}</p>
                    </div>
                    {b.tournamentId ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Tournament budget deleted.', () => api.delete(`/sports/budgets/tournament/${String(b.tournamentId)}`))}>
                        Delete
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'brs' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Reconciliation Sessions</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={createBrsSession} className="grid gap-2 sm:grid-cols-2">
                <Input placeholder="Bank account name" value={bankName} onChange={(e) => setBankName(e.target.value)} required />
                <Input placeholder="Month (YYYY-MM)" value={stmtMonth} onChange={(e) => setStmtMonth(e.target.value)} required />
                <Input type="number" step="0.01" placeholder="Opening balance" value={openBal} onChange={(e) => setOpenBal(e.target.value)} />
                <div className="flex gap-2">
                  <Input type="number" step="0.01" placeholder="Closing balance" value={closeBal} onChange={(e) => setCloseBal(e.target.value)} />
                  <Button type="submit" disabled={busy}>New</Button>
                </div>
              </form>

              {brsSessions.length === 0 ? (
                <EmptyState title="No BRS sessions yet" description="Create a monthly bank reconciliation session to start matching statements." />
              ) : (
                brsSessions.map((s, idx) => {
                  const sid = typeof s.id === 'number' ? s.id : null;
                  const active = sid !== null && sid === selectedSessionId;
                  return (
                    <div
                      key={String(s.id ?? idx)}
                      className={`cursor-pointer space-y-2 rounded-lg border p-3 text-sm ${active ? 'border-[#4F46E5] bg-[#EEF2FF]/60' : 'border-[#DCE2F2]'}`}
                      onClick={() => { if (sid) setSelectedSessionId(sid); }}
                    >
                      <div className="flex items-center justify-between">
                        <strong>{textOf(s, 'bankAccountName')} · {textOf(s, 'statementMonth')}</strong>
                        <Badge variant={s.status === 'LOCKED' ? 'success' : 'default'}>{textOf(s, 'status')}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">Opening: {moneyOf(s.openingBalance)} · Closing: {moneyOf(s.closingBalance)}</p>
                      {sid && s.status !== 'LOCKED' ? (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" disabled={busy} onClick={(ev) => { ev.stopPropagation(); void runAction('Auto-match complete.', () => api.post(`/finance/brs/sessions/${sid}/auto-match`, {})); }}>
                            Auto-match
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={(ev) => { ev.stopPropagation(); void runAction('BRS session locked.', () => api.post(`/finance/brs/sessions/${sid}/lock`, {})); }}>
                            Lock
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Statement Lines {selectedSessionId ? `(Session #${selectedSessionId})` : ''}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {brsSummary && (
                <div className="grid grid-cols-2 gap-2 rounded-lg border bg-slate-50 p-3 text-xs">
                  {Object.entries(brsSummary).slice(0, 6).map(([k, v]) => (
                    <div key={k}><span className="text-slate-500">{k}:</span> <strong>{String(v)}</strong></div>
                  ))}
                </div>
              )}
              {brsLines.length === 0 ? (
                <EmptyState title="No statement lines" description="Select a session or upload bank statement lines to review matches." />
              ) : (
                brsLines.map((ln, idx) => (
                  <div key={String(ln.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-medium">{textOf(ln, 'description', 'utrReference')}</p>
                      <p className="text-xs text-slate-500">{textOf(ln, 'valueDate')} · Cr {moneyOf(ln.creditAmount)} / Dr {moneyOf(ln.debitAmount)}</p>
                    </div>
                    <Badge variant={String(ln.matchStatus).startsWith('MATCHED') ? 'success' : 'default'}>{textOf(ln, 'matchStatus')}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'inventory' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Inventory Items ({products.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={createProduct} className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Item name" value={prodName} onChange={(e) => setProdName(e.target.value)} required />
                <Input placeholder="SKU / Code" value={prodCode} onChange={(e) => setProdCode(e.target.value)} />
                <div className="flex gap-2">
                  <Select value={prodType} onChange={(e) => setProdType(e.target.value)}>
                    <option value="CONSUMABLE">Consumable</option>
                    <option value="STORABLE">Storable</option>
                    <option value="SERVICE">Service</option>
                  </Select>
                  <Button type="submit" disabled={busy}>Add</Button>
                </div>
              </form>
              {products.length === 0 ? (
                <EmptyState title="No inventory items" description="Track maintenance consumables, spares, and store items here." />
              ) : (
                products.map((p, idx) => (
                  <div key={String(p.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(p, 'name')}</p>
                      <p className="text-xs text-slate-500">{textOf(p, 'type')} · Code: {textOf(p, 'defaultCode')}</p>
                    </div>
                    <Badge>Qty {textOf(p, 'qtyAvailable')}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Warehouses & Locations ({warehouses.length} / {locations.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={createWarehouse} className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Warehouse name" value={whName} onChange={(e) => setWhName(e.target.value)} required />
                <Input placeholder="Code (e.g. MAIN)" value={whCode} onChange={(e) => setWhCode(e.target.value)} required />
                <Button type="submit" disabled={busy}>Add</Button>
              </form>
              {warehouses.length === 0 ? (
                <EmptyState title="No warehouses configured" description="Store rooms and central stock locations appear here." />
              ) : (
                warehouses.map((w, idx) => (
                  <div key={String(w.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <span className="font-semibold">{textOf(w, 'name')}</span>
                    <Badge>{textOf(w, 'code')}</Badge>
                  </div>
                ))
              )}
              {categories.length > 0 && (
                <p className="pt-2 text-xs text-slate-500">Categories: {categories.map((c) => textOf(c, 'name')).join(', ')}</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'email-gallery' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Email Branding</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={saveBranding} className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Primary color (#059669)" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} />
                <Input type="email" placeholder="Support email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
                <Button type="submit" disabled={busy}>Save Branding</Button>
              </form>
              <p className="text-xs text-slate-500">
                Active community: {branding ? textOf(branding, 'communityName') : `#${communityId}`} · Headers: {headers.length} · Footers: {footers.length}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Email Templates ({templates.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {templates.length === 0 ? (
                <EmptyState title="No custom email templates" description="Branded community templates appear here." />
              ) : (
                templates.map((tpl, idx) => {
                  const code = textOf(tpl, 'templateCode');
                  return (
                    <div key={String(tpl.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-semibold">{textOf(tpl, 'templateName')}</p>
                        <p className="text-xs text-slate-500">{code} · {textOf(tpl, 'category')}</p>
                      </div>
                      <Button size="sm" variant="outline" disabled={busy || code === '—'} onClick={() => void previewTemplate(code)}>
                        Preview
                      </Button>
                    </div>
                  );
                })
              )}
              {previewHtml ? (
                <div className="mt-3 rounded-lg border bg-white p-3">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                    <span>Rendered Template Preview</span>
                    <Button size="sm" variant="outline" onClick={() => setPreviewHtml('')}>Close</Button>
                  </div>
                  <iframe title="Email template preview" sandbox="" srcDoc={previewHtml} className="h-64 w-full rounded border" />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
