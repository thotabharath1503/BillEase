export type GstRegistrationType = 'REGULAR' | 'COMPOSITION' | 'UNREGISTERED';

export type TaxPricingMode = 'INCLUSIVE' | 'EXCLUSIVE';

export type ProductUnit =
  | 'PIECE'
  | 'PACKET'
  | 'BOX'
  | 'KG'
  | 'GRAM'
  | 'LITRE'
  | 'MILLILITRE'
  | 'DOZEN';

export type DiscountType = 'FIXED_PAISE' | 'PERCENT_BPS';

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'REFUND';

export type PaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

export type BillStatus = 'COMPLETED' | 'CANCELLED';

export type StockMovementType =
  | 'SALE'
  | 'PURCHASE_RESTOCK'
  | 'CUSTOMER_RETURN'
  | 'MANUAL_ADJUSTMENT'
  | 'CANCELLED_SALE_REVERSAL';

export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';

export type ReceiptWidth = 'MM_58' | 'MM_80';

export type LanguageCode = 'en' | 'te';

export interface UnitMeta {
  id: ProductUnit;
  label: string;
  shortLabel: string;
  allowsFraction: boolean;
}

export const PRODUCT_UNITS: Record<ProductUnit, UnitMeta> = {
  PIECE: { id: 'PIECE', label: 'Piece', shortLabel: 'pc', allowsFraction: false },
  PACKET: { id: 'PACKET', label: 'Packet', shortLabel: 'pkt', allowsFraction: false },
  BOX: { id: 'BOX', label: 'Box', shortLabel: 'box', allowsFraction: false },
  KG: { id: 'KG', label: 'Kg', shortLabel: 'kg', allowsFraction: true },
  GRAM: { id: 'GRAM', label: 'Gram', shortLabel: 'g', allowsFraction: true },
  LITRE: { id: 'LITRE', label: 'Litre', shortLabel: 'L', allowsFraction: true },
  MILLILITRE: { id: 'MILLILITRE', label: 'Millilitre', shortLabel: 'ml', allowsFraction: true },
  DOZEN: { id: 'DOZEN', label: 'Dozen', shortLabel: 'doz', allowsFraction: true },
};

export interface Shop {
  shopId: string;
  ownerId: string;
  shopName: string;
  ownerName: string;
  mobile: string;
  address: string;
  state: string;
  gstin: string | null;
  gstRegistrationType: GstRegistrationType;
  upiId?: string | null;
  language: LanguageCode;
  createdAt: number;
}

export interface Product {
  productId: string;
  shopId: string;
  name: string;
  barcode: string | null;
  category: string;
  unit: ProductUnit;
  sellingPricePaise: number;
  purchasePricePaise: number | null;
  stockQuantityMilli: number;
  lowStockThresholdMilli: number;
  taxable: boolean;
  gstRateBps: number;
  hsnCode: string | null;
  isActive: boolean;
  updatedAt: number;
}

export interface Customer {
  customerId: string;
  shopId: string;
  name: string;
  mobile: string;
  address: string | null;
  whatsappConsent: boolean;
  notes: string | null;
  updatedAt: number;
}

export interface BillLineSnapshot {
  productId: string;
  productName: string;
  hsnCode: string | null;
  unit: string;
  quantityMilli: number;
  unitPricePaise: number;
  grossAmountPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  gstRateBps: number;
  taxPaise: number;
  lineTotalPaise: number;
}

export interface Bill {
  billId: string;
  shopId: string;
  invoiceNumber: string;
  financialYear: string;
  issueDate: number;
  customerId: string | null;
  customerNameSnapshot: string | null;
  customerMobileSnapshot: string | null;
  itemsSnapshot: BillLineSnapshot[];
  subtotalPaise: number;
  discountPaise: number;
  taxableValuePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  paidAmountPaise: number;
  balancePaise: number;
  paymentStatus: PaymentStatus;
  billStatus: BillStatus;
  cancellationReason?: string | null;
  cancelledAt?: number | null;
  syncStatus: SyncStatus;
  createdAt: number;
}

export interface Payment {
  paymentId: string;
  billId: string;
  shopId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  paymentDate: number;
  referenceNote?: string | null;
}

export interface StockMovement {
  movementId: string;
  shopId: string;
  productId: string;
  productNameSnapshot: string;
  movementType: StockMovementType;
  quantityChangeMilli: number;
  reason: string;
  referenceBillId: string | null;
  createdAt: number;
}

export interface Settings {
  shopId: string;
  language: LanguageCode;
  receiptWidth: ReceiptWidth;
  invoicePrefix: string;
  receiptFooter: string;
  taxPricingMode: TaxPricingMode;
  printerName: string | null;
  printerDeviceId: string | null;
}

export interface InvoiceCounter {
  key: string; // `${shopId}_${financialYear}`
  shopId: string;
  financialYear: string;
  lastSequence: number;
}

export interface SyncOutboxItem {
  outboxId: string; // `${entityType}_${entityId}` for idempotent coalescing
  shopId: string;
  entityType: 'SHOP' | 'PRODUCT' | 'CUSTOMER' | 'BILL' | 'PAYMENT' | 'STOCK_MOVEMENT' | 'SETTINGS';
  entityId: string;
  payloadJson: string;
  status: SyncStatus;
  retryCount: number;
  lastError: string | null;
  createdAt: number;
}

export interface PaymentEntryInput {
  method: Exclude<PaymentMethod, 'REFUND'>;
  amountPaise: number;
  referenceNote?: string;
}

export interface HeldBillLine {
  productId: string;
  quantityMilli: number;
  discountType: DiscountType;
  discountValue: number;
}

export interface HeldBill {
  holdId: string;
  shopId: string;
  label: string;
  customerId: string | null;
  billDiscountType: DiscountType;
  billDiscountValue: number;
  lines: HeldBillLine[];
  createdAt: number;
}
