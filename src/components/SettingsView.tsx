import React, { useState } from 'react';
import { Bluetooth, CloudUpload, Download, LogIn, LogOut, Printer, RefreshCw, UserCheck } from 'lucide-react';
import type {
  LanguageCode,
  ReceiptWidth,
  Settings,
  Shop,
  SyncOutboxItem,
  TaxPricingMode,
} from '../types/domain';
import {
  clearAllLocalShopData,
  loadAllShopData,
  saveShopAndSettings,
} from '../db/billeaseDb';
import {
  buildEscPosBytes,
  connectWebBluetoothPrinter,
  disconnectWebBluetoothPrinter,
  getConnectedPrinterName,
  isWebBluetoothSupported,
  printEscPosViaBluetooth,
} from '../services/thermalPrinter';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { getTranslations } from '../utils/i18n';
import { OnboardingView } from './OnboardingView';

interface SettingsViewProps {
  shop: Shop;
  settings: Settings;
  syncOutbox: SyncOutboxItem[];
  signedInEmail: string | null;
  syncBusy: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<{ ok: boolean; message: string }>;
  onDataChanged: () => Promise<void>;
  onOpenCustomers: () => void;
  onOpenHistory: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  shop,
  settings,
  syncOutbox,
  signedInEmail,
  syncBusy,
  onSignInWithGoogle,
  onSignOut,
  onSyncNow,
  onDataChanged,
  onOpenCustomers,
  onOpenHistory,
}) => {
  const t = getTranslations(settings.language);
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [editingShop, setEditingShop] = useState(false);
  const [upiId, setUpiId] = useState(shop.upiId ?? '');
  const [invoicePrefix, setInvoicePrefix] = useState(settings.invoicePrefix);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [receiptWidth, setReceiptWidth] = useState<ReceiptWidth>(settings.receiptWidth);
  const [taxPricingMode, setTaxPricingMode] = useState<TaxPricingMode>(settings.taxPricingMode);
  const [language, setLanguage] = useState<LanguageCode>(settings.language);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [printerConnected, setPrinterConnected] = useState<string | null>(
    getConnectedPrinterName()
  );
  const [confirmLogout, setConfirmLogout] = useState(false);

  const pendingCount = syncOutbox.filter((o) => o.status !== 'SYNCED').length;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUpi = upiId.trim();
    if (cleanUpi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
      setStatusMsg({
        kind: 'err',
        text: 'Enter a valid UPI ID (e.g., shopname@okicici) or leave blank.',
      });
      return;
    }
    const updatedShop: Shop = { ...shop, language, upiId: cleanUpi || null };
    const updatedSettings: Settings = {
      ...settings,
      language,
      receiptWidth,
      invoicePrefix: invoicePrefix.trim().toUpperCase() || 'INV',
      receiptFooter: receiptFooter.trim() || 'Thank you! Visit again.',
      taxPricingMode,
    };
    await saveShopAndSettings(updatedShop, updatedSettings);
    await onDataChanged();
    setStatusMsg({ kind: 'ok', text: 'Settings saved locally.' });
  };

  const handleConnectPrinter = async () => {
    setStatusMsg(null);
    try {
      const dev = await connectWebBluetoothPrinter();
      setPrinterConnected(dev.name);
      await saveShopAndSettings(shop, {
        ...settings,
        printerName: dev.name,
        printerDeviceId: dev.id,
      });
      await onDataChanged();
      setStatusMsg({ kind: 'ok', text: `Connected to ${dev.name}` });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to connect printer.',
      });
    }
  };

  const handleTestPrint = async () => {
    setStatusMsg(null);
    try {
      const lineWidth = receiptWidth === 'MM_80' ? 48 : 32;
      const testText = [
        shop.shopName.toUpperCase().slice(0, lineWidth),
        `TEST PRINT (${receiptWidth === 'MM_80' ? '80mm' : '58mm'})`,
        '-'.repeat(lineWidth),
        'BillEase ESC/POS Print OK',
      ].join('\n');
      await printEscPosViaBluetooth(buildEscPosBytes(testText));
      setStatusMsg({ kind: 'ok', text: 'Test receipt sent to Bluetooth printer.' });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Test print failed.',
      });
    }
  };

  const handleSyncNow = async () => {
    setStatusMsg(null);
    if (!isOnline) {
      setStatusMsg({
        kind: 'err',
        text: 'You are currently offline. Your records stay saved on this device and will back up once internet returns.',
      });
      return;
    }
    if (!signedInEmail) {
      await onSignInWithGoogle();
      return;
    }
    const result = await onSyncNow();
    setStatusMsg({
      kind: result.ok ? 'ok' : 'err',
      text: result.message,
    });
  };

  const handleDownloadJsonBackup = async () => {
    const dump = await loadAllShopData();
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BillEase_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (editingShop) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setEditingShop(false)}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-800"
        >
          Back to Settings
        </button>
        <OnboardingView
          existingShop={shop}
          existingSettings={settings}
          onSave={async (updatedShop, updatedSettings) => {
            await saveShopAndSettings(updatedShop, updatedSettings);
            setLanguage(updatedShop.language);
            setUpiId(updatedShop.upiId ?? '');
            setReceiptFooter(updatedSettings.receiptFooter);
            setEditingShop(false);
            await onDataChanged();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">{t.settingsTitle}</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onOpenHistory}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            {t.navHistory}
          </button>
          <button
            type="button"
            onClick={onOpenCustomers}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            {t.navCustomers}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-xl text-sm border ${
            statusMsg.kind === 'ok'
              ? 'bg-teal-50 text-teal-900 border-teal-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Shop Profile Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-0.5">
          <h3 className="text-base font-bold text-slate-900">{shop.shopName}</h3>
          <p className="text-xs text-slate-600">
            {shop.ownerName} · {shop.mobile} · {shop.address}, {shop.state}
          </p>
          <p className="text-xs text-slate-500">
            GST Type: {shop.gstRegistrationType}
            {shop.gstin ? ` · GSTIN: ${shop.gstin}` : ''}
            {shop.upiId ? ` · UPI ID: ${shop.upiId}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingShop(true)}
          className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 whitespace-nowrap"
        >
          Edit Shop Profile
        </button>
      </div>

      {/* Language, UPI QR, Invoice, Tax & Receipt Config */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h3 className="text-base font-bold text-slate-900">{t.billingLangGstHeading}</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.appLanguageLabel}
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('te')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  language === 'te' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                తెలుగు (Telugu)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.upiIdLabel}
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder={t.upiIdPlaceholder}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Thermal Receipt Width</label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setReceiptWidth('MM_58')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  receiptWidth === 'MM_58' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                58mm (2 inch)
              </button>
              <button
                type="button"
                onClick={() => setReceiptWidth('MM_80')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                  receiptWidth === 'MM_80' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                80mm (3 inch)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase().slice(0, 8))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GST Price Mode (Regular GST)</label>
            <select
              value={taxPricingMode}
              onChange={(e) => setTaxPricingMode(e.target.value as TaxPricingMode)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="INCLUSIVE">Tax Inclusive (MRP includes GST)</option>
              <option value="EXCLUSIVE">Tax Exclusive (Add GST on price)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Receipt Footer Message</label>
            <input
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
        >
          {t.saveChanges}
        </button>
      </form>

      {/* Thermal Printer Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bluetooth className="w-4 h-4 text-teal-700" />
            <h3 className="text-base font-bold text-slate-900">Bluetooth ESC/POS Printer</h3>
          </div>
          <span className="text-xs font-medium text-slate-600">
            {printerConnected ? `Connected: ${printerConnected}` : 'Not connected'}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          {isWebBluetoothSupported()
            ? 'BLE thermal printers can pair directly via Web Bluetooth. Classic Bluetooth SPP printers require the native Android APK build (source included in /android); PDF Share works on all devices.'
            : 'Web Bluetooth is unavailable in this browser. Use PDF Share or Browser Print; native Android Bluetooth SPP code is provided in /android.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleConnectPrinter}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800"
          >
            Select / Connect Printer
          </button>
          {printerConnected && (
            <>
              <button
                type="button"
                onClick={handleTestPrint}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800 flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Test Print
              </button>
              <button
                type="button"
                onClick={() => {
                  disconnectWebBluetoothPrinter();
                  setPrinterConnected(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-50 text-red-700 text-sm font-semibold"
              >
                Disconnect
              </button>
            </>
          )}
        </div>
      </div>

      {/* Cloud Account Backup & Sync */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudUpload className="w-4 h-4 text-teal-700" />
            <h3 className="text-base font-bold text-slate-900">Account Backup & Sync</h3>
          </div>
          {signedInEmail ? (
            <span className="text-xs font-medium text-teal-800 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              {signedInEmail}
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-500">Not signed in</span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {signedInEmail
            ? pendingCount > 0
              ? `Your shop data is linked to ${signedInEmail} with ${pendingCount} change(s) ready to back up.`
              : `Your shop bills, products, and customer records are backed up to ${signedInEmail} and work offline anytime.`
            : 'Sign in with Google to back up your bills, products, and Khata records safely across devices while keeping offline billing fast.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {!signedInEmail ? (
            <button
              type="button"
              disabled={syncBusy}
              onClick={onSignInWithGoogle}
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 text-white hover:bg-teal-800 text-sm font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleSyncNow}
                className="min-h-[44px] px-4 rounded-xl bg-teal-700 text-white hover:bg-teal-800 text-sm font-semibold flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${syncBusy ? 'animate-spin' : ''}`} />
                {syncBusy ? 'Backing up...' : 'Back Up & Sync Now'}
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={onSignOut}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
              >
                Sign Out
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800 flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Download Local JSON Backup
          </button>
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="min-h-[44px] px-4 rounded-xl border border-teal-700 text-teal-800 bg-teal-50 hover:bg-teal-100 text-sm font-semibold"
            >
              Install BillEase App (PWA)
            </button>
          )}
          {!isInstalled && isIOS && (
            <span className="text-xs text-slate-500 self-center">
              iOS: Tap Share → Add to Home Screen to install.
            </span>
          )}
        </div>
      </div>

      {/* App Info & Session Reset */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">BillEase Retail Billing MVP</h3>
          <p className="text-xs text-slate-500">
            Exact integer paise arithmetic · Native Android Kotlin source also included in /android
          </p>
        </div>
        {!confirmLogout ? (
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="min-h-[44px] px-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Reset / Logout Shop
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="min-h-[40px] px-3 rounded-lg bg-slate-100 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearAllLocalShopData();
                setConfirmLogout(false);
                await onDataChanged();
              }}
              className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold"
            >
              Confirm Clear Local Shop
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
