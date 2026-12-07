import type {
  BillLineSnapshot,
  DiscountType,
  GstRegistrationType,
  PaymentStatus,
  TaxPricingMode,
} from '../types/domain';

export interface CartItemInput {
  productId: string;
  productName: string;
  hsnCode: string | null;
  unitShortLabel: string;
  quantityMilli: number;
  unitPricePaise: number;
  discountType: DiscountType;
  discountValue: number; // paise or bps
  taxable: boolean;
  gstRateBps: number;
}

export interface BillCalculationResult {
  lines: BillLineSnapshot[];
  subtotalPaise: number;
  itemDiscountTotalPaise: number;
  billDiscountPaise: number;
  totalDiscountPaise: number;
  taxableValuePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
}

/**
 * Uses exact BigInt integer division with HALF_UP rounding to guarantee
 * zero floating-point rounding drift for paise and milli-unit quantities.
 */
function divHalfUp(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) throw new Error('Denominator must be positive');
  const half = denominator / 2n;
  const rounded = (numerator + half) / denominator;
  return Number(rounded);
}

export function calculateBill(
  items: CartItemInput[],
  billDiscountType: DiscountType,
  billDiscountValue: number,
  gstRegistrationType: GstRegistrationType,
  taxPricingMode: TaxPricingMode
): BillCalculationResult {
  if (items.length === 0) {
    return {
      lines: [],
      subtotalPaise: 0,
      itemDiscountTotalPaise: 0,
      billDiscountPaise: 0,
      totalDiscountPaise: 0,
      taxableValuePaise: 0,
      taxPaise: 0,
      grandTotalPaise: 0,
    };
  }

  const chargeGstSeparately = gstRegistrationType === 'REGULAR';

  const intermediate = items.map((item) => {
    if (item.quantityMilli <= 0) throw new Error('Quantity must be positive');
    if (item.unitPricePaise < 0) throw new Error('Price cannot be negative');

    const grossPaise = divHalfUp(
      BigInt(item.unitPricePaise) * BigInt(item.quantityMilli),
      1000n
    );

    const itemDiscPaise =
      item.discountType === 'FIXED_PAISE'
        ? Math.max(0, Math.min(item.discountValue, grossPaise))
        : divHalfUp(
            BigInt(grossPaise) * BigInt(Math.max(0, Math.min(item.discountValue, 10000))),
            10000n
          );

    const netAfterItemDiscount = Math.max(0, grossPaise - itemDiscPaise);
    return {
      item,
      grossPaise,
      itemDiscPaise,
      netAfterItemDiscount,
    };
  });

  const subtotalPaise = intermediate.reduce((sum, l) => sum + l.grossPaise, 0);
  const itemDiscountTotalPaise = intermediate.reduce((sum, l) => sum + l.itemDiscPaise, 0);
  const totalAfterItemDiscounts = intermediate.reduce((sum, l) => sum + l.netAfterItemDiscount, 0);

  const billDiscountPaise =
    billDiscountType === 'FIXED_PAISE'
      ? Math.max(0, Math.min(billDiscountValue, totalAfterItemDiscounts))
      : divHalfUp(
          BigInt(totalAfterItemDiscounts) * BigInt(Math.max(0, Math.min(billDiscountValue, 10000))),
          10000n
        );

  let remainingBillDisc = billDiscountPaise;

  const lines: BillLineSnapshot[] = intermediate.map((line, index) => {
    let allocatedBillDisc = 0;
    if (totalAfterItemDiscounts > 0 && billDiscountPaise > 0) {
      if (index === intermediate.length - 1) {
        allocatedBillDisc = remainingBillDisc;
      } else {
        const share = divHalfUp(
          BigInt(billDiscountPaise) * BigInt(line.netAfterItemDiscount),
          BigInt(totalAfterItemDiscounts)
        );
        allocatedBillDisc = Math.min(share, remainingBillDisc);
        remainingBillDisc -= allocatedBillDisc;
      }
    }

    const discountedLineAmount = Math.max(0, line.netAfterItemDiscount - allocatedBillDisc);
    const effectiveGstBps =
      chargeGstSeparately && line.item.taxable ? Math.max(0, line.item.gstRateBps) : 0;

    let taxableValuePaise = discountedLineAmount;
    let taxPaise = 0;
    let lineTotalPaise = discountedLineAmount;

    if (effectiveGstBps > 0) {
      if (taxPricingMode === 'EXCLUSIVE') {
        taxPaise = divHalfUp(BigInt(discountedLineAmount) * BigInt(effectiveGstBps), 10000n);
        taxableValuePaise = discountedLineAmount;
        lineTotalPaise = discountedLineAmount + taxPaise;
      } else {
        taxableValuePaise = divHalfUp(
          BigInt(discountedLineAmount) * 10000n,
          BigInt(10000 + effectiveGstBps)
        );
        taxPaise = Math.max(0, discountedLineAmount - taxableValuePaise);
        lineTotalPaise = discountedLineAmount;
      }
    }

    return {
      productId: line.item.productId,
      productName: line.item.productName,
      hsnCode: line.item.hsnCode,
      unit: line.item.unitShortLabel,
      quantityMilli: line.item.quantityMilli,
      unitPricePaise: line.item.unitPricePaise,
      grossAmountPaise: line.grossPaise,
      discountPaise: line.itemDiscPaise + allocatedBillDisc,
      taxableValuePaise,
      gstRateBps: effectiveGstBps,
      taxPaise,
      lineTotalPaise,
    };
  });

  return {
    lines,
    subtotalPaise,
    itemDiscountTotalPaise,
    billDiscountPaise,
    totalDiscountPaise: itemDiscountTotalPaise + billDiscountPaise,
    taxableValuePaise: lines.reduce((sum, l) => sum + l.taxableValuePaise, 0),
    taxPaise: lines.reduce((sum, l) => sum + l.taxPaise, 0),
    grandTotalPaise: lines.reduce((sum, l) => sum + l.lineTotalPaise, 0),
  };
}

export function resolvePaymentStatus(grandTotalPaise: number, paidAmountPaise: number): PaymentStatus {
  if (grandTotalPaise === 0) return 'PAID';
  if (paidAmountPaise >= grandTotalPaise) return 'PAID';
  if (paidAmountPaise > 0) return 'PARTIAL';
  return 'UNPAID';
}
