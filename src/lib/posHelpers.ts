export interface RetailProductItem {
  id: number;
  name: string;
  emoji?: string;
  category?: string;
  barcode?: string;
  unit?: string;
  unitPrice: number;
  reorderLevel: number;
  unitsOrdered: number;
  unitsSold: number;
}

export interface RetailOrderLine {
  productId: number;
  productName: string;
  qty: number;
  unitPrice: number;
}

export interface RetailOrderRecord {
  id: number;
  code: string;
  type: 'PURCHASE' | 'SALES';
  partyId: number | null;
  partyName: string;
  orderDate: string;
  status: 'OPEN' | 'PENDING' | 'FULFILLED';
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  discountPercent?: number | null;
  taxRatePercent?: number | null;
  subtotal?: number | null;
  discountAmount?: number | null;
  taxAmount?: number | null;
  tenderedAmount?: number | null;
  changeAmount?: number | null;
  notes?: string | null;
  items: RetailOrderLine[];
  total: number;
}

export interface RetailBillSummary {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  netPayable: number;
  changeAmount: number;
}

const r2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export function availableStockOf(product: Pick<RetailProductItem, 'unitsOrdered' | 'unitsSold'>): number {
  return Math.max(0, (product.unitsOrdered ?? 0) - (product.unitsSold ?? 0));
}

export function isLowStock(product: Pick<RetailProductItem, 'unitsOrdered' | 'unitsSold' | 'reorderLevel'>): boolean {
  return availableStockOf(product) <= (product.reorderLevel ?? 10);
}

export function findProductByBarcode(
  products: readonly RetailProductItem[],
  code: string,
): RetailProductItem | undefined {
  const needle = code.trim().toLowerCase();
  if (!needle) return undefined;
  return products.find((p) => (p.barcode ?? '').trim().toLowerCase() === needle);
}

export function computeRetailBill(params: {
  lines: ReadonlyArray<{ qty: number; unitPrice: number }>;
  discountPercent?: number;
  taxRatePercent?: number;
  tenderedAmount?: number | null;
}): RetailBillSummary {
  const subtotal = r2(
    params.lines.reduce((sum, l) => sum + Math.max(0, l.qty) * Math.max(0, l.unitPrice), 0),
  );
  const discPct = Math.min(100, Math.max(0, params.discountPercent ?? 0));
  const taxPct = Math.min(100, Math.max(0, params.taxRatePercent ?? 0));
  const discountAmount = r2((subtotal * discPct) / 100);
  const taxableAmount = r2(Math.max(0, subtotal - discountAmount));
  const taxAmount = r2((taxableAmount * taxPct) / 100);
  const netPayable = r2(taxableAmount + taxAmount);
  const tendered = params.tenderedAmount ?? null;
  const changeAmount =
    tendered != null && tendered >= netPayable ? r2(tendered - netPayable) : 0;

  return { subtotal, discountAmount, taxableAmount, taxAmount, netPayable, changeAmount };
}

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const inr = (n: number | null | undefined): string => `₹${Number(n ?? 0).toFixed(2)}`;

export function buildRetailReceiptHtml(order: RetailOrderRecord): string {
  const rows = order.items
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.productName)}</td><td class="r">${line.qty}</td><td class="r">${inr(line.unitPrice)}</td><td class="r">${inr(line.qty * line.unitPrice)}</td></tr>`,
    )
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(order.code)}</title><style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #111; }
    h1 { font-size: 15px; margin: 0 0 4px; text-align: center; }
    .meta { border-bottom: 1px dashed #666; padding-bottom: 6px; margin-bottom: 6px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 3px 0; text-align: left; }
    .r { text-align: right; }
    .totals { border-top: 1px dashed #666; margin-top: 6px; padding-top: 6px; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    .grand { font-weight: bold; font-size: 14px; border-top: 1px solid #111; padding-top: 4px; margin-top: 4px; }
    .foot { text-align: center; margin-top: 10px; font-size: 11px; color: #444; }
  </style></head><body>
    <h1>MANA RETAIL RECEIPT</h1>
    <div class="meta">
      <div>Order: <strong>${escapeHtml(order.code)}</strong> · ${escapeHtml(order.status)}</div>
      <div>Date: ${escapeHtml(order.orderDate)}</div>
      <div>Customer: ${escapeHtml(order.partyName || 'Walk-in Customer')}</div>
      <div>Tender: ${escapeHtml(order.paymentMethod || 'CASH')} (${escapeHtml(order.paymentStatus || order.status)})</div>
    </div>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${inr(order.subtotal ?? order.total)}</span></div>
      ${order.discountAmount ? `<div class="row"><span>Discount (${order.discountPercent ?? 0}%)</span><span>-${inr(order.discountAmount)}</span></div>` : ''}
      ${order.taxAmount ? `<div class="row"><span>GST (${order.taxRatePercent ?? 0}%)</span><span>${inr(order.taxAmount)}</span></div>` : ''}
      <div class="row grand"><span>Net Payable</span><span>${inr(order.total)}</span></div>
      ${order.tenderedAmount != null ? `<div class="row"><span>Tendered</span><span>${inr(order.tenderedAmount)}</span></div>` : ''}
      ${order.changeAmount ? `<div class="row"><span>Change</span><span>${inr(order.changeAmount)}</span></div>` : ''}
    </div>
    ${order.notes ? `<p>Note: ${escapeHtml(order.notes)}</p>` : ''}
    <div class="foot">Thank you for shopping with Mana!</div>
  </body></html>`;
}

export interface RestaurantOrderView {
  id: number;
  orderNumber?: string;
  orderType?: string;
  tableNumber?: string;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  subtotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  totalAmount?: number;
  deliveryOtp?: string;
  deliveryInstructions?: string;
  createdAt?: string;
  items?: Array<{ itemName?: string; quantity?: number; price?: number }>;
}

export function buildKitchenTicketHtml(order: RestaurantOrderView, restaurantName?: string): string {
  const items = (order.items ?? [])
    .map((line) => `<li><strong>${line.quantity ?? 1}x</strong> ${escapeHtml(line.itemName || 'Item')}</li>`)
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>KOT ${escapeHtml(order.orderNumber || order.id)}</title><style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; font-size: 13px; width: 72mm; margin: 0 auto; color: #111; }
    h1 { font-size: 15px; margin: 0 0 4px; text-align: center; }
    .meta { border-bottom: 1px dashed #333; padding-bottom: 6px; margin-bottom: 8px; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { padding: 4px 0; border-bottom: 1px dotted #ccc; font-size: 14px; }
    .note { margin-top: 8px; padding: 6px; border: 1px solid #333; font-weight: bold; }
  </style></head><body>
    <h1>KITCHEN ORDER TICKET</h1>
    <div class="meta">
      <div>${escapeHtml(restaurantName || 'Restaurant')}</div>
      <div>KOT: <strong>${escapeHtml(order.orderNumber || `#${order.id}`)}</strong></div>
      <div>Type: ${escapeHtml(order.orderType || 'DINE_IN')}${order.tableNumber ? ` · <strong>Table ${escapeHtml(order.tableNumber)}</strong>` : ''}</div>
      <div>Printed: ${escapeHtml(new Date().toLocaleTimeString())}</div>
    </div>
    <ul>${items || '<li>No items</li>'}</ul>
    ${order.deliveryInstructions ? `<div class="note">Kitchen Note: ${escapeHtml(order.deliveryInstructions)}</div>` : ''}
  </body></html>`;
}

export function buildRestaurantBillHtml(order: RestaurantOrderView, restaurantName?: string): string {
  const rows = (order.items ?? [])
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.itemName || 'Item')}</td><td class="r">${line.quantity ?? 1}</td><td class="r">${inr((line.price ?? 0) * (line.quantity ?? 1))}</td></tr>`,
    )
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Bill ${escapeHtml(order.orderNumber || order.id)}</title><style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #111; }
    h1 { font-size: 15px; margin: 0 0 4px; text-align: center; }
    .meta { border-bottom: 1px dashed #666; padding-bottom: 6px; margin-bottom: 6px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 3px 0; text-align: left; }
    .r { text-align: right; }
    .totals { border-top: 1px dashed #666; margin-top: 6px; padding-top: 6px; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    .grand { font-weight: bold; font-size: 14px; border-top: 1px solid #111; padding-top: 4px; margin-top: 4px; }
  </style></head><body>
    <h1>${escapeHtml(restaurantName || 'MANA RESTAURANT')}</h1>
    <div class="meta">
      <div>Bill: <strong>${escapeHtml(order.orderNumber || `#${order.id}`)}</strong></div>
      <div>${escapeHtml(order.orderType || 'DINE_IN')}${order.tableNumber ? ` · Table ${escapeHtml(order.tableNumber)}` : ''}</div>
      <div>Payment: ${escapeHtml(order.paymentMethod || 'PENDING')} · <strong>${escapeHtml(order.paymentStatus || 'PENDING')}</strong></div>
    </div>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Amt</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${inr(order.subtotal ?? order.totalAmount)}</span></div>
      ${order.discountAmount ? `<div class="row"><span>Discount</span><span>-${inr(order.discountAmount)}</span></div>` : ''}
      ${order.taxAmount ? `<div class="row"><span>GST</span><span>${inr(order.taxAmount)}</span></div>` : ''}
      <div class="row grand"><span>Total</span><span>${inr(order.totalAmount)}</span></div>
    </div>
  </body></html>`;
}
