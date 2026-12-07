import type {
  Bill,
  Customer,
  HeldBill,
  InvoiceCounter,
  Payment,
  Product,
  Settings,
  Shop,
  StockMovement,
} from '../types/domain';

export interface CloudShopSnapshot {
  shop: Shop;
  settings: Settings;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  stockMovements: StockMovement[];
  invoiceCounters: InvoiceCounter[];
  heldBills: HeldBill[];
}

export async function fetchCloudSnapshot(idToken: string): Promise<CloudShopSnapshot | null> {
  const res = await fetch('/api/shop/snapshot', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body?.error === 'string' ? body.error : 'Unable to fetch cloud backup.'
    );
  }
  const data = (await res.json()) as { snapshot: CloudShopSnapshot | null };
  return data.snapshot ?? null;
}

export async function pushCloudSnapshot(
  idToken: string,
  snapshot: CloudShopSnapshot
): Promise<{ syncedAt: number }> {
  const res = await fetch('/api/shop/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(snapshot),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body?.error === 'string' ? body.error : 'Unable to save cloud backup.'
    );
  }
  return (await res.json()) as { syncedAt: number };
}
