import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import {
  availableStockOf,
  buildRetailReceiptHtml,
  computeRetailBill,
  findProductByBarcode,
  isLowStock,
  type RetailOrderRecord,
  type RetailProductItem,
} from './lib/posHelpers';

interface Customer {
  id: number;
  name: string;
  phone?: string;
  email?: string;
}

interface Supplier {
  id: number;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
}

type Tab = 'register' | 'products' | 'purchasing' | 'customers' | 'history';
type TenderMethod = 'CASH' | 'UPI' | 'CARD' | 'KHATA';

const money = (value: number) => `₹${Number(value || 0).toFixed(2)}`;

function openReceiptPrintWindow(html: string): boolean {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    try {
      win.print();
    } catch {
      // Leave printable window open if auto-print is blocked.
    }
  }, 150);
  return true;
}

export default function RetailPosPage() {
  const [tab, setTab] = useState<Tab>('register');
  const [products, setProducts] = useState<RetailProductItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<RetailOrderRecord[]>([]);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Till state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<TenderMethod>('CASH');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [taxRatePercent, setTaxRatePercent] = useState('5');
  const [tenderedAmount, setTenderedAmount] = useState('');
  const [billNotes, setBillNotes] = useState('');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Product form
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [productBarcode, setProductBarcode] = useState('');
  const [productUnit, setProductUnit] = useState('pcs');
  const [productPrice, setProductPrice] = useState('');
  const [reorderLevel, setReorderLevel] = useState('10');

  // Purchasing form
  const [supplierId, setSupplierId] = useState('');
  const [purchaseQtys, setPurchaseQtys] = useState<Record<number, number>>({});
  const [purchaseCosts, setPurchaseCosts] = useState<Record<number, string>>({});

  // Customer form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const loads = trackLoads();
    const [pRows, cRows, sRows, oRows] = await Promise.all([
      loads.load('products', api.get<RetailProductItem[]>('/retail/products'), []),
      loads.load('customers', api.get<Customer[]>('/retail/customers'), []),
      loads.load('suppliers', api.get<Supplier[]>('/retail/suppliers'), []),
      loads.load('orders', api.get<RetailOrderRecord[]>('/retail/orders'), []),
    ]);
    setProducts(Array.isArray(pRows) ? pRows : []);
    setCustomers(Array.isArray(cRows) ? cRows : []);
    setSuppliers(Array.isArray(sRows) ? sRows : []);
    setOrders(Array.isArray(oRows) ? oRows : []);
    setProblems(loads.problems());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(products.map((p) => p.category || 'General')))],
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && (p.category || 'General') !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter]);

  const lowStockProducts = useMemo(() => products.filter(isLowStock), [products]);

  const cartLines = useMemo(
    () => products.filter((p) => (cart[p.id] ?? 0) > 0),
    [products, cart],
  );

  const billSummary = useMemo(
    () =>
      computeRetailBill({
        lines: cartLines.map((item) => ({ qty: cart[item.id] ?? 0, unitPrice: item.unitPrice })),
        discountPercent: Number(discountPercent) || 0,
        taxRatePercent: Number(taxRatePercent) || 0,
        tenderedAmount: tenderedAmount.trim() ? Number(tenderedAmount) : null,
      }),
    [cartLines, cart, discountPercent, taxRatePercent, tenderedAmount],
  );

  const addScannedOrFound = useCallback(
    (code: string): boolean => {
      const match = findProductByBarcode(products, code);
      if (!match) return false;
      setCart((prev) => ({ ...prev, [match.id]: (prev[match.id] ?? 0) + 1 }));
      setNotice(`Scanned ${match.name} (+1).`);
      return true;
    },
    [products],
  );

  useEffect(() => {
    if (!cameraOpen) return;
    let active = true;
    type DetectorCtor = new (opts?: { formats?: string[] }) => { detect(src: ImageBitmapSource): Promise<Array<{ rawValue?: string }>> };
    const ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!ctor || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera barcode scanning is unavailable in this browser; scan via USB keyboard-wedge barcode box or search.');
      setCameraOpen(false);
      return;
    }
    let stream: MediaStream | null = null;
    let raf: number | null = null;
    const detector = new ctor({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code'] });

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const tick = async () => {
          if (!active || !videoRef.current) return;
          try {
            const hits = await detector.detect(videoRef.current);
            const raw = hits[0]?.rawValue?.trim();
            if (raw) {
              setCameraOpen(false);
              if (!addScannedOrFound(raw)) {
                setSearch(raw);
                setError(`No product matched barcode "${raw}".`);
              }
              return;
            }
          } catch {
            // Keep scanning while camera warms up.
          }
          raf = window.requestAnimationFrame(() => void tick());
        };
        raf = window.requestAnimationFrame(() => void tick());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not open camera.');
        setCameraOpen(false);
      }
    })();

    return () => {
      active = false;
      if (raf != null) window.cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOpen, addScannedOrFound]);

  function addItem(productId: number) {
    setCart((prev) => ({ ...prev, [productId]: (prev[productId] ?? 0) + 1 }));
  }

  function stepItem(productId: number, delta: number) {
    setCart((prev) => {
      const next = (prev[productId] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  }

  async function submitSale(targetStatus: 'FULFILLED' | 'PENDING') {
    if (!cartLines.length) return;
    if (targetStatus === 'FULFILLED' && paymentMethod === 'KHATA' && !customerId) {
      setError('Select a registered customer before billing to Khata credit.');
      return;
    }
    const tenderedNum = tenderedAmount.trim() ? Number(tenderedAmount) : null;
    if (
      targetStatus === 'FULFILLED' &&
      paymentMethod === 'CASH' &&
      tenderedNum != null &&
      tenderedNum < billSummary.netPayable
    ) {
      setError('Cash tendered is less than Net Payable.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const order = await api.post<RetailOrderRecord>('/retail/orders', {
        type: 'SALES',
        partyId: customerId ? Number(customerId) : null,
        orderDate: new Date().toISOString().slice(0, 10),
        status: targetStatus,
        paymentMethod,
        paymentStatus: targetStatus === 'FULFILLED' && paymentMethod !== 'KHATA' ? 'PAID' : 'PENDING',
        discountPercent: Number(discountPercent) || 0,
        taxRatePercent: Number(taxRatePercent) || 0,
        tenderedAmount: tenderedNum,
        notes: billNotes.trim() || undefined,
        items: cartLines.map((item) => ({
          productId: item.id,
          productName: item.name,
          qty: cart[item.id],
          unitPrice: item.unitPrice,
        })),
      });

      setCart({});
      setTenderedAmount('');
      setBillNotes('');
      const opened = openReceiptPrintWindow(buildRetailReceiptHtml(order));
      setNotice(
        targetStatus === 'FULFILLED'
          ? `Sale ${order.code} completed (${money(order.total)}) and stock deducted.${opened ? '' : ' Allow popups to print receipt.'}`
          : `Sale ${order.code} saved as pending without deducting stock.`,
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitPurchase(event: FormEvent) {
    event.preventDefault();
    const lines = products.filter((p) => (purchaseQtys[p.id] ?? 0) > 0);
    if (!supplierId || !lines.length) {
      setError('Choose a supplier and at least one quantity.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await api.post<RetailOrderRecord>('/retail/orders', {
        type: 'PURCHASE',
        partyId: Number(supplierId),
        orderDate: new Date().toISOString().slice(0, 10),
        status: 'OPEN',
        items: lines.map((item) => ({
          productId: item.id,
          productName: item.name,
          qty: purchaseQtys[item.id],
          unitPrice: purchaseCosts[item.id] != null && purchaseCosts[item.id] !== '' ? Number(purchaseCosts[item.id]) : item.unitPrice,
        })),
      });
      setPurchaseQtys({});
      setNotice(`Purchase order ${created.code} created. Mark it received when stock arrives to increment inventory.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save purchase order.');
    } finally {
      setBusy(false);
    }
  }

  async function fulfillOrder(order: RetailOrderRecord) {
    setBusy(true);
    setError('');
    try {
      await api.put(`/retail/orders/${order.id}`, {
        type: order.type,
        partyId: order.partyId,
        orderDate: order.orderDate,
        status: 'FULFILLED',
        paymentMethod: order.paymentMethod || 'CASH',
        paymentStatus: 'PAID',
        discountPercent: order.discountPercent ?? 0,
        taxRatePercent: order.taxRatePercent ?? 0,
        items: order.items,
      });
      setNotice(
        order.type === 'PURCHASE'
          ? `${order.code} marked received and stock replenished.`
          : `${order.code} completed and stock deducted.`,
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update order.');
    } finally {
      setBusy(false);
    }
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!productName.trim() || !productPrice) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/retail/products', {
        name: productName.trim(),
        category: productCategory.trim() || 'General',
        barcode: productBarcode.trim() || undefined,
        unit: productUnit.trim() || 'pcs',
        unitPrice: Number(productPrice),
        reorderLevel: Number(reorderLevel) || 10,
      });
      setProductName('');
      setProductCategory('');
      setProductBarcode('');
      setProductPrice('');
      setNotice('Product added to retail catalogue.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add product.');
    } finally {
      setBusy(false);
    }
  }

  async function saveCustomer(event: FormEvent) {
    event.preventDefault();
    if (!customerName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/retail/customers', {
        name: customerName.trim(),
        phone: customerPhone.trim() || undefined,
        email: customerEmail.trim() || undefined,
      });
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setNotice('Customer saved.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save customer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Retail Counter POS"
        description="Barcode/search billing, GST & discount register, walk-in or customer checkout, receipt printing, and supplier receiving."
        actions={
          <div className="flex flex-wrap gap-2">
            {(['register', 'products', 'purchasing', 'customers', 'history'] as Tab[]).map((key) => (
              <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
                {key === 'register'
                  ? 'Register'
                  : key === 'products'
                    ? `Products (${products.length})`
                    : key === 'purchasing'
                      ? 'Purchasing'
                      : key === 'customers'
                        ? `Customers (${customers.length})`
                        : `Orders (${orders.length})`}
              </Button>
            ))}
          </div>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}
      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />

      {lowStockProducts.length > 0 ? (
        <NotificationBanner variant="warning">
          Low stock alert on {lowStockProducts.length} item(s): {lowStockProducts.slice(0, 5).map((p) => `${p.name} (${availableStockOf(p)} left)`).join(', ')}
        </NotificationBanner>
      ) : null}

      {loading ? <div className="grid min-h-48 place-items-center"><Spinner label="Loading retail POS" /></div> : null}

      {!loading && tab === 'register' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_390px]">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  aria-label="Search product or scan barcode"
                  placeholder="Scan barcode + Enter, or search name / category..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && search.trim()) {
                      event.preventDefault();
                      if (addScannedOrFound(search.trim())) {
                        setSearch('');
                      }
                    }
                  }}
                  className="max-w-sm"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => setCameraOpen((v) => !v)}>
                  {cameraOpen ? 'Close scanner' : 'Camera scan'}
                </Button>
                <Select aria-label="Category filter" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
                  {categories.map((cat) => <option key={cat} value={cat}>{cat === 'ALL' ? 'All categories' : cat}</option>)}
                </Select>
              </div>
              {cameraOpen ? (
                <div className="mt-3 overflow-hidden rounded-lg border-2 border-indigo-600 bg-black">
                  <video ref={videoRef} playsInline muted className="h-44 w-full object-cover" />
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((item) => {
                const avail = availableStockOf(item);
                const low = isLowStock(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addItem(item.id)}
                    className="flex flex-col justify-between rounded-xl border border-[var(--border)] p-4 text-left transition hover:border-[var(--primary)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[var(--foreground)]">{item.emoji ? `${item.emoji} ` : ''}{item.name}</div>
                        <div className="text-xs text-[var(--muted-foreground)]">
                          {item.category || 'General'}{item.barcode ? ` · ${item.barcode}` : ''}
                        </div>
                      </div>
                      <Badge variant={low ? 'warning' : 'default'}>{avail} {item.unit || 'pcs'}</Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-sm font-semibold">
                      <span className="font-mono">{money(item.unitPrice)}</span>
                      {cart[item.id] ? <Badge variant="primary">{cart[item.id]} in bill</Badge> : null}
                    </div>
                  </button>
                );
              })}
              {!filtered.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No matching products. Add products in the Products tab.</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Current Bill</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Select aria-label="Customer" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                <option value="">Walk-in customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${c.phone})` : ''}</option>)}
              </Select>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-[var(--muted-foreground)]" htmlFor="retail-tender">Payment Mode</label>
                  <Select id="retail-tender" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as TenderMethod)}>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                    <option value="KHATA">Khata Credit</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-[var(--muted-foreground)]" htmlFor="retail-gst">GST %</label>
                  <Input id="retail-gst" type="number" min="0" max="28" step="0.5" value={taxRatePercent} onChange={(e) => setTaxRatePercent(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-[var(--muted-foreground)]" htmlFor="retail-disc">Discount %</label>
                  <Input id="retail-disc" type="number" min="0" max="100" step="0.5" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
                </div>
                {paymentMethod === 'CASH' ? (
                  <div>
                    <label className="text-xs text-[var(--muted-foreground)]" htmlFor="retail-tendered">Cash Tendered</label>
                    <Input id="retail-tendered" type="number" min="0" step="0.01" placeholder={billSummary.netPayable.toFixed(2)} value={tenderedAmount} onChange={(e) => setTenderedAmount(e.target.value)} />
                  </div>
                ) : null}
              </div>

              <Input placeholder="Bill note / customer GSTIN (optional)" value={billNotes} onChange={(e) => setBillNotes(e.target.value)} />

              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                {cartLines.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.name}</div>
                      <div className="text-xs text-[var(--muted-foreground)]">{money(item.unitPrice)} × {cart[item.id]}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => stepItem(item.id, -1)}>-</Button>
                      <span className="w-7 text-center font-mono">{cart[item.id]}</span>
                      <Button size="sm" variant="outline" onClick={() => stepItem(item.id, 1)}>+</Button>
                    </div>
                  </div>
                ))}
                {!cartLines.length ? <p className="text-sm text-[var(--muted-foreground)]">Tap any product or scan a barcode to start a bill.</p> : null}
              </div>

              <div className="space-y-1 border-t border-[var(--border)] pt-3 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{money(billSummary.subtotal)}</span></div>
                {billSummary.discountAmount > 0 ? <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-mono">-{money(billSummary.discountAmount)}</span></div> : null}
                <div className="flex justify-between"><span>GST</span><span className="font-mono">{money(billSummary.taxAmount)}</span></div>
                <div className="flex justify-between text-base font-bold"><span>Net Payable</span><span className="font-mono">{money(billSummary.netPayable)}</span></div>
                {paymentMethod === 'CASH' && tenderedAmount.trim() && billSummary.changeAmount > 0 ? (
                  <div className="flex justify-between text-xs font-semibold text-indigo-700"><span>Return Change</span><span className="font-mono">{money(billSummary.changeAmount)}</span></div>
                ) : null}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button className="w-full" disabled={busy || !cartLines.length} loading={busy} onClick={() => void submitSale('FULFILLED')}>
                  Complete Sale
                </Button>
                <Button variant="outline" className="w-full" disabled={busy || !cartLines.length} onClick={() => void submitSale('PENDING')}>
                  Hold / Pending
                </Button>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Complete Sale marks the bill fulfilled, deducts stock, computes GST/discount, and opens an 80mm thermal receipt.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'products' ? (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card>
            <CardHeader><CardTitle>Add product</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={saveProduct}>
                <Input required placeholder="Product name *" value={productName} onChange={(e) => setProductName(e.target.value)} />
                <Input placeholder="Barcode / EAN (optional)" value={productBarcode} onChange={(e) => setProductBarcode(e.target.value)} />
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Category" value={productCategory} onChange={(e) => setProductCategory(e.target.value)} />
                  <Input placeholder="Unit (pcs/kg/L)" value={productUnit} onChange={(e) => setProductUnit(e.target.value)} />
                </div>
                <Input required type="number" min="0" step="0.01" placeholder="Selling price *" value={productPrice} onChange={(e) => setProductPrice(e.target.value)} />
                <Input type="number" min="0" step="1" placeholder="Reorder level" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
                <Button type="submit" disabled={busy} loading={busy} className="w-full">Save product</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Catalogue ({products.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {products.map((p) => {
                const avail = availableStockOf(p);
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div>
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-xs text-[var(--muted-foreground)]">
                        {p.category || 'General'}{p.barcode ? ` · Barcode: ${p.barcode}` : ''} · {avail} {p.unit || 'pcs'} in stock (reorder ≤ {p.reorderLevel})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isLowStock(p) ? <Badge variant="warning">Low Stock</Badge> : null}
                      <span className="font-mono font-semibold">{money(p.unitPrice)}</span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'purchasing' ? (
        <Card>
          <CardHeader><CardTitle>Purchase from supplier</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={submitPurchase}>
              <Select required aria-label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="max-w-sm">
                <option value="">Select supplier *</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <div className="grid gap-3 md:grid-cols-2">
                {products.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{item.name}</div>
                      <div className="text-xs text-[var(--muted-foreground)]">Stock: {availableStockOf(item)} · Retail: {money(item.unitPrice)}</div>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={`Cost ₹${item.unitPrice}`}
                      aria-label={`Unit cost for ${item.name}`}
                      value={purchaseCosts[item.id] ?? ''}
                      onChange={(e) => setPurchaseCosts({ ...purchaseCosts, [item.id]: e.target.value })}
                      className="w-28"
                    />
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Qty"
                      aria-label={`Purchase quantity for ${item.name}`}
                      value={purchaseQtys[item.id] ?? ''}
                      onChange={(e) => setPurchaseQtys({ ...purchaseQtys, [item.id]: Number(e.target.value) || 0 })}
                      className="w-20"
                    />
                  </div>
                ))}
              </div>
              <Button type="submit" disabled={busy || !supplierId} loading={busy}>Create purchase order (OPEN)</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'customers' ? (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card>
            <CardHeader><CardTitle>Add customer</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={saveCustomer}>
                <Input required placeholder="Customer name *" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <Input placeholder="Phone" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                <Input type="email" placeholder="Email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                <Button type="submit" disabled={busy} loading={busy} className="w-full">Save customer</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Customers ({customers.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {customers.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3 text-sm">
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-xs text-[var(--muted-foreground)]">{c.phone || c.email || '—'}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'history' ? (
        <Card>
          <CardHeader><CardTitle>Sales & Purchase Orders ({orders.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {orders.map((order) => (
              <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
                <div>
                  <div className="font-semibold">{order.code} · {order.type} · {order.partyName || 'Walk-in Customer'}</div>
                  <div className="text-xs text-[var(--muted-foreground)]">
                    {order.orderDate} · {order.items.length} line(s) · {order.paymentMethod || '—'} ({order.paymentStatus || order.status})
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={order.status === 'FULFILLED' ? 'success' : 'warning'}>{order.status}</Badge>
                  <span className="font-mono font-semibold">{money(order.total)}</span>
                  <Button size="sm" variant="outline" onClick={() => openReceiptPrintWindow(buildRetailReceiptHtml(order))}>
                    Print
                  </Button>
                  {order.status !== 'FULFILLED' ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void fulfillOrder(order)}>
                      {order.type === 'PURCHASE' ? 'Mark received' : 'Complete & deduct'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
            {!orders.length ? <p className="text-sm text-[var(--muted-foreground)]">No retail orders recorded yet.</p> : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
