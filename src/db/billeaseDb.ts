import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Bill,
  BillLineSnapshot,
  Customer,
  HeldBill,
  InvoiceCounter,
  Payment,
  PaymentEntryInput,
  PaymentMethod,
  Product,
  Settings,
  Shop,
  StockMovement,
  StockMovementType,
  SyncOutboxItem,
} from '../types/domain';
import { resolvePaymentStatus } from '../utils/billingCalculator';
import { formatInvoiceNumber, generateUuid, getFinancialYear } from '../utils/money';

interface BillEaseSchema extends DBSchema {
  shops: { key: string; value: Shop };
  settings: { key: string; value: Settings };
  products: { key: string; value: Product; indexes: { 'by-shop': string; 'by-barcode': string } };
  customers: { key: string; value: Customer; indexes: { 'by-shop': string } };
  bills: { key: string; value: Bill; indexes: { 'by-shop': string; 'by-date': number } };
  payments: { key: string; value: Payment; indexes: { 'by-bill': string; 'by-shop': string } };
  stockMovements: { key: string; value: StockMovement; indexes: { 'by-product': string; 'by-shop': string } };
  invoiceCounters: { key: string; value: InvoiceCounter };
  syncOutbox: { key: string; value: SyncOutboxItem };
  heldBills: { key: string; value: HeldBill; indexes: { 'by-shop': string } };
}

let dbPromise: Promise<IDBPDatabase<BillEaseSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<BillEaseSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<BillEaseSchema>('billease-offline-db', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('shops')) {
          db.createObjectStore('shops', { keyPath: 'shopId' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'shopId' });
        }
        if (!db.objectStoreNames.contains('products')) {
          const products = db.createObjectStore('products', { keyPath: 'productId' });
          products.createIndex('by-shop', 'shopId');
          products.createIndex('by-barcode', 'barcode');
        }
        if (!db.objectStoreNames.contains('customers')) {
          const customers = db.createObjectStore('customers', { keyPath: 'customerId' });
          customers.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('bills')) {
          const bills = db.createObjectStore('bills', { keyPath: 'billId' });
          bills.createIndex('by-shop', 'shopId');
          bills.createIndex('by-date', 'issueDate');
        }
        if (!db.objectStoreNames.contains('payments')) {
          const payments = db.createObjectStore('payments', { keyPath: 'paymentId' });
          payments.createIndex('by-bill', 'billId');
          payments.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('stockMovements')) {
          const movements = db.createObjectStore('stockMovements', { keyPath: 'movementId' });
          movements.createIndex('by-product', 'productId');
          movements.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('invoiceCounters')) {
          db.createObjectStore('invoiceCounters', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('syncOutbox')) {
          db.createObjectStore('syncOutbox', { keyPath: 'outboxId' });
        }
        if (!db.objectStoreNames.contains('heldBills')) {
          const held = db.createObjectStore('heldBills', { keyPath: 'holdId' });
          held.createIndex('by-shop', 'shopId');
        }
      },
    });
  }
  return dbPromise;
}

function makeOutboxItem(
  shopId: string,
  entityType: SyncOutboxItem['entityType'],
  entityId: string,
  payload: unknown
): SyncOutboxItem {
  return {
    outboxId: `${entityType}_${entityId}`,
    shopId,
    entityType,
    entityId,
    payloadJson: JSON.stringify(payload),
    status: 'PENDING',
    retryCount: 0,
    lastError: null,
    createdAt: Date.now(),
  };
}

export async function loadAllShopData() {
  const db = await getDb();
  const shops = await db.getAll('shops');
  const shop = shops[0] ?? null;
  if (!shop) {
    return {
      shop: null,
      settings: null,
      products: [] as Product[],
      customers: [] as Customer[],
      bills: [] as Bill[],
      payments: [] as Payment[],
      stockMovements: [] as StockMovement[],
      syncOutbox: [] as SyncOutboxItem[],
      heldBills: [] as HeldBill[],
    };
  }

  const [settings, products, customers, bills, payments, stockMovements, syncOutbox, heldBills] =
    await Promise.all([
      db.get('settings', shop.shopId),
      db.getAllFromIndex('products', 'by-shop', shop.shopId),
      db.getAllFromIndex('customers', 'by-shop', shop.shopId),
      db.getAllFromIndex('bills', 'by-shop', shop.shopId),
      db.getAllFromIndex('payments', 'by-shop', shop.shopId),
      db.getAllFromIndex('stockMovements', 'by-shop', shop.shopId),
      db.getAll('syncOutbox'),
      db.getAllFromIndex('heldBills', 'by-shop', shop.shopId),
    ]);

  return {
    shop,
    settings: settings ?? null,
    products: products.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)),
    customers: customers.sort((a, b) => a.name.localeCompare(b.name)),
    bills: bills.sort((a, b) => b.issueDate - a.issueDate),
    payments: payments.sort((a, b) => b.paymentDate - a.paymentDate),
    stockMovements: stockMovements.sort((a, b) => b.createdAt - a.createdAt),
    syncOutbox: syncOutbox.filter((o) => o.shopId === shop.shopId),
    heldBills: heldBills.sort((a, b) => b.createdAt - a.createdAt),
  };
}

export async function saveShopAndSettings(shop: Shop, settings: Settings): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['shops', 'settings', 'syncOutbox'], 'readwrite');
  await tx.objectStore('shops').put(shop);
  await tx.objectStore('settings').put(settings);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(shop.shopId, 'SHOP', shop.shopId, shop));
  await tx.objectStore('syncOutbox').put(makeOutboxItem(shop.shopId, 'SETTINGS', shop.shopId, settings));
  await tx.done;
}

export async function saveProduct(product: Product, openingStockReason = 'Opening stock'): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['products', 'stockMovements', 'syncOutbox'], 'readwrite');
  const existing = await tx.objectStore('products').get(product.productId);
  await tx.objectStore('products').put(product);

  if (!existing && product.stockQuantityMilli > 0) {
    const move: StockMovement = {
      movementId: generateUuid(),
      shopId: product.shopId,
      productId: product.productId,
      productNameSnapshot: product.name,
      movementType: 'PURCHASE_RESTOCK',
      quantityChangeMilli: product.stockQuantityMilli,
      reason: openingStockReason,
      referenceBillId: null,
      createdAt: Date.now(),
    };
    await tx.objectStore('stockMovements').put(move);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(product.shopId, 'STOCK_MOVEMENT', move.movementId, move));
  }

  await tx.objectStore('syncOutbox').put(makeOutboxItem(product.shopId, 'PRODUCT', product.productId, product));
  await tx.done;
}

export async function setProductActive(productId: string, isActive: boolean): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['products', 'syncOutbox'], 'readwrite');
  const existing = await tx.objectStore('products').get(productId);
  if (!existing) {
    await tx.done;
    return;
  }
  const updated: Product = { ...existing, isActive, updatedAt: Date.now() };
  await tx.objectStore('products').put(updated);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(updated.shopId, 'PRODUCT', updated.productId, updated));
  await tx.done;
}

export async function adjustProductStock(
  productId: string,
  deltaMilli: number,
  movementType: StockMovementType,
  reason: string
): Promise<void> {
  if (deltaMilli === 0) throw new Error('Stock adjustment cannot be zero.');
  const db = await getDb();
  const tx = db.transaction(['products', 'stockMovements', 'syncOutbox'], 'readwrite');
  const product = await tx.objectStore('products').get(productId);
  if (!product) throw new Error('Product not found.');

  const newStock = product.stockQuantityMilli + deltaMilli;
  if (newStock < 0) throw new Error('Stock cannot go below zero.');

  const now = Date.now();
  const updatedProduct: Product = { ...product, stockQuantityMilli: newStock, updatedAt: now };
  const movement: StockMovement = {
    movementId: generateUuid(),
    shopId: product.shopId,
    productId: product.productId,
    productNameSnapshot: product.name,
    movementType,
    quantityChangeMilli: deltaMilli,
    reason: reason.trim() || movementType,
    referenceBillId: null,
    createdAt: now,
  };

  await tx.objectStore('products').put(updatedProduct);
  await tx.objectStore('stockMovements').put(movement);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(product.shopId, 'PRODUCT', product.productId, updatedProduct));
  await tx.objectStore('syncOutbox').put(makeOutboxItem(product.shopId, 'STOCK_MOVEMENT', movement.movementId, movement));
  await tx.done;
}

export async function saveCustomer(customer: Customer): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['customers', 'syncOutbox'], 'readwrite');
  await tx.objectStore('customers').put(customer);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(customer.shopId, 'CUSTOMER', customer.customerId, customer));
  await tx.done;
}

export async function completeBillTransaction(params: {
  billId?: string;
  shopId: string;
  customer: Customer | null;
  lines: BillLineSnapshot[];
  subtotalPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  payments: PaymentEntryInput[];
}): Promise<{ bill: Bill; payments: Payment[] }> {
  if (params.lines.length === 0) throw new Error('Cart is empty.');

  const db = await getDb();
  const tx = db.transaction(
    ['settings', 'invoiceCounters', 'products', 'bills', 'payments', 'stockMovements', 'syncOutbox'],
    'readwrite'
  );

  const now = Date.now();
  const fy = getFinancialYear(now);
  const settings = await tx.objectStore('settings').get(params.shopId);
  const prefix = settings?.invoicePrefix || 'INV';

  const counterKey = `${params.shopId}_${fy}`;
  const existingCounter = await tx.objectStore('invoiceCounters').get(counterKey);
  const nextSeq = (existingCounter?.lastSequence ?? 0) + 1;
  await tx.objectStore('invoiceCounters').put({
    key: counterKey,
    shopId: params.shopId,
    financialYear: fy,
    lastSequence: nextSeq,
  });

  const invoiceNumber = formatInvoiceNumber(prefix, fy, nextSeq);
  const billId = params.billId || generateUuid();

  const createdMovements: StockMovement[] = [];
  for (const line of params.lines) {
    const prod = await tx.objectStore('products').get(line.productId);
    if (!prod) throw new Error(`Product not found: ${line.productName}`);
    const nextStock = prod.stockQuantityMilli - line.quantityMilli;
    if (nextStock < 0) {
      throw new Error(`Insufficient stock for ${prod.name}`);
    }
    const updatedProd: Product = { ...prod, stockQuantityMilli: nextStock, updatedAt: now };
    await tx.objectStore('products').put(updatedProd);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(params.shopId, 'PRODUCT', prod.productId, updatedProd));

    const move: StockMovement = {
      movementId: generateUuid(),
      shopId: params.shopId,
      productId: prod.productId,
      productNameSnapshot: line.productName,
      movementType: 'SALE',
      quantityChangeMilli: -line.quantityMilli,
      reason: `Sale ${invoiceNumber}`,
      referenceBillId: billId,
      createdAt: now,
    };
    createdMovements.push(move);
    await tx.objectStore('stockMovements').put(move);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(params.shopId, 'STOCK_MOVEMENT', move.movementId, move));
  }

  const validPayments = params.payments.filter((p) => p.amountPaise > 0);
  const paidAmountPaise = validPayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = Math.max(0, params.grandTotalPaise - paidAmountPaise);
  const paymentStatus = resolvePaymentStatus(params.grandTotalPaise, paidAmountPaise);

  const bill: Bill = {
    billId,
    shopId: params.shopId,
    invoiceNumber,
    financialYear: fy,
    issueDate: now,
    customerId: params.customer?.customerId ?? null,
    customerNameSnapshot: params.customer?.name ?? null,
    customerMobileSnapshot: params.customer?.mobile ?? null,
    itemsSnapshot: params.lines,
    subtotalPaise: params.subtotalPaise,
    discountPaise: params.discountPaise,
    taxableValuePaise: params.taxableValuePaise,
    taxPaise: params.taxPaise,
    grandTotalPaise: params.grandTotalPaise,
    paidAmountPaise,
    balancePaise,
    paymentStatus,
    billStatus: 'COMPLETED',
    syncStatus: 'PENDING',
    createdAt: now,
  };

  await tx.objectStore('bills').put(bill);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(params.shopId, 'BILL', bill.billId, bill));

  const savedPayments: Payment[] = validPayments.map((p) => ({
    paymentId: generateUuid(),
    billId,
    shopId: params.shopId,
    amountPaise: p.amountPaise,
    paymentMethod: p.method,
    paymentDate: now,
    referenceNote: p.referenceNote ?? null,
  }));

  for (const pay of savedPayments) {
    await tx.objectStore('payments').put(pay);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(params.shopId, 'PAYMENT', pay.paymentId, pay));
  }

  await tx.done;
  return { bill, payments: savedPayments };
}

export async function recordFollowUpPayment(
  billId: string,
  method: Exclude<PaymentMethod, 'REFUND'>,
  amountPaise: number,
  referenceNote?: string
): Promise<void> {
  if (amountPaise <= 0) throw new Error('Payment amount must be positive.');
  const db = await getDb();
  const tx = db.transaction(['bills', 'payments', 'syncOutbox'], 'readwrite');
  const bill = await tx.objectStore('bills').get(billId);
  if (!bill) throw new Error('Bill not found.');
  if (bill.billStatus !== 'COMPLETED') throw new Error('Cannot record payment on a cancelled bill.');

  const now = Date.now();
  const newPaid = bill.paidAmountPaise + amountPaise;
  const newBalance = Math.max(0, bill.grandTotalPaise - newPaid);
  const newStatus = resolvePaymentStatus(bill.grandTotalPaise, newPaid);

  const updatedBill: Bill = {
    ...bill,
    paidAmountPaise: newPaid,
    balancePaise: newBalance,
    paymentStatus: newStatus,
    syncStatus: 'PENDING',
  };

  const payment: Payment = {
    paymentId: generateUuid(),
    billId: bill.billId,
    shopId: bill.shopId,
    amountPaise,
    paymentMethod: method,
    paymentDate: now,
    referenceNote: referenceNote ?? null,
  };

  await tx.objectStore('bills').put(updatedBill);
  await tx.objectStore('payments').put(payment);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'BILL', bill.billId, updatedBill));
  await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'PAYMENT', payment.paymentId, payment));
  await tx.done;
}

export async function cancelBillTransaction(
  billId: string,
  reason: string,
  refundAmountPaise: number
): Promise<void> {
  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error('Cancellation reason is required.');

  const db = await getDb();
  const tx = db.transaction(['bills', 'products', 'stockMovements', 'payments', 'syncOutbox'], 'readwrite');
  const bill = await tx.objectStore('bills').get(billId);
  if (!bill) throw new Error('Bill not found.');
  if (bill.billStatus === 'CANCELLED') throw new Error('Bill is already cancelled.');

  const now = Date.now();

  for (const line of bill.itemsSnapshot) {
    const prod = await tx.objectStore('products').get(line.productId);
    if (prod) {
      const restored: Product = {
        ...prod,
        stockQuantityMilli: prod.stockQuantityMilli + line.quantityMilli,
        updatedAt: now,
      };
      await tx.objectStore('products').put(restored);
      await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'PRODUCT', restored.productId, restored));
    }

    const reversal: StockMovement = {
      movementId: generateUuid(),
      shopId: bill.shopId,
      productId: line.productId,
      productNameSnapshot: line.productName,
      movementType: 'CANCELLED_SALE_REVERSAL',
      quantityChangeMilli: line.quantityMilli,
      reason: `Cancelled ${bill.invoiceNumber}: ${cleanReason}`,
      referenceBillId: bill.billId,
      createdAt: now,
    };
    await tx.objectStore('stockMovements').put(reversal);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'STOCK_MOVEMENT', reversal.movementId, reversal));
  }

  const clampedRefund = Math.max(0, Math.min(refundAmountPaise, bill.paidAmountPaise));
  if (clampedRefund > 0) {
    const refundPayment: Payment = {
      paymentId: generateUuid(),
      billId: bill.billId,
      shopId: bill.shopId,
      amountPaise: -clampedRefund,
      paymentMethod: 'REFUND',
      paymentDate: now,
      referenceNote: `Refund: ${cleanReason}`,
    };
    await tx.objectStore('payments').put(refundPayment);
    await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'PAYMENT', refundPayment.paymentId, refundPayment));
  }

  const updatedBill: Bill = {
    ...bill,
    billStatus: 'CANCELLED',
    cancellationReason: cleanReason,
    cancelledAt: now,
    balancePaise: 0,
    syncStatus: 'PENDING',
  };
  await tx.objectStore('bills').put(updatedBill);
  await tx.objectStore('syncOutbox').put(makeOutboxItem(bill.shopId, 'BILL', bill.billId, updatedBill));
  await tx.done;
}

export async function exportSnapshotForCloud(): Promise<{
  shop: Shop;
  settings: Settings;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  stockMovements: StockMovement[];
  invoiceCounters: InvoiceCounter[];
  heldBills: HeldBill[];
} | null> {
  const db = await getDb();
  const shops = await db.getAll('shops');
  const shop = shops[0] ?? null;
  if (!shop) return null;

  const [
    settings,
    products,
    customers,
    bills,
    payments,
    stockMovements,
    allCounters,
    heldBills,
  ] = await Promise.all([
    db.get('settings', shop.shopId),
    db.getAllFromIndex('products', 'by-shop', shop.shopId),
    db.getAllFromIndex('customers', 'by-shop', shop.shopId),
    db.getAllFromIndex('bills', 'by-shop', shop.shopId),
    db.getAllFromIndex('payments', 'by-shop', shop.shopId),
    db.getAllFromIndex('stockMovements', 'by-shop', shop.shopId),
    db.getAll('invoiceCounters'),
    db.getAllFromIndex('heldBills', 'by-shop', shop.shopId),
  ]);

  const resolvedSettings: Settings = settings ?? {
    shopId: shop.shopId,
    language: shop.language,
    receiptWidth: 'MM_58',
    invoicePrefix: 'INV',
    receiptFooter: 'Thank you! Visit again.',
    taxPricingMode: 'INCLUSIVE',
    printerName: null,
    printerDeviceId: null,
  };

  return {
    shop,
    settings: resolvedSettings,
    products,
    customers,
    bills,
    payments,
    stockMovements,
    invoiceCounters: allCounters.filter((c) => c.shopId === shop.shopId),
    heldBills,
  };
}

export async function restoreSnapshotFromCloud(snapshot: {
  shop: Shop;
  settings: Settings;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  stockMovements: StockMovement[];
  invoiceCounters: InvoiceCounter[];
  heldBills: HeldBill[];
}): Promise<void> {
  const db = await getDb();
  const stores = [
    'shops',
    'settings',
    'products',
    'customers',
    'bills',
    'payments',
    'stockMovements',
    'invoiceCounters',
    'syncOutbox',
    'heldBills',
  ] as const;

  const tx = db.transaction([...stores], 'readwrite');
  for (const s of stores) {
    await tx.objectStore(s).clear();
  }

  await tx.objectStore('shops').put(snapshot.shop);
  await tx.objectStore('settings').put(snapshot.settings);
  for (const p of snapshot.products) await tx.objectStore('products').put(p);
  for (const c of snapshot.customers) await tx.objectStore('customers').put(c);
  for (const b of snapshot.bills) {
    await tx.objectStore('bills').put({ ...b, syncStatus: 'SYNCED' });
  }
  for (const pay of snapshot.payments) await tx.objectStore('payments').put(pay);
  for (const m of snapshot.stockMovements) await tx.objectStore('stockMovements').put(m);
  for (const ic of snapshot.invoiceCounters) await tx.objectStore('invoiceCounters').put(ic);
  for (const hb of snapshot.heldBills) await tx.objectStore('heldBills').put(hb);

  await tx.done;
}

export async function markOutboxSynced(): Promise<{ syncedCount: number }> {
  const db = await getDb();
  const tx = db.transaction(['syncOutbox', 'bills'], 'readwrite');
  const allOutbox = await tx.objectStore('syncOutbox').getAll();
  const pending = allOutbox.filter((o) => o.status !== 'SYNCED');
  let syncedCount = 0;

  for (const item of pending) {
    await tx.objectStore('syncOutbox').put({ ...item, status: 'SYNCED', lastError: null });
    if (item.entityType === 'BILL') {
      const bill = await tx.objectStore('bills').get(item.entityId);
      if (bill) {
        await tx.objectStore('bills').put({ ...bill, syncStatus: 'SYNCED' });
      }
    }
    syncedCount += 1;
  }
  await tx.done;
  return { syncedCount };
}

export async function saveHeldBill(held: HeldBill): Promise<void> {
  const db = await getDb();
  await db.put('heldBills', held);
}

export async function deleteHeldBill(holdId: string): Promise<void> {
  const db = await getDb();
  await db.delete('heldBills', holdId);
}

export async function clearAllLocalShopData(): Promise<void> {
  const db = await getDb();
  const stores = [
    'shops',
    'settings',
    'products',
    'customers',
    'bills',
    'payments',
    'stockMovements',
    'invoiceCounters',
    'syncOutbox',
    'heldBills',
  ] as const;
  const tx = db.transaction([...stores], 'readwrite');
  for (const s of stores) {
    await tx.objectStore(s).clear();
  }
  await tx.done;
}
