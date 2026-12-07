import React, { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  PackagePlus,
  ShoppingCart,
  Users,
  ReceiptText,
} from 'lucide-react';
import type { Bill, LanguageCode, Payment, Product, Shop } from '../types/domain';
import { getTranslations } from '../utils/i18n';
import { formatDateTime, formatPaise } from '../utils/money';

interface DashboardViewProps {
  shop: Shop;
  language: LanguageCode;
  bills: Bill[];
  payments: Payment[];
  products: Product[];
  onCreateBill: () => void;
  onAddProduct: () => void;
  onViewSales: () => void;
  onViewInventory: () => void;
  onOpenHistory: () => void;
  onOpenCustomers: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  shop,
  language,
  bills,
  payments,
  products,
  onCreateBill,
  onAddProduct,
  onViewSales,
  onViewInventory,
  onOpenHistory,
  onOpenCustomers,
}) => {
  const t = getTranslations(language);

  const metrics = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    const todaysCompletedBills = bills.filter(
      (b) => b.billStatus === 'COMPLETED' && b.issueDate >= todayMs
    );
    const todaysPayments = payments.filter((p) => p.paymentDate >= todayMs);

    const activeProducts = products.filter((p) => p.isActive);
    const lowStock = activeProducts.filter(
      (p) => p.stockQuantityMilli <= p.lowStockThresholdMilli
    );

    const pendingTotal = bills
      .filter((b) => b.billStatus === 'COMPLETED')
      .reduce((sum, b) => sum + b.balancePaise, 0);

    return {
      todaysSalesPaise: todaysCompletedBills.reduce((s, b) => s + b.grandTotalPaise, 0),
      todaysBillsCount: todaysCompletedBills.length,
      cashPaise: todaysPayments
        .filter((p) => p.paymentMethod === 'CASH')
        .reduce((s, p) => s + p.amountPaise, 0),
      upiPaise: todaysPayments
        .filter((p) => p.paymentMethod === 'UPI')
        .reduce((s, p) => s + p.amountPaise, 0),
      cardPaise: todaysPayments
        .filter((p) => p.paymentMethod === 'CARD')
        .reduce((s, p) => s + p.amountPaise, 0),
      pendingPaise: pendingTotal,
      totalActiveProducts: activeProducts.length,
      lowStockCount: lowStock.length,
    };
  }, [bills, payments, products]);

  const recentBills = bills.slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{shop.shopName}</h2>
          <p className="text-sm text-slate-500">
            {shop.ownerName} · {shop.state} · {shop.gstRegistrationType === 'REGULAR' ? 'Regular GST' : shop.gstRegistrationType === 'COMPOSITION' ? 'Composition' : 'Unregistered'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateBill}
          className="min-h-[48px] px-6 py-3 bg-teal-700 text-white text-sm sm:text-base font-semibold rounded-xl hover:bg-teal-800 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
        >
          <ShoppingCart className="w-5 h-5" />
          {t.createNewBill}
        </button>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={onAddProduct}
          className="min-h-[48px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <PackagePlus className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{t.addProduct}</span>
        </button>
        <button
          type="button"
          onClick={onViewSales}
          className="min-h-[48px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <BarChart3 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{t.viewSales}</span>
        </button>
        <button
          type="button"
          onClick={onViewInventory}
          className="min-h-[48px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Boxes className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{t.viewInventory}</span>
        </button>
        <button
          type="button"
          onClick={onOpenCustomers}
          className="min-h-[48px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Users className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{t.navCustomers}</span>
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.todaysSales}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatPaise(metrics.todaysSalesPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.todaysBills}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {metrics.todaysBillsCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.cashCollections}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatPaise(metrics.cashPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.upiCollections}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatPaise(metrics.upiPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.cardCollections}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatPaise(metrics.cardPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.pendingPayments}</p>
          <p
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono-num ${
              metrics.pendingPaise > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {formatPaise(metrics.pendingPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.totalProducts}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {metrics.totalActiveProducts}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{t.lowStockProducts}</p>
          <p
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono-num ${
              metrics.lowStockCount > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {metrics.lowStockCount}
          </p>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{t.recentTransactions}</h3>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-sm font-medium text-teal-700 hover:text-teal-900 flex items-center gap-1 whitespace-nowrap"
          >
            <span>{t.navHistory}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {recentBills.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <ReceiptText className="w-6 h-6" />
            </div>
            <h4 className="text-base font-semibold text-slate-900">{t.emptyDashboardTitle}</h4>
            <p className="text-sm text-slate-500 max-w-md mx-auto">{t.emptyDashboardSubtitle}</p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onAddProduct}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
              >
                {t.addProduct}
              </button>
              <button
                type="button"
                onClick={onCreateBill}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
              >
                {t.createNewBill}
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {recentBills.map((bill) => (
              <button
                key={bill.billId}
                type="button"
                onClick={onOpenHistory}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 font-mono-num truncate">
                    {bill.invoiceNumber}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {bill.customerNameSnapshot || 'Walk-in'} · {formatDateTime(bill.issueDate)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900 font-mono-num">
                    {formatPaise(bill.grandTotalPaise)}
                  </p>
                  <p
                    className={`text-xs font-medium ${
                      bill.billStatus === 'CANCELLED'
                        ? 'text-red-600'
                        : bill.paymentStatus === 'PAID'
                          ? 'text-teal-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {bill.billStatus === 'CANCELLED' ? 'Cancelled' : bill.paymentStatus}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
