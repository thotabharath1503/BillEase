import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { BillLineSnapshot, HeldBillLine } from '../types/domain.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shops = pgTable('shops', {
  shopId: text('shop_id').primaryKey(),
  ownerUid: text('owner_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull(),
  shopName: text('shop_name').notNull(),
  ownerName: text('owner_name').notNull(),
  mobile: text('mobile').notNull(),
  address: text('address').notNull(),
  state: text('state').notNull(),
  gstin: text('gstin'),
  gstRegistrationType: text('gst_registration_type').notNull(),
  upiId: text('upi_id'),
  language: text('language').notNull().default('en'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shopSettings = pgTable('shop_settings', {
  shopId: text('shop_id')
    .primaryKey()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  language: text('language').notNull().default('en'),
  receiptWidth: text('receipt_width').notNull().default('MM_58'),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  receiptFooter: text('receipt_footer').notNull().default('Thank you! Visit again.'),
  taxPricingMode: text('tax_pricing_mode').notNull().default('INCLUSIVE'),
  printerName: text('printer_name'),
  printerDeviceId: text('printer_device_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  productId: text('product_id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  barcode: text('barcode'),
  category: text('category').notNull(),
  unit: text('unit').notNull(),
  sellingPricePaise: integer('selling_price_paise').notNull(),
  purchasePricePaise: integer('purchase_price_paise'),
  stockQuantityMilli: integer('stock_quantity_milli').notNull(),
  lowStockThresholdMilli: integer('low_stock_threshold_milli').notNull(),
  taxable: boolean('taxable').notNull().default(false),
  gstRateBps: integer('gst_rate_bps').notNull().default(0),
  hsnCode: text('hsn_code'),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const customers = pgTable('customers', {
  customerId: text('customer_id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  address: text('address'),
  whatsappConsent: boolean('whatsapp_consent').notNull().default(false),
  notes: text('notes'),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const bills = pgTable('bills', {
  billId: text('bill_id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull(),
  financialYear: text('financial_year').notNull(),
  issueDate: bigint('issue_date', { mode: 'number' }).notNull(),
  customerId: text('customer_id'),
  customerNameSnapshot: text('customer_name_snapshot'),
  customerMobileSnapshot: text('customer_mobile_snapshot'),
  itemsSnapshot: jsonb('items_snapshot').$type<BillLineSnapshot[]>().notNull(),
  subtotalPaise: integer('subtotal_paise').notNull(),
  discountPaise: integer('discount_paise').notNull(),
  taxableValuePaise: integer('taxable_value_paise').notNull(),
  taxPaise: integer('tax_paise').notNull(),
  grandTotalPaise: integer('grand_total_paise').notNull(),
  paidAmountPaise: integer('paid_amount_paise').notNull(),
  balancePaise: integer('balance_paise').notNull(),
  paymentStatus: text('payment_status').notNull(),
  billStatus: text('bill_status').notNull(),
  cancellationReason: text('cancellation_reason'),
  cancelledAt: bigint('cancelled_at', { mode: 'number' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const payments = pgTable('payments', {
  paymentId: text('payment_id').primaryKey(),
  billId: text('bill_id')
    .notNull()
    .references(() => bills.billId, { onDelete: 'cascade' }),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  amountPaise: integer('amount_paise').notNull(),
  paymentMethod: text('payment_method').notNull(),
  paymentDate: bigint('payment_date', { mode: 'number' }).notNull(),
  referenceNote: text('reference_note'),
});

export const stockMovements = pgTable('stock_movements', {
  movementId: text('movement_id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  productId: text('product_id').notNull(),
  productNameSnapshot: text('product_name_snapshot').notNull(),
  movementType: text('movement_type').notNull(),
  quantityChangeMilli: integer('quantity_change_milli').notNull(),
  reason: text('reason').notNull(),
  referenceBillId: text('reference_bill_id'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const invoiceCounters = pgTable('invoice_counters', {
  key: text('key').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  financialYear: text('financial_year').notNull(),
  lastSequence: integer('last_sequence').notNull(),
});

export const heldBills = pgTable('held_bills', {
  holdId: text('hold_id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.shopId, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  customerId: text('customer_id'),
  billDiscountType: text('bill_discount_type').notNull(),
  billDiscountValue: integer('bill_discount_value').notNull(),
  lines: jsonb('lines').$type<HeldBillLine[]>().notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  shops: many(shops),
}));

export const shopsRelations = relations(shops, ({ one, many }) => ({
  owner: one(users, {
    fields: [shops.ownerUid],
    references: [users.uid],
  }),
  settings: one(shopSettings, {
    fields: [shops.shopId],
    references: [shopSettings.shopId],
  }),
  products: many(products),
  customers: many(customers),
  bills: many(bills),
  payments: many(payments),
  stockMovements: many(stockMovements),
  invoiceCounters: many(invoiceCounters),
  heldBills: many(heldBills),
}));

export const billsRelations = relations(bills, ({ one, many }) => ({
  shop: one(shops, {
    fields: [bills.shopId],
    references: [shops.shopId],
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  bill: one(bills, {
    fields: [payments.billId],
    references: [bills.billId],
  }),
  shop: one(shops, {
    fields: [payments.shopId],
    references: [shops.shopId],
  }),
}));
