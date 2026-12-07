import type { Bill, Payment, ReceiptWidth, Settings, Shop } from '../types/domain';
import {
  formatBpsPercent,
  formatDateTime,
  formatPaisePlain,
  formatQuantityMilli,
} from '../utils/money';

function centerText(text: string, width: number): string {
  const t = text.trim();
  if (t.length >= width) return t.slice(0, width);
  const pad = Math.floor((width - t.length) / 2);
  return ' '.repeat(pad) + t;
}

function leftRight(left: string, right: string, width: number): string {
  const spaces = Math.max(1, width - left.length - right.length);
  return left + ' '.repeat(spaces) + right;
}

export function formatThermalPreviewText(
  shop: Shop,
  settings: Settings,
  bill: Bill,
  payments: Payment[],
  widthOverride?: ReceiptWidth
): string {
  const widthMode = widthOverride ?? settings.receiptWidth;
  const w = widthMode === 'MM_80' ? 48 : 32;
  const lines: string[] = [];

  lines.push(centerText(shop.shopName.toUpperCase(), w));
  lines.push(centerText(shop.address, w));
  lines.push(centerText(`Ph: ${shop.mobile}`, w));
  if (shop.gstRegistrationType !== 'UNREGISTERED' && shop.gstin) {
    lines.push(centerText(`GSTIN: ${shop.gstin}`, w));
  }

  const title =
    shop.gstRegistrationType === 'REGULAR'
      ? 'TAX INVOICE'
      : shop.gstRegistrationType === 'COMPOSITION'
        ? 'BILL OF SUPPLY (COMPOSITION)'
        : 'RETAIL BILL';
  lines.push(centerText(title, w));
  if (bill.billStatus === 'CANCELLED') {
    lines.push(centerText('*** CANCELLED ***', w));
  }

  lines.push('-'.repeat(w));
  lines.push(`Inv: ${bill.invoiceNumber}`);
  lines.push(`Date: ${formatDateTime(bill.issueDate)}`);
  if (bill.customerNameSnapshot) {
    lines.push(`Cust: ${bill.customerNameSnapshot}`);
  }
  lines.push('-'.repeat(w));

  for (const item of bill.itemsSnapshot) {
    lines.push(item.productName.slice(0, w));
    const qtyRate = `  ${formatQuantityMilli(item.quantityMilli)} ${item.unit} x ${formatPaisePlain(item.unitPricePaise)}`;
    lines.push(leftRight(qtyRate, formatPaisePlain(item.lineTotalPaise), w));
    if (item.discountPaise > 0) {
      lines.push(leftRight('  Disc', `-${formatPaisePlain(item.discountPaise)}`, w));
    }
    if (shop.gstRegistrationType === 'REGULAR' && item.gstRateBps > 0) {
      lines.push(`  GST ${formatBpsPercent(item.gstRateBps)}: ${formatPaisePlain(item.taxPaise)}`);
    }
  }

  lines.push('-'.repeat(w));
  lines.push(leftRight('Subtotal', formatPaisePlain(bill.subtotalPaise), w));
  if (bill.discountPaise > 0) {
    lines.push(leftRight('Discount', `-${formatPaisePlain(bill.discountPaise)}`, w));
  }
  if (shop.gstRegistrationType === 'REGULAR' && bill.taxPaise > 0) {
    lines.push(leftRight('Total GST', formatPaisePlain(bill.taxPaise), w));
  }
  lines.push(leftRight('GRAND TOTAL', `Rs.${formatPaisePlain(bill.grandTotalPaise)}`, w));
  lines.push('-'.repeat(w));
  lines.push(leftRight('Paid', `Rs.${formatPaisePlain(bill.paidAmountPaise)}`, w));
  if (bill.balancePaise > 0) {
    lines.push(leftRight('Balance Due', `Rs.${formatPaisePlain(bill.balancePaise)}`, w));
  }
  const methods =
    payments.length > 0
      ? payments.map((p) => `${p.paymentMethod}:${formatPaisePlain(p.amountPaise)}`).join(', ')
      : 'None';
  lines.push(`Pay: ${methods}`);
  lines.push(`Status: ${bill.paymentStatus}`);
  lines.push('-'.repeat(w));
  lines.push(centerText(settings.receiptFooter || 'Thank you! Visit again.', w));
  lines.push('');
  return lines.join('\n');
}

export function buildEscPosBytes(text: string): Uint8Array {
  const encoder = new TextEncoder();
  const initCmd = new Uint8Array([0x1b, 0x40]); // ESC @
  const body = encoder.encode(`${text}\n\n\n`);
  const cutCmd = new Uint8Array([0x1d, 0x56, 0x41, 0x10]); // GS V A

  const combined = new Uint8Array(initCmd.length + body.length + cutCmd.length);
  combined.set(initCmd, 0);
  combined.set(body, initCmd.length);
  combined.set(cutCmd, initCmd.length + body.length);
  return combined;
}

// Common BLE GATT Serial / Thermal Printer Service UUIDs
const KNOWN_BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<Array<{
        getCharacteristics: () => Promise<Array<{
          properties: { write?: boolean; writeWithoutResponse?: boolean };
          writeValue: (val: BufferSource) => Promise<void>;
        }>>;
      }>>;
    }>;
    disconnect: () => void;
  };
}

let activeDevice: BluetoothDeviceLike | null = null;

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function getConnectedPrinterName(): string | null {
  if (activeDevice?.gatt?.connected) {
    return activeDevice.name || 'Bluetooth Printer';
  }
  return null;
}

export async function connectWebBluetoothPrinter(): Promise<{ name: string; id: string }> {
  if (!isWebBluetoothSupported()) {
    throw new Error(
      'Web Bluetooth is not supported in this browser. Classic Bluetooth SPP thermal printing requires the native Android APK build; please use PDF Share or Browser Print here.'
    );
  }

  const bt = (navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: unknown) => Promise<BluetoothDeviceLike>;
    };
  }).bluetooth;

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_BLE_PRINTER_SERVICES,
  });

  if (!device.gatt) {
    throw new Error('Selected device does not support BLE GATT printing.');
  }
  await device.gatt.connect();
  activeDevice = device;
  return { name: device.name || 'Thermal Printer', id: device.id };
}

export function disconnectWebBluetoothPrinter(): void {
  if (activeDevice?.gatt?.connected) {
    activeDevice.gatt.disconnect();
  }
  activeDevice = null;
}

export async function printEscPosViaBluetooth(bytes: Uint8Array): Promise<void> {
  if (!activeDevice?.gatt?.connected) {
    throw new Error('No Bluetooth thermal printer connected. Connect a printer in Settings or use PDF Share.');
  }

  const server = await activeDevice.gatt.connect();
  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (writable) {
      // Chunk into 20-byte BLE MTU packets
      for (let offset = 0; offset < bytes.length; offset += 20) {
        const slice = bytes.slice(offset, offset + 20);
        await writable.writeValue(slice);
      }
      return;
    }
  }
  throw new Error('No writable print characteristic found on this Bluetooth device. Use PDF Share instead.');
}
