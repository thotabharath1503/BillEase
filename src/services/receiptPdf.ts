import { jsPDF } from 'jspdf';
import type { Bill, LanguageCode, Payment, Settings, Shop } from '../types/domain';
import {
  formatBpsPercent,
  formatDateTime,
  formatPaisePlain,
  formatQuantityMilli,
} from '../utils/money';

export interface ReportExportSummary {
  periodLabel: string;
  totalBilledSalesPaise: number;
  totalBills: number;
  totalCollectedPaise: number;
  cashCollectedPaise: number;
  upiCollectedPaise: number;
  cardCollectedPaise: number;
  totalDiscountsPaise: number;
  totalTaxCollectedPaise: number;
  totalRefundsPaise: number;
  outstandingBalancePaise: number;
  topProducts: Array<{ name: string; revenuePaise: number; qtyMilli: number }>;
}

export function buildReceiptPdfDoc(
  shop: Shop,
  settings: Settings,
  bill: Bill,
  payments: Payment[]
): { doc: jsPDF; filename: string } {
  const estimatedHeight = Math.max(175, 115 + bill.itemsSnapshot.length * 14 + payments.length * 7);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, estimatedHeight],
  });

  const cx = 40;
  let y = 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(shop.shopName.toUpperCase(), cx, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const addrLines = doc.splitTextToSize(`${shop.address}, ${shop.state}`, 70);
  doc.text(addrLines, cx, y, { align: 'center' });
  y += addrLines.length * 3.5;

  doc.text(`Ph: ${shop.mobile}`, cx, y, { align: 'center' });
  y += 3.8;

  if (shop.gstRegistrationType !== 'UNREGISTERED' && shop.gstin) {
    doc.text(`GSTIN: ${shop.gstin}`, cx, y, { align: 'center' });
    y += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const title =
    shop.gstRegistrationType === 'REGULAR'
      ? 'TAX INVOICE'
      : shop.gstRegistrationType === 'COMPOSITION'
        ? 'BILL OF SUPPLY (COMPOSITION)'
        : 'RETAIL CASH MEMO';
  doc.text(title, cx, y, { align: 'center' });
  y += 4.5;

  if (bill.billStatus === 'CANCELLED') {
    doc.setTextColor(185, 28, 28);
    doc.text('*** CANCELLED BILL ***', cx, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    y += 4.5;
  }

  doc.line(5, y, 75, y);
  y += 4;

  doc.setFontSize(7.5);
  doc.text(`Inv: ${bill.invoiceNumber}`, 5, y);
  y += 3.5;
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDateTime(bill.issueDate)}`, 5, y);
  y += 3.5;
  if (bill.customerNameSnapshot) {
    doc.text(`Customer: ${bill.customerNameSnapshot}`, 5, y);
    y += 3.5;
  }

  doc.line(5, y, 75, y);
  y += 3.8;

  doc.setFont('helvetica', 'bold');
  doc.text('Item', 5, y);
  doc.text('Amt (Rs)', 75, y, { align: 'right' });
  y += 3.5;
  doc.line(5, y, 75, y);
  y += 3.8;

  doc.setFont('helvetica', 'normal');
  for (const item of bill.itemsSnapshot) {
    doc.setFont('helvetica', 'bold');
    doc.text(item.productName.slice(0, 30), 5, y);
    doc.text(formatPaisePlain(item.lineTotalPaise), 75, y, { align: 'right' });
    y += 3.5;

    doc.setFont('helvetica', 'normal');
    const qtyRate = `${formatQuantityMilli(item.quantityMilli)} ${item.unit} x ${formatPaisePlain(item.unitPricePaise)}`;
    doc.text(qtyRate, 7, y);
    y += 3.3;

    if (item.discountPaise > 0) {
      doc.text(`Disc: -${formatPaisePlain(item.discountPaise)}`, 7, y);
      y += 3.3;
    }
    if (shop.gstRegistrationType === 'REGULAR' && item.gstRateBps > 0) {
      doc.text(
        `GST ${formatBpsPercent(item.gstRateBps)}: ${formatPaisePlain(item.taxPaise)}`,
        7,
        y
      );
      y += 3.3;
    }
    y += 1.2;
  }

  doc.line(5, y, 75, y);
  y += 4;

  doc.text('Subtotal', 5, y);
  doc.text(formatPaisePlain(bill.subtotalPaise), 75, y, { align: 'right' });
  y += 3.6;

  if (bill.discountPaise > 0) {
    doc.text('Total Discount', 5, y);
    doc.text(`-${formatPaisePlain(bill.discountPaise)}`, 75, y, { align: 'right' });
    y += 3.6;
  }

  if (shop.gstRegistrationType === 'REGULAR' && bill.taxPaise > 0) {
    doc.text('Taxable Value', 5, y);
    doc.text(formatPaisePlain(bill.taxableValuePaise), 75, y, { align: 'right' });
    y += 3.6;
    doc.text('GST Collected', 5, y);
    doc.text(formatPaisePlain(bill.taxPaise), 75, y, { align: 'right' });
    y += 3.6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('GRAND TOTAL', 5, y);
  doc.text(`Rs. ${formatPaisePlain(bill.grandTotalPaise)}`, 75, y, { align: 'right' });
  y += 4.5;

  doc.line(5, y, 75, y);
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Paid (${bill.paymentStatus})`, 5, y);
  doc.text(`Rs. ${formatPaisePlain(bill.paidAmountPaise)}`, 75, y, { align: 'right' });
  y += 3.6;

  if (bill.balancePaise > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text('Balance Due', 5, y);
    doc.text(`Rs. ${formatPaisePlain(bill.balancePaise)}`, 75, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 3.6;
  }

  const methodSummary =
    payments.length > 0
      ? payments.map((p) => `${p.paymentMethod}: ${formatPaisePlain(p.amountPaise)}`).join(' | ')
      : 'No payment recorded';
  const payLines = doc.splitTextToSize(`Payments: ${methodSummary}`, 70);
  doc.text(payLines, 5, y);
  y += payLines.length * 3.5 + 3;

  const footerLines = doc.splitTextToSize(settings.receiptFooter || 'Thank you! Visit again.', 70);
  doc.text(footerLines, cx, y, { align: 'center' });

  const safeInv = bill.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '_');
  return { doc, filename: `BillEase_${safeInv}.pdf` };
}

export function downloadReceiptPdf(shop: Shop, settings: Settings, bill: Bill, payments: Payment[]) {
  const { doc, filename } = buildReceiptPdfDoc(shop, settings, bill, payments);
  doc.save(filename);
}

export async function shareReceiptPdf(
  shop: Shop,
  settings: Settings,
  bill: Bill,
  payments: Payment[]
): Promise<'shared' | 'downloaded'> {
  const { doc, filename } = buildReceiptPdfDoc(shop, settings, bill, payments);
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Receipt ${bill.invoiceNumber}`,
        text: `Receipt from ${shop.shopName} (${bill.invoiceNumber}) - Total Rs. ${formatPaisePlain(bill.grandTotalPaise)}`,
        files: [file],
      });
      return 'shared';
    } catch {
      doc.save(filename);
      return 'downloaded';
    }
  }

  doc.save(filename);
  return 'downloaded';
}

export function buildWhatsAppInvoiceText(
  shop: Shop,
  settings: Settings,
  bill: Bill,
  payments: Payment[],
  language: LanguageCode = settings.language
): string {
  const isTe = language === 'te';
  const docHeading =
    shop.gstRegistrationType === 'REGULAR'
      ? isTe
        ? 'ట్యాక్స్ ఇన్వాయిస్ (TAX INVOICE)'
        : 'TAX INVOICE'
      : shop.gstRegistrationType === 'COMPOSITION'
        ? isTe
          ? 'బిల్ ఆఫ్ సప్లై (BILL OF SUPPLY)'
          : 'BILL OF SUPPLY'
        : isTe
          ? 'బిల్లు రసీదు (BILL RECEIPT)'
          : 'BILL RECEIPT';

  const paymentSummary =
    payments.length > 0
      ? payments.map((p) => `${p.paymentMethod}: ₹${formatPaisePlain(p.amountPaise)}`).join(', ')
      : isTe
        ? 'బాకీ (Unpaid)'
        : 'Unpaid';

  const itemLines = bill.itemsSnapshot.map((item, idx) => {
    const qtyRate = `${formatQuantityMilli(item.quantityMilli)} ${item.unit} × ₹${formatPaisePlain(item.unitPricePaise)}`;
    const discNote = item.discountPaise > 0 ? ` (Disc -₹${formatPaisePlain(item.discountPaise)})` : '';
    return `${idx + 1}. ${item.productName}\n   ${qtyRate}${discNote} = *₹${formatPaisePlain(item.lineTotalPaise)}*`;
  });

  const upiPayLink =
    bill.balancePaise > 0 && shop.upiId
      ? `upi://pay?pa=${encodeURIComponent(shop.upiId)}&pn=${encodeURIComponent(shop.shopName)}&am=${(bill.balancePaise / 100).toFixed(2)}&cu=INR`
      : '';

  const lines = [
    `*${shop.shopName}*`,
    `${shop.address}, ${shop.state}`,
    `${isTe ? 'ఫోన్' : 'Ph'}: ${shop.mobile}`,
    shop.gstRegistrationType !== 'UNREGISTERED' && shop.gstin ? `GSTIN: ${shop.gstin}` : '',
    `_${docHeading}_`,
    bill.billStatus === 'CANCELLED' ? (isTe ? '*రద్దు చేయబడిన బిల్లు (CANCELLED)*' : '*CANCELLED BILL*') : '',
    '--------------------------------',
    `${isTe ? 'బిల్ నంబర్' : 'Invoice'}: *${bill.invoiceNumber}*`,
    `${isTe ? 'తేదీ' : 'Date'}: ${formatDateTime(bill.issueDate)}`,
    bill.customerNameSnapshot
      ? `${isTe ? 'కస్టమర్' : 'Customer'}: ${bill.customerNameSnapshot}`
      : '',
    '--------------------------------',
    ...itemLines,
    '--------------------------------',
    `${isTe ? 'ఉప మొత్తం' : 'Subtotal'}: ₹${formatPaisePlain(bill.subtotalPaise)}`,
    bill.discountPaise > 0
      ? `${isTe ? 'తగ్గింపు' : 'Discount'}: -₹${formatPaisePlain(bill.discountPaise)}`
      : '',
    shop.gstRegistrationType === 'REGULAR' && bill.taxPaise > 0
      ? `GST: ₹${formatPaisePlain(bill.taxPaise)}`
      : '',
    `*${isTe ? 'మొత్తం బిల్లు' : 'Grand Total'}: ₹${formatPaisePlain(bill.grandTotalPaise)}*`,
    `${isTe ? 'చెల్లించినది' : 'Paid'} (${bill.paymentStatus}): ₹${formatPaisePlain(bill.paidAmountPaise)}`,
    `${isTe ? 'చెల్లింపు వివరాలు' : 'Mode'}: ${paymentSummary}`,
    bill.balancePaise > 0
      ? `*${isTe ? 'మిగిలిన బాకీ' : 'Balance Due'}: ₹${formatPaisePlain(bill.balancePaise)}*`
      : '',
    bill.balancePaise > 0 && shop.upiId
      ? `${isTe ? 'చెల్లించడానికి UPI ID' : 'Pay balance via UPI'}: ${shop.upiId}`
      : '',
    upiPayLink ? `${isTe ? 'UPI లింక్' : 'UPI Pay Link'}: ${upiPayLink}` : '',
    '--------------------------------',
    settings.receiptFooter || (isTe ? 'ధన్యవాదాలు! మళ్ళీ రండి.' : 'Thank you! Visit again.'),
  ];

  return lines.filter(Boolean).join('\n');
}

export function buildWhatsAppTextUrl(
  shop: Shop,
  bill: Bill,
  mobile: string,
  settings?: Settings,
  payments: Payment[] = [],
  language?: LanguageCode
): string {
  const digits = mobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const resolvedSettings: Settings = settings ?? {
    shopId: shop.shopId,
    language: shop.language,
    receiptWidth: 'MM_58',
    invoicePrefix: 'INV',
    receiptFooter: 'Thank you! Visit again.',
    taxPricingMode: 'INCLUSIVE',
    printerName: null,
    printerDeviceId: null,
  };
  const text = buildWhatsAppInvoiceText(
    shop,
    resolvedSettings,
    bill,
    payments,
    language ?? resolvedSettings.language
  );
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function exportReportCsv(shopName: string, summary: ReportExportSummary) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    `Shop,${esc(shopName)}`,
    `Period,${esc(summary.periodLabel)}`,
    'Metric,Value',
    `Total Billed Sales,${formatPaisePlain(summary.totalBilledSalesPaise)}`,
    `Completed Bills,${summary.totalBills}`,
    `Actual Total Collected,${formatPaisePlain(summary.totalCollectedPaise)}`,
    `Cash Collected,${formatPaisePlain(summary.cashCollectedPaise)}`,
    `UPI Collected,${formatPaisePlain(summary.upiCollectedPaise)}`,
    `Card Collected,${formatPaisePlain(summary.cardCollectedPaise)}`,
    `Total Discounts,${formatPaisePlain(summary.totalDiscountsPaise)}`,
    `GST Collected,${formatPaisePlain(summary.totalTaxCollectedPaise)}`,
    `Refunds Issued,${formatPaisePlain(summary.totalRefundsPaise)}`,
    `Outstanding Receivables,${formatPaisePlain(summary.outstandingBalancePaise)}`,
    '',
    'Best Selling Product,Revenue (INR)',
    ...summary.topProducts.map((p) => `${esc(p.name)},${formatPaisePlain(p.revenuePaise)}`),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BillEase_Report_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportReportPdf(shopName: string, summary: ReportExportSummary) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${shopName} — Sales & Collections Report`, 15, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Period: ${summary.periodLabel}`, 15, y);
  y += 10;

  const rows: Array<[string, string]> = [
    ['Total Billed Sales (Revenue)', `Rs. ${formatPaisePlain(summary.totalBilledSalesPaise)}`],
    ['Completed Bills', String(summary.totalBills)],
    ['Actual Money Collected', `Rs. ${formatPaisePlain(summary.totalCollectedPaise)}`],
    ['  - Cash Collected', `Rs. ${formatPaisePlain(summary.cashCollectedPaise)}`],
    ['  - UPI Collected', `Rs. ${formatPaisePlain(summary.upiCollectedPaise)}`],
    ['  - Card Collected', `Rs. ${formatPaisePlain(summary.cardCollectedPaise)}`],
    ['Outstanding Receivables', `Rs. ${formatPaisePlain(summary.outstandingBalancePaise)}`],
    ['Total Discounts', `Rs. ${formatPaisePlain(summary.totalDiscountsPaise)}`],
    ['GST Collected', `Rs. ${formatPaisePlain(summary.totalTaxCollectedPaise)}`],
    ['Refunds Issued', `Rs. ${formatPaisePlain(summary.totalRefundsPaise)}`],
  ];

  for (const [k, v] of rows) {
    doc.text(k, 15, y);
    doc.text(v, 140, y, { align: 'right' });
    y += 7;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.text('Top Selling Products', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  summary.topProducts.slice(0, 12).forEach((p, idx) => {
    doc.text(`${idx + 1}. ${p.name}`, 15, y);
    doc.text(`Rs. ${formatPaisePlain(p.revenuePaise)}`, 140, y, { align: 'right' });
    y += 6.5;
  });

  doc.save(`BillEase_Report_${Date.now()}.pdf`);
}
