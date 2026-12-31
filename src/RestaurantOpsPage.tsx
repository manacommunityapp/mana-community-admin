import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type RecordValue = Record<string, unknown>;
type Restaurant = RecordValue & { id: number; name: string; status?: string; cuisineTypes?: string; address?: string; phone?: string; email?: string; deliveryEnabled?: boolean; takeawayEnabled?: boolean; dineInEnabled?: boolean };
type MenuCategory = RecordValue & { id: number; name: string };
type MenuItem = RecordValue & { id: number; name: string; categoryId: number; price: number; discountedPrice?: number | null; isAvailable?: boolean; isVeg?: boolean };
type FoodOrder = RecordValue & { id: number; orderNumber?: string; status: string; createdAt?: string; totalAmount?: number; orderType?: string; items?: RecordValue[] };
type RestaurantProfile = { name: string; cuisineTypes: string; address: string; phone: string; email: string; deliveryEnabled: boolean; takeawayEnabled: boolean; dineInEnabled: boolean };
type Tab = 'register' | 'orders' | 'menu' | 'setup';

function listOf<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const row = value as RecordValue;
    if (Array.isArray(row.content)) return row.content as T[];
    if (Array.isArray(row.items)) return row.items as T[];
    if (Array.isArray(row.data)) return row.data as T[];
  }
  return [];
}
function text(value: unknown, fallback = '—') { return value === null || value === undefined || value === '' ? fallback : String(value); }
function money(value: unknown) { const number = Number(value); return `₹${Number.isFinite(number) ? number.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}`; }
function nextStatus(status: string): string | null { return ({ PLACED: 'CONFIRMED', CONFIRMED: 'PREPARING', PREPARING: 'READY', READY: 'DELIVERED' } as Record<string, string>)[status] ?? null; }
function printKitchenTicket(order: FoodOrder, restaurantName: string) {
  const ticket = window.open('', '_blank', 'width=420,height=640');
  if (!ticket) return;
  const doc = ticket.document;
  doc.title = `Kitchen ticket ${order.orderNumber || order.id}`;
  const style = doc.createElement('style'); style.textContent = 'body{font:16px Arial,sans-serif;max-width:340px;margin:24px auto;color:#111}h1{font-size:20px}.muted{font-size:12px;color:#555}.line{display:flex;justify-content:space-between;border-bottom:1px dashed #999;padding:10px 0}.qty{font-size:20px;font-weight:bold}'; doc.head.append(style);
  const root = doc.createElement('main');
  const title = doc.createElement('h1'); title.textContent = restaurantName; root.append(title);
  const meta = doc.createElement('p'); meta.className = 'muted'; meta.textContent = `KITCHEN TICKET · ${order.orderNumber || `#${order.id}`} · ${order.orderType || 'FOOD ORDER'} · ${new Date().toLocaleString()}`; root.append(meta);
  for (const line of listOf<RecordValue>(order.items)) { const row = doc.createElement('div'); row.className = 'line'; const name = doc.createElement('span'); name.textContent = text(line.itemName, text(line.name, 'Menu item')); const qty = doc.createElement('span'); qty.className = 'qty'; qty.textContent = `× ${text(line.quantity, text(line.qty, '1'))}`; row.append(name, qty); root.append(row); if (line.notes || line.specialInstructions) { const note = doc.createElement('p'); note.className = 'muted'; note.textContent = `Note: ${text(line.notes, text(line.specialInstructions))}`; root.append(note); } }
  const status = doc.createElement('p'); status.className = 'muted'; status.textContent = `Status: ${order.status}`; root.append(status);
  doc.body.replaceChildren(root); doc.close(); ticket.focus(); window.setTimeout(() => ticket.print(), 150);
}

export default function RestaurantOpsPage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<FoodOrder[]>([]);
  const [tab, setTab] = useState<Tab>('register');
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY'>('DINE_IN');
  const [orderCart, setOrderCart] = useState<Record<number, number>>({});
  const [profile, setProfile] = useState({ name: '', cuisineTypes: '', address: '', phone: '', email: '', deliveryEnabled: true, takeawayEnabled: true, dineInEnabled: true });
  const [categoryName, setCategoryName] = useState('');
  const [menuDraft, setMenuDraft] = useState({ name: '', description: '', price: '', categoryId: '', isVeg: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await api.get<Restaurant>('/food/restaurants/my-restaurant');
      setRestaurant(current);
      setProfile({ name: current.name ?? '', cuisineTypes: current.cuisineTypes ?? '', address: current.address ?? '', phone: current.phone ?? '', email: current.email ?? '', deliveryEnabled: current.deliveryEnabled ?? false, takeawayEnabled: current.takeawayEnabled ?? false, dineInEnabled: current.dineInEnabled ?? false });
      const [menuResult, orderResult] = await Promise.allSettled([
        api.get<RecordValue>(`/food/restaurants/${current.id}/menu`),
        api.get<unknown>(`/food/orders/provider?providerType=RESTAURANT&providerId=${current.id}&page=0&size=50`),
      ]);
      if (menuResult.status === 'fulfilled') {
        setCategories(listOf<MenuCategory>(menuResult.value.categories));
        setItems(listOf<MenuItem>(menuResult.value.items));
      } else { setCategories([]); setItems([]); }
      setOrders(orderResult.status === 'fulfilled' ? listOf<FoodOrder>(orderResult.value) : []);
      if (menuResult.status === 'rejected' || orderResult.status === 'rejected') {
        setNotice({ variant: 'error', text: 'Some restaurant data could not be loaded. Check your permissions and retry.' });
      }
    } catch {
      setRestaurant(null);
      setCategories([]); setItems([]); setOrders([]);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function run(message: string, work: () => Promise<unknown>) {
    setBusy(true); setNotice(null);
    try { await work(); await load(); setNotice({ variant: 'success', text: message }); }
    catch (error) { setNotice({ variant: 'error', text: error instanceof Error ? error.message : 'The change could not be saved.' }); }
    finally { setBusy(false); }
  }

  function saveRestaurant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile.name.trim()) return;
    void run(restaurant ? 'Restaurant profile updated.' : 'Restaurant profile created.', () => restaurant
      ? api.put(`/food/restaurants/${restaurant.id}`, profile)
      : api.post('/food/restaurants', profile));
  }

  function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant || !categoryName.trim()) return;
    void run('Menu category added.', async () => { await api.post(`/food/restaurants/${restaurant.id}/menu/categories`, { name: categoryName.trim() }); setCategoryName(''); });
  }

  function saveMenuItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant || !menuDraft.name.trim() || !menuDraft.categoryId || Number(menuDraft.price) < 0) return;
    void run('Menu item added.', async () => { await api.post(`/food/restaurants/${restaurant.id}/menu/items`, { ...menuDraft, categoryId: Number(menuDraft.categoryId), price: Number(menuDraft.price) }); setMenuDraft({ name: '', description: '', price: '', categoryId: '', isVeg: true }); });
  }

  function changeOrder(order: FoodOrder) {
    const status = nextStatus(order.status);
    if (!status || !restaurant) return;
    void run(`Order moved to ${status.toLowerCase().replace('_', ' ')}.`, () => api.patch(`/food/orders/${order.id}/status?status=${status}`, {}));
  }

  function submitQuickOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant) return;
    const lines = items.filter((item) => (orderCart[item.id] ?? 0) > 0);
    if (!lines.length) return;
    void run('Restaurant order created and added to the kitchen queue.', async () => {
      await api.post('/food/orders', {
        providerType: 'RESTAURANT', providerId: restaurant.id, orderType, paymentMethod: 'COD',
        items: lines.map((item) => ({ itemId: item.id, quantity: orderCart[item.id] })),
      });
      setOrderCart({});
      setTab('orders');
    });
  }

  function toggleAvailability(item: MenuItem) {
    if (!restaurant) return;
    const available = item.isAvailable === false;
    void run(`${item.name} ${available ? 'is available' : 'is paused'} on the menu.`, () => api.patch(`/food/restaurants/${restaurant.id}/menu/items/${item.id}/availability?available=${available}`, {}));
  }

  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading restaurant workspace" /></div>;

  return <div className="space-y-6">
    <PageHeader title="Restaurant operations" description="Manage the restaurant profile, menu availability, and incoming food orders." actions={<Button variant="outline" onClick={() => void load()}>Refresh</Button>} />
    {notice ? <NotificationBanner variant={notice.variant} title={notice.variant === 'error' ? 'Restaurant workspace' : undefined}>{notice.text}</NotificationBanner> : null}
    {!restaurant ? <Card><CardHeader><CardTitle>Set up a restaurant</CardTitle></CardHeader><CardContent><p className="mb-4 text-sm text-[var(--muted-foreground)]">Create the restaurant profile attached to this community account to enable menu and order management.</p><ProfileForm profile={profile} setProfile={setProfile} onSubmit={saveRestaurant} busy={busy} action="Create restaurant" /></CardContent></Card> : <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"><div><div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Restaurant</div><div className="text-xl font-bold">{restaurant.name}</div><div className="text-sm text-[var(--muted-foreground)]">{restaurant.cuisineTypes || 'Cuisine not set'} · {restaurant.address || 'Address not set'}</div></div><Badge variant={String(restaurant.status).toUpperCase() === 'ACTIVE' ? 'success' : 'warning'}>{text(restaurant.status, 'PROFILE')}</Badge></div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Restaurant workspaces">{([['register', 'Order entry'], ['orders', 'Order queue'], ['menu', 'Menu management'], ['setup', 'Restaurant profile']] as const).map(([id, label]) => <Button key={id} role="tab" aria-selected={tab === id} size="sm" variant={tab === id ? 'primary' : 'outline'} onClick={() => setTab(id)}>{label}</Button>)}</div>
      {tab === 'register' ? <Card><CardHeader><CardTitle>Open a dine-in or takeaway order</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={submitQuickOrder}><div className="grid gap-3 sm:grid-cols-[220px_1fr]"><Select aria-label="Order type" value={orderType} onChange={(event) => setOrderType(event.target.value as 'DINE_IN' | 'TAKEAWAY')}><option value="DINE_IN">Dine in</option><option value="TAKEAWAY">Takeaway</option></Select><p className="self-center text-xs text-[var(--muted-foreground)]">The service calculates prices from the saved menu. Payment is left as collect-at-counter; this API does not save a settled tender or table number.</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.filter((item) => item.isAvailable !== false).map((item) => <div key={item.id} className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3"><div className="min-w-0 flex-1"><div className="font-semibold">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">{money(item.discountedPrice || item.price)}</div></div><Input aria-label={`Quantity for ${item.name}`} type="number" min="0" max="100" step="1" className="w-20" value={orderCart[item.id] ?? ''} onChange={(event) => setOrderCart({ ...orderCart, [item.id]: Number(event.target.value) || 0 })} /></div>)}</div>{!items.filter((item) => item.isAvailable !== false).length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">Add an available menu item to begin an order.</p> : null}<div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4"><span className="text-sm text-[var(--muted-foreground)]">{Object.values(orderCart).reduce((sum, count) => sum + count, 0)} items selected</span><Button type="submit" disabled={busy || !Object.values(orderCart).some((count) => count > 0)} loading={busy}>Create restaurant order</Button></div></form></CardContent></Card> : null}
      {tab === 'orders' ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{orders.map((order) => { const next = nextStatus(order.status); return <Card key={order.id}><CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle>{text(order.orderNumber, `Order #${order.id}`)}</CardTitle><p className="mt-1 text-xs text-[var(--muted-foreground)]">{text(order.orderType, 'Food order')} · {text(order.createdAt)}</p></div><Badge variant={order.status === 'CANCELLED' ? 'danger' : order.status === 'READY' || order.status === 'DELIVERED' ? 'success' : 'warning'}>{order.status}</Badge></div></CardHeader><CardContent className="space-y-3"><div className="space-y-1">{listOf<RecordValue>(order.items).map((line, index) => <div key={text(line.id, String(index))} className="flex justify-between gap-3 text-sm"><span>{text(line.quantity, text(line.qty, '1'))} × {text(line.itemName, text(line.name, 'Menu item'))}</span><span>{money(line.totalPrice ?? line.price)}</span></div>)}</div><div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3"><strong>{money(order.totalAmount)}</strong><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => printKitchenTicket(order, restaurant.name)}>Print KOT</Button>{next ? <Button size="sm" disabled={busy} onClick={() => changeOrder(order)}>{next === 'CONFIRMED' ? 'Accept order' : `Mark ${next.toLowerCase().replace('_', ' ')}`}</Button> : <span className="text-xs text-[var(--muted-foreground)]">No next action</span>}</div></div></CardContent></Card>; })}{!orders.length ? <Card className="md:col-span-2 xl:col-span-3"><CardContent className="py-12 text-center text-sm text-[var(--muted-foreground)]">No incoming food orders.</CardContent></Card> : null}</div> : null}
      {tab === 'menu' ? <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]"><div className="space-y-4"><Card><CardHeader><CardTitle>Menu categories</CardTitle></CardHeader><CardContent><div className="mb-4 flex flex-wrap gap-2">{categories.map((category) => <Badge key={category.id} variant="outline">{category.name}</Badge>)}{!categories.length ? <span className="text-sm text-[var(--muted-foreground)]">Add a category to start your menu.</span> : null}</div><form className="flex gap-2" onSubmit={saveCategory}><Input required aria-label="New category name" placeholder="New category" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} /><Button type="submit" disabled={busy} loading={busy}>Add category</Button></form></CardContent></Card><Card><CardHeader><CardTitle>Menu items</CardTitle></CardHeader><CardContent><div className="space-y-2">{items.map((item) => { const category = categories.find((entry) => entry.id === item.categoryId); return <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] p-3"><span className={`h-3 w-3 rounded-sm border-2 ${item.isVeg ? 'border-emerald-600' : 'border-red-600'}`} aria-label={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'} /><div className="min-w-0 flex-1"><div className="font-semibold">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">{category?.name || 'Menu item'} · {text(item.description, 'No description')}</div></div><strong>{money(item.discountedPrice || item.price)}</strong><Badge variant={item.isAvailable === false ? 'default' : 'success'}>{item.isAvailable === false ? 'Paused' : 'Available'}</Badge><Button size="sm" variant="outline" disabled={busy} onClick={() => toggleAvailability(item)}>{item.isAvailable === false ? 'Enable' : 'Pause'}</Button></div>; })}{!items.length ? <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No menu items yet.</p> : null}</div></CardContent></Card></div><Card><CardHeader><CardTitle>Add a menu item</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={saveMenuItem}><Input required placeholder="Dish name" value={menuDraft.name} onChange={(event) => setMenuDraft({ ...menuDraft, name: event.target.value })} /><Input placeholder="Description" value={menuDraft.description} onChange={(event) => setMenuDraft({ ...menuDraft, description: event.target.value })} /><Select required aria-label="Category" value={menuDraft.categoryId} onChange={(event) => setMenuDraft({ ...menuDraft, categoryId: event.target.value })}><option value="">Choose category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select><Input required min="0" step="0.01" type="number" placeholder="Price (₹)" value={menuDraft.price} onChange={(event) => setMenuDraft({ ...menuDraft, price: event.target.value })} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={menuDraft.isVeg} onChange={(event) => setMenuDraft({ ...menuDraft, isVeg: event.target.checked })} /> Vegetarian</label><Button className="w-full" type="submit" disabled={busy || !categories.length} loading={busy}>Save menu item</Button></form></CardContent></Card></div> : null}
      {tab === 'setup' ? <Card><CardHeader><CardTitle>Restaurant profile</CardTitle></CardHeader><CardContent><ProfileForm profile={profile} setProfile={setProfile} onSubmit={saveRestaurant} busy={busy} action="Save profile" /></CardContent></Card> : null}
    </>}
  </div>;
}

function ProfileForm({ profile, setProfile, onSubmit, busy, action }: { profile: RestaurantProfile; setProfile(value: RestaurantProfile): void; onSubmit(event: FormEvent<HTMLFormElement>): void; busy: boolean; action: string }) {
  return <form className="grid gap-3 sm:grid-cols-2" onSubmit={onSubmit}><Input required placeholder="Restaurant name" value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} /><Input placeholder="Cuisine types" value={profile.cuisineTypes} onChange={(event) => setProfile({ ...profile, cuisineTypes: event.target.value })} /><Input placeholder="Address" value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /><Input placeholder="Phone" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} /><Input placeholder="Email" type="email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} /><div className="flex flex-wrap items-center gap-3 text-sm sm:col-span-2">{(['deliveryEnabled', 'takeawayEnabled', 'dineInEnabled'] as const).map((key) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={profile[key]} onChange={(event) => setProfile({ ...profile, [key]: event.target.checked })} />{key === 'deliveryEnabled' ? 'Delivery' : key === 'takeawayEnabled' ? 'Takeaway' : 'Dine in'}</label>)}</div><div className="sm:col-span-2"><Button type="submit" disabled={busy} loading={busy}>{action}</Button></div></form>;
}
