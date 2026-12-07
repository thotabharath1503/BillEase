import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  DiscountType,
  HeldBill,
  LanguageCode,
  Payment,
  PaymentEntryInput,
  Product,
  Settings,
  Shop,
} from '../types/domain';
import { PRODUCT_UNITS } from '../types/domain';
import {
  completeBillTransaction,
  deleteHeldBill,
  saveHeldBill,
  saveShopAndSettings,
} from '../db/billeaseDb';
import { calculateBill } from '../utils/billingCalculator';
import { getTranslations } from '../utils/i18n';
import {
  formatDateTime,
  formatPaise,
  formatPaisePlain,
  formatQuantityMilli,
  generateUuid,
  parsePercentToBps,
  parseQuantityToMilli,
  parseRupeesToPaise,
} from '../utils/money';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ReceiptModal } from './ReceiptModal';
import { UpiQrCard } from './UpiQrCard';

interface CartLine {
  product: Product;
  quantityMilli: number;
  discountType: DiscountType;
  discountValue: number;
}

interface BillingViewProps {
  shop: Shop;
  settings: Settings;
  language: LanguageCode;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  heldBills: HeldBill[];
  onDataChanged: () => Promise<void>;
  onGoToProducts: () => void;
  onGoToCustomers: () => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  shop,
  settings,
  language,
  products,
  customers,
  bills,
  heldBills,
  onDataChanged,
  onGoToProducts,
  onGoToCustomers,
}) => {
  const t = getTranslations(language);
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pendingBillId, setPendingBillId] = useState<string>(() => generateUuid());
  const [showCartQr, setShowCartQr] = useState(false);
  const [paymentInitialMethod, setPaymentInitialMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [billDiscountType, setBillDiscountType] = useState<DiscountType>('FIXED_PAISE');
  const [billDiscountValue, setBillDiscountValue] = useState(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Dialog states
  const [showScanner, setShowScanner] = useState(false);
  const [qtyEditLine, setQtyEditLine] = useState<CartLine | null>(null);
  const [qtyInput, setQtyInput] = useState('');
  const [itemDiscountLine, setItemDiscountLine] = useState<CartLine | null>(null);
  const [showBillDiscountModal, setShowBillDiscountModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<{ bill: Bill; payments: Payment[] } | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(activeProducts.map((p) => p.category))).sort((a, b) =>
      a.localeCompare(b)
    );
    return ['ALL', ...unique];
  }, [activeProducts]);

  const effectiveCategory = categories.includes(selectedCategory) ? selectedCategory : 'ALL';

  const soldCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bill of bills) {
      if (bill.billStatus !== 'COMPLETED') continue;
      for (const line of bill.itemsSnapshot) {
        counts.set(line.productId, (counts.get(line.productId) ?? 0) + 1);
      }
    }
    return counts;
  }, [bills]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      if (effectiveCategory !== 'ALL' && p.category !== effectiveCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aCount = soldCountMap.get(a.productId) ?? 0;
      const bCount = soldCountMap.get(b.productId) ?? 0;
      if (bCount !== aCount) return bCount - aCount;
      return a.name.localeCompare(b.name);
    });
  }, [activeProducts, effectiveCategory, search, soldCountMap]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.customerId === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const calculation = useMemo(
    () =>
      calculateBill(
        cart.map((line) => ({
          productId: line.product.productId,
          productName: line.product.name,
          hsnCode: line.product.hsnCode,
          unitShortLabel: PRODUCT_UNITS[line.product.unit].shortLabel,
          quantityMilli: line.quantityMilli,
          unitPricePaise: line.product.sellingPricePaise,
          discountType: line.discountType,
          discountValue: line.discountValue,
          taxable: line.product.taxable,
          gstRateBps: line.product.gstRateBps,
        })),
        billDiscountType,
        billDiscountValue,
        shop.gstRegistrationType,
        settings.taxPricingMode
      ),
    [cart, billDiscountType, billDiscountValue, shop.gstRegistrationType, settings.taxPricingMode]
  );

  const addProductToCart = (product: Product, addMilli = 1000) => {
    setErrorMsg(null);
    if (product.stockQuantityMilli <= 0) {
      setErrorMsg(`${product.name} is out of stock.`);
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.productId === product.productId);
      if (idx >= 0) {
        const existing = prev[idx];
        const nextQty = existing.quantityMilli + addMilli;
        if (nextQty > product.stockQuantityMilli) {
          setErrorMsg(
            `Only ${formatQuantityMilli(product.stockQuantityMilli)} ${PRODUCT_UNITS[product.unit].shortLabel} available for ${product.name}.`
          );
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...existing, quantityMilli: nextQty };
        return copy;
      }
      const initialQty = Math.min(addMilli, product.stockQuantityMilli);
      return [
        ...prev,
        { product, quantityMilli: initialQty, discountType: 'FIXED_PAISE', discountValue: 0 },
      ];
    });
  };

  const updateLineQty = (productId: string, newQtyMilli: number) => {
    setErrorMsg(null);
    if (newQtyMilli <= 0) {
      setCart((prev) => prev.filter((l) => l.product.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.productId !== productId) return l;
        if (newQtyMilli > l.product.stockQuantityMilli) {
          setErrorMsg(
            `Exceeds available stock (${formatQuantityMilli(l.product.stockQuantityMilli)} ${PRODUCT_UNITS[l.product.unit].shortLabel}) for ${l.product.name}.`
          );
          return l;
        }
        return { ...l, quantityMilli: newQtyMilli };
      })
    );
  };

  const handleBarcodeDetected = (code: string) => {
    setShowScanner(false);
    const match = activeProducts.find(
      (p) => p.barcode && p.barcode.toLowerCase() === code.trim().toLowerCase()
    );
    if (match) {
      addProductToCart(match, 1000);
    } else {
      setErrorMsg(`No active product matches barcode "${code}".`);
    }
  };

  const handleHoldCurrentCart = async () => {
    if (cart.length === 0) return;
    const customerLabel = selectedCustomer?.name ?? t.walkInCustomer;
    const held: HeldBill = {
      holdId: generateUuid(),
      shopId: shop.shopId,
      label: `${customerLabel} · ${formatPaise(calculation.grandTotalPaise)}`,
      customerId: selectedCustomerId || null,
      billDiscountType,
      billDiscountValue,
      lines: cart.map((line) => ({
        productId: line.product.productId,
        quantityMilli: line.quantityMilli,
        discountType: line.discountType,
        discountValue: line.discountValue,
      })),
      createdAt: Date.now(),
    };
    await saveHeldBill(held);
    setCart([]);
    setPendingBillId(generateUuid());
    setShowCartQr(false);
    setBillDiscountType('FIXED_PAISE');
    setBillDiscountValue(0);
    setSelectedCustomerId('');
    setErrorMsg(null);
    await onDataChanged();
  };

  const handleResumeHeldBill = async (held: HeldBill) => {
    setErrorMsg(null);
    // Park current non-empty cart automatically so shopkeeper never loses active work
    if (cart.length > 0) {
      const currentHeld: HeldBill = {
        holdId: generateUuid(),
        shopId: shop.shopId,
        label: `${selectedCustomer?.name ?? t.walkInCustomer} · ${formatPaise(calculation.grandTotalPaise)}`,
        customerId: selectedCustomerId || null,
        billDiscountType,
        billDiscountValue,
        lines: cart.map((line) => ({
          productId: line.product.productId,
          quantityMilli: line.quantityMilli,
          discountType: line.discountType,
          discountValue: line.discountValue,
        })),
        createdAt: Date.now(),
      };
      await saveHeldBill(currentHeld);
    }

    const restoredLines: CartLine[] = [];
    const warnings: string[] = [];

    for (const hl of held.lines) {
      const prod = activeProducts.find((p) => p.productId === hl.productId);
      if (!prod || prod.stockQuantityMilli <= 0) {
        warnings.push('Some items are no longer in stock and were skipped.');
        continue;
      }
      const qtyMilli = Math.min(hl.quantityMilli, prod.stockQuantityMilli);
      if (qtyMilli < hl.quantityMilli) {
        warnings.push(`${prod.name} quantity was adjusted to available stock.`);
      }
      restoredLines.push({
        product: prod,
        quantityMilli: qtyMilli,
        discountType: hl.discountType,
        discountValue: hl.discountValue,
      });
    }

    await deleteHeldBill(held.holdId);
    setCart(restoredLines);
    setPendingBillId(generateUuid());
    setShowCartQr(false);
    setBillDiscountType(held.billDiscountType);
    setBillDiscountValue(held.billDiscountValue);
    setSelectedCustomerId(
      held.customerId && customers.some((c) => c.customerId === held.customerId)
        ? held.customerId
        : ''
    );
    if (warnings.length > 0) {
      setErrorMsg(Array.from(new Set(warnings)).join(' '));
    }
    await onDataChanged();
  };

  const handleDiscardHeldBill = async (holdId: string) => {
    await deleteHeldBill(holdId);
    await onDataChanged();
  };

  const handleCompleteSale = async (payments: PaymentEntryInput[]) => {
    try {
      const result = await completeBillTransaction({
        billId: pendingBillId,
        shopId: shop.shopId,
        customer: selectedCustomer,
        lines: calculation.lines,
        subtotalPaise: calculation.subtotalPaise,
        discountPaise: calculation.totalDiscountPaise,
        taxableValuePaise: calculation.taxableValuePaise,
        taxPaise: calculation.taxPaise,
        grandTotalPaise: calculation.grandTotalPaise,
        payments,
      });
      setShowPaymentModal(false);
      setCart([]);
      setPendingBillId(generateUuid());
      setShowCartQr(false);
      setBillDiscountType('FIXED_PAISE');
      setBillDiscountValue(0);
      setSelectedCustomerId('');
      setErrorMsg(null);
      await onDataChanged();
      setSavedReceipt(result);
    } catch (err) {
      setShowPaymentModal(false);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save bill.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t.newBillTitle}</h2>
          <p className="text-xs text-slate-500">
            {shop.gstRegistrationType === 'REGULAR'
              ? `Regular GST (${settings.taxPricingMode === 'INCLUSIVE' ? 'Tax Inclusive' : 'Tax Exclusive'})`
              : shop.gstRegistrationType === 'COMPOSITION'
                ? 'Composition Scheme (No GST breakdown on bill)'
                : 'Unregistered Shop (Retail Cash Memo)'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm max-w-[200px]"
            aria-label="Select Customer"
          >
            <option value="">{t.walkInCustomer}</option>
            {customers.map((c) => (
              <option key={c.customerId} value={c.customerId}>
                {c.name} ({c.mobile})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onGoToCustomers}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            title="Manage Customers"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-red-700 hover:bg-red-100 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {heldBills.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {t.heldBills} ({heldBills.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {heldBills.map((hb) => (
              <div
                key={hb.holdId}
                className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate max-w-[180px]">{hb.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {hb.lines.length} items · {formatDateTime(hb.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleResumeHeldBill(hb)}
                  className="min-h-[34px] px-2.5 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800 flex items-center gap-1 whitespace-nowrap"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  {t.resumeBill}
                </button>
                <button
                  type="button"
                  onClick={() => handleDiscardHeldBill(hb.holdId)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                  aria-label="Discard held bill"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Fast Product Search & Catalog */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchProductsPlaceholder}
                className="w-full min-h-[46px] pl-10 pr-9 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 flex items-center gap-2 text-sm font-medium whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4 text-teal-700" />
              <span className="hidden sm:inline">Scan</span>
            </button>
          </div>

          {categories.length > 2 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                    effectiveCategory === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'ALL' ? 'All Items' : cat}
                </button>
              ))}
            </div>
          )}

          {activeProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">No active products available for billing.</p>
              <button
                type="button"
                onClick={onGoToProducts}
                className="min-h-[44px] px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800"
              >
                {t.addProduct}
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No products match the current search or category filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {filteredProducts.map((product) => {
                const unitMeta = PRODUCT_UNITS[product.unit];
                const outOfStock = product.stockQuantityMilli <= 0;
                const lowStock =
                  product.stockQuantityMilli > 0 &&
                  product.stockQuantityMilli <= product.lowStockThresholdMilli;
                const inCart = cart.find((c) => c.product.productId === product.productId);

                return (
                  <button
                    key={product.productId}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addProductToCart(product, 1000)}
                    className={`text-left p-3.5 rounded-xl border transition-colors min-h-[96px] flex flex-col justify-between ${
                      outOfStock
                        ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                        : inCart
                          ? 'bg-teal-50/70 border-teal-600'
                          : 'bg-white border-slate-200 hover:border-teal-500 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 line-clamp-2">
                        {product.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {product.category} · {unitMeta.shortLabel}
                      </p>
                    </div>
                    <div className="pt-2 flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 font-mono-num">
                        {formatPaise(product.sellingPricePaise)}
                      </span>
                      <span
                        className={`text-xs font-mono-num ${
                          outOfStock
                            ? 'text-red-600 font-semibold'
                            : lowStock
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
                        }`}
                      >
                        {outOfStock
                          ? 'Out'
                          : `${formatQuantityMilli(product.stockQuantityMilli)} ${unitMeta.shortLabel}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Bill Cart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden lg:sticky lg:top-4">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Bill Cart ({cart.length})
              </h3>
            </div>
            {cart.length > 0 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleHoldCurrentCart}
                  className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1 whitespace-nowrap"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  {t.holdBill}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setPendingBillId(generateUuid());
                    setShowCartQr(false);
                    setBillDiscountValue(0);
                  }}
                  className="text-xs font-medium text-red-600 hover:text-red-800 whitespace-nowrap"
                >
                  {t.clearCart}
                </button>
              </div>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.cartEmpty}</div>
          ) : (
            <>
              <div className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
                {cart.map((line) => {
                  const unitMeta = PRODUCT_UNITS[line.product.unit];
                  const snap = calculation.lines.find(
                    (s) => s.productId === line.product.productId
                  );
                  const step = unitMeta.allowsFraction ? 500 : 1000;

                  return (
                    <div key={line.product.productId} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {line.product.name}
                          </p>
                          <p className="text-xs text-slate-500 font-mono-num">
                            {formatPaise(line.product.sellingPricePaise)} / {unitMeta.shortLabel}
                            {line.discountValue > 0 && snap
                              ? ` · Disc -${formatPaise(snap.discountPaise)}`
                              : ''}
                          </p>
                        </div>
                        <span className="text-sm font-bold text-slate-900 font-mono-num shrink-0">
                          {formatPaise(snap?.lineTotalPaise ?? 0)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(line.product.productId, line.quantityMilli - step)
                            }
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQtyEditLine(line);
                              setQtyInput(formatQuantityMilli(line.quantityMilli));
                            }}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold font-mono-num text-slate-900 hover:bg-slate-50"
                            title="Tap to type exact decimal quantity (e.g. 0.5, 1.25)"
                          >
                            {formatQuantityMilli(line.quantityMilli)} {unitMeta.shortLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(line.product.productId, line.quantityMilli + step)
                            }
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setItemDiscountLine(line)}
                            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 whitespace-nowrap"
                          >
                            {line.discountValue > 0 ? 'Edit Disc' : '+ Disc'}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.product.productId, 0)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {(line.product.unit === 'KG' || line.product.unit === 'LITRE') && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {(line.product.unit === 'KG'
                            ? [
                                { label: '250g', milli: 250 },
                                { label: '500g', milli: 500 },
                                { label: '1kg', milli: 1000 },
                                { label: '2kg', milli: 2000 },
                              ]
                            : [
                                { label: '250ml', milli: 250 },
                                { label: '500ml', milli: 500 },
                                { label: '1L', milli: 1000 },
                              ]
                          ).map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => updateLineQty(line.product.productId, preset.milli)}
                              className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium border transition-colors ${
                                line.quantityMilli === preset.milli
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-2.5">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{t.subtotal}</span>
                    <span className="font-mono-num">{formatPaise(calculation.subtotalPaise)}</span>
                  </div>
                  {calculation.totalDiscountPaise > 0 && (
                    <div className="flex justify-between text-teal-700">
                      <span>{t.discount}</span>
                      <span className="font-mono-num">-{formatPaise(calculation.totalDiscountPaise)}</span>
                    </div>
                  )}
                  {shop.gstRegistrationType === 'REGULAR' && calculation.taxPaise > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>{t.gstTax}</span>
                      <span className="font-mono-num">{formatPaise(calculation.taxPaise)}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <div>
                    <span className="text-sm font-semibold text-slate-700">{t.payableAmount}</span>
                    <p className="text-[11px] font-mono-num text-slate-400">
                      Bill ID: {pendingBillId.slice(0, 8)}
                    </p>
                  </div>
                  <span className="text-2xl font-bold text-slate-900 font-mono-num">
                    {formatPaise(calculation.grandTotalPaise)}
                  </span>
                </div>

                {showCartQr && calculation.grandTotalPaise > 0 && (
                  <div className="pt-1 space-y-2">
                    <UpiQrCard
                      upiId={shop.upiId}
                      shopName={shop.shopName}
                      amountPaise={calculation.grandTotalPaise}
                      billId={pendingBillId}
                      language={language}
                      onSaveUpiId={async (newUpiId) => {
                        await saveShopAndSettings({ ...shop, upiId: newUpiId }, settings);
                        await onDataChanged();
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentInitialMethod('UPI');
                        setShowPaymentModal(true);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                    >
                      Confirm UPI Payment & Save Bill
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowBillDiscountModal(true)}
                    className="min-h-[48px] px-3.5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 whitespace-nowrap"
                  >
                    {t.billDiscount}
                  </button>
                  {calculation.grandTotalPaise > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCartQr((prev) => !prev)}
                      className={`min-h-[48px] px-3.5 py-2.5 text-sm font-medium border rounded-xl flex items-center gap-1.5 whitespace-nowrap ${
                        showCartQr
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-teal-700" />
                      UPI QR
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentInitialMethod('CASH');
                      setShowPaymentModal(true);
                    }}
                    className="min-h-[48px] flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 whitespace-nowrap"
                  >
                    {t.payAndSave}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Manual Decimal Quantity Modal */}
      {qtyEditLine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h4 className="text-base font-bold text-slate-900">
              Quantity · {qtyEditLine.product.name}
            </h4>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Enter quantity in {PRODUCT_UNITS[qtyEditLine.product.unit].label} (
                {PRODUCT_UNITS[qtyEditLine.product.unit].allowsFraction
                  ? 'supports decimals like 0.5, 1.25, 0.75'
                  : 'whole numbers only'}
                )
              </label>
              <input
                type="number"
                step={PRODUCT_UNITS[qtyEditLine.product.unit].allowsFraction ? '0.001' : '1'}
                min="0"
                autoFocus
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-lg border border-slate-300 text-base font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQtyEditLine(null)}
                className="min-h-[44px] px-4 rounded-lg bg-slate-100 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const milli = parseQuantityToMilli(qtyInput);
                  const unitMeta = PRODUCT_UNITS[qtyEditLine.product.unit];
                  if (milli === null) {
                    setErrorMsg('Please enter a valid positive quantity.');
                    setQtyEditLine(null);
                    return;
                  }
                  if (!unitMeta.allowsFraction && milli % 1000 !== 0) {
                    setErrorMsg(`${unitMeta.label} cannot have fractional quantities.`);
                    setQtyEditLine(null);
                    return;
                  }
                  updateLineQty(qtyEditLine.product.productId, milli);
                  setQtyEditLine(null);
                }}
                className="min-h-[44px] px-5 rounded-lg bg-teal-700 text-white text-sm font-semibold"
              >
                Update
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Discount Modal */}
      {itemDiscountLine && (
        <DiscountModal
          title={`Item Discount · ${itemDiscountLine.product.name}`}
          initialType={itemDiscountLine.discountType}
          initialValue={itemDiscountLine.discountValue}
          onClose={() => setItemDiscountLine(null)}
          onApply={(type, value) => {
            setCart((prev) =>
              prev.map((l) =>
                l.product.productId === itemDiscountLine.product.productId
                  ? { ...l, discountType: type, discountValue: value }
                  : l
              )
            );
            setItemDiscountLine(null);
          }}
        />
      )}

      {/* Bill Discount Modal */}
      {showBillDiscountModal && (
        <DiscountModal
          title="Bill-Level Discount"
          initialType={billDiscountType}
          initialValue={billDiscountValue}
          onClose={() => setShowBillDiscountModal(false)}
          onApply={(type, value) => {
            setBillDiscountType(type);
            setBillDiscountValue(value);
            setShowBillDiscountModal(false);
          }}
        />
      )}

      {/* Payment Collection Modal */}
      {showPaymentModal && (
        <PaymentCollectionModal
          shop={shop}
          language={language}
          billId={pendingBillId}
          initialMethod={paymentInitialMethod}
          totalPayablePaise={calculation.grandTotalPaise}
          onSaveShopUpiId={async (newUpiId) => {
            await saveShopAndSettings({ ...shop, upiId: newUpiId }, settings);
            await onDataChanged();
          }}
          onClose={() => setShowPaymentModal(false)}
          onConfirmSave={handleCompleteSale}
        />
      )}

      {/* Barcode Scanner Modal */}
      {showScanner && (
        <BarcodeScannerModal
          title="Scan Product Barcode"
          onDetected={handleBarcodeDetected}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Receipt Delivery Modal */}
      {savedReceipt && (
        <ReceiptModal
          shop={shop}
          settings={settings}
          bill={savedReceipt.bill}
          payments={savedReceipt.payments}
          customers={customers}
          onClose={() => setSavedReceipt(null)}
        />
      )}
    </div>
  );
};

const DiscountModal: React.FC<{
  title: string;
  initialType: DiscountType;
  initialValue: number;
  onClose: () => void;
  onApply: (type: DiscountType, value: number) => void;
}> = ({ title, initialType, initialValue, onClose, onApply }) => {
  const [type, setType] = useState<DiscountType>(initialType);
  const [text, setText] = useState(
    initialValue === 0
      ? ''
      : initialType === 'FIXED_PAISE'
        ? formatPaisePlain(initialValue)
        : String(initialValue / 100)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h4 className="text-base font-bold text-slate-900">{title}</h4>
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setType('FIXED_PAISE')}
            className={`min-h-[40px] rounded-md text-sm font-medium ${
              type === 'FIXED_PAISE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Flat ₹
          </button>
          <button
            type="button"
            onClick={() => setType('PERCENT_BPS')}
            className={`min-h-[40px] rounded-md text-sm font-medium ${
              type === 'PERCENT_BPS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Percent %
          </button>
        </div>

        <input
          type="number"
          step="0.01"
          min="0"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={type === 'FIXED_PAISE' ? 'Amount in ₹' : 'Discount % (e.g. 5)'}
          className="w-full min-h-[46px] px-3 rounded-lg border border-slate-300 text-base font-mono-num"
        />

        <div className="flex justify-between gap-2">
          <button
            type="button"
            onClick={() => onApply('FIXED_PAISE', 0)}
            className="min-h-[44px] px-3 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg"
          >
            Remove
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-lg bg-slate-100 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const val =
                  type === 'FIXED_PAISE'
                    ? (parseRupeesToPaise(text) ?? 0)
                    : (parsePercentToBps(text) ?? 0);
                onApply(type, val);
              }}
              className="min-h-[44px] px-5 rounded-lg bg-teal-700 text-white text-sm font-semibold"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const PaymentCollectionModal: React.FC<{
  shop: Shop;
  language: LanguageCode;
  billId: string;
  initialMethod?: 'CASH' | 'UPI';
  totalPayablePaise: number;
  onSaveShopUpiId: (newUpiId: string) => Promise<void>;
  onClose: () => void;
  onConfirmSave: (payments: PaymentEntryInput[]) => void;
}> = ({
  shop,
  language,
  billId,
  initialMethod = 'CASH',
  totalPayablePaise,
  onSaveShopUpiId,
  onClose,
  onConfirmSave,
}) => {
  const t = getTranslations(language);
  const [cashText, setCashText] = useState(
    initialMethod === 'CASH' ? formatPaisePlain(totalPayablePaise) : ''
  );
  const [cashReceivedText, setCashReceivedText] = useState('');
  const [upiText, setUpiText] = useState(
    initialMethod === 'UPI' ? formatPaisePlain(totalPayablePaise) : ''
  );
  const [cardText, setCardText] = useState('');
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [cardConfirmed, setCardConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cashPaise = parseRupeesToPaise(cashText) ?? 0;
  const cashReceivedPaise = parseRupeesToPaise(cashReceivedText);
  const cashChangeDiff =
    cashReceivedPaise !== null && cashPaise > 0 ? cashReceivedPaise - cashPaise : null;
  const upiPaise = parseRupeesToPaise(upiText) ?? 0;
  const cardPaise = parseRupeesToPaise(cardText) ?? 0;
  const totalPaid = cashPaise + upiPaise + cardPaise;
  const balance = Math.max(0, totalPayablePaise - totalPaid);
  const statusLabel =
    totalPaid >= totalPayablePaise ? 'Paid' : totalPaid > 0 ? 'Partially Paid' : 'Unpaid';

  const handleConfirm = () => {
    if (upiPaise > 0 && !upiConfirmed) {
      setError('Please manually confirm that the UPI payment was received.');
      return;
    }
    if (cardPaise > 0 && !cardConfirmed) {
      setError('Please manually confirm that the Card payment was received.');
      return;
    }
    const entries: PaymentEntryInput[] = [];
    if (cashPaise > 0) entries.push({ method: 'CASH', amountPaise: cashPaise });
    if (upiPaise > 0) entries.push({ method: 'UPI', amountPaise: upiPaise });
    if (cardPaise > 0) entries.push({ method: 'CARD', amountPaise: cardPaise });
    onConfirmSave(entries);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h4 className="text-base font-bold text-slate-900">{t.recordPaymentTitle}</h4>
            <p className="text-xs text-slate-500">
              {t.totalBillLabel}:{' '}
              <span className="font-mono-num font-semibold text-slate-900">
                {formatPaise(totalPayablePaise)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCashText(formatPaisePlain(totalPayablePaise));
                setUpiText('');
                setCardText('');
                setUpiConfirmed(false);
                setCardConfirmed(false);
              }}
              className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
            >
              {t.fullCash}
            </button>
            <button
              type="button"
              onClick={() => {
                setCashText('');
                setCashReceivedText('');
                setUpiText(formatPaisePlain(totalPayablePaise));
                setCardText('');
                setCardConfirmed(false);
              }}
              className="min-h-[38px] px-3 rounded-lg bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800"
            >
              {t.fullUpi}
            </button>
            <button
              type="button"
              onClick={() => {
                setCashText('');
                setCashReceivedText('');
                setUpiText('');
                setCardText(formatPaisePlain(totalPayablePaise));
                setUpiConfirmed(false);
              }}
              className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
            >
              {t.fullCard}
            </button>
            <button
              type="button"
              onClick={() => {
                setCashText('');
                setCashReceivedText('');
                setUpiText('');
                setCardText('');
                setUpiConfirmed(false);
                setCardConfirmed(false);
              }}
              className="min-h-[38px] px-3 rounded-lg bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800"
            >
              {t.markUnpaid}
            </button>
          </div>

          <div className="space-y-3">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.cashAmountLabel}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cashText}
                onChange={(e) => setCashText(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />

              {cashPaise > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      {t.cashReceivedLabel}
                    </label>
                    {cashReceivedText && (
                      <button
                        type="button"
                        onClick={() => setCashReceivedText('')}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCashReceivedText(formatPaisePlain(cashPaise))}
                      className="min-h-[32px] px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800"
                    >
                      Exact
                    </button>
                    {[50, 100, 200, 500].map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => setCashReceivedText(String(note))}
                        className="min-h-[32px] px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold font-mono-num text-slate-800"
                      >
                        ₹{note}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cashReceivedText}
                    onChange={(e) => setCashReceivedText(e.target.value)}
                    placeholder={`e.g. ${formatPaisePlain(Math.ceil(cashPaise / 10000) * 10000 || 10000)}`}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                  />
                  {cashChangeDiff !== null && (
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span
                        className={
                          cashChangeDiff >= 0
                            ? 'font-semibold text-teal-800'
                            : 'font-semibold text-amber-800'
                        }
                      >
                        {cashChangeDiff >= 0 ? t.changeToReturnLabel : t.shortByLabel}
                      </span>
                      <span
                        className={`text-sm font-bold font-mono-num ${
                          cashChangeDiff >= 0 ? 'text-teal-800' : 'text-amber-800'
                        }`}
                      >
                        {formatPaise(Math.abs(cashChangeDiff))}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                {t.upiAmountLabel}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={upiText}
                onChange={(e) => {
                  setUpiText(e.target.value);
                  if (!e.target.value) setUpiConfirmed(false);
                }}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />

              {upiPaise > 0 && (
                <>
                  <UpiQrCard
                    upiId={shop.upiId}
                    shopName={shop.shopName}
                    amountPaise={upiPaise}
                    billId={billId}
                    note={`Bill ${billId.slice(0, 8)} - ${shop.shopName}`}
                    language={language}
                    onSaveUpiId={onSaveShopUpiId}
                  />

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-teal-50 border border-teal-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={upiConfirmed}
                      onChange={(e) => setUpiConfirmed(e.target.checked)}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span className="text-xs font-medium text-teal-900">
                      {t.confirmUpiReceived} {formatPaise(upiPaise)}
                    </span>
                  </label>
                </>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.cardAmountLabel}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cardText}
                onChange={(e) => {
                  setCardText(e.target.value);
                  if (!e.target.value) setCardConfirmed(false);
                }}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
              {cardPaise > 0 && (
                <label className="mt-2 flex items-center gap-2.5 p-2.5 rounded-lg bg-teal-50 border border-teal-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cardConfirmed}
                    onChange={(e) => setCardConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span className="text-xs font-medium text-teal-900">
                    {t.confirmCardReceived} {formatPaise(cardPaise)}
                  </span>
                </label>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">{t.amountPaidLabel}</span>
              <span className="font-mono-num font-semibold text-slate-900">{formatPaise(totalPaid)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t.remainingBalanceLabel}</span>
              <span className="font-mono-num font-semibold text-amber-700">{formatPaise(balance)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t.paymentStatusLabel}</span>
              <span className="font-semibold text-slate-900">{statusLabel}</span>
            </div>
          </div>

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 flex gap-2 justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-sm font-medium text-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            {t.saveBillAndReceipt}
          </button>
        </div>
      </div>
    </div>
  );
};
