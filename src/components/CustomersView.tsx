import React, { useMemo, useState } from 'react';
import { ArrowLeft, Edit3, MessageCircle, Plus, Search, X } from 'lucide-react';
import type { Bill, Customer, LanguageCode, Settings, Shop } from '../types/domain';
import { saveCustomer } from '../db/billeaseDb';
import { getTranslations } from '../utils/i18n';
import { formatDateTime, formatPaise, formatPaisePlain, generateUuid } from '../utils/money';

interface CustomersViewProps {
  shop: Shop;
  settings: Settings;
  customers: Customer[];
  bills: Bill[];
  onDataChanged: () => Promise<void>;
  onBack: () => void;
}

function buildUdhaarReminderUrl(
  shop: Shop,
  customer: Customer,
  duePaise: number,
  language: LanguageCode
): string {
  const digits = customer.mobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const amountText = formatPaisePlain(duePaise);
  const upiLineEn = shop.upiId ? `You can pay easily via UPI ID: ${shop.upiId}` : '';
  const upiLineTe = shop.upiId ? `UPI ID ద్వారా సులభంగా చెల్లించవచ్చు: ${shop.upiId}` : '';

  const text =
    language === 'te'
      ? [
          `నమస్కారం ${customer.name} గారు,`,
          `${shop.shopName} వద్ద మీ బాకీ మొత్తం: ₹${amountText}.`,
          upiLineTe,
          'దయచేసి వీలైనంత త్వరగా చెల్లించగలరు. ధన్యవాదాలు!',
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `Namaste ${customer.name},`,
          `Friendly reminder from *${shop.shopName}*: Your pending balance is Rs. ${amountText}.`,
          upiLineEn,
          'Thank you for your business!',
        ]
          .filter(Boolean)
          .join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  shop,
  settings,
  customers,
  bills,
  onDataChanged,
  onBack,
}) => {
  const t = getTranslations(settings.language);
  const [search, setSearch] = useState('');
  const [udhaarOnly, setUdhaarOnly] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);

  const statsMap = useMemo(() => {
    const map = new Map<
      string,
      { count: number; totalPaise: number; duePaise: number; bills: Bill[] }
    >();
    for (const c of customers) {
      map.set(c.customerId, { count: 0, totalPaise: 0, duePaise: 0, bills: [] });
    }
    for (const b of bills) {
      if (b.billStatus !== 'COMPLETED' || !b.customerId) continue;
      const cur = map.get(b.customerId);
      if (!cur) continue;
      cur.count += 1;
      cur.totalPaise += b.grandTotalPaise;
      cur.duePaise += b.balancePaise;
      cur.bills.push(b);
    }
    return map;
  }, [customers, bills]);

  const { totalPendingUdhaarPaise, udhaarCustomerCount } = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const s of statsMap.values()) {
      if (s.duePaise > 0) {
        total += s.duePaise;
        count += 1;
      }
    }
    return { totalPendingUdhaarPaise: total, udhaarCustomerCount: count };
  }, [statsMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const stats = statsMap.get(c.customerId);
      if (udhaarOnly && (!stats || stats.duePaise <= 0)) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.mobile.includes(q);
    });
  }, [customers, statsMap, udhaarOnly, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t.customersTitle}</h2>
            <p className="text-xs text-slate-500">Customer profiles, Khata credit & purchase history</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingCustomer(null);
            setShowForm(true);
          }}
          className="min-h-[44px] px-4 py-2 bg-teal-700 text-white text-sm font-semibold rounded-xl hover:bg-teal-800 flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {t.addCustomer}
        </button>
      </div>

      {/* Pending Udhaar / Credit Book Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{t.pendingUdhaarTitle}</p>
          <p
            className={`text-2xl font-bold font-mono-num ${
              totalPendingUdhaarPaise > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {formatPaise(totalPendingUdhaarPaise)}
          </p>
          <p className="text-xs text-slate-500">
            {udhaarCustomerCount} {udhaarCustomerCount === 1 ? 'customer' : 'customers'} with pending balance
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setUdhaarOnly(false)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              !udhaarOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            All ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setUdhaarOnly(true)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              udhaarOnly ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.onlyPendingUdhaar} ({udhaarCustomerCount})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers by name or mobile..."
          className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          {customers.length === 0
            ? 'No customers saved yet. Customer selection is optional during billing.'
            : udhaarOnly
              ? 'No customers currently have pending Udhaar balance.'
              : 'No customers match your search.'}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {filtered.map((c) => {
            const stats = statsMap.get(c.customerId) ?? {
              count: 0,
              totalPaise: 0,
              duePaise: 0,
              bills: [],
            };
            return (
              <div
                key={c.customerId}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-slate-900">{c.name}</p>
                  <p className="text-xs text-slate-500">
                    {c.mobile}
                    {c.address ? ` · ${c.address}` : ''}
                    {c.whatsappConsent ? ' · WhatsApp Consent' : ''}
                  </p>
                  {c.notes && <p className="text-xs text-slate-500">Note: {c.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  <div className="text-left sm:text-right text-xs">
                    <p className="font-semibold text-slate-900 font-mono-num">
                      {stats.count} bills · {formatPaise(stats.totalPaise)}
                    </p>
                    {stats.duePaise > 0 && (
                      <p className="text-amber-700 font-semibold font-mono-num">
                        Balance Due: {formatPaise(stats.duePaise)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {stats.duePaise > 0 && (
                      <a
                        href={buildUdhaarReminderUrl(shop, c, stats.duePaise, settings.language)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.sendWhatsappReminder}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setHistoryCustomer(c)}
                      className="min-h-[40px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
                    >
                      Purchases
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomer(c);
                        setShowForm(true);
                      }}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <CustomerFormModal
          shopId={shop.shopId}
          existing={editingCustomer}
          onClose={() => setShowForm(false)}
          onSave={async (cust) => {
            await saveCustomer(cust);
            setShowForm(false);
            await onDataChanged();
          }}
        />
      )}

      {historyCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md max-h-[85vh] flex flex-col bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-slate-900">{historyCustomer.name}</h4>
                <p className="text-xs text-slate-500">Previous Purchases</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryCustomer(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-slate-200">
              {(statsMap.get(historyCustomer.customerId)?.bills.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No completed bills for this customer yet.
                </p>
              ) : (
                (statsMap.get(historyCustomer.customerId)?.bills ?? []).map((b) => (
                  <div key={b.billId} className="py-3 flex justify-between text-xs">
                    <div>
                      <p className="font-semibold font-mono-num text-slate-900">{b.invoiceNumber}</p>
                      <p className="text-slate-500">{formatDateTime(b.issueDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold font-mono-num text-slate-900">
                        {formatPaise(b.grandTotalPaise)}
                      </p>
                      <p className="text-slate-500">{b.paymentStatus}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CustomerFormModal: React.FC<{
  shopId: string;
  existing: Customer | null;
  onClose: () => void;
  onSave: (customer: Customer) => Promise<void>;
}> = ({ shopId, existing, onClose, onSave }) => {
  const [name, setName] = useState(existing?.name ?? '');
  const [mobile, setMobile] = useState(existing?.mobile ?? '');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [whatsappConsent, setWhatsappConsent] = useState(existing?.whatsappConsent ?? false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Customer name is required.');
    if (mobile.replace(/\D/g, '').length < 10) return setError('Enter valid 10-digit mobile number.');

    await onSave({
      customerId: existing?.customerId ?? generateUuid(),
      shopId,
      name: name.trim(),
      mobile: mobile.replace(/\D/g, '').slice(0, 10),
      address: address.trim() || null,
      notes: notes.trim() || null,
      whatsappConsent,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-base font-bold text-slate-900">
            {existing ? 'Edit Customer' : 'Add Customer'}
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number *</label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address (Optional)</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappConsent}
              onChange={(e) => setWhatsappConsent(e.target.checked)}
              className="w-4 h-4 accent-teal-700"
            />
            Customer consents to receive PDF bills on WhatsApp
          </label>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold"
            >
              Save Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
