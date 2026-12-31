import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type Product = { id: number; name: string; emoji?: string; category?: string; unitPrice: number; reorderLevel?: number; unitsOrdered?: number; unitsSold?: number };
type Customer = { id: number; name: string; email?: string; phone?: string };
type Supplier = { id: number; name: string; contactPerson?: string; email?: string; phone?: string };
type OrderLine = { productId: number; productName: string; qty: number; unitPrice: number };
type Order = { id: number; code: string; type: 'SALES' | 'PURCHASE'; status: string; orderDate: string; partyId?: number; partyName?: string; total: number; items: OrderLine[] };
type Tab = 'register' | 'products' | 'purchasing' | 'customers';

const money = (value: number) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const listOf = <T,>(value: unknown): T[] => Array.isArray(value) ? value as T[] : [];

function receiptWindow(order: Partial<Order>, lines: Array<{ name: string; qty: number; unitPrice: number }>, customer: string, target?: Window | null) {
  const receipt = target ?? window.open('', '_blank', 'width=420,height=640');
  if (!receipt) return;
  const doc = receipt.document;
  doc.title = `Receipt ${order.code || ''}`;
  const style = doc.createElement('style');
  style.textContent = 'body{font:14px Arial,sans-serif;max-width:340px;margin:24px auto;color:#111}h1{font-size:20px;text-align:center}.muted{color:#666;font-size:12px}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed #bbb}.total{font-size:18px;font-weight:bold;border-top:2px solid #111;margin-top:10px;padding-top:12px}';
  doc.head.append(style);
  const root = doc.createElement('main');
  const heading = doc.createElement('h1'); heading.textContent = 'Retail sale receipt'; root.append(heading);
  const meta = doc.createElement('p'); meta.className = 'muted'; meta.textContent = `${order.code || 'Sale'} · ${new Date().toLocaleString()} · ${customer}`; root.append(meta);
  for (const line of lines) {
    const row = doc.createElement('div'); row.className = 'row';
    const name = doc.createElement('span'); name.textContent = `${line.qty} × ${line.name}`;
    const amount = doc.createElement('span'); amount.textContent = money(line.unitPrice * line.qty);
    row.append(name, amount); root.append(row);
  }
  const total = doc.createElement('div'); total.className = 'row total';
  const label = doc.createElement('span'); label.textContent = 'Total';
  const amount = doc.createElement('span'); amount.textContent = money(Number(order.total ?? lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0)));
  total.append(label, amount); root.append(total);
  const note = doc.createElement('p'); note.className = 'muted'; note.textContent = 'Tax and payment method were not recorded by the current retail service.'; root.append(note);
  doc.body.replaceChildren(root); doc.close(); receipt.focus(); window.setTimeout(() => receipt.print(), 150);
}

export default function RetailPosPage() {
  const [tab, setTab] = useState<Tab>('register');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [customerId, setCustomerId] = useState('');
  const [productDraft, setProductDraft] = useState({ name: '', category: '', emoji: '📦', unitPrice: '', reorderLevel: '5' });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [customerDraft, setCustomerDraft] = useState({ name: '', phone: '', email: '' });
  const [supplierDraft, setSupplierDraft] = useState({ name: '', contactPerson: '', phone: '', email: '' });
  const [supplierId, setSupplierId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState<Record<number, number>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      api.get<unknown>('/retail/products'),
      api.get<unknown>('/retail/customers'),
      api.get<unknown>('/retail/suppliers'),
      api.get<unknown>('/retail/orders'),
    ]);
    setProducts(results[0].status === 'fulfilled' ? listOf<Product>(results[0].value) : []);
    setCustomers(results[1].status === 'fulfilled' ? listOf<Customer>(results[1].value) : []);
    setSuppliers(results[2].status === 'fulfilled' ? listOf<Supplier>(results[2].value) : []);
    setOrders(results[3].status === 'fulfilled' ? listOf<Order>(results[3].value) : []);
    const failed = results.filter((result) => result.status === 'rejected');
    if (failed.length === results.length) setNotice({ variant: 'error', text: 'Retail data could not be loaded. Check your connection and access, then retry.' });
    setLoading(false);
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const categories = useMemo(() => ['All', ...new Set(products.map((item) => item.category).filter((value): value is string => Boolean(value)))], [products]);
  const filtered = useMemo(() => products.filter((item) =>
    (category === 'All' || item.category === category)
    && `${item.name} ${item.category ?? ''}`.toLowerCase().includes(query.toLowerCase())), [products, category, query]);
  const cartLines = products.filter((item) => (cart[item.id] ?? 0) > 0);
  const cartTotal = cartLines.reduce((sum, item) => sum + item.unitPrice * cart[item.id], 0);
  const sales = orders.filter((order) => order.type === 'SALES');
  const purchases = orders.filter((order) => order.type === 'PURCHASE');
  const lowStock = products.filter((item) => Math.max(0, (item.unitsOrdered ?? 0) - (item.unitsSold ?? 0)) <= (item.reorderLevel ?? 0)).length;

  async function run<T = unknown>(message: string, work: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setNotice(null);
    try {
      const result = await work();
      await loadAll();
      setNotice({ variant: 'success', text: message });
      return result;
    } catch (error) {
      setNotice({ variant: 'error', text: error instanceof Error ? error.message : 'The change could not be saved.' });
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(productDraft.unitPrice);
    if (!productDraft.name.trim() || !Number.isFinite(price) || price < 0) return;
    const draft = { ...productDraft, unitPrice: price, reorderLevel: Number(productDraft.reorderLevel) || 0 };
    void run(editingProductId ? 'Product updated.' : 'Product added to the retail catalogue.', async () => {
      if (editingProductId) await api.put(`/retail/products/${editingProductId}`, draft);
      else await api.post('/retail/products', draft);
      setProductDraft({ name: '', category: '', emoji: '📦', unitPrice: '', reorderLevel: '5' });
      setEditingProductId(null);
    });
  }

  function editProduct(product: Product) {
    setEditingProductId(product.id);
    setProductDraft({ name: product.name, category: product.category ?? '', emoji: product.emoji ?? '📦', unitPrice: String(product.unitPrice), reorderLevel: String(product.reorderLevel ?? 0) });
    setTab('products');
  }

  function submitCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerDraft.name.trim()) return;
    void run('Customer saved.', async () => {
      const customer = await api.post<Customer>('/retail/customers', customerDraft);
      setCustomerDraft({ name: '', phone: '', email: '' });
      if (customer?.id) setCustomerId(String(customer.id));
    });
  }

  function submitSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supplierDraft.name.trim()) return;
    void run('Supplier saved.', async () => {
      const supplier = await api.post<Supplier>('/retail/suppliers', supplierDraft);
      setSupplierDraft({ name: '', contactPerson: '', phone: '', email: '' });
      if (supplier?.id) setSupplierId(String(supplier.id));
    });
  }

  async function checkout() {
    if (!cartLines.length) return;
    const lines = cartLines.map((item) => ({ name: item.name, qty: cart[item.id], unitPrice: item.unitPrice }));
    const customerName = customers.find((customer) => String(customer.id) === customerId)?.name || 'Walk-in customer';
    const printTarget = window.open('', '_blank', 'width=420,height=640');
    const savedOrder = await run('Sale recorded and stock counters updated.', async () => {
      const order = await api.post<Order>('/retail/orders', {
        type: 'SALES', partyId: customerId ? Number(customerId) : null,
        orderDate: new Date().toISOString().slice(0, 10), status: 'PENDING',
        items: cartLines.map((item) => ({ productId: item.id, productName: item.name, qty: cart[item.id], unitPrice: item.unitPrice })),
      });
      setCart({});
      return order;
    });
    if (savedOrder) receiptWindow(savedOrder, lines, customerName, printTarget);
    else printTarget?.close();
  }

  function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lines = products.filter((item) => (purchaseQty[item.id] ?? 0) > 0);
    if (!supplierId || !lines.length) return;
    void run('Purchase received and stock counters updated.', async () => {
      await api.post('/retail/orders', {
        type: 'PURCHASE', partyId: Number(supplierId),
        orderDate: new Date().toISOString().slice(0, 10), status: 'FULFILLED',
        items: lines.map((item) => ({ productId: item.id, productName: item.name, qty: purchaseQty[item.id], unitPrice: item.unitPrice })),
      });
      setPurchaseQty({});
    });
  }

  function receivePurchase(order: Order) {
    void run(`${order.code} received and stock counters updated.`, () => api.put(`/retail/orders/${order.id}`, {
      type: 'PURCHASE', partyId: order.partyId, orderDate: order.orderDate, status: 'FULFILLED',
      items: order.items.map((item) => ({ productId: item.productId, productName: item.productName, qty: item.qty, unitPrice: item.unitPrice })),
    }));
  }

  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading retail register" /></div>;

  return <div className="space-y-6">
    <PageHeader title="Retail POS" description="Run counter sales, manage the bill-ready catalogue, and record supplier restocking." actions={<Button variant="outline" onClick={() => void loadAll()}>Refresh</Button>} />
    {notice ? <NotificationBanner variant={notice.variant} title={notice.variant === 'error' ? 'Retail workspace' : undefined}>{notice.text}</NotificationBanner> : null}
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><CardContent className="p-4"><div className="text-sm text-[var(--muted-foreground)]">Catalogue items</div><div className="mt-1 text-2xl font-bold">{products.length}</div></CardContent></Card>
      <Card><CardContent className="p-4"><div className="text-sm text-[var(--muted-foreground)]">Sales recorded</div><div className="mt-1 text-2xl font-bold">{sales.length}</div></CardContent></Card>
      <Card><CardContent className="p-4"><div className="text-sm text-[var(--muted-foreground)]">At reorder level</div><div className="mt-1 text-2xl font-bold">{lowStock}</div></CardContent></Card>
    </div>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Retail workspaces">
      {([['register', 'Register'], ['products', 'Products'], ['purchasing', 'Purchasing'], ['customers', 'Customers']] as const).map(([id, label]) => <Button key={id} role="tab" aria-selected={tab === id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>)}
    </div>

    {tab === 'register' ? <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)]">
      <Card><CardHeader><CardTitle>Find items</CardTitle></CardHeader><CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]"><Input aria-label="Search products" placeholder="Search products or categories" value={query} onChange={(event) => setQuery(event.target.value)} /><Select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</Select></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((item) => <button key={item.id} type="button" onClick={() => setCart((current) => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }))} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-left transition hover:border-[var(--primary)] hover:shadow-sm"><div className="text-2xl">{item.emoji || '📦'}</div><div className="mt-2 font-semibold">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">{item.category || 'Uncategorized'}</div><div className="mt-3 flex items-center justify-between"><strong>{money(item.unitPrice)}</strong><span className="text-xs text-[var(--primary)]">Add to bill</span></div></button>)}</div>
        {!filtered.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No matching products. Add products from the Products tab.</p> : null}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Current bill</CardTitle></CardHeader><CardContent className="space-y-4">
        <Select aria-label="Customer (optional)" value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Walk-in customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</Select>
        <div className="divide-y divide-[var(--border)]">{cartLines.map((item) => <div key={item.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">{money(item.unitPrice)} each</div></div><div className="flex items-center gap-2"><Button size="icon" variant="outline" aria-label={`Decrease ${item.name}`} onClick={() => setCart((current) => ({ ...current, [item.id]: Math.max(0, (current[item.id] ?? 0) - 1) }))}>−</Button><span className="w-5 text-center text-sm">{cart[item.id]}</span><Button size="icon" variant="outline" aria-label={`Increase ${item.name}`} onClick={() => setCart((current) => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }))}>+</Button></div><strong className="w-20 text-right text-sm">{money(item.unitPrice * cart[item.id])}</strong></div>)}</div>
        {!cartLines.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">Choose an item to start a bill.</p> : null}
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-4"><span className="font-semibold">Total</span><span className="text-xl font-bold">{money(cartTotal)}</span></div>
        <Button className="w-full" size="lg" disabled={busy || !cartLines.length} loading={busy} onClick={checkout}>Complete sale</Button>
        <p className="text-xs text-[var(--muted-foreground)]">Completing a sale records it as fulfilled and updates product sales counters. Tax, tender, receipt printing and barcode/scale inputs are not supported by the current retail API.</p>
      </CardContent></Card>
    </div> : null}

    {tab === 'products' ? <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <Card><CardHeader><CardTitle>{editingProductId ? 'Edit product' : 'Add a product'}</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={submitProduct}><Input required placeholder="Product name" value={productDraft.name} onChange={(event) => setProductDraft({ ...productDraft, name: event.target.value })} /><div className="grid grid-cols-2 gap-3"><Input placeholder="Category" value={productDraft.category} onChange={(event) => setProductDraft({ ...productDraft, category: event.target.value })} /><Input aria-label="Emoji" placeholder="Emoji" value={productDraft.emoji} onChange={(event) => setProductDraft({ ...productDraft, emoji: event.target.value })} /></div><Input required min="0" step="0.01" type="number" placeholder="Unit price (₹)" value={productDraft.unitPrice} onChange={(event) => setProductDraft({ ...productDraft, unitPrice: event.target.value })} /><label className="block text-sm">Reorder level<Input min="0" type="number" value={productDraft.reorderLevel} onChange={(event) => setProductDraft({ ...productDraft, reorderLevel: event.target.value })} /></label><Button className="w-full" type="submit" disabled={busy} loading={busy}>{editingProductId ? 'Update product' : 'Save product'}</Button>{editingProductId ? <Button className="w-full" type="button" variant="ghost" onClick={() => { setEditingProductId(null); setProductDraft({ name: '', category: '', emoji: '📦', unitPrice: '', reorderLevel: '5' }); }}>Cancel edit</Button> : null}</form></CardContent></Card>
      <Card><CardHeader><CardTitle>Catalogue & stock counters</CardTitle></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]"><th className="py-2">Product</th><th>Category</th><th>Price</th><th>Ordered</th><th>Sold</th><th>Approx. on hand</th><th /></tr></thead><tbody>{products.map((item) => { const onHand = Math.max(0, (item.unitsOrdered ?? 0) - (item.unitsSold ?? 0)); return <tr key={item.id} className="border-b border-[var(--border)] last:border-0"><td className="py-3 font-medium">{item.emoji || '📦'} {item.name}</td><td>{item.category || '—'}</td><td>{money(item.unitPrice)}</td><td>{item.unitsOrdered ?? 0}</td><td>{item.unitsSold ?? 0}</td><td>{onHand <= (item.reorderLevel ?? 0) ? <Badge variant="warning">{onHand} · reorder</Badge> : onHand}</td><td><Button size="sm" variant="outline" onClick={() => editProduct(item)}>Edit</Button></td></tr>; })}</tbody></table>{!products.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No products yet.</p> : null}</div></CardContent></Card>
    </div> : null}

    {tab === 'purchasing' ? <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_360px]">
      <Card><CardHeader><CardTitle>Create a supplier purchase order</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={submitPurchase}><Select required aria-label="Supplier" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Select supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</Select><div className="space-y-2">{products.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3"><div className="min-w-0 flex-1"><div className="font-medium">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">Uses current item price {money(item.unitPrice)}</div></div><Input aria-label={`Quantity for ${item.name}`} className="w-24" type="number" min="0" step="1" value={purchaseQty[item.id] ?? ''} onChange={(event) => setPurchaseQty({ ...purchaseQty, [item.id]: Number(event.target.value) || 0 })} /></div>)}</div><Button type="submit" disabled={busy || !supplierId || !Object.values(purchaseQty).some((qty) => qty > 0)} loading={busy}>Create purchase order</Button></form></CardContent></Card>
      <Card><CardHeader><CardTitle>Suppliers</CardTitle></CardHeader><CardContent className="space-y-3"><form className="space-y-3" onSubmit={submitSupplier}><Input required placeholder="Supplier name" value={supplierDraft.name} onChange={(event) => setSupplierDraft({ ...supplierDraft, name: event.target.value })} /><Input placeholder="Contact person" value={supplierDraft.contactPerson} onChange={(event) => setSupplierDraft({ ...supplierDraft, contactPerson: event.target.value })} /><Input placeholder="Phone" value={supplierDraft.phone} onChange={(event) => setSupplierDraft({ ...supplierDraft, phone: event.target.value })} /><Input placeholder="Email" type="email" value={supplierDraft.email} onChange={(event) => setSupplierDraft({ ...supplierDraft, email: event.target.value })} /><Button type="submit" variant="outline" disabled={busy} loading={busy}>Add supplier</Button></form><div className="border-t border-[var(--border)] pt-3">{suppliers.length ? suppliers.map((supplier) => <div key={supplier.id} className="py-2 text-sm"><div className="font-semibold">{supplier.name}</div><div className="text-xs text-[var(--muted-foreground)]">{supplier.phone || supplier.email || 'No contact details'}</div></div>) : <p className="text-sm text-[var(--muted-foreground)]">No suppliers saved yet.</p>}</div></CardContent></Card>
    </div> : null}

    {tab === 'customers' ? <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <Card><CardHeader><CardTitle>Add a customer</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={submitCustomer}><Input required placeholder="Customer name" value={customerDraft.name} onChange={(event) => setCustomerDraft({ ...customerDraft, name: event.target.value })} /><Input placeholder="Phone" value={customerDraft.phone} onChange={(event) => setCustomerDraft({ ...customerDraft, phone: event.target.value })} /><Input type="email" placeholder="Email" value={customerDraft.email} onChange={(event) => setCustomerDraft({ ...customerDraft, email: event.target.value })} /><Button className="w-full" type="submit" disabled={busy} loading={busy}>Save customer</Button></form></CardContent></Card>
      <Card><CardHeader><CardTitle>Recent retail sales</CardTitle></CardHeader><CardContent><div className="space-y-2">{sales.slice(0, 20).map((order) => <div key={order.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] p-3"><div className="min-w-0 flex-1"><div className="font-semibold">{order.code} <span className="font-normal text-[var(--muted-foreground)]">· {order.partyName || 'Walk-in customer'}</span></div><div className="text-xs text-[var(--muted-foreground)]">{order.orderDate} · {order.items?.length ?? 0} items</div></div><Badge variant="success">{order.status}</Badge><strong>{money(order.total)}</strong></div>)}</div>{!sales.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No retail sales recorded yet.</p> : null}</CardContent></Card>
    </div> : null}
    {tab !== 'customers' && tab !== 'register' ? <Card className="mt-4"><CardHeader><CardTitle>Recent purchase orders</CardTitle></CardHeader><CardContent><div className="space-y-2">{purchases.slice(0, 10).map((order) => <div key={order.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] p-3"><div className="min-w-0 flex-1"><div className="font-semibold">{order.code} · {order.partyName || 'Supplier'}</div><div className="text-xs text-[var(--muted-foreground)]">{order.orderDate} · {order.items?.length ?? 0} products</div></div><Badge variant={order.status === 'FULFILLED' ? 'success' : 'warning'}>{order.status}</Badge><strong>{money(order.total)}</strong>{order.status !== 'FULFILLED' ? <Button size="sm" disabled={busy} onClick={() => receivePurchase(order)}>Mark received</Button> : null}</div>)}</div>{!purchases.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No purchase orders recorded.</p> : null}</CardContent></Card> : null}
  </div>;
}
