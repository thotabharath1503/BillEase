import React, { useMemo, useState } from 'react';
import { Camera, Edit3, PackagePlus, Plus, Search, X } from 'lucide-react';
import type {
  LanguageCode,
  Product,
  ProductUnit,
  Shop,
  StockMovement,
  StockMovementType,
} from '../types/domain';
import { PRODUCT_UNITS } from '../types/domain';
import { adjustProductStock, saveProduct, setProductActive } from '../db/billeaseDb';
import { getTranslations } from '../utils/i18n';
import {
  formatBpsPercent,
  formatDateTime,
  formatPaise,
  formatPaisePlain,
  formatQuantityMilli,
  generateUuid,
  parsePercentToBps,
  parseQuantityToMilli,
  parseRupeesToPaise,
} from '../utils/money';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface ProductsViewProps {
  shop: Shop;
  language: LanguageCode;
  products: Product[];
  stockMovements: StockMovement[];
  onDataChanged: () => Promise<void>;
}

const STARTER_KIRANA_ITEMS: Array<{
  name: string;
  category: string;
  unit: ProductUnit;
  sellingPaise: number;
  stockMilli: number;
  lowMilli: number;
  gstBps: number;
  hsn: string;
}> = [
  { name: 'Sona Masoori Rice', category: 'Grains & Staples', unit: 'KG', sellingPaise: 6200, stockMilli: 50000, lowMilli: 10000, gstBps: 0, hsn: '1006' },
  { name: 'Sugar (Loose)', category: 'Grains & Staples', unit: 'KG', sellingPaise: 4600, stockMilli: 40000, lowMilli: 8000, gstBps: 500, hsn: '1701' },
  { name: 'Toor Dal', category: 'Pulses', unit: 'KG', sellingPaise: 15500, stockMilli: 25000, lowMilli: 5000, gstBps: 0, hsn: '0713' },
  { name: 'Sunflower Oil 1L Pouch', category: 'Oils', unit: 'PACKET', sellingPaise: 13800, stockMilli: 30000, lowMilli: 6000, gstBps: 500, hsn: '1512' },
  { name: 'Full Cream Milk 500ml', category: 'Dairy', unit: 'PACKET', sellingPaise: 3200, stockMilli: 24000, lowMilli: 5000, gstBps: 0, hsn: '0401' },
  { name: 'Biscuit Pack 100g', category: 'Snacks', unit: 'PACKET', sellingPaise: 2000, stockMilli: 45000, lowMilli: 10000, gstBps: 1800, hsn: '1905' },
  { name: 'Bathing Soap 125g', category: 'Personal Care', unit: 'PIECE', sellingPaise: 4200, stockMilli: 35000, lowMilli: 8000, gstBps: 1800, hsn: '3401' },
];

export const ProductsView: React.FC<ProductsViewProps> = ({
  shop,
  language,
  products,
  stockMovements,
  onDataChanged,
}) => {
  const t = getTranslations(language);
  const [tab, setTab] = useState<'catalog' | 'movements'>('catalog');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'inactive'>('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [stockAdjustProduct, setStockAdjustProduct] = useState<Product | null>(null);
  const [loadingStarter, setLoadingStarter] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === 'all' && !p.isActive) return false;
      if (filterMode === 'low' && (!p.isActive || p.stockQuantityMilli > p.lowStockThresholdMilli)) return false;
      if (filterMode === 'inactive' && p.isActive) return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, filterMode, categoryFilter]);

  const handleLoadStarter = async () => {
    setLoadingStarter(true);
    try {
      const now = Date.now();
      for (const item of STARTER_KIRANA_ITEMS) {
        await saveProduct(
          {
            productId: generateUuid(),
            shopId: shop.shopId,
            name: item.name,
            barcode: null,
            category: item.category,
            unit: item.unit,
            sellingPricePaise: item.sellingPaise,
            purchasePricePaise: null,
            stockQuantityMilli: item.stockMilli,
            lowStockThresholdMilli: item.lowMilli,
            taxable: item.gstBps > 0,
            gstRateBps: item.gstBps,
            hsnCode: item.hsn,
            isActive: true,
            updatedAt: now,
          },
          'Starter catalog opening stock'
        );
      }
      await onDataChanged();
    } finally {
      setLoadingStarter(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t.productsTitle}</h2>
          <p className="text-xs text-slate-500">
            {products.filter((p) => p.isActive).length} active ·{' '}
            {products.filter((p) => p.isActive && p.stockQuantityMilli <= p.lowStockThresholdMilli).length} low stock
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold ${
                tab === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => setTab('movements')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold ${
                tab === 'movements' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.stockHistory}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setIsNewModalOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 bg-teal-700 text-white text-sm font-semibold rounded-xl hover:bg-teal-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t.addProduct}
          </button>
        </div>
      </div>

      {tab === 'catalog' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by name, barcode, or category..."
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Categories' : c}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              {(
                [
                  ['all', 'Active'],
                  ['low', 'Low Stock'],
                  ['inactive', 'Inactive'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    filterMode === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <PackagePlus className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">No products added yet</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Add your shop items one by one, or add a small starter Kirana list to try billing right away.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setIsNewModalOpen(true);
                  }}
                  className="min-h-[44px] px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-xl hover:bg-teal-800"
                >
                  Add First Product
                </button>
                <button
                  type="button"
                  disabled={loadingStarter}
                  onClick={handleLoadStarter}
                  className="min-h-[44px] px-5 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-xl hover:bg-slate-50"
                >
                  {loadingStarter ? 'Adding...' : 'Add Starter Kirana Items'}
                </button>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No products match the selected filter.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {filteredProducts.map((p) => {
                const unitMeta = PRODUCT_UNITS[p.unit];
                const isLow = p.isActive && p.stockQuantityMilli <= p.lowStockThresholdMilli;

                return (
                  <div
                    key={p.productId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                        {!p.isActive && (
                          <span className="text-xs font-medium text-slate-500">Inactive</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {p.category} · {unitMeta.label}
                        {p.taxable ? ` · GST ${formatBpsPercent(p.gstRateBps)}` : ' · Tax Exempt'}
                        {p.hsnCode ? ` · HSN ${p.hsnCode}` : ''}
                        {p.barcode ? ` · Barcode ${p.barcode}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                      <div className="text-left sm:text-right">
                        <p className="text-sm font-bold text-slate-900 font-mono-num">
                          {formatPaise(p.sellingPricePaise)} / {unitMeta.shortLabel}
                        </p>
                        <p
                          className={`text-xs font-mono-num ${
                            isLow ? 'text-red-600 font-semibold' : 'text-slate-600'
                          }`}
                        >
                          Stock: {formatQuantityMilli(p.stockQuantityMilli)} {unitMeta.shortLabel}
                          {isLow ? ' (Low Stock)' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStockAdjustProduct(p)}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Update Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setIsNewModalOpen(true);
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 flex items-center gap-1 whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await setProductActive(p.productId, !p.isActive);
                            await onDataChanged();
                          }}
                          className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                            p.isActive
                              ? 'text-red-700 bg-red-50 hover:bg-red-100'
                              : 'text-teal-800 bg-teal-50 hover:bg-teal-100'
                          }`}
                        >
                          {p.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {stockMovements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {stockMovements.slice(0, 100).map((m) => (
                <div key={m.movementId} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {m.productNameSnapshot}
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.movementType.replace(/_/g, ' ')} · {m.reason} · {formatDateTime(m.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold font-mono-num shrink-0 ${
                      m.quantityChangeMilli >= 0 ? 'text-teal-700' : 'text-red-600'
                    }`}
                  >
                    {m.quantityChangeMilli > 0 ? '+' : ''}
                    {formatQuantityMilli(m.quantityChangeMilli)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isNewModalOpen && (
        <ProductFormModal
          shopId={shop.shopId}
          existing={editingProduct}
          onClose={() => setIsNewModalOpen(false)}
          onSave={async (prod) => {
            await saveProduct(prod);
            setIsNewModalOpen(false);
            await onDataChanged();
          }}
        />
      )}

      {stockAdjustProduct && (
        <StockAdjustModal
          product={stockAdjustProduct}
          onClose={() => setStockAdjustProduct(null)}
          onSubmit={async (deltaMilli, type, reason) => {
            await adjustProductStock(stockAdjustProduct.productId, deltaMilli, type, reason);
            setStockAdjustProduct(null);
            await onDataChanged();
          }}
        />
      )}
    </div>
  );
};

const ProductFormModal: React.FC<{
  shopId: string;
  existing: Product | null;
  onClose: () => void;
  onSave: (product: Product) => Promise<void>;
}> = ({ shopId, existing, onClose, onSave }) => {
  const [name, setName] = useState(existing?.name ?? '');
  const [barcode, setBarcode] = useState(existing?.barcode ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'Groceries');
  const [unit, setUnit] = useState<ProductUnit>(existing?.unit ?? 'PIECE');
  const [sellingPrice, setSellingPrice] = useState(
    existing ? formatPaisePlain(existing.sellingPricePaise) : ''
  );
  const [purchasePrice, setPurchasePrice] = useState(
    existing?.purchasePricePaise != null ? formatPaisePlain(existing.purchasePricePaise) : ''
  );
  const [stockText, setStockText] = useState(
    existing ? formatQuantityMilli(existing.stockQuantityMilli) : '0'
  );
  const [lowStockText, setLowStockText] = useState(
    existing ? formatQuantityMilli(existing.lowStockThresholdMilli) : '5'
  );
  const [taxable, setTaxable] = useState(existing?.taxable ?? false);
  const [gstPercentText, setGstPercentText] = useState(
    existing ? String(existing.gstRateBps / 100) : '5'
  );
  const [hsnCode, setHsnCode] = useState(existing?.hsnCode ?? '');
  const [showScanner, setShowScanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Product name is required.');
    const sellingPaise = parseRupeesToPaise(sellingPrice);
    if (sellingPaise === null) return setError('Enter a valid selling price.');
    const purchasePaise = purchasePrice.trim() ? parseRupeesToPaise(purchasePrice) : null;
    if (purchasePrice.trim() && purchasePaise === null) return setError('Invalid purchase price.');

    const stockMilli = parseQuantityToMilli(stockText, true);
    if (stockMilli === null) return setError('Enter valid stock quantity.');
    const lowMilli = parseQuantityToMilli(lowStockText, true);
    if (lowMilli === null) return setError('Enter valid low-stock threshold.');

    const gstBps = taxable ? parsePercentToBps(gstPercentText) : 0;
    if (gstBps === null) return setError('Enter valid GST % (0 to 100).');

    await onSave({
      productId: existing?.productId ?? generateUuid(),
      shopId,
      name: name.trim(),
      barcode: barcode.trim() || null,
      category: category.trim() || 'General',
      unit,
      sellingPricePaise: sellingPaise,
      purchasePricePaise: purchasePaise,
      stockQuantityMilli: existing ? existing.stockQuantityMilli : stockMilli,
      lowStockThresholdMilli: lowMilli,
      taxable,
      gstRateBps: gstBps,
      hsnCode: hsnCode.trim() || null,
      isActive: existing?.isActive ?? true,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h4 className="text-base font-bold text-slate-900">
            {existing ? 'Edit Product' : 'Add New Product'}
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Sona Masoori Rice"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Groceries, Dairy, Snacks..."
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {Object.values(PRODUCT_UNITS).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.shortLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price (Opt ₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {existing ? 'Stock (use Update Stock to adjust)' : 'Opening Stock'}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                disabled={!!existing}
                value={stockText}
                onChange={(e) => setStockText(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Low-Stock Alert Threshold</label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={lowStockText}
                onChange={(e) => setLowStockText(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Barcode (Optional)</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Scan or enter"
                  className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-50"
                  title="Scan Barcode"
                >
                  <Camera className="w-4 h-4 text-teal-700" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">HSN Code (Optional)</label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="e.g., 1006"
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm font-medium text-slate-800">Product is Taxable (GST applies)</span>
              <input
                type="checkbox"
                checked={taxable}
                onChange={(e) => setTaxable(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>

            {taxable && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {['0', '5', '12', '18', '28'].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setGstPercentText(rate)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        gstPercentText === rate
                          ? 'bg-teal-700 text-white'
                          : 'bg-white border border-slate-300 text-slate-700'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={gstPercentText}
                  onChange={(e) => setGstPercentText(e.target.value)}
                  placeholder="Custom GST %"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                />
              </div>
            )}
          </div>

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
            >
              Save Product
            </button>
          </div>
        </form>
      </div>

      {showScanner && (
        <BarcodeScannerModal
          title="Scan Product Barcode"
          onDetected={(code) => {
            setBarcode(code);
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
};

const StockAdjustModal: React.FC<{
  product: Product;
  onClose: () => void;
  onSubmit: (deltaMilli: number, type: StockMovementType, reason: string) => Promise<void>;
}> = ({ product, onClose, onSubmit }) => {
  const unitMeta = PRODUCT_UNITS[product.unit];
  const [movementType, setMovementType] = useState<StockMovementType>('PURCHASE_RESTOCK');
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const [qtyText, setQtyText] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const milli = parseQuantityToMilli(qtyText);
    if (milli === null) return setError('Enter a valid positive quantity.');
    const delta =
      movementType === 'MANUAL_ADJUSTMENT' && direction === 'remove' ? -milli : milli;
    try {
      await onSubmit(delta, movementType, reason || movementType.replace(/_/g, ' '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-base font-bold text-slate-900">Update Stock</h4>
            <p className="text-xs text-slate-500">
              {product.name} · Current: {formatQuantityMilli(product.stockQuantityMilli)} {unitMeta.shortLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Movement Type</label>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as StockMovementType)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="PURCHASE_RESTOCK">Purchase / Restock (+)</option>
              <option value="CUSTOMER_RETURN">Customer Return (+)</option>
              <option value="MANUAL_ADJUSTMENT">Manual Adjustment (+/-)</option>
            </select>
          </div>

          {movementType === 'MANUAL_ADJUSTMENT' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setDirection('add')}
                className={`min-h-[38px] rounded-md text-xs font-semibold ${
                  direction === 'add' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Add Stock (+)
              </button>
              <button
                type="button"
                onClick={() => setDirection('remove')}
                className={`min-h-[38px] rounded-md text-xs font-semibold ${
                  direction === 'remove' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Reduce Stock (-)
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Quantity ({unitMeta.label})
            </label>
            <input
              type="number"
              step={unitMeta.allowsFraction ? '0.001' : '1'}
              min="0"
              autoFocus
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value)}
              placeholder="e.g., 10 or 2.5"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Note</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Wholesale purchase or damaged pack"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
            >
              Save Stock Update
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
