import React, { useState } from 'react';
import type { GstRegistrationType, LanguageCode, Settings, Shop } from '../types/domain';
import { getTranslations } from '../utils/i18n';
import { GSTIN_REGEX, generateUuid } from '../utils/money';

interface OnboardingViewProps {
  existingShop?: Shop | null;
  existingSettings?: Settings | null;
  signedInEmail?: string | null;
  authBusy?: boolean;
  onSignInWithGoogle?: () => Promise<void>;
  onSave: (shop: Shop, settings: Settings) => Promise<void>;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  existingShop,
  existingSettings,
  signedInEmail,
  authBusy,
  onSignInWithGoogle,
  onSave,
}) => {
  const [shopName, setShopName] = useState(existingShop?.shopName ?? '');
  const [ownerName, setOwnerName] = useState(existingShop?.ownerName ?? '');
  const [mobile, setMobile] = useState(existingShop?.mobile ?? '');
  const [address, setAddress] = useState(existingShop?.address ?? '');
  const [stateName, setStateName] = useState(existingShop?.state ?? 'Telangana');
  const [gstType, setGstType] = useState<GstRegistrationType>(
    existingShop?.gstRegistrationType ?? 'UNREGISTERED'
  );
  const [gstin, setGstin] = useState(existingShop?.gstin ?? '');
  const [upiId, setUpiId] = useState(existingShop?.upiId ?? '');
  const [language, setLanguage] = useState<LanguageCode>(existingShop?.language ?? 'en');
  const [footer, setFooter] = useState(
    existingSettings?.receiptFooter ?? 'Thank you for shopping with us! Visit again.'
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const t = getTranslations(language);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGstin = gstin.trim().toUpperCase();
    const cleanUpi = upiId.trim();

    if (!shopName.trim()) return setError('Please enter your shop name.');
    if (!ownerName.trim()) return setError('Please enter the owner name.');
    if (mobile.replace(/\D/g, '').length < 10)
      return setError('Please enter a valid 10-digit mobile number.');
    if (!address.trim()) return setError('Please enter your shop address.');
    if (!stateName.trim()) return setError('Please enter your state.');
    if (gstType !== 'UNREGISTERED' && !GSTIN_REGEX.test(cleanGstin)) {
      return setError('Please enter a valid 15-character GSTIN (e.g., 36AABCU9603R1ZM).');
    }
    if (cleanUpi && !UPI_VPA_REGEX.test(cleanUpi)) {
      return setError('Please enter a valid Shop UPI ID (e.g., shop@okicici) or leave it blank.');
    }

    setError(null);
    setSaving(true);
    try {
      const shopId = existingShop?.shopId ?? generateUuid();
      const shop: Shop = {
        shopId,
        ownerId: existingShop?.ownerId ?? generateUuid(),
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        mobile: mobile.replace(/\D/g, '').slice(0, 10),
        address: address.trim(),
        state: stateName.trim(),
        gstin: gstType === 'UNREGISTERED' ? null : cleanGstin,
        gstRegistrationType: gstType,
        upiId: cleanUpi || null,
        language,
        createdAt: existingShop?.createdAt ?? Date.now(),
      };

      const settings: Settings = existingSettings
        ? {
            ...existingSettings,
            language,
            receiptFooter: footer.trim() || 'Thank you! Visit again.',
          }
        : {
            shopId,
            language,
            receiptWidth: 'MM_58',
            invoicePrefix: 'INV',
            receiptFooter: footer.trim() || 'Thank you! Visit again.',
            taxPricingMode: 'INCLUSIVE',
            printerName: null,
            printerDeviceId: null,
          };

      await onSave(shop, settings);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-900">
              {existingShop ? t.editShopTitle : t.welcomeTitle}
            </h1>
            <p className="text-sm text-slate-600">{t.onboardingSubtitle}</p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                language === 'te' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              తెలుగు
            </button>
          </div>
        </div>

        {!existingShop && onSignInWithGoogle && (
          <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-teal-950">
                {signedInEmail
                  ? `Signed in as ${signedInEmail}`
                  : 'Already have a BillEase shop or want cloud backup?'}
              </p>
              <p className="text-xs text-teal-800">
                {signedInEmail
                  ? 'Complete your shop details below and they will automatically back up to your account.'
                  : 'Sign in with Google to restore an existing shop or automatically back up your new shop.'}
              </p>
            </div>
            {!signedInEmail && (
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignInWithGoogle}
                className="min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.shopNameLabel}
              </label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g., Sri Lakshmi Kirana & General"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.ownerNameLabel}
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Ramesh Kumar"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.mobileLabel}
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit mobile"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.stateLabel}
              </label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="e.g., Telangana"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.addressLabel}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Door No, Street, Market / Town"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.upiIdLabel}
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder={t.upiIdPlaceholder}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">{t.gstTypeLabel}</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['UNREGISTERED', 'Unregistered'],
                  ['REGULAR', 'Regular GST'],
                  ['COMPOSITION', 'Composition'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setGstType(value)}
                  className={`min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    gstType === value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {gstType !== 'UNREGISTERED' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.gstinLabel}
              </label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
                placeholder="e.g., 36AABCU9603R1ZM"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.preferredLangLabel}
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`min-h-[44px] rounded-lg text-sm font-medium ${
                    language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('te')}
                  className={`min-h-[44px] rounded-lg text-sm font-medium ${
                    language === 'te' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  తెలుగు (Telugu)
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.receiptFooterLabel}
              </label>
              <input
                type="text"
                value={footer}
                onChange={(e) => setFooter(e.target.value)}
                placeholder="Thank you! Visit again."
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] px-6 py-3 bg-teal-700 text-white text-base font-semibold rounded-xl hover:bg-teal-800 disabled:opacity-50 transition-colors"
          >
            {saving ? '...' : existingShop ? t.updateShopProfile : t.saveAndOpenShop}
          </button>
        </form>
      </div>
    </div>
  );
};
