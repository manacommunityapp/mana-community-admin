import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createProcurementHubApi,
  type BulkBuyCampaign,
  type MsmeFinanceApplication,
  type MsmeFinanceEligibility,
  type ProcurementAuctionBid,
  type ProcurementAuctionRfq,
  type ProcurementCategory,
  type ProcurementGoodsReceipt,
  type ProcurementPurchaseOrder,
  type ProcurementRfq,
  type ProcurementStats,
  type ProcurementSupplierInvoice,
  type ProcurementSupplierProfile,
  type ProcurementSupplierQuote,
  type PurchaseCalendarEntry,
  type PurchaseCalendarFrequency,
  type ReorderSuggestion,
  type SavingsDashboard,
  type SupplierReliabilityScore,
} from '@manacommunityapp/api-sdk';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { MetricCard, ModuleTabs, SkeletonList } from './components/StitchUi';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { daysFromNow, localDateTime } from './lib/dates';

const procApi = createProcurementHubApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const fmt = (n?: number | null) => money.format(Number(n ?? 0));

type Tab = 'rfqs' | 'bulkbuy' | 'auctions' | 'orders' | 'suppliers' | 'calendar' | 'finance';

const CATEGORIES: ProcurementCategory[] = [
  'CLEANING_SUPPLIES', 'ELECTRICAL', 'PLUMBING', 'OFFICE_SUPPLIES',
  'GARDENING', 'SECURITY_EQUIPMENT', 'FURNITURE', 'IT_EQUIPMENT',
  'FOOD_BEVERAGE', 'MAINTENANCE', 'PACKAGING', 'OTHER',
];

const FREQUENCIES: PurchaseCalendarFrequency[] = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'BIANNUAL', 'ANNUAL'];

export default function ProcurementPage() {
  const [tab, setTab] = useState<Tab>('rfqs');
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stats, setStats] = useState<ProcurementStats | null>(null);
  const [rfqs, setRfqs] = useState<ProcurementRfq[]>([]);
  const [selectedRfqId, setSelectedRfqId] = useState<number | null>(null);
  const [quotes, setQuotes] = useState<ProcurementSupplierQuote[]>([]);

  const [campaigns, setCampaigns] = useState<BulkBuyCampaign[]>([]);
  const [auctions, setAuctions] = useState<ProcurementAuctionRfq[]>([]);
  const [selectedAuctionRfqId, setSelectedAuctionRfqId] = useState<number | null>(null);
  const [auctionBids, setAuctionBids] = useState<ProcurementAuctionBid[]>([]);

  const [pos, setPos] = useState<ProcurementPurchaseOrder[]>([]);
  const [selectedPoId, setSelectedPoId] = useState<number | null>(null);
  const [grns, setGrns] = useState<ProcurementGoodsReceipt[]>([]);
  const [invoices, setInvoices] = useState<ProcurementSupplierInvoice[]>([]);

  const [suppliers, setSuppliers] = useState<ProcurementSupplierProfile[]>([]);
  const [leaderboard, setLeaderboard] = useState<SupplierReliabilityScore[]>([]);

  const [calendar, setCalendar] = useState<PurchaseCalendarEntry[]>([]);
  const [reorders, setReorders] = useState<ReorderSuggestion[]>([]);
  const [savings, setSavings] = useState<SavingsDashboard | null>(null);

  const [eligibility, setEligibility] = useState<MsmeFinanceEligibility | null>(null);
  const [financeApps, setFinanceApps] = useState<MsmeFinanceApplication[]>([]);

  // Forms
  const [buddyText, setBuddyText] = useState('');
  const [rfqTitle, setRfqTitle] = useState('');
  const [rfqItemName, setRfqItemName] = useState('');
  const [rfqCategory, setRfqCategory] = useState<ProcurementCategory>('CLEANING_SUPPLIES');
  const [rfqQty, setRfqQty] = useState('50');
  const [rfqUnit, setRfqUnit] = useState('units');
  const [rfqLocation, setRfqLocation] = useState('Society Main Gate');
  const [rfqEstimate, setRfqEstimate] = useState('');

  const [bbTitle, setBbTitle] = useState('');
  const [bbProduct, setBbProduct] = useState('');
  const [bbCategory, setBbCategory] = useState<ProcurementCategory>('CLEANING_SUPPLIES');
  const [bbUnit, setBbUnit] = useState('litres');
  const [bbMinQty, setBbMinQty] = useState('100');
  const [bbTierPrice, setBbTierPrice] = useState('');
  const [bbRetailPrice, setBbRetailPrice] = useState('');
  const [bbCrossCommunity, setBbCrossCommunity] = useState(false);

  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supMobile, setSupMobile] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supGst, setSupGst] = useState('');
  const [supCategory, setSupCategory] = useState<ProcurementCategory>('CLEANING_SUPPLIES');

  const [calTitle, setCalTitle] = useState('');
  const [calCategory, setCalCategory] = useState<ProcurementCategory>('CLEANING_SUPPLIES');
  const [calFreq, setCalFreq] = useState<PurchaseCalendarFrequency>('MONTHLY');
  const [calQty, setCalQty] = useState('25');
  const [calBudget, setCalBudget] = useState('');

  const [finProduct, setFinProduct] = useState('Invoice Financing');
  const [finPartner, setFinPartner] = useState('KredX');
  const [finAmount, setFinAmount] = useState('');
  const [finGst, setFinGst] = useState('');

  const [grnQty, setGrnQty] = useState('');
  const [grnChallan, setGrnChallan] = useState('');
  const [invNo, setInvNo] = useState('');
  const [invVoucher, setInvVoucher] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [
        st, rfqList, campList, aucList, poList, supList, lbList, calList, reList, sav, elig, finList,
      ] = await Promise.all([
        loads.load('the summary', procApi.getStats(), null),
        loads.load('requests for quotation', procApi.getRfqs(), []),
        loads.load('bulk-buy campaigns', procApi.getBulkBuyCampaigns(), []),
        loads.load('auctions', procApi.getOpenAuctions(), []),
        loads.load('purchase orders', procApi.getPurchaseOrders(), []),
        loads.load('suppliers', procApi.getSuppliers(), []),
        loads.load('supplier ratings', procApi.getReliabilityLeaderboard(), []),
        loads.load('the calendar', procApi.getCalendarEntries(), []),
        loads.load('reorder suggestions', procApi.getReorderSuggestions(), []),
        loads.load('savings', procApi.getSavingsDashboard(), null),
        loads.load('finance eligibility', procApi.getFinanceEligibility(), null),
        loads.load('finance applications', procApi.getFinanceApplications(), []),
      ]);
      setStats(st);
      setRfqs(rfqList);
      setCampaigns(campList);
      setAuctions(aucList);
      setPos(poList);
      setSuppliers(supList);
      setLeaderboard(lbList);
      setCalendar(calList);
      setReorders(reList);
      setSavings(sav);
      setEligibility(elig);
      setFinanceApps(finList);
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load procurement workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(fn: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(successMessage);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleParseBuddy() {
    if (!buddyText.trim()) return;
    setBusy(true);
    setError('');
    try {
      const draft = await procApi.parseBuddyRfq(buddyText.trim());
      setRfqTitle(draft.title || '');
      if (draft.items[0]) {
        setRfqItemName(draft.items[0].productName);
        setRfqCategory(draft.items[0].category);
        setRfqQty(String(draft.items[0].quantity || 1));
        setRfqUnit(draft.items[0].unit || 'units');
      }
      if (draft.deliveryLocation) setRfqLocation(draft.deliveryLocation);
      if (draft.estimatedValue) setRfqEstimate(String(draft.estimatedValue));
      setNotice('Mana Buddy prefilled your RFQ details.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mana Buddy could not parse that request.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRfq(e: FormEvent) {
    e.preventDefault();
    const quoteDead = daysFromNow(14);
    const delivDead = daysFromNow(30);
    await runAction(async () => {
      const created = await procApi.createRfq({
        title: rfqTitle.trim(),
        deliveryLocation: rfqLocation.trim() || 'Society Premises',
        quotationDeadline: quoteDead,
        deliveryDeadline: delivDead,
        estimatedValue: rfqEstimate ? Number(rfqEstimate) : undefined,
        items: [{
          productName: rfqItemName.trim(),
          category: rfqCategory,
          unit: rfqUnit.trim() || 'units',
          quantity: Number(rfqQty) || 1,
        }],
      });
      await procApi.publishRfq(created.id);
      setRfqTitle('');
      setRfqItemName('');
      setRfqEstimate('');
    }, 'RFQ created and published.');
  }

  async function inspectRfq(rfqId: number) {
    setSelectedRfqId(rfqId);
    setQuotes(await procApi.getRfqQuotes(rfqId).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'Could not load the quotes.'); return []; }));
  }

  async function inspectAuction(rfqId: number) {
    setSelectedAuctionRfqId(rfqId);
    setAuctionBids(await procApi.getAuctionBids(rfqId).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'Could not load the bids.'); return []; }));
  }

  async function inspectPo(po: ProcurementPurchaseOrder) {
    setSelectedPoId(po.id);
    setGrnQty(String(po.items.reduce((s, it) => s + it.quantity, 0)));
    const [g, inv] = await Promise.all([
      procApi.getGoodsReceipts(po.id).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'Could not load the goods receipts.'); return []; }),
      procApi.getInvoices(po.id).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'Could not load the invoices.'); return []; }),
    ]);
    setGrns(g);
    setInvoices(inv);
  }

  const rfqCols: DataTableColumn<ProcurementRfq>[] = [
    { key: 'num', header: 'RFQ #', cell: (r) => <span className="font-mono text-xs font-semibold">{r.rfqNumber}</span> },
    { key: 'title', header: 'Title', cell: (r) => <span className="font-medium">{r.title}</span> },
    { key: 'status', header: 'Status', cell: (r) => <Badge variant={r.status === 'AWARDED' ? 'success' : r.status === 'OPEN' ? 'warning' : 'default'}>{r.status}</Badge> },
    { key: 'quotes', header: 'Quotes', cell: (r) => r.quotesReceived },
    { key: 'est', header: 'Est. Value', cell: (r) => r.estimatedValue ? fmt(r.estimatedValue) : '—' },
    {
      key: 'actions',
      header: 'Actions',
      cell: (r) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void inspectRfq(r.id)}>Quotes</Button>
          {r.status === 'DRAFT' && (
            <Button size="sm" disabled={busy} onClick={() => void runAction(() => procApi.publishRfq(r.id).then(() => undefined), 'RFQ published.')}>Publish</Button>
          )}
          {r.status === 'OPEN' && !r.isReverseAuction && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                const deadline = localDateTime(new Date(Date.now() + 7 * 86400000));
                void runAction(() => procApi.enableAuctionMode(r.id, deadline, r.estimatedValue).then(() => undefined), 'Reverse auction enabled.');
              }}
            >
              Start Auction
            </Button>
          )}
        </div>
      ),
    },
  ];

  const poCols: DataTableColumn<ProcurementPurchaseOrder>[] = [
    { key: 'num', header: 'PO #', cell: (p) => <span className="font-mono text-xs font-semibold">{p.poNumber}</span> },
    { key: 'supplier', header: 'Supplier', cell: (p) => p.supplierName },
    { key: 'total', header: 'Grand Total', cell: (p) => fmt(p.grandTotal) },
    { key: 'status', header: 'Status', cell: (p) => <Badge variant={p.status === 'FULFILLED' ? 'success' : p.status === 'CANCELLED' ? 'danger' : 'warning'}>{p.status}</Badge> },
    { key: 'deadline', header: 'Delivery By', cell: (p) => p.deliveryDeadline },
    { key: 'act', header: 'GRN & Invoice', cell: (p) => <Button size="sm" variant="outline" onClick={() => void inspectPo(p)}>Manage</Button> },
  ];

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Procurement hub"
          description="Manage RFQs, BulkBuy demand pooling, reverse auctions, purchase orders, goods receipts, and MSME vendor finance."
        />
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading || busy}>Refresh</Button>
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <NotificationBanner variant="success" onDismiss={() => setNotice('')}>{notice}</NotificationBanner> : null}

      {/* Stitch 5-Stage Procurement Workflow Bar */}
      <section aria-label="Procurement workflow stages" className="overflow-x-auto rounded-xl border border-[#DCE2F2] bg-white p-4">
        <ol className="flex min-w-[680px] items-center justify-between gap-4">
          {([
            { step: 1, label: 'RFQs', meta: `${rfqs.length} total`, targetTab: 'rfqs' as Tab, active: tab === 'rfqs' },
            { step: 2, label: 'Quotes & Auctions', meta: `${auctions.length} open`, targetTab: 'auctions' as Tab, active: tab === 'auctions' || tab === 'bulkbuy' },
            { step: 3, label: 'Purchase Orders', meta: `${pos.length} issued`, targetTab: 'orders' as Tab, active: tab === 'orders' },
            { step: 4, label: 'Suppliers', meta: `${suppliers.length} active`, targetTab: 'suppliers' as Tab, active: tab === 'suppliers' },
            { step: 5, label: 'Calendar & Finance', meta: `${calendar.length} plans`, targetTab: 'calendar' as Tab, active: tab === 'calendar' || tab === 'finance' },
          ]).map((stage, idx, arr) => (
            <li key={stage.step} className="flex flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setTab(stage.targetTab)}
                className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
              >
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                    stage.active
                      ? 'bg-[#4F46E5] text-white'
                      : 'bg-[#E8EDF8] text-[#0D0D2B]'
                  }`}
                >
                  {stage.step}
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#0D0D2B]">{stage.label}</p>
                  <p className="text-xs text-[#5B6084] tabular-nums">{stage.meta}</p>
                </div>
              </button>
              {idx < arr.length - 1 ? (
                <span className="material-symbols-outlined ml-auto text-[18px] text-[#5B6084]" aria-hidden="true">
                  chevron_right
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Active RFQs" value={countOf(problems, stats?.activeRFQs ?? 0, 'the summary')} icon="description" iconTone="primary" />
        <MetricCard label="Purchase orders" value={countOf(problems, stats?.totalPOs ?? pos.length, 'the summary')} icon="shopping_cart" iconTone="info" />
        <MetricCard label="Verified suppliers" value={countOf(problems, stats?.activeSuppliers ?? suppliers.length, 'the summary')} icon="storefront" iconTone="primary" />
        <MetricCard label="Tracked savings" value={countOf(problems, fmt(savings?.totalSavings ?? stats?.totalSavings), 'savings')} icon="savings" iconTone="success" metaTone="success" />
      </div>

      <ModuleTabs
        label="Procurement sections"
        items={([
          ['rfqs', 'RFQs & Mana Buddy'],
          ['bulkbuy', `BulkBuy (${campaigns.length})`],
          ['auctions', `Reverse Auctions (${auctions.length})`],
          ['orders', `POs, GRN & Invoices (${pos.length})`],
          ['suppliers', `Suppliers (${suppliers.length})`],
          ['calendar', 'Calendar, Reorder & Savings'],
          ['finance', 'MSME Finance Connect'],
        ] as [Tab, string][]).map(([key, label]) => ({
          label,
          active: tab === key,
          onClick: () => setTab(key),
        }))}
      />

      {loading ? (
        <SkeletonList rows={5} label="Loading procurement hub" />
      ) : tab === 'rfqs' ? (
        <div className="space-y-5">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Mana Buddy AI — Natural-Language RFQ Builder</h2>
            <div className="flex flex-wrap gap-2">
              <Input
                className="min-w-64 flex-1"
                placeholder="e.g. 50 litres floor cleaner and 20 mops for Block A next month"
                value={buddyText}
                onChange={(e) => setBuddyText(e.target.value)}
              />
              <Button disabled={busy || !buddyText.trim()} onClick={() => void handleParseBuddy()}>Parse with AI</Button>
            </div>
          </CardContent></Card>

          <Card><CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">Create & Publish RFQ</h2>
            <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => void handleCreateRfq(e)}>
              <Input placeholder="RFQ title *" required value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} />
              <Input placeholder="Item / product name *" required value={rfqItemName} onChange={(e) => setRfqItemName(e.target.value)} />
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={rfqCategory} onChange={(e) => setRfqCategory(e.target.value as ProcurementCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
              </select>
              <Input type="number" placeholder="Quantity *" required value={rfqQty} onChange={(e) => setRfqQty(e.target.value)} />
              <Input placeholder="Unit (e.g. litres)" value={rfqUnit} onChange={(e) => setRfqUnit(e.target.value)} />
              <Input type="number" placeholder="Estimated budget (₹)" value={rfqEstimate} onChange={(e) => setRfqEstimate(e.target.value)} />
              <Input className="sm:col-span-2" placeholder="Delivery location" value={rfqLocation} onChange={(e) => setRfqLocation(e.target.value)} />
              <Button type="submit" disabled={busy}>Create & Publish RFQ</Button>
            </form>
          </CardContent></Card>

          <Card><CardContent className="p-0">
            <DataTable caption="Community RFQs" columns={rfqCols} rows={rfqs} getRowId={(r) => r.id} emptyState={<EmptyState title="No RFQs yet" description="Create an RFQ above or trigger one from the Purchase Calendar." />} />
          </CardContent></Card>

          {selectedRfqId !== null && (
            <Card><CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Supplier Quotes for RFQ #{selectedRfqId}</h3>
                <Button size="sm" variant="outline" onClick={() => setSelectedRfqId(null)}>Close</Button>
              </div>
              {quotes.length === 0 ? <p className="text-sm text-slate-600">No quotes submitted yet.</p> : (
                <div className="grid gap-3 md:grid-cols-2">
                  {quotes.map((q) => (
                    <div key={q.id} className="rounded-lg border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{q.supplierName}</span>
                        <Badge variant={q.status === 'AWARDED' ? 'success' : 'default'}>{q.status}</Badge>
                      </div>
                      <p className="text-sm text-slate-700">Grand Total: <strong>{fmt(q.grandTotal)}</strong> (GST {fmt(q.gstAmount)}, Delivery {fmt(q.deliveryCharge)})</p>
                      <p className="text-xs text-slate-500">Delivery by {q.deliveryDate} · Valid until {q.validUntil}</p>
                      {q.status !== 'AWARDED' && q.status !== 'REJECTED' && (
                        <Button size="sm" disabled={busy} onClick={() => void runAction(() => procApi.awardQuote(selectedRfqId, q.id).then(() => undefined), 'Quote awarded and Purchase Order issued.')}>
                          Award & Issue PO
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent></Card>
          )}
        </div>
      ) : tab === 'bulkbuy' ? (
        <div className="space-y-5">
          <Card><CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">Launch BulkBuy Price Pool</h2>
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                const deadline = daysFromNow(21);
                void runAction(async () => {
                  const created = await procApi.createBulkBuyCampaign({
                    title: bbTitle.trim() || `${bbProduct.trim()} BulkBuy`,
                    productName: bbProduct.trim(),
                    category: bbCategory,
                    unit: bbUnit.trim() || 'units',
                    minOrderQuantity: Number(bbMinQty) || 100,
                    priceTiers: [{ minQuantity: Number(bbMinQty) || 100, pricePerUnit: Number(bbTierPrice) || 1 }],
                    retailPrice: bbRetailPrice ? Number(bbRetailPrice) : undefined,
                    deadlineDate: deadline,
                    crossCommunity: bbCrossCommunity,
                  });
                  await procApi.activateBulkBuyCampaign(created.id);
                  setBbTitle('');
                  setBbProduct('');
                  setBbTierPrice('');
                }, 'BulkBuy campaign launched.');
              }}
            >
              <Input placeholder="Product name *" required value={bbProduct} onChange={(e) => setBbProduct(e.target.value)} />
              <Input placeholder="Campaign title" value={bbTitle} onChange={(e) => setBbTitle(e.target.value)} />
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={bbCategory} onChange={(e) => setBbCategory(e.target.value as ProcurementCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
              </select>
              <Input type="number" placeholder="Min order qty *" required value={bbMinQty} onChange={(e) => setBbMinQty(e.target.value)} />
              <Input type="number" placeholder="Bulk price/unit (₹) *" required value={bbTierPrice} onChange={(e) => setBbTierPrice(e.target.value)} />
              <Input type="number" placeholder="Retail price/unit (₹)" value={bbRetailPrice} onChange={(e) => setBbRetailPrice(e.target.value)} />
              <Input placeholder="Unit" value={bbUnit} onChange={(e) => setBbUnit(e.target.value)} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={bbCrossCommunity} onChange={(e) => setBbCrossCommunity(e.target.checked)} />
                Open across neighbouring communities
              </label>
              <Button type="submit" disabled={busy}>Create & Activate</Button>
            </form>
          </CardContent></Card>

          <div className="grid gap-4 md:grid-cols-2">
            {campaigns.map((c) => (
              <Card key={c.id}><CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{c.title}</h3>
                  <div className="flex gap-1">
                    {c.crossCommunity && <Badge variant="success">Cross-Community</Badge>}
                    <Badge>{c.status}</Badge>
                  </div>
                </div>
                <p className="text-sm text-slate-600">{c.productName} · {c.currentQuantity} / {c.minOrderQuantity} {c.unit} committed ({c.commitmentCount} members)</p>
                <p className="text-sm font-medium text-emerald-700">
                  Current price: {fmt(c.currentEffectivePrice)} / {c.unit}
                  {c.retailPrice ? ` (Retail ${fmt(c.retailPrice)})` : ''}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {c.status === 'DRAFT' && (
                    <Button size="sm" onClick={() => void runAction(() => procApi.activateBulkBuyCampaign(c.id).then(() => undefined), 'Campaign activated.')}>Activate</Button>
                  )}
                  {(c.status === 'ACTIVE' || c.status === 'COMMITTED') && (
                    <Button size="sm" variant="outline" onClick={() => void runAction(() => procApi.commitToCampaign(c.id, 10).then(() => undefined), 'Committed 10 units.')}>Commit +10 {c.unit}</Button>
                  )}
                </div>
              </CardContent></Card>
            ))}
          </div>
        </div>
      ) : tab === 'auctions' ? (
        <div className="space-y-5">
          {auctions.length === 0 ? (
            <EmptyState title="No live reverse auctions" description="Enable reverse auction mode on any open RFQ from the RFQs tab." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {auctions.map((a) => (
                <Card key={a.id}><CardContent className="space-y-2 p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{a.title}</span>
                    <Badge variant="warning">{a.bidCount} bids</Badge>
                  </div>
                  <p className="text-sm text-slate-600">{a.rfqNumber} · {a.primaryItem}</p>
                  <p className="text-sm">Lowest bid: <strong>{a.lowestBid != null ? fmt(a.lowestBid) : 'No bids yet'}</strong></p>
                  <Button size="sm" variant="outline" onClick={() => void inspectAuction(a.id)}>View Bids</Button>
                </CardContent></Card>
              ))}
            </div>
          )}

          {selectedAuctionRfqId !== null && (
            <Card><CardContent className="space-y-3 p-5">
              <h3 className="font-semibold">Live Bids for RFQ #{selectedAuctionRfqId}</h3>
              {auctionBids.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-medium">#{b.rank} · {b.supplierName} — {fmt(b.bidAmount)}</p>
                    <p className="text-xs text-slate-500">{b.deliveryDays ? `${b.deliveryDays}d delivery` : 'Standard delivery'} · {b.status}</p>
                  </div>
                  {b.status === 'ACTIVE' && (
                    <Button size="sm" disabled={busy} onClick={() => void runAction(() => procApi.awardAuctionBid(selectedAuctionRfqId, b.id).then(() => undefined), 'Auction bid awarded.')}>Award Bid</Button>
                  )}
                </div>
              ))}
            </CardContent></Card>
          )}
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-5">
          <Card><CardContent className="p-0">
            <DataTable caption="Purchase orders" columns={poCols} rows={pos} getRowId={(p) => p.id} emptyState={<EmptyState title="No purchase orders" description="Award a quote to issue a purchase order." />} />
          </CardContent></Card>

          {selectedPoId !== null && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card><CardContent className="space-y-3 p-5">
                <h3 className="font-semibold">Goods Receipts (GRN) — PO #{selectedPoId}</h3>
                <form
                  className="grid gap-2 sm:grid-cols-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await procApi.recordGoodsReceipt(selectedPoId, {
                        receivedQuantity: Number(grnQty) || 0,
                        deliveryChallan: grnChallan.trim() || undefined,
                        markFulfilled: true,
                        deliveryOutcome: 'DELIVERY_ON_TIME',
                      });
                      setGrns(await procApi.getGoodsReceipts(selectedPoId));
                    }, 'Goods receipt recorded and PO fulfilled.');
                  }}
                >
                  <Input type="number" placeholder="Received qty" required value={grnQty} onChange={(e) => setGrnQty(e.target.value)} />
                  <Input placeholder="Challan / LR #" value={grnChallan} onChange={(e) => setGrnChallan(e.target.value)} />
                  <Button type="submit" disabled={busy}>Record GRN</Button>
                </form>
                {grns.map((g) => (
                  <div key={g.id} className="rounded border border-slate-200 p-2 text-sm">
                    <strong>{g.grnNumber}</strong> · {g.status} · Received {g.receivedQuantity} (Rejected {g.rejectedQuantity})
                  </div>
                ))}
              </CardContent></Card>

              <Card><CardContent className="space-y-3 p-5">
                <h3 className="font-semibold">Supplier Invoices & Payment Vouchers</h3>
                <form
                  className="grid gap-2 sm:grid-cols-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await procApi.recordInvoice(selectedPoId, {
                        invoiceNumber: invNo.trim(),
                        paymentVoucherRef: invVoucher.trim() || undefined,
                      });
                      setInvNo('');
                      setInvVoucher('');
                      setInvoices(await procApi.getInvoices(selectedPoId));
                    }, 'Supplier invoice recorded.');
                  }}
                >
                  <Input placeholder="Invoice # *" required value={invNo} onChange={(e) => setInvNo(e.target.value)} />
                  <Input placeholder="Voucher ref" value={invVoucher} onChange={(e) => setInvVoucher(e.target.value)} />
                  <Button type="submit" disabled={busy}>Record Invoice</Button>
                </form>
                {invoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded border border-slate-200 p-2 text-sm">
                    <span><strong>{inv.invoiceNumber}</strong> · {fmt(inv.totalAmount)} · {inv.status}</span>
                    {inv.status === 'PENDING' && (
                      <Button size="sm" variant="outline" onClick={() => void runAction(async () => {
                        await procApi.updateInvoiceStatus(inv.id, 'PAID', inv.paymentVoucherRef);
                        setInvoices(await procApi.getInvoices(selectedPoId));
                      }, 'Invoice marked paid.')}>Mark Paid</Button>
                    )}
                  </div>
                ))}
              </CardContent></Card>
            </div>
          )}
        </div>
      ) : tab === 'suppliers' ? (
        <div className="space-y-5">
          <Card><CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">Onboard Verified Supplier</h2>
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await procApi.createSupplier({
                    businessName: supName.trim(),
                    contactPerson: supContact.trim(),
                    mobile: supMobile.trim(),
                    city: supCity.trim(),
                    gstNumber: supGst.trim() || undefined,
                    address: supCity.trim(),
                    pincode: '500001',
                    categories: supCategory,
                  });
                  setSupName('');
                  setSupContact('');
                  setSupMobile('');
                  setSupGst('');
                }, 'Supplier onboarded and verified.');
              }}
            >
              <Input placeholder="Business name *" required value={supName} onChange={(e) => setSupName(e.target.value)} />
              <Input placeholder="Contact person *" required value={supContact} onChange={(e) => setSupContact(e.target.value)} />
              <Input placeholder="Mobile number *" required value={supMobile} onChange={(e) => setSupMobile(e.target.value)} />
              <Input placeholder="City *" required value={supCity} onChange={(e) => setSupCity(e.target.value)} />
              <Input placeholder="GSTIN" value={supGst} onChange={(e) => setSupGst(e.target.value)} />
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={supCategory} onChange={(e) => setSupCategory(e.target.value as ProcurementCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
              </select>
              <Button type="submit" disabled={busy}>Add Supplier</Button>
            </form>
          </CardContent></Card>

          <div className="grid gap-4 md:grid-cols-2">
            {suppliers.map((sup) => (
              <Card key={sup.id}><CardContent className="space-y-1 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{sup.businessName}</h3>
                  <Badge variant={sup.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>{sup.verificationStatus}</Badge>
                </div>
                <p className="text-sm text-slate-600">{sup.city || '—'} · {sup.contactPerson} · {sup.mobile}</p>
                <p className="text-xs text-slate-500">On-time {sup.onTimeRate}% · Fulfilment {sup.fulfillmentRate}% · Orders {sup.totalOrders}</p>
                {sup.verificationStatus !== 'VERIFIED' && (
                  <Button size="sm" className="mt-2" onClick={() => void runAction(() => procApi.verifySupplier(sup.id).then(() => undefined), 'Supplier verified.')}>Verify</Button>
                )}
              </CardContent></Card>
            ))}
          </div>

          {leaderboard.length > 0 && (
            <Card><CardContent className="space-y-2 p-5">
              <h3 className="font-semibold">Supplier Reliability Leaderboard</h3>
              {leaderboard.map((l) => (
                <div key={l.supplierId} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                  <span><strong>{l.supplierName}</strong> ({l.totalDeliveries} deliveries, {l.onTimeRate}% on-time)</span>
                  <Badge variant={l.tier === 'EXCELLENT' || l.tier === 'GOOD' ? 'success' : 'warning'}>{l.reliabilityScore}/100 · {l.tier}</Badge>
                </div>
              ))}
            </CardContent></Card>
          )}
        </div>
      ) : tab === 'calendar' ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Total savings" value={countOf(problems, fmt(savings?.totalSavings), 'savings')} icon="savings" iconTone="success" />
            <MetricCard label="Total spend" value={countOf(problems, fmt(savings?.totalSpend), 'savings')} icon="payments" iconTone="info" />
            <MetricCard label="Savings rate" value={countOf(problems, `${savings?.savingsRate ?? 0}%`, 'savings')} icon="percent" iconTone="primary" />
          </div>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Schedule Recurring Purchase Calendar Item</h2>
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                const due = daysFromNow(7);
                void runAction(async () => {
                  await procApi.createCalendarEntry({
                    title: calTitle.trim(),
                    category: calCategory,
                    frequency: calFreq,
                    unit: 'units',
                    quantity: Number(calQty) || 1,
                    estimatedBudget: calBudget ? Number(calBudget) : undefined,
                    nextDueDate: due,
                  });
                  setCalTitle('');
                  setCalBudget('');
                }, 'Calendar schedule created.');
              }}
            >
              <Input placeholder="Item / service title *" required value={calTitle} onChange={(e) => setCalTitle(e.target.value)} />
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={calCategory} onChange={(e) => setCalCategory(e.target.value as ProcurementCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
              </select>
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={calFreq} onChange={(e) => setCalFreq(e.target.value as PurchaseCalendarFrequency)}>
                {FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <Input type="number" placeholder="Quantity" value={calQty} onChange={(e) => setCalQty(e.target.value)} />
              <Input type="number" placeholder="Est. budget (₹)" value={calBudget} onChange={(e) => setCalBudget(e.target.value)} />
              <Button type="submit" disabled={busy}>Add Schedule</Button>
            </form>
          </CardContent></Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardContent className="space-y-2 p-5">
              <h3 className="font-semibold">Purchase Calendar ({calendar.length})</h3>
              {calendar.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-medium">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.frequency} · {c.quantity} {c.unit} · Next due {c.nextDueDate}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void runAction(() => procApi.createRfqFromCalendar(c.id).then(() => undefined), 'RFQ created from calendar.')}>Create RFQ</Button>
                </div>
              ))}
            </CardContent></Card>

            <Card><CardContent className="space-y-2 p-5">
              <h3 className="font-semibold">Smart Reorder Suggestions ({reorders.length})</h3>
              {reorders.map((r) => (
                <div key={r.calendarEntryId} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-medium">{r.title}</p>
                    <p className="text-xs text-slate-500">Due {r.nextDueDate} · {r.quantity} {r.unit}</p>
                  </div>
                  <Badge variant={r.urgency === 'OVERDUE' || r.urgency === 'URGENT' ? 'danger' : 'warning'}>{r.urgency}</Badge>
                </div>
              ))}
            </CardContent></Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {eligibility && (
            <Card><CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">MSME Finance Connect — Readiness Checklist</h2>
                <Badge variant={eligibility.ready ? 'success' : 'warning'}>{eligibility.ready ? 'Ready' : 'In Progress'}</Badge>
              </div>
              <p className="text-xs text-slate-600">Mana is a referral platform. Regulated lending partners independently review eligibility, terms, and approvals.</p>
              <ul className="space-y-1 pt-2 text-sm">
                {eligibility.checks.map((c, idx) => (
                  <li key={idx} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                    <span>{c.met ? '✓' : '○'} {c.label}</span>
                    <span className="text-xs text-slate-500">{c.detail}</span>
                  </li>
                ))}
              </ul>
            </CardContent></Card>
          )}

          <Card><CardContent className="space-y-3 p-5">
            <h3 className="font-semibold">Request Partner Callback / Finance Referral</h3>
            <form
              className="grid gap-3 sm:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await procApi.submitFinanceApplication({
                    productId: finProduct.toLowerCase().replaceAll(' ', '-'),
                    productTitle: finProduct,
                    partnerName: finPartner,
                    requestedAmount: finAmount ? Number(finAmount) : undefined,
                    gstNumber: finGst.trim() || undefined,
                  });
                  setFinAmount('');
                }, 'Finance referral submitted.');
              }}
            >
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={finProduct} onChange={(e) => setFinProduct(e.target.value)}>
                {['Invoice Financing', 'Supply Chain Finance', 'Working Capital Loan', 'GST-Backed Instant Credit'].map((p) => <option key={p}>{p}</option>)}
              </select>
              <select className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={finPartner} onChange={(e) => setFinPartner(e.target.value)}>
                {['KredX', 'Indifi', 'M1xchange', 'Vayana SCF'].map((p) => <option key={p}>{p}</option>)}
              </select>
              <Input type="number" placeholder="Amount (₹)" value={finAmount} onChange={(e) => setFinAmount(e.target.value)} />
              <Input placeholder="GSTIN (optional)" value={finGst} onChange={(e) => setFinGst(e.target.value)} />
              <Button className="sm:col-span-4 w-fit" type="submit" disabled={busy}>Submit Referral Request</Button>
            </form>
          </CardContent></Card>

          <Card><CardContent className="space-y-2 p-5">
            <h3 className="font-semibold">Tracked Applications ({financeApps.length})</h3>
            {financeApps.length === 0 ? <p className="text-sm text-slate-600">No finance referral requests yet.</p> : financeApps.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded border border-slate-200 p-3 text-sm">
                <div>
                  <p className="font-medium">{a.productTitle} · {a.partnerName}</p>
                  <p className="text-xs text-slate-500">{a.partnerReference || `#${a.id}`} · {a.requestedAmount ? fmt(a.requestedAmount) : 'Amount TBD'}</p>
                </div>
                <Badge>{a.status}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
