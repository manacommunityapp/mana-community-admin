import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  availableStockOf,
  buildKitchenTicketHtml,
  buildRestaurantBillHtml,
  buildRetailReceiptHtml,
  computeRetailBill,
  findProductByBarcode,
  isLowStock,
} from '../src/lib/posHelpers.ts';

test('computeRetailBill calculates discount, GST, net payable and change cleanly', () => {
  const bill = computeRetailBill({
    lines: [
      { qty: 2, unitPrice: 150 },
      { qty: 1, unitPrice: 200 },
    ],
    discountPercent: 10,
    taxRatePercent: 5,
    tenderedAmount: 500,
  });
  assert.equal(bill.subtotal, 500);
  assert.equal(bill.discountAmount, 50);
  assert.equal(bill.taxableAmount, 450);
  assert.equal(bill.taxAmount, 22.5);
  assert.equal(bill.netPayable, 472.5);
  assert.equal(bill.changeAmount, 27.5);
});

test('barcode lookup & stock helpers work accurately', () => {
  const products = [
    { id: 1, name: 'Milk 1L', barcode: '89012345', unitPrice: 64, reorderLevel: 5, unitsOrdered: 10, unitsSold: 7 },
    { id: 2, name: 'Rice 5kg', barcode: '89099999', unitPrice: 420, reorderLevel: 2, unitsOrdered: 20, unitsSold: 5 },
  ];
  assert.equal(availableStockOf(products[0]), 3);
  assert.equal(isLowStock(products[0]), true);
  assert.equal(isLowStock(products[1]), false);
  assert.equal(findProductByBarcode(products, ' 89012345 ')?.id, 1);
  assert.equal(findProductByBarcode(products, 'UNKNOWN'), undefined);
});

test('HTML receipt, KOT and restaurant bill escape user input safely', () => {
  const receipt = buildRetailReceiptHtml({
    id: 1,
    code: 'SO-9',
    type: 'SALES',
    partyId: null,
    partyName: 'Walk-in <Guest>',
    orderDate: '2027-01-01',
    status: 'FULFILLED',
    paymentMethod: 'UPI',
    paymentStatus: 'PAID',
    items: [{ productId: 1, productName: 'Rice <5kg>', qty: 1, unitPrice: 400 }],
    total: 400,
  });
  assert.ok(receipt.includes('SO-9'));
  assert.ok(!receipt.includes('<Guest>'));

  const kot = buildKitchenTicketHtml({
    id: 5,
    orderNumber: 'ORD-5',
    orderType: 'DINE_IN',
    tableNumber: 'T3',
    status: 'PLACED',
    deliveryInstructions: 'No onion',
    items: [{ itemName: 'Dosa', quantity: 2, price: 100 }],
  }, 'Club Cafe');
  assert.ok(kot.includes('Table T3'));
  assert.ok(kot.includes('No onion'));

  const restBill = buildRestaurantBillHtml({
    id: 5,
    orderNumber: 'ORD-5',
    orderType: 'DINE_IN',
    tableNumber: 'T3',
    status: 'READY',
    paymentMethod: 'CASH',
    paymentStatus: 'PAID',
    subtotal: 200,
    taxAmount: 10,
    totalAmount: 210,
    items: [{ itemName: 'Dosa', quantity: 2, price: 100 }],
  });
  assert.ok(restBill.includes('₹210.00'));
  assert.ok(restBill.includes('PAID'));
});
