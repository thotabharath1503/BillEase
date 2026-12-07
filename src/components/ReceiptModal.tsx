import React, { useMemo, useState } from 'react';
import { Copy, Download, MessageCircle, Printer, Share2, X } from 'lucide-react';
import type {
  Bill,
  Customer,
  LanguageCode,
  Payment,
  ReceiptWidth,
  Settings,
  Shop,
} from '../types/domain';
import {
  buildWhatsAppInvoiceText,
  buildWhatsAppTextUrl,
  downloadReceiptPdf,
  shareReceiptPdf,
} from '../services/receiptPdf';
import {
  buildEscPosBytes,
  formatThermalPreviewText,
  getConnectedPrinterName,
  printEscPosViaBluetooth,
} from '../services/thermalPrinter';
import { getTranslations } from '../utils/i18n';
import { formatDateTime, formatPaise, formatQuantityMilli } from '../utils/money';

interface ReceiptModalProps {
  shop: Shop;
  settings: Settings;
  bill: Bill;
  payments: Payment[];
  customers: Customer[];
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  shop,
  settings,
  bill,
  payments,
  customers,
  onClose,
}) => {
  const t = getTranslations(settings.language);
  const initialCustomerMobile =
    bill.customerMobileSnapshot ||
    customers.find((c) => c.customerId === bill.customerId)?.mobile ||
    '';

  const [previewMode, setPreviewMode] = useState<'formatted' | 'thermal'>('formatted');
  const [thermalWidth, setThermalWidth] = useState<ReceiptWidth>(settings.receiptWidth);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [selectedWaCustomerId, setSelectedWaCustomerId] = useState<string>(bill.customerId ?? '');
  const [manualPhone, setManualPhone] = useState<string>(initialCustomerMobile);
  const [waLanguage, setWaLanguage] = useState<LanguageCode>(settings.language);

  const thermalText = useMemo(
    () => formatThermalPreviewText(shop, settings, bill, payments, thermalWidth),
    [shop, settings, bill, payments, thermalWidth]
  );

  const chosenCustomer = useMemo(
    () => customers.find((c) => c.customerId === selectedWaCustomerId) ?? null,
    [customers, selectedWaCustomerId]
  );
  const rawPhone = (manualPhone.trim() || chosenCustomer?.mobile || '').replace(/\D/g, '');
  const hasValidPhone = rawPhone.length >= 10;

  const waUrl = useMemo(
    () =>
      hasValidPhone
        ? buildWhatsAppTextUrl(shop, bill, rawPhone, settings, payments, waLanguage)
        : '',
    [hasValidPhone, shop, bill, rawPhone, settings, payments, waLanguage]
  );

  const waInvoiceText = useMemo(
    () => buildWhatsAppInvoiceText(shop, settings, bill, payments, waLanguage),
    [shop, settings, bill, payments, waLanguage]
  );

  const handleThermalPrint = async () => {
    setFeedback(null);
    const connectedName = getConnectedPrinterName();
    if (!connectedName) {
      setFeedback({
        kind: 'err',
        text: 'No Bluetooth printer connected. Use PDF Share or Browser Print below — your bill is safely saved.',
      });
      return;
    }
    try {
      const bytes = buildEscPosBytes(thermalText);
      await printEscPosViaBluetooth(bytes);
      setFeedback({ kind: 'ok', text: `Sent to ${connectedName}.` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text:
          (err instanceof Error ? err.message : 'Thermal printing failed.') +
          ' Your bill is saved — you can share or download the PDF instead.',
      });
    }
  };

  const handleSharePdf = async () => {
    setFeedback(null);
    const result = await shareReceiptPdf(shop, settings, bill, payments);
    setFeedback({
      kind: 'ok',
      text:
        result === 'shared'
          ? 'Opened native share sheet.'
          : 'PDF downloaded. Attach it in WhatsApp or your preferred app.',
    });
  };

  const handleCopyInvoiceText = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(waInvoiceText);
        setFeedback({ kind: 'ok', text: t.copiedTextFeedback });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Clipboard unavailable in this browser context.' });
    }
  };

  const invoiceTitle =
    shop.gstRegistrationType === 'REGULAR'
      ? 'Tax Invoice'
      : shop.gstRegistrationType === 'COMPOSITION'
        ? 'Bill of Supply (Composition)'
        : 'Retail Cash Memo';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="no-print flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Receipt · {bill.invoiceNumber}
            </h3>
            <p className="text-xs text-slate-500">
              {bill.billStatus === 'CANCELLED' ? 'Cancelled Bill' : 'Saved locally'} · {formatDateTime(bill.issueDate)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setPreviewMode('formatted')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                previewMode === 'formatted' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Receipt Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('thermal')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                previewMode === 'thermal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Thermal ESC/POS
            </button>
          </div>

          {previewMode === 'thermal' && (
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setThermalWidth('MM_58')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  thermalWidth === 'MM_58' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setThermalWidth('MM_80')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  thermalWidth === 'MM_80' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                80mm
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {feedback && (
            <div
              className={`no-print p-3 rounded-lg text-sm border ${
                feedback.kind === 'ok'
                  ? 'bg-teal-50 text-teal-900 border-teal-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {previewMode === 'formatted' ? (
            <div className="mx-auto max-w-md border border-slate-200 rounded-xl p-5 bg-white text-slate-900 space-y-3">
              <div className="text-center space-y-0.5">
                <h4 className="text-lg font-bold tracking-tight">{shop.shopName}</h4>
                <p className="text-xs text-slate-600">
                  {shop.address}, {shop.state}
                </p>
                <p className="text-xs text-slate-600">Phone: {shop.mobile}</p>
                {shop.gstRegistrationType !== 'UNREGISTERED' && shop.gstin && (
                  <p className="text-xs font-mono-num text-slate-700">GSTIN: {shop.gstin}</p>
                )}
                <p className="pt-1 text-xs font-bold uppercase tracking-wider text-teal-800">
                  {invoiceTitle}
                </p>
                {bill.billStatus === 'CANCELLED' && (
                  <p className="text-xs font-bold text-red-600">CANCELLED BILL</p>
                )}
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 text-xs space-y-0.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice No</span>
                  <span className="font-mono-num font-semibold">{bill.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date & Time</span>
                  <span>{formatDateTime(bill.issueDate)}</span>
                </div>
                {bill.customerNameSnapshot && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer</span>
                    <span>{bill.customerNameSnapshot}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-2">
                {bill.itemsSnapshot.map((item) => (
                  <div key={item.productId} className="text-xs space-y-0.5">
                    <div className="flex justify-between font-medium text-slate-900">
                      <span>{item.productName}</span>
                      <span className="font-mono-num">{formatPaise(item.lineTotalPaise)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>
                        {formatQuantityMilli(item.quantityMilli)} {item.unit} × {formatPaise(item.unitPricePaise)}
                        {item.discountPaise > 0 ? ` · Disc -${formatPaise(item.discountPaise)}` : ''}
                      </span>
                      {shop.gstRegistrationType === 'REGULAR' && item.gstRateBps > 0 && (
                        <span>GST {(item.gstRateBps / 100).toFixed(0)}%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatPaise(bill.subtotalPaise)}</span>
                </div>
                {bill.discountPaise > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="font-mono-num">-{formatPaise(bill.discountPaise)}</span>
                  </div>
                )}
                {shop.gstRegistrationType === 'REGULAR' && bill.taxPaise > 0 && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable Value</span>
                      <span className="font-mono-num">{formatPaise(bill.taxableValuePaise)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>GST Collected</span>
                      <span className="font-mono-num">{formatPaise(bill.taxPaise)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="font-mono-num">{formatPaise(bill.grandTotalPaise)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Paid ({bill.paymentStatus})</span>
                  <span className="font-mono-num">{formatPaise(bill.paidAmountPaise)}</span>
                </div>
                {bill.balancePaise > 0 && (
                  <div className="flex justify-between font-semibold text-amber-700">
                    <span>Balance Due</span>
                    <span className="font-mono-num">{formatPaise(bill.balancePaise)}</span>
                  </div>
                )}
                <div className="pt-1 text-slate-500">
                  Payment:{' '}
                  {payments.length > 0
                    ? payments.map((p) => `${p.paymentMethod} ${formatPaise(p.amountPaise)}`).join(' · ')
                    : 'Unpaid'}
                </div>
              </div>

              <p className="text-center text-xs text-slate-600 pt-2 border-t border-dashed border-slate-300">
                {settings.receiptFooter}
              </p>
            </div>
          ) : (
            <pre className="mx-auto max-w-md overflow-x-auto rounded-xl bg-slate-900 text-slate-100 p-4 text-xs font-mono-num leading-relaxed">
              {thermalText}
            </pre>
          )}

          <div className="no-print border border-emerald-200 rounded-xl p-4 bg-emerald-50/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                <h4 className="text-sm font-semibold text-slate-900">
                  {t.sendInvoiceWhatsappTitle}
                </h4>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setWaLanguage('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                    waLanguage === 'en' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setWaLanguage('te')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                    waLanguage === 'te' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                  }`}
                >
                  తెలుగు
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={selectedWaCustomerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedWaCustomerId(id);
                  const found = customers.find((c) => c.customerId === id);
                  if (found) setManualPhone(found.mobile);
                }}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Choose saved customer (optional)</option>
                {customers.map((c) => (
                  <option key={c.customerId} value={c.customerId}>
                    {c.name} ({c.mobile})
                  </option>
                ))}
              </select>
              <input
                type="tel"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder={t.whatsappPhonePlaceholder}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
              />
            </div>

            {!hasValidPhone && (
              <p className="text-xs text-slate-600">{t.whatsappPhoneHint}</p>
            )}

            <div className="flex flex-wrap gap-2">
              {hasValidPhone ? (
                <>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-2 whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {t.sendInvoiceWhatsappBtn}
                  </a>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => downloadReceiptPdf(shop, settings, bill, payments)}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t.downloadPdfAndWhatsappBtn}
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setFeedback({
                      kind: 'err',
                      text: t.whatsappPhoneHint,
                    })
                  }
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 flex items-center gap-2 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t.sendInvoiceWhatsappBtn}
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyInvoiceText}
                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                {t.copyInvoiceTextBtn}
              </button>
            </div>
          </div>
        </div>

        <div className="no-print flex flex-wrap gap-2 px-5 py-4 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={handleThermalPrint}
            className="min-h-[44px] flex-1 px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Thermal Print
          </button>
          <button
            type="button"
            onClick={() => downloadReceiptPdf(shop, settings, bill, payments)}
            className="min-h-[44px] flex-1 px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={handleSharePdf}
            className="min-h-[44px] flex-1 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Share PDF
          </button>
        </div>
      </div>
    </div>
  );
};
