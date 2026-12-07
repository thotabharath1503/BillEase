import React, { useMemo, useState } from 'react';
import { ArrowLeft, Ban, MessageCircle, Printer, Search, Share2, Wallet, X } from 'lucide-react';
import type {
  Bill,
  Customer,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Settings,
  Shop,
} from '../types/domain';
import { cancelBillTransaction, recordFollowUpPayment, saveShopAndSettings } from '../db/billeaseDb';
import { buildWhatsAppTextUrl, shareReceiptPdf } from '../services/receiptPdf';
import {
  formatDateTime,
  formatPaise,
  formatPaisePlain,
  formatQuantityMilli,
  parseRupeesToPaise,
} from '../utils/money';
import { ReceiptModal } from './ReceiptModal';
import { UpiQrCard } from './UpiQrCard';

interface BillHistoryViewProps {
  shop: Shop;
  settings: Settings;
  bills: Bill[];
  payments: Payment[];
  customers: Customer[];
  onDataChanged: () => Promise<void>;
  onBack: () => void;
}

export const BillHistoryView: React.FC<BillHistoryViewProps> = ({
  shop,
  settings,
  bills,
  payments,
  customers,
  onDataChanged,
  onBack,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentStatus | 'CANCELLED'>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);
  const [followUpBill, setFollowUpBill] = useState<Bill | null>(null);
  const [cancelTargetBill, setCancelTargetBill] = useState<Bill | null>(null);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter === 'CANCELLED') {
        if (b.billStatus !== 'CANCELLED') return false;
      } else if (statusFilter !== 'ALL') {
        if (b.billStatus !== 'COMPLETED' || b.paymentStatus !== statusFilter) return false;
      }

      if (dateFilter) {
        const billDate = new Date(b.issueDate).toISOString().slice(0, 10);
        if (billDate !== dateFilter) return false;
      }

      if (!q) return true;
      return (
        b.invoiceNumber.toLowerCase().includes(q) ||
        (b.customerNameSnapshot && b.customerNameSnapshot.toLowerCase().includes(q))
      );
    });
  }, [bills, search, statusFilter, dateFilter]);

  const billPayments = (billId: string) => payments.filter((p) => p.billId === billId);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Bill History</h2>
            <p className="text-xs text-slate-500">{bills.length} total bills (immutable audit trail)</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice number or customer..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-xs font-medium text-slate-700"
          >
            Clear Date
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {(
          [
            ['ALL', 'All Bills'],
            ['PAID', 'Paid'],
            ['PARTIAL', 'Partial'],
            ['UNPAID', 'Unpaid'],
            ['CANCELLED', 'Cancelled'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setStatusFilter(val)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              statusFilter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filteredBills.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          No bills match the current filters.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {filteredBills.map((bill) => (
            <div
              key={bill.billId}
              className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => setSelectedBill(bill)}
                className="text-left min-w-0 flex-1 space-y-0.5"
              >
                <p className="text-sm font-bold text-slate-900 font-mono-num">
                  {bill.invoiceNumber}
                </p>
                <p className="text-xs text-slate-500">
                  {bill.customerNameSnapshot || 'Walk-in'} · {formatDateTime(bill.issueDate)} ·{' '}
                  {bill.itemsSnapshot.length} items · Sync: {bill.syncStatus}
                </p>
              </button>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                <div className="text-left sm:text-right">
                  <p className="text-sm font-bold text-slate-900 font-mono-num">
                    {formatPaise(bill.grandTotalPaise)}
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      bill.billStatus === 'CANCELLED'
                        ? 'text-red-600'
                        : bill.paymentStatus === 'PAID'
                          ? 'text-teal-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {bill.billStatus === 'CANCELLED'
                      ? 'Cancelled'
                      : bill.balancePaise > 0
                        ? `${bill.paymentStatus} (Due ${formatPaise(bill.balancePaise)})`
                        : 'Paid'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReceiptBill(bill)}
                    className="min-h-[40px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Receipt
                  </button>
                  {bill.customerMobileSnapshot ? (
                    <a
                      href={buildWhatsAppTextUrl(
                        shop,
                        bill,
                        bill.customerMobileSnapshot,
                        settings,
                        billPayments(bill.billId),
                        settings.language
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReceiptBill(bill)}
                      className="min-h-[40px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => shareReceiptPdf(shop, settings, bill, billPayments(bill.billId))}
                    className="min-h-[40px] px-3 rounded-lg bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 flex items-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    PDF
                  </button>
                  {bill.billStatus === 'COMPLETED' && bill.balancePaise > 0 && (
                    <button
                      type="button"
                      onClick={() => setFollowUpBill(bill)}
                      className="min-h-[40px] px-3 rounded-lg bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 flex items-center gap-1"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Collect
                    </button>
                  )}
                  {bill.billStatus === 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => setCancelTargetBill(bill)}
                      className="min-h-[40px] px-3 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bill Snapshot Details Modal */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-slate-900 font-mono-num">
                  {selectedBill.invoiceNumber}
                </h4>
                <p className="text-xs text-slate-500">
                  {formatDateTime(selectedBill.issueDate)} · {selectedBill.billStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-sm">
              {selectedBill.billStatus === 'CANCELLED' && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  Cancelled on {selectedBill.cancelledAt ? formatDateTime(selectedBill.cancelledAt) : ''} · Reason:{' '}
                  {selectedBill.cancellationReason}
                </div>
              )}

              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Item Snapshot at Time of Sale
                </h5>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {selectedBill.itemsSnapshot.map((item) => (
                    <div key={item.productId} className="p-3 flex justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{item.productName}</p>
                        <p className="text-slate-500">
                          {formatQuantityMilli(item.quantityMilli)} {item.unit} × {formatPaise(item.unitPricePaise)}
                          {item.discountPaise > 0 ? ` · Disc -${formatPaise(item.discountPaise)}` : ''}
                        </p>
                      </div>
                      <span className="font-mono-num font-bold text-slate-900">
                        {formatPaise(item.lineTotalPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Payment & Refund Ledger
                </h5>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {billPayments(selectedBill.billId).length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No payments recorded.</p>
                  ) : (
                    billPayments(selectedBill.billId).map((p) => (
                      <div key={p.paymentId} className="p-3 flex justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{p.paymentMethod}</p>
                          <p className="text-slate-500">
                            {formatDateTime(p.paymentDate)}
                            {p.referenceNote ? ` · ${p.referenceNote}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num font-bold ${
                            p.amountPaise < 0 ? 'text-red-600' : 'text-slate-900'
                          }`}
                        >
                          {formatPaise(p.amountPaise)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Follow-up Payment Modal */}
      {followUpBill && (
        <FollowUpPaymentModal
          shop={shop}
          settings={settings}
          bill={followUpBill}
          onSaveShopUpiId={async (newUpi) => {
            await saveShopAndSettings({ ...shop, upiId: newUpi }, settings);
            await onDataChanged();
          }}
          onClose={() => setFollowUpBill(null)}
          onSubmit={async (method, amountPaise, note) => {
            await recordFollowUpPayment(followUpBill.billId, method, amountPaise, note);
            setFollowUpBill(null);
            await onDataChanged();
          }}
        />
      )}

      {/* Cancel Bill Modal */}
      {cancelTargetBill && (
        <CancelBillModal
          bill={cancelTargetBill}
          onClose={() => setCancelTargetBill(null)}
          onConfirmCancel={async (reason, refundPaise) => {
            await cancelBillTransaction(cancelTargetBill.billId, reason, refundPaise);
            setCancelTargetBill(null);
            await onDataChanged();
          }}
        />
      )}

      {/* Reprint / Share Receipt Modal */}
      {receiptBill && (
        <ReceiptModal
          shop={shop}
          settings={settings}
          bill={receiptBill}
          payments={billPayments(receiptBill.billId)}
          customers={customers}
          onClose={() => setReceiptBill(null)}
        />
      )}
    </div>
  );
};

const FollowUpPaymentModal: React.FC<{
  shop: Shop;
  settings: Settings;
  bill: Bill;
  onSaveShopUpiId: (newUpiId: string) => Promise<void>;
  onClose: () => void;
  onSubmit: (method: Exclude<PaymentMethod, 'REFUND'>, amountPaise: number, note?: string) => Promise<void>;
}> = ({ shop, settings, bill, onSaveShopUpiId, onClose, onSubmit }) => {
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'REFUND'>>('CASH');
  const [amountText, setAmountText] = useState(formatPaisePlain(bill.balancePaise));
  const [confirmed, setConfirmed] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const amountPaise = parseRupeesToPaise(amountText) ?? 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = parseRupeesToPaise(amountText);
    if (!paise || paise <= 0) return setError('Enter a valid positive amount.');
    if ((method === 'UPI' || method === 'CARD') && !confirmed) {
      return setError(`Please confirm ${method} receipt first.`);
    }
    await onSubmit(method, paise, note.trim() || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h4 className="text-base font-bold text-slate-900">
          Collect Balance · {bill.invoiceNumber}
        </h4>
        <p className="text-xs text-slate-500">
          Remaining Balance: <span className="font-mono-num font-bold">{formatPaise(bill.balancePaise)}</span>
        </p>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {(['CASH', 'UPI', 'CARD'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMethod(m);
                  setConfirmed(m === 'CASH');
                }}
                className={`min-h-[38px] rounded-md text-xs font-semibold ${
                  method === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <input
            type="number"
            step="0.01"
            min="0"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
          />

          {method === 'UPI' && amountPaise > 0 && (
            <UpiQrCard
              upiId={shop.upiId}
              shopName={shop.shopName}
              amountPaise={amountPaise}
              billId={bill.billId}
              note={`Balance for ${bill.invoiceNumber}`}
              language={settings.language}
              onSaveUpiId={onSaveShopUpiId}
            />
          )}

          {(method === 'UPI' || method === 'CARD') && (
            <label className="flex items-center gap-2 text-xs text-teal-900 bg-teal-50 border border-teal-200 rounded-lg p-2.5">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              Confirm {method} payment received
            </label>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note / UTR"
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
          />

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-lg bg-slate-100 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-lg bg-teal-700 text-white text-sm font-semibold"
            >
              Record Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const CancelBillModal: React.FC<{
  bill: Bill;
  onClose: () => void;
  onConfirmCancel: (reason: string, refundPaise: number) => Promise<void>;
}> = ({ bill, onClose, onConfirmCancel }) => {
  const [reason, setReason] = useState('');
  const [refundText, setRefundText] = useState(
    bill.paidAmountPaise > 0 ? formatPaisePlain(bill.paidAmountPaise) : '0'
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return setError('Please enter a cancellation reason.');
    const refundPaise = parseRupeesToPaise(refundText);
    if (refundPaise === null) return setError('Enter a valid refund amount.');
    if (refundPaise > bill.paidAmountPaise) {
      return setError(`Refund cannot exceed paid amount (${formatPaise(bill.paidAmountPaise)}).`);
    }
    await onConfirmCancel(reason.trim(), refundPaise);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h4 className="text-base font-bold text-slate-900">
            Cancel Bill · {bill.invoiceNumber}
          </h4>
          <p className="text-xs text-slate-600 mt-1">
            Completed bills are preserved in the audit trail. Cancelling will automatically create stock reversal entries and restore product inventory.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cancellation Reason *
            </label>
            <input
              type="text"
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Customer returned items / wrong entry"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {bill.paidAmountPaise > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Refund Amount (Paid: {formatPaise(bill.paidAmountPaise)})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={refundText}
                onChange={(e) => setRefundText(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
          )}

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-sm font-medium"
            >
              Keep Bill
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700"
            >
              Confirm Cancel & Reverse Stock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
