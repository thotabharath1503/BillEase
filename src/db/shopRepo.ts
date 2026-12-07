import { and, desc, eq, notInArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  bills,
  customers,
  heldBills,
  invoiceCounters,
  payments,
  products,
  shopSettings,
  shops,
  stockMovements,
} from './schema.ts';
import type {
  Bill,
  BillStatus,
  Customer,
  DiscountType,
  GstRegistrationType,
  HeldBill,
  InvoiceCounter,
  LanguageCode,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductUnit,
  ReceiptWidth,
  Settings,
  Shop,
  StockMovement,
  StockMovementType,
  TaxPricingMode,
} from '../types/domain.ts';

export interface ShopSnapshotPayload {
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

export async function getShopSnapshotByOwnerUid(
  ownerUid: string
): Promise<ShopSnapshotPayload | null> {
  try {
    const ownedShops = await db
      .select()
      .from(shops)
      .where(eq(shops.ownerUid, ownerUid))
      .limit(1);

    if (ownedShops.length === 0) {
      return null;
    }

    const s = ownedShops[0];
    const [
      settingsRows,
      productRows,
      customerRows,
      billRows,
      paymentRows,
      movementRows,
      counterRows,
      heldRows,
    ] = await Promise.all([
      db.select().from(shopSettings).where(eq(shopSettings.shopId, s.shopId)).limit(1),
      db.select().from(products).where(eq(products.shopId, s.shopId)),
      db.select().from(customers).where(eq(customers.shopId, s.shopId)),
      db
        .select()
        .from(bills)
        .where(eq(bills.shopId, s.shopId))
        .orderBy(desc(bills.issueDate)),
      db
        .select()
        .from(payments)
        .where(eq(payments.shopId, s.shopId))
        .orderBy(desc(payments.paymentDate)),
      db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.shopId, s.shopId))
        .orderBy(desc(stockMovements.createdAt)),
      db.select().from(invoiceCounters).where(eq(invoiceCounters.shopId, s.shopId)),
      db
        .select()
        .from(heldBills)
        .where(eq(heldBills.shopId, s.shopId))
        .orderBy(desc(heldBills.createdAt)),
    ]);

    const st = settingsRows[0];
    const shop: Shop = {
      shopId: s.shopId,
      ownerId: s.ownerId,
      shopName: s.shopName,
      ownerName: s.ownerName,
      mobile: s.mobile,
      address: s.address,
      state: s.state,
      gstin: s.gstin,
      gstRegistrationType: s.gstRegistrationType as GstRegistrationType,
      upiId: s.upiId,
      language: (s.language === 'te' ? 'te' : 'en') as LanguageCode,
      createdAt: s.createdAt,
    };

    const settings: Settings = st
      ? {
          shopId: st.shopId,
          language: (st.language === 'te' ? 'te' : 'en') as LanguageCode,
          receiptWidth: (st.receiptWidth === 'MM_80' ? 'MM_80' : 'MM_58') as ReceiptWidth,
          invoicePrefix: st.invoicePrefix,
          receiptFooter: st.receiptFooter,
          taxPricingMode: (st.taxPricingMode === 'EXCLUSIVE'
            ? 'EXCLUSIVE'
            : 'INCLUSIVE') as TaxPricingMode,
          printerName: st.printerName,
          printerDeviceId: st.printerDeviceId,
        }
      : {
          shopId: s.shopId,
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
      settings,
      products: productRows.map((p) => ({
        productId: p.productId,
        shopId: p.shopId,
        name: p.name,
        barcode: p.barcode,
        category: p.category,
        unit: p.unit as ProductUnit,
        sellingPricePaise: p.sellingPricePaise,
        purchasePricePaise: p.purchasePricePaise,
        stockQuantityMilli: p.stockQuantityMilli,
        lowStockThresholdMilli: p.lowStockThresholdMilli,
        taxable: p.taxable,
        gstRateBps: p.gstRateBps,
        hsnCode: p.hsnCode,
        isActive: p.isActive,
        updatedAt: p.updatedAt,
      })),
      customers: customerRows.map((c) => ({
        customerId: c.customerId,
        shopId: c.shopId,
        name: c.name,
        mobile: c.mobile,
        address: c.address,
        whatsappConsent: c.whatsappConsent,
        notes: c.notes,
        updatedAt: c.updatedAt,
      })),
      bills: billRows.map((b) => ({
        billId: b.billId,
        shopId: b.shopId,
        invoiceNumber: b.invoiceNumber,
        financialYear: b.financialYear,
        issueDate: b.issueDate,
        customerId: b.customerId,
        customerNameSnapshot: b.customerNameSnapshot,
        customerMobileSnapshot: b.customerMobileSnapshot,
        itemsSnapshot: b.itemsSnapshot,
        subtotalPaise: b.subtotalPaise,
        discountPaise: b.discountPaise,
        taxableValuePaise: b.taxableValuePaise,
        taxPaise: b.taxPaise,
        grandTotalPaise: b.grandTotalPaise,
        paidAmountPaise: b.paidAmountPaise,
        balancePaise: b.balancePaise,
        paymentStatus: b.paymentStatus as PaymentStatus,
        billStatus: b.billStatus as BillStatus,
        cancellationReason: b.cancellationReason,
        cancelledAt: b.cancelledAt,
        syncStatus: 'SYNCED',
        createdAt: b.createdAt,
      })),
      payments: paymentRows.map((pay) => ({
        paymentId: pay.paymentId,
        billId: pay.billId,
        shopId: pay.shopId,
        amountPaise: pay.amountPaise,
        paymentMethod: pay.paymentMethod as PaymentMethod,
        paymentDate: pay.paymentDate,
        referenceNote: pay.referenceNote,
      })),
      stockMovements: movementRows.map((m) => ({
        movementId: m.movementId,
        shopId: m.shopId,
        productId: m.productId,
        productNameSnapshot: m.productNameSnapshot,
        movementType: m.movementType as StockMovementType,
        quantityChangeMilli: m.quantityChangeMilli,
        reason: m.reason,
        referenceBillId: m.referenceBillId,
        createdAt: m.createdAt,
      })),
      invoiceCounters: counterRows.map((ic) => ({
        key: ic.key,
        shopId: ic.shopId,
        financialYear: ic.financialYear,
        lastSequence: ic.lastSequence,
      })),
      heldBills: heldRows.map((hb) => ({
        holdId: hb.holdId,
        shopId: hb.shopId,
        label: hb.label,
        customerId: hb.customerId,
        billDiscountType: hb.billDiscountType as DiscountType,
        billDiscountValue: hb.billDiscountValue,
        lines: hb.lines,
        createdAt: hb.createdAt,
      })),
    };
  } catch (error) {
    console.error('Failed to load shop snapshot from database:', error);
    throw new Error('Unable to load your shop data right now. Please try again.', {
      cause: error,
    });
  }
}

export async function syncShopSnapshotForOwner(
  ownerUid: string,
  payload: ShopSnapshotPayload
): Promise<{ syncedAt: number }> {
  try {
    const existing = await db
      .select({ shopId: shops.shopId, ownerUid: shops.ownerUid })
      .from(shops)
      .where(eq(shops.shopId, payload.shop.shopId))
      .limit(1);

    if (existing.length > 0 && existing[0].ownerUid !== ownerUid) {
      throw new Error('FORBIDDEN_SHOP_OWNERSHIP');
    }

    const shopId = payload.shop.shopId;

    await db.transaction(async (tx) => {
      await tx
        .insert(shops)
        .values({
          shopId,
          ownerUid,
          ownerId: ownerUid,
          shopName: payload.shop.shopName,
          ownerName: payload.shop.ownerName,
          mobile: payload.shop.mobile,
          address: payload.shop.address,
          state: payload.shop.state,
          gstin: payload.shop.gstin ?? null,
          gstRegistrationType: payload.shop.gstRegistrationType,
          upiId: payload.shop.upiId ?? null,
          language: payload.shop.language,
          createdAt: payload.shop.createdAt,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: shops.shopId,
          set: {
            shopName: payload.shop.shopName,
            ownerName: payload.shop.ownerName,
            mobile: payload.shop.mobile,
            address: payload.shop.address,
            state: payload.shop.state,
            gstin: payload.shop.gstin ?? null,
            gstRegistrationType: payload.shop.gstRegistrationType,
            upiId: payload.shop.upiId ?? null,
            language: payload.shop.language,
            updatedAt: new Date(),
          },
        });

      await tx
        .insert(shopSettings)
        .values({
          shopId,
          language: payload.settings.language,
          receiptWidth: payload.settings.receiptWidth,
          invoicePrefix: payload.settings.invoicePrefix,
          receiptFooter: payload.settings.receiptFooter,
          taxPricingMode: payload.settings.taxPricingMode,
          printerName: payload.settings.printerName ?? null,
          printerDeviceId: payload.settings.printerDeviceId ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: shopSettings.shopId,
          set: {
            language: payload.settings.language,
            receiptWidth: payload.settings.receiptWidth,
            invoicePrefix: payload.settings.invoicePrefix,
            receiptFooter: payload.settings.receiptFooter,
            taxPricingMode: payload.settings.taxPricingMode,
            printerName: payload.settings.printerName ?? null,
            printerDeviceId: payload.settings.printerDeviceId ?? null,
            updatedAt: new Date(),
          },
        });

      for (const p of payload.products) {
        if (p.shopId !== shopId) continue;
        await tx
          .insert(products)
          .values({
            productId: p.productId,
            shopId,
            name: p.name,
            barcode: p.barcode ?? null,
            category: p.category,
            unit: p.unit,
            sellingPricePaise: p.sellingPricePaise,
            purchasePricePaise: p.purchasePricePaise ?? null,
            stockQuantityMilli: p.stockQuantityMilli,
            lowStockThresholdMilli: p.lowStockThresholdMilli,
            taxable: p.taxable,
            gstRateBps: p.gstRateBps,
            hsnCode: p.hsnCode ?? null,
            isActive: p.isActive,
            updatedAt: p.updatedAt,
          })
          .onConflictDoUpdate({
            target: products.productId,
            setWhere: eq(products.shopId, shopId),
            set: {
              name: p.name,
              barcode: p.barcode ?? null,
              category: p.category,
              unit: p.unit,
              sellingPricePaise: p.sellingPricePaise,
              purchasePricePaise: p.purchasePricePaise ?? null,
              stockQuantityMilli: p.stockQuantityMilli,
              lowStockThresholdMilli: p.lowStockThresholdMilli,
              taxable: p.taxable,
              gstRateBps: p.gstRateBps,
              hsnCode: p.hsnCode ?? null,
              isActive: p.isActive,
              updatedAt: p.updatedAt,
            },
          });
      }

      for (const c of payload.customers) {
        if (c.shopId !== shopId) continue;
        await tx
          .insert(customers)
          .values({
            customerId: c.customerId,
            shopId,
            name: c.name,
            mobile: c.mobile,
            address: c.address ?? null,
            whatsappConsent: c.whatsappConsent,
            notes: c.notes ?? null,
            updatedAt: c.updatedAt,
          })
          .onConflictDoUpdate({
            target: customers.customerId,
            setWhere: eq(customers.shopId, shopId),
            set: {
              name: c.name,
              mobile: c.mobile,
              address: c.address ?? null,
              whatsappConsent: c.whatsappConsent,
              notes: c.notes ?? null,
              updatedAt: c.updatedAt,
            },
          });
      }

      for (const b of payload.bills) {
        if (b.shopId !== shopId) continue;
        await tx
          .insert(bills)
          .values({
            billId: b.billId,
            shopId,
            invoiceNumber: b.invoiceNumber,
            financialYear: b.financialYear,
            issueDate: b.issueDate,
            customerId: b.customerId ?? null,
            customerNameSnapshot: b.customerNameSnapshot ?? null,
            customerMobileSnapshot: b.customerMobileSnapshot ?? null,
            itemsSnapshot: b.itemsSnapshot,
            subtotalPaise: b.subtotalPaise,
            discountPaise: b.discountPaise,
            taxableValuePaise: b.taxableValuePaise,
            taxPaise: b.taxPaise,
            grandTotalPaise: b.grandTotalPaise,
            paidAmountPaise: b.paidAmountPaise,
            balancePaise: b.balancePaise,
            paymentStatus: b.paymentStatus,
            billStatus: b.billStatus,
            cancellationReason: b.cancellationReason ?? null,
            cancelledAt: b.cancelledAt ?? null,
            createdAt: b.createdAt,
          })
          .onConflictDoUpdate({
            target: bills.billId,
            setWhere: eq(bills.shopId, shopId),
            set: {
              paidAmountPaise: b.paidAmountPaise,
              balancePaise: b.balancePaise,
              paymentStatus: b.paymentStatus,
              billStatus: b.billStatus,
              cancellationReason: b.cancellationReason ?? null,
              cancelledAt: b.cancelledAt ?? null,
            },
          });
      }

      for (const pay of payload.payments) {
        if (pay.shopId !== shopId) continue;
        await tx
          .insert(payments)
          .values({
            paymentId: pay.paymentId,
            billId: pay.billId,
            shopId,
            amountPaise: pay.amountPaise,
            paymentMethod: pay.paymentMethod,
            paymentDate: pay.paymentDate,
            referenceNote: pay.referenceNote ?? null,
          })
          .onConflictDoNothing({ target: payments.paymentId });
      }

      for (const m of payload.stockMovements) {
        if (m.shopId !== shopId) continue;
        await tx
          .insert(stockMovements)
          .values({
            movementId: m.movementId,
            shopId,
            productId: m.productId,
            productNameSnapshot: m.productNameSnapshot,
            movementType: m.movementType,
            quantityChangeMilli: m.quantityChangeMilli,
            reason: m.reason,
            referenceBillId: m.referenceBillId ?? null,
            createdAt: m.createdAt,
          })
          .onConflictDoNothing({ target: stockMovements.movementId });
      }

      for (const ic of payload.invoiceCounters) {
        if (ic.shopId !== shopId) continue;
        await tx
          .insert(invoiceCounters)
          .values({
            key: ic.key,
            shopId,
            financialYear: ic.financialYear,
            lastSequence: ic.lastSequence,
          })
          .onConflictDoUpdate({
            target: invoiceCounters.key,
            setWhere: eq(invoiceCounters.shopId, shopId),
            set: {
              lastSequence: ic.lastSequence,
            },
          });
      }

      const activeHoldIds = payload.heldBills
        .filter((hb) => hb.shopId === shopId)
        .map((hb) => hb.holdId);

      if (activeHoldIds.length === 0) {
        await tx.delete(heldBills).where(eq(heldBills.shopId, shopId));
      } else {
        await tx
          .delete(heldBills)
          .where(and(eq(heldBills.shopId, shopId), notInArray(heldBills.holdId, activeHoldIds)));
      }

      for (const hb of payload.heldBills) {
        if (hb.shopId !== shopId) continue;
        await tx
          .insert(heldBills)
          .values({
            holdId: hb.holdId,
            shopId,
            label: hb.label,
            customerId: hb.customerId ?? null,
            billDiscountType: hb.billDiscountType,
            billDiscountValue: hb.billDiscountValue,
            lines: hb.lines,
            createdAt: hb.createdAt,
          })
          .onConflictDoUpdate({
            target: heldBills.holdId,
            setWhere: eq(heldBills.shopId, shopId),
            set: {
              label: hb.label,
              customerId: hb.customerId ?? null,
              billDiscountType: hb.billDiscountType,
              billDiscountValue: hb.billDiscountValue,
              lines: hb.lines,
            },
          });
      }
    });

    return { syncedAt: Date.now() };
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN_SHOP_OWNERSHIP') {
      throw error;
    }
    console.error('Failed to sync shop snapshot to database:', error);
    throw new Error('Unable to save your shop backup right now. Please try again.', {
      cause: error,
    });
  }
}
