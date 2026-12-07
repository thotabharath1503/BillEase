import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { Bill, LanguageCode, Payment, Product, Shop } from '../types/domain';
import { PRODUCT_UNITS } from '../types/domain';
import { exportReportCsv, exportReportPdf } from '../services/receiptPdf';
import { getTranslations } from '../utils/i18n';
import { formatPaise, formatQuantityMilli } from '../utils/money';

interface ReportsViewProps {
  shop: Shop;
  language: LanguageCode;
  bills: Bill[];
  payments: Payment[];
  products: Product[];
}

type RangePreset = 'today' | 'week' | 'month' | 'custom';

export const ReportsView: React.FC<ReportsViewProps> = ({
  shop,
  language,
  bills,
  payments,
  products,
}) => {
  const t = getTranslations(language);
  const [preset, setPreset] = useState<RangePreset>('today');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [customStart, setCustomStart] = useState(todayStr);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const { startMs, endMs, periodLabel } = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    if (preset === 'today') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { startMs: start.getTime(), endMs: endOfToday.getTime(), periodLabel: 'Today' };
    }
    if (preset === 'week') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { startMs: start.getTime(), endMs: endOfToday.getTime(), periodLabel: 'Last 7 Days' };
    }
    if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { startMs: start.getTime(), endMs: endOfToday.getTime(), periodLabel: 'This Month' };
    }
    const s = new Date(`${customStart}T00:00:00`).getTime();
    const e = new Date(`${customEnd}T23:59:59.999`).getTime();
    return {
      startMs: Number.isNaN(s) ? 0 : s,
      endMs: Number.isNaN(e) ? endOfToday.getTime() : e,
      periodLabel: `${customStart} to ${customEnd}`,
    };
  }, [preset, customStart, customEnd]);

  const summary = useMemo(() => {
    const periodBills = bills.filter((b) => b.issueDate >= startMs && b.issueDate <= endMs);
    const completed = periodBills.filter((b) => b.billStatus === 'COMPLETED');
    const periodPayments = payments.filter(
      (p) => p.paymentDate >= startMs && p.paymentDate <= endMs
    );

    const cash = periodPayments
      .filter((p) => p.paymentMethod === 'CASH')
      .reduce((s, p) => s + p.amountPaise, 0);
    const upi = periodPayments
      .filter((p) => p.paymentMethod === 'UPI')
      .reduce((s, p) => s + p.amountPaise, 0);
    const card = periodPayments
      .filter((p) => p.paymentMethod === 'CARD')
      .reduce((s, p) => s + p.amountPaise, 0);
    const refunds = periodPayments
      .filter((p) => p.paymentMethod === 'REFUND')
      .reduce((s, p) => s + Math.abs(p.amountPaise), 0);

    const productById = new Map(products.map((p) => [p.productId, p]));
    const productMap = new Map<string, { name: string; revenuePaise: number; qtyMilli: number }>();

    let totalItemsSoldCount = 0;
    let coveredItemsCount = 0;
    let estimatedGrossProfitPaise = 0;

    for (const b of completed) {
      for (const item of b.itemsSnapshot) {
        totalItemsSoldCount += 1;
        const prod = productById.get(item.productId);
        if (prod && prod.purchasePricePaise !== null && prod.purchasePricePaise >= 0) {
          coveredItemsCount += 1;
          const costPaise = Number(
            (BigInt(prod.purchasePricePaise) * BigInt(item.quantityMilli) + 500n) / 1000n
          );
          estimatedGrossProfitPaise += item.taxableValuePaise - costPaise;
        }

        const cur = productMap.get(item.productId) ?? {
          name: item.productName,
          revenuePaise: 0,
          qtyMilli: 0,
        };
        cur.revenuePaise += item.lineTotalPaise;
        cur.qtyMilli += item.quantityMilli;
        productMap.set(item.productId, cur);
      }
    }

    const topProducts = Array.from(productMap.values()).sort(
      (a, b) => b.revenuePaise - a.revenuePaise
    );

    return {
      periodLabel,
      totalBilledSalesPaise: completed.reduce((s, b) => s + b.grandTotalPaise, 0),
      totalBills: completed.length,
      cancelledBills: periodBills.filter((b) => b.billStatus === 'CANCELLED').length,
      totalCollectedPaise: cash + upi + card,
      cashCollectedPaise: cash,
      upiCollectedPaise: upi,
      cardCollectedPaise: card,
      cashDrawerNetPaise: cash - refunds,
      totalDiscountsPaise: completed.reduce((s, b) => s + b.discountPaise, 0),
      totalTaxCollectedPaise: completed.reduce((s, b) => s + b.taxPaise, 0),
      totalRefundsPaise: refunds,
      outstandingBalancePaise: completed.reduce((s, b) => s + b.balancePaise, 0),
      estimatedGrossProfitPaise,
      coveredItemsCount,
      totalItemsSoldCount,
      topProducts,
    };
  }, [bills, payments, products, startMs, endMs, periodLabel]);

  const lowStockProducts = useMemo(
    () =>
      products.filter(
        (p) => p.isActive && p.stockQuantityMilli <= p.lowStockThresholdMilli
      ),
    [products]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t.reportsTitle}</h2>
          <p className="text-xs text-slate-500">
            Clear separation between billed sales revenue and actual money collected
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => exportReportCsv(shop.shopName, summary)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700" />
            {t.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => exportReportPdf(shop.shopName, summary)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {t.exportPdf}
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              ['today', t.daily],
              ['week', t.weekly],
              ['month', t.monthly],
              ['custom', t.customRange],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPreset(val)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                preset === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>
        )}
      </div>

      {/* Primary Revenue vs Collections Split */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.billedSales} ({summary.periodLabel})</p>
          <p className="text-2xl font-bold text-slate-900 font-mono-num">
            {formatPaise(summary.totalBilledSalesPaise)}
          </p>
          <p className="text-xs text-slate-500">
            {summary.totalBills} completed bills · {summary.cancelledBills} cancelled
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.actualCollected} ({summary.periodLabel})</p>
          <p className="text-2xl font-bold text-teal-800 font-mono-num">
            {formatPaise(summary.totalCollectedPaise)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            Cash {formatPaise(summary.cashCollectedPaise)} · UPI {formatPaise(summary.upiCollectedPaise)} · Card {formatPaise(summary.cardCollectedPaise)}
          </p>
        </div>
      </div>

      {/* Profit & Cash Drawer Check */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.cashDrawerNetLabel}</p>
          <p className="text-xl font-bold text-slate-900 font-mono-num">
            {formatPaise(summary.cashDrawerNetPaise)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            Cash {formatPaise(summary.cashCollectedPaise)} − Refunds {formatPaise(summary.totalRefundsPaise)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.estimatedProfitLabel}</p>
          {summary.totalItemsSoldCount === 0 ? (
            <>
              <p className="text-xl font-bold text-slate-900 font-mono-num">{formatPaise(0)}</p>
              <p className="text-xs text-slate-500">No completed sales in this period yet.</p>
            </>
          ) : summary.coveredItemsCount === 0 ? (
            <>
              <p className="text-xl font-bold text-slate-400 font-mono-num">—</p>
              <p className="text-xs text-slate-500">
                Add purchase prices in Products to track profit margin.
              </p>
            </>
          ) : (
            <>
              <p
                className={`text-xl font-bold font-mono-num ${
                  summary.estimatedGrossProfitPaise >= 0 ? 'text-teal-800' : 'text-red-600'
                }`}
              >
                {formatPaise(summary.estimatedGrossProfitPaise)}
              </p>
              <p className="text-xs text-slate-500">
                Based on {summary.coveredItemsCount} of {summary.totalItemsSoldCount} items sold with purchase price
              </p>
            </>
          )}
        </div>
      </div>

      {/* Secondary Breakdown */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Outstanding Receivables</p>
          <p className="mt-1 text-lg font-bold text-amber-700 font-mono-num">
            {formatPaise(summary.outstandingBalancePaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Discounts Given</p>
          <p className="mt-1 text-lg font-bold text-slate-900 font-mono-num">
            {formatPaise(summary.totalDiscountsPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">GST Collected</p>
          <p className="mt-1 text-lg font-bold text-slate-900 font-mono-num">
            {formatPaise(summary.totalTaxCollectedPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Refunds Issued</p>
          <p className="mt-1 text-lg font-bold text-red-600 font-mono-num">
            {formatPaise(summary.totalRefundsPaise)}
          </p>
        </div>
      </div>

      {/* Best Selling & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Best-Selling Products</h3>
          </div>
          {summary.topProducts.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No sales in this period.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {summary.topProducts.slice(0, 10).map((item, idx) => (
                <div key={item.name} className="px-5 py-3 flex items-center justify-between text-sm">
                  <div className="min-w-0">
                    <span className="text-slate-400 mr-2 font-mono-num">{idx + 1}.</span>
                    <span className="font-medium text-slate-900">{item.name}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-slate-900 font-mono-num">
                      {formatPaise(item.revenuePaise)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-num">
                      Qty: {formatQuantityMilli(item.qtyMilli)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Low-Stock Alerts ({lowStockProducts.length})
            </h3>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">
              All active products are above their low-stock threshold.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {lowStockProducts.map((p) => (
                <div key={p.productId} className="px-5 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      Threshold: {formatQuantityMilli(p.lowStockThresholdMilli)}{' '}
                      {PRODUCT_UNITS[p.unit].shortLabel}
                    </p>
                  </div>
                  <span className="font-mono-num font-bold text-red-600">
                    {formatQuantityMilli(p.stockQuantityMilli)} {PRODUCT_UNITS[p.unit].shortLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
