const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPaise(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return inrFormatter.format(rupees);
}

export function formatPaisePlain(paise: number): string {
  return (Math.round(paise) / 100).toFixed(2);
}

/**
 * Parses decimal rupee input string (e.g. "45.50") to exact integer paise without floating-point accumulation.
 */
export function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const paise = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(paise) || paise < 0) return null;
  return paise;
}

/**
 * Parses decimal quantity input string (e.g. "1.25", "0.5", "0.75") to exact integer milli-units.
 */
export function parseQuantityToMilli(input: string, allowZero = false): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) return null;
  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = (fracPart + '000').slice(0, 3);
  const milli = Number(wholePart) * 1000 + Number(paddedFrac);
  if (!Number.isSafeInteger(milli)) return null;
  if (allowZero ? milli < 0 : milli <= 0) return null;
  return milli;
}

export function formatQuantityMilli(milli: number): string {
  const sign = milli < 0 ? '-' : '';
  const abs = Math.abs(Math.round(milli));
  const whole = Math.floor(abs / 1000);
  const frac = abs % 1000;
  if (frac === 0) return `${sign}${whole}`;
  const fracStr = String(frac).padStart(3, '0').replace(/0+$/, '');
  return `${sign}${whole}.${fracStr}`;
}

export function parsePercentToBps(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const bps = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) return null;
  return bps;
}

export function formatBpsPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  if (frac === 0) return `${whole}%`;
  return `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}%`;
}

export function getFinancialYear(timestampMs: number = Date.now()): string {
  const d = new Date(timestampMs);
  const year = d.getFullYear();
  const month = d.getMonth(); // 0=Jan, 3=Apr
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export function formatInvoiceNumber(prefix: string, financialYear: string, sequence: number): string {
  const cleanPrefix = prefix.trim().toUpperCase() || 'INV';
  return `${cleanPrefix}/${financialYear}/${String(sequence).padStart(5, '0')}`;
}

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(ts: number): string {
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
