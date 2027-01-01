import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ManaApiError } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { buildKitchenTicketHtml, buildRestaurantBillHtml, computeRetailBill, type RestaurantOrderView } from './lib/posHelpers';

interface Restaurant {
  id: number;
  name: string;
  description?: string;
  cuisineType?: string;
  address?: string;
  phone?: string;
  status?: string;
}

interface MenuCategory {
  id: number;
  name: string;
}

interface MenuItem {
  id: number;
  name: string;
  description?: string;
  price: number;
  isVeg?: boolean;
  isAvailable?: boolean;
  isCombo?: boolean;
}

type Tab = 'register' | 'kds' | 'orders' | 'menu';
type SettlementMethod = 'CASH' | 'UPI' | 'CARD' | 'FLAT_TAB' | 'SPLIT';

const TABLES = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'PATIO-1', 'PATIO-2'];
const money = (value: number) => `₹${Number(value || 0).toFixed(2)}`;

function openPrintPopup(html: string): boolean {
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

export default function RestaurantOpsPage() {
  const [tab, setTab] = useState<Tab>('register');
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<RestaurantOrderView[]>([]);
  const [kdsOrders, setKdsOrders] = useState<RestaurantOrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Setup state
  const [restName, setRestName] = useState('');
  const [restCuisine, setRestCuisine] = useState('INDIAN');
  const [restAddress, setRestAddress] = useState('');
  const [restPhone, setRestPhone] = useState('');

  // Menu form
  const [categoryName, setCategoryName] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemVeg, setItemVeg] = useState(true);
  const [itemCombo, setItemCombo] = useState(false);

  // Order entry state
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('DINE_IN');
  const [tableNumber, setTableNumber] = useState('T1');
  const [kitchenNote, setKitchenNote] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [gstPercent, setGstPercent] = useState('5');
  const [paymentChoice, setPaymentChoice] = useState<'PENDING' | 'CASH' | 'UPI' | 'CARD' | 'FLAT_TAB'>('PENDING');
  const [orderCart, setOrderCart] = useState<Record<number, number>>({});
  const [prepMinutes, setPrepMinutes] = useState('20');
  const [rejectReason, setRejectReason] = useState('Kitchen busy / out of stock');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setLoadFailed(false);
    try {
      let current: Restaurant | null = null;
      try {
        current = await api.get<Restaurant>('/food/restaurants/mine');
      } catch (err) {
        if (err instanceof ManaApiError && err.status === 404) {
          setRestaurant(null);
          return;
        }
        setLoadFailed(true);
        setError(err instanceof Error ? err.message : 'Unable to load restaurant profile.');
        return;
      }

      setRestaurant(current);
      const [catRes, menuRes, ordRes, kdsRes] = await Promise.allSettled([
        api.get<MenuCategory[]>(`/food/restaurants/${current.id}/categories`),
        api.get<{ content?: MenuItem[] } | MenuItem[]>(`/food/restaurants/${current.id}/menu?page=0&size=100`),
        api.get<{ content?: RestaurantOrderView[] } | RestaurantOrderView[]>(`/food/orders/provider?restaurantId=${current.id}&page=0&size=50`),
        api.get<RestaurantOrderView[]>(`/food/kds/orders?restaurantId=${current.id}`),
      ]);

      setCategories(catRes.status === 'fulfilled' && Array.isArray(catRes.value) ? catRes.value : []);
      if (menuRes.status === 'fulfilled') {
        const val = menuRes.value;
        setItems(Array.isArray(val) ? val : Array.isArray(val?.content) ? val.content : []);
      } else {
        setItems([]);
      }
      if (ordRes.status === 'fulfilled') {
        const val = ordRes.value;
        setOrders(Array.isArray(val) ? val : Array.isArray(val?.content) ? val.content : []);
      } else {
        setOrders([]);
      }
      setKdsOrders(kdsRes.status === 'fulfilled' && Array.isArray(kdsRes.value) ? kdsRes.value : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedItems = useMemo(
    () => items.filter((i) => (orderCart[i.id] ?? 0) > 0),
    [items, orderCart],
  );

  const previewBill = useMemo(
    () =>
      computeRetailBill({
        lines: selectedItems.map((item) => ({ qty: orderCart[item.id] ?? 0, unitPrice: Number(item.price || 0) })),
        discountPercent: Number(discountPercent) || 0,
        taxRatePercent: Number(gstPercent) || 0,
      }),
    [selectedItems, orderCart, discountPercent, gstPercent],
  );

  async function createRestaurant(event: FormEvent) {
    event.preventDefault();
    if (!restName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/food/restaurants', {
        name: restName.trim(),
        cuisineType: restCuisine,
        address: restAddress.trim() || 'Community Clubhouse',
        phone: restPhone.trim() || undefined,
      });
      setNotice('Restaurant outlet created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create restaurant.');
    } finally {
      setBusy(false);
    }
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    if (!restaurant || !categoryName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/food/restaurants/${restaurant.id}/categories`, { name: categoryName.trim() });
      setCategoryName('');
      setNotice('Menu category added.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add category.');
    } finally {
      setBusy(false);
    }
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    if (!restaurant || !itemName.trim() || !itemPrice) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/food/restaurants/${restaurant.id}/menu`, {
        name: itemName.trim(),
        description: itemDesc.trim() || undefined,
        price: Number(itemPrice),
        isVeg: itemVeg,
        isAvailable: true,
        isCombo: itemCombo,
      });
      setItemName('');
      setItemDesc('');
      setItemPrice('');
      setNotice('Dish added to menu.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add dish.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailability(item: MenuItem) {
    if (!restaurant) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(`/food/restaurants/${restaurant.id}/menu/items/${item.id}/availability?available=${item.isAvailable === false}`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update availability.');
    } finally {
      setBusy(false);
    }
  }

  async function submitQuickOrder(event: FormEvent) {
    event.preventDefault();
    if (!restaurant) return;
    if (!selectedItems.length) {
      setError('Select at least one dish to create an order.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const paidNow = paymentChoice !== 'PENDING';
      const created = await api.post<RestaurantOrderView>('/food/orders', {
        restaurantId: restaurant.id,
        orderType,
        tableNumber: orderType === 'DINE_IN' ? tableNumber : undefined,
        paymentMethod: paymentChoice,
        paidNow,
        discountPercent: Number(discountPercent) || 0,
        gstPercent: Number(gstPercent) || 0,
        notes: kitchenNote.trim() || undefined,
        items: selectedItems.map((i) => ({ itemId: i.id, quantity: orderCart[i.id] })),
      });
      setOrderCart({});
      setKitchenNote('');
      openPrintPopup(buildKitchenTicketHtml(created, restaurant.name));
      setNotice(`KOT ${created.orderNumber || `#${created.id}`} created (${money(created.totalAmount ?? previewBill.netPayable)}).`);
      setTab('kds');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create order.');
    } finally {
      setBusy(false);
    }
  }

  async function runKdsAction(orderId: number, action: 'accept' | 'ready' | 'reject') {
    setBusy(true);
    setError('');
    try {
      if (action === 'accept') {
        await api.post(`/food/kds/orders/${orderId}/accept?prepMinutes=${Number(prepMinutes) || 20}`, {});
        setNotice(`Order #${orderId} sent to kitchen (${Number(prepMinutes) || 20} mins).`);
      } else if (action === 'ready') {
        await api.post(`/food/kds/orders/${orderId}/ready`, {});
        setNotice(`Order #${orderId} marked READY for pickup/serving.`);
      } else {
        await api.post(`/food/kds/orders/${orderId}/reject`, { reason: rejectReason.trim() || 'KITCHEN_REJECTED' });
        setNotice(`Order #${orderId} rejected by kitchen.`);
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete KDS action.');
    } finally {
      setBusy(false);
    }
  }

  async function settleOrder(orderId: number, method: SettlementMethod) {
    setBusy(true);
    setError('');
    try {
      await api.post(`/food/orders/${orderId}/settle`, { paymentMethod: method });
      setNotice(`Order #${orderId} settled via ${method}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not settle payment.');
    } finally {
      setBusy(false);
    }
  }

  async function advanceStatus(orderId: number, status: string) {
    setBusy(true);
    setError('');
    try {
      await api.patch(`/food/orders/${orderId}/status?status=${encodeURIComponent(status)}`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading restaurant POS & KDS" /></div>;

  if (loadFailed) {
    return (
      <div className="space-y-4">
        <PageHeader title="Restaurant POS & KDS" description="Could not verify outlet status." actions={<Button size="sm" onClick={() => void load()}>Retry</Button>} />
        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Restaurant Setup" description="Register your restaurant or clubhouse outlet before taking dine-in or takeaway tickets." />
        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
        <Card className="max-w-lg">
          <CardHeader><CardTitle>Create outlet</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={createRestaurant}>
              <Input required placeholder="Outlet name *" value={restName} onChange={(e) => setRestName(e.target.value)} />
              <Select value={restCuisine} onChange={(e) => setRestCuisine(e.target.value)}>
                <option value="INDIAN">Indian</option>
                <option value="CONTINENTAL">Continental</option>
                <option value="ASIAN">Asian</option>
                <option value="BAKERY">Bakery & Cafe</option>
                <option value="CATERING">Catering</option>
              </Select>
              <Input placeholder="Outlet address" value={restAddress} onChange={(e) => setRestAddress(e.target.value)} />
              <Input placeholder="Phone" value={restPhone} onChange={(e) => setRestPhone(e.target.value)} />
              <Button type="submit" disabled={busy} loading={busy} className="w-full">Save restaurant</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${restaurant.name} · Restaurant POS & KDS`}
        description="Table & takeaway order pad, live kitchen display actions, KOT & GST bill printing, and explicit tender settlement."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={tab === 'register' ? 'primary' : 'outline'} onClick={() => setTab('register')}>POS Pad</Button>
            <Button size="sm" variant={tab === 'kds' ? 'primary' : 'outline'} onClick={() => setTab('kds')}>Kitchen KDS ({kdsOrders.length})</Button>
            <Button size="sm" variant={tab === 'orders' ? 'primary' : 'outline'} onClick={() => setTab('orders')}>Bills & History ({orders.length})</Button>
            <Button size="sm" variant={tab === 'menu' ? 'primary' : 'outline'} onClick={() => setTab('menu')}>Menu ({items.length})</Button>
          </div>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {tab === 'register' ? (
        <form className="grid gap-6 lg:grid-cols-[1fr_360px]" onSubmit={submitQuickOrder}>
          <Card>
            <CardHeader>
              <CardTitle>Select Dishes & Service Type</CardTitle>
              <div className="flex flex-wrap gap-2 pt-2">
                <Select aria-label="Order type" value={orderType} onChange={(e) => setOrderType(e.target.value as 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY')} className="w-40">
                  <option value="DINE_IN">Dine In</option>
                  <option value="TAKEAWAY">Takeaway</option>
                  <option value="DELIVERY">Delivery</option>
                </Select>
                {orderType === 'DINE_IN' ? (
                  <Select aria-label="Table" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} className="w-36">
                    {TABLES.map((t) => <option key={t} value={t}>Table {t}</option>)}
                  </Select>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.filter((i) => i.isAvailable !== false).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{item.name}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      {money(item.price)} · {item.isVeg === false ? 'Non-Veg' : 'Veg'}{item.isCombo ? ' · Combo' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="sm" variant="outline" onClick={() => setOrderCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] ?? 0) - 1) }))}>-</Button>
                    <span className="w-6 text-center font-mono text-sm">{orderCart[item.id] ?? 0}</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setOrderCart((c) => ({ ...c, [item.id]: (c[item.id] ?? 0) + 1 }))}>+</Button>
                  </div>
                </div>
              ))}
              {!items.filter((i) => i.isAvailable !== false).length ? (
                <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">Add an available menu item in the Menu tab to start billing.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Ticket Summary</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Input placeholder="Kitchen / chef instructions" value={kitchenNote} onChange={(e) => setKitchenNote(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-[var(--muted-foreground)]" htmlFor="rest-disc">Discount %</label>
                  <Input id="rest-disc" type="number" min="0" max="100" step="0.5" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-[var(--muted-foreground)]" htmlFor="rest-gst">GST %</label>
                  <Input id="rest-gst" type="number" min="0" max="28" step="0.5" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-xs text-[var(--muted-foreground)]" htmlFor="rest-pay">Counter Payment</label>
                <Select id="rest-pay" value={paymentChoice} onChange={(e) => setPaymentChoice(e.target.value as 'PENDING' | 'CASH' | 'UPI' | 'CARD' | 'FLAT_TAB')}>
                  <option value="PENDING">Pay Later / Running Table</option>
                  <option value="CASH">Cash Paid Now</option>
                  <option value="UPI">UPI Paid Now</option>
                  <option value="CARD">Card Paid Now</option>
                  <option value="FLAT_TAB">Clubhouse Flat Tab</option>
                </Select>
              </div>
              <div className="space-y-1 border-t border-[var(--border)] pt-3 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{money(previewBill.subtotal)}</span></div>
                {previewBill.discountAmount > 0 ? <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-mono">-{money(previewBill.discountAmount)}</span></div> : null}
                <div className="flex justify-between"><span>GST</span><span className="font-mono">{money(previewBill.taxAmount)}</span></div>
                <div className="flex justify-between text-base font-bold"><span>Total</span><span className="font-mono">{money(previewBill.netPayable)}</span></div>
              </div>
              <Button type="submit" className="w-full" disabled={busy || !selectedItems.length} loading={busy}>
                Send KOT &amp; Print Ticket
              </Button>
            </CardContent>
          </Card>
        </form>
      ) : null}

      {tab === 'kds' ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Live Kitchen Display ({kdsOrders.length})</CardTitle>
              <div className="flex items-center gap-2 text-xs">
                <span>Prep mins:</span>
                <Input type="number" min="5" max="120" value={prepMinutes} onChange={(e) => setPrepMinutes(e.target.value)} className="w-20" />
                <Input placeholder="Rejection reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="w-48" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {kdsOrders.map((ord) => (
              <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4 text-sm">
                <div>
                  <div className="font-semibold">
                    {ord.orderNumber || `#${ord.id}`} · {ord.orderType || 'DINE_IN'}{ord.tableNumber ? ` · Table ${ord.tableNumber}` : ''}
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)]">
                    {(ord.items ?? []).map((l) => `${l.quantity ?? 1}× ${l.itemName}`).join(', ') || 'No line items'}
                    {ord.deliveryInstructions ? ` · Note: ${ord.deliveryInstructions}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={ord.status === 'READY' ? 'success' : 'warning'}>{ord.status}</Badge>
                  <Button size="sm" variant="outline" onClick={() => openPrintPopup(buildKitchenTicketHtml(ord, restaurant.name))}>KOT</Button>
                  {ord.status === 'PLACED' || ord.status === 'CONFIRMED' ? (
                    <Button size="sm" disabled={busy} onClick={() => void runKdsAction(ord.id, 'accept')}>Accept</Button>
                  ) : null}
                  {ord.status === 'PREPARING' ? (
                    <Button size="sm" disabled={busy} onClick={() => void runKdsAction(ord.id, 'ready')}>Ready</Button>
                  ) : null}
                  {ord.status !== 'READY' && ord.status !== 'CANCELLED' ? (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => void runKdsAction(ord.id, 'reject')}>Reject</Button>
                  ) : null}
                </div>
              </div>
            ))}
            {!kdsOrders.length ? <p className="text-sm text-[var(--muted-foreground)]">No active kitchen tickets right now.</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'orders' ? (
        <Card>
          <CardHeader><CardTitle>Bills, Settlement & History ({orders.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {orders.map((ord) => (
              <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4 text-sm">
                <div>
                  <div className="font-semibold">
                    {ord.orderNumber || `#${ord.id}`} · {ord.orderType || 'DINE_IN'}{ord.tableNumber ? ` · Table ${ord.tableNumber}` : ''}
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)]">
                    Total: {money(Number(ord.totalAmount ?? 0))} · Payment: {ord.paymentMethod || 'PENDING'} ({ord.paymentStatus || 'PENDING'})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{ord.status}</Badge>
                  <Button size="sm" variant="outline" onClick={() => openPrintPopup(buildRestaurantBillHtml(ord, restaurant.name))}>Print Bill</Button>
                  {ord.paymentStatus !== 'PAID' && ord.status !== 'CANCELLED' ? (
                    <>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void settleOrder(ord.id, 'CASH')}>Paid Cash</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void settleOrder(ord.id, 'UPI')}>Paid UPI</Button>
                    </>
                  ) : null}
                  {ord.status === 'READY' ? (
                    <Button size="sm" disabled={busy} onClick={() => void advanceStatus(ord.id, 'DELIVERED')}>Complete</Button>
                  ) : null}
                </div>
              </div>
            ))}
            {!orders.length ? <p className="text-sm text-[var(--muted-foreground)]">No restaurant orders yet.</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'menu' ? (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle>Add category</CardTitle></CardHeader>
              <CardContent>
                <form className="flex gap-2" onSubmit={addCategory}>
                  <Input required placeholder="Category name" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
                  <Button type="submit" disabled={busy}>Add</Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Add dish ({categories.length} categories)</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-3" onSubmit={addItem}>
                  <Input required placeholder="Dish name *" value={itemName} onChange={(e) => setItemName(e.target.value)} />
                  <Input placeholder="Description" value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} />
                  <Input required type="number" min="0" step="0.01" placeholder="Price *" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} />
                  <div className="flex items-center gap-4 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={itemVeg} onChange={(e) => setItemVeg(e.target.checked)} />Veg</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={itemCombo} onChange={(e) => setItemCombo(e.target.checked)} />Combo</label>
                  </div>
                  <Button type="submit" disabled={busy} loading={busy} className="w-full">Save dish</Button>
                </form>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Menu items</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                  <div>
                    <div className="font-semibold">{item.name}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{money(item.price)} · {item.isVeg === false ? 'Non-Veg' : 'Veg'}{item.isCombo ? ' · Combo' : ''}</div>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleAvailability(item)}>
                    {item.isAvailable === false ? 'Mark available' : 'Mark sold out'}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
