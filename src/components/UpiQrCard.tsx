import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import type { LanguageCode } from '../types/domain';
import { getTranslations } from '../utils/i18n';
import { formatPaise, formatPaisePlain } from '../utils/money';

interface UpiQrCardProps {
  upiId: string | null | undefined;
  shopName: string;
  amountPaise: number;
  billId?: string;
  note?: string;
  language: LanguageCode;
  onSaveUpiId?: (newUpiId: string) => Promise<void>;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;

export const UpiQrCard: React.FC<UpiQrCardProps> = ({
  upiId,
  shopName,
  amountPaise,
  billId,
  note,
  language,
  onSaveUpiId,
}) => {
  const t = getTranslations(language);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [draftUpi, setDraftUpi] = useState(upiId ?? '');
  const [upiError, setUpiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cleanUpi = (upiId ?? '').trim();
  const hasValidUpi = UPI_VPA_REGEX.test(cleanUpi);
  const cleanBillRef = (billId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 35);

  const upiUri = useMemo(() => {
    if (!hasValidUpi || amountPaise <= 0) return '';
    const params = new URLSearchParams({
      pa: cleanUpi,
      pn: shopName.trim() || 'Shop',
      am: formatPaisePlain(amountPaise),
      cu: 'INR',
      tn: (note || (cleanBillRef ? `Bill ${cleanBillRef}` : `Bill payment to ${shopName}`)).slice(
        0,
        60
      ),
    });
    if (cleanBillRef) {
      params.set('tr', cleanBillRef);
    }
    return `upi://pay?${params.toString()}`;
  }, [cleanUpi, hasValidUpi, shopName, amountPaise, cleanBillRef, note]);

  useEffect(() => {
    let cancelled = false;
    if (!upiUri) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 210,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [upiUri]);

  if (amountPaise <= 0) return null;

  const handleSaveInlineUpi = async () => {
    const trimmed = draftUpi.trim();
    if (!UPI_VPA_REGEX.test(trimmed)) {
      setUpiError('Enter a valid UPI ID (e.g., shop@okicici or 9876543210@ybl)');
      return;
    }
    setUpiError(null);
    if (!onSaveUpiId) return;
    setSaving(true);
    try {
      await onSaveUpiId(trimmed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-teal-800" />
          <span className="text-xs font-bold text-teal-950">{t.upiQrTitle}</span>
        </div>
        <span className="text-sm font-bold font-mono-num text-teal-900">
          {formatPaise(amountPaise)}
        </span>
      </div>

      {hasValidUpi && qrDataUrl ? (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="bg-white p-2 rounded-xl border border-slate-200">
            <img
              src={qrDataUrl}
              alt={`UPI QR for ${formatPaise(amountPaise)}`}
              className="w-44 h-44 block"
            />
          </div>
          <p className="text-xs text-slate-700 leading-snug">
            {t.upiQrHint}{' '}
            <span className="font-bold font-mono-num text-slate-900">
              {formatPaise(amountPaise)}
            </span>
          </p>
          <div className="text-[11px] font-mono-num text-slate-500 space-y-0.5">
            <p>UPI ID: {cleanUpi}</p>
            {cleanBillRef && <p>Bill Ref: {cleanBillRef.slice(0, 18)}</p>}
          </div>
          <a
            href={upiUri}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-teal-300 text-xs font-semibold text-teal-800 hover:bg-teal-50 inline-flex items-center justify-center"
          >
            Open UPI App ({formatPaise(amountPaise)})
          </a>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-slate-700">{t.upiMissingHint}</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={draftUpi}
              onChange={(e) => setDraftUpi(e.target.value)}
              placeholder={t.upiIdPlaceholder}
              className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
            />
            {onSaveUpiId && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveInlineUpi}
                className="min-h-[40px] px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
              >
                {saving ? '...' : t.saveUpiIdBtn}
              </button>
            )}
          </div>
          {upiError && <p className="text-xs text-red-600">{upiError}</p>}
        </div>
      )}
    </div>
  );
};
