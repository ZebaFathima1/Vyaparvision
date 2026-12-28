import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Search, FileDown, Printer, LayoutGrid, List, Archive, Edit3, ArrowLeft, SlidersHorizontal, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { getProductStatus } from '../lib/businessEngine';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate, rupeesToPaise } from '../lib/utils';
import type { Product } from '../types/domain';

export function InventoryPage() {
  const [searchParams] = useSearchParams();
  const { workspace, upsertProduct, archiveProduct, adjustProductStock, pushToast } = useAppStore();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'in_stock'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adjDelta, setAdjDelta] = useState(0);
  const [adjNote, setAdjNote] = useState('');

  const products = useMemo(() => {
    return workspace.products
      .filter((p) => !p.isArchived)
      .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || (p.sku || '').toLowerCase().includes(query.toLowerCase()))
      .filter((p) => (statusFilter === 'all' ? true : getProductStatus(p) === statusFilter));
  }, [workspace.products, query, statusFilter]);

  const totalValuePaise = useMemo(
    () => workspace.products.filter((p) => !p.isArchived).reduce((acc, p) => acc + p.currentStock * p.purchaseCostPaise, 0),
    [workspace.products]
  );

  const openNewProduct = () => {
    setEditing({
      name: '',
      sku: '',
      category: 'General Grocery',
      unit: 'units',
      purchaseCostPaise: 0,
      sellingPricePaise: 0,
      currentStock: 0,
      reorderThreshold: 10,
      targetStock: 30,
      supplierName: '',
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    upsertProduct({
      id: editing.id,
      name: editing.name.trim(),
      sku: editing.sku || undefined,
      category: editing.category || 'General Grocery',
      unit: editing.unit || 'units',
      purchaseCostPaise: Math.max(0, Math.round(editing.purchaseCostPaise || 0)),
      sellingPricePaise: Math.max(0, Math.round(editing.sellingPricePaise || 0)),
      currentStock: Math.max(0, Math.round(editing.currentStock || 0)),
      reorderThreshold: Math.max(0, Math.round(editing.reorderThreshold || 0)),
      targetStock: Math.max(0, Math.round(editing.targetStock || 0)),
      supplierName: editing.supplierName || undefined,
      expiryDate: editing.expiryDate || undefined,
    });
    pushToast({ variant: 'success', title: editing.id ? 'Product updated' : 'Product added' });
    setEditing(null);
  };

  const handleExport = () => {
    const lowCount = products.filter((p) => p.currentStock <= p.reorderThreshold).length;
    exportTablePDF({
      filename: 'vyaparvision-inventory.pdf',
      title: 'Inventory Valuation & Stock Report',
      subtitle: `Filter: ${statusFilter.replace('_', ' ')}${query ? ` | Search: "${query}"` : ''}`,
      businessName: workspace.business.name,
      businessCity: workspace.business.city,
      gstNumber: workspace.business.gstNumber,
      summary: [
        { label: 'Total Stock Value', value: formatPdfMoney(totalValuePaise) },
        { label: 'Products Listed', value: String(products.length) },
        { label: 'Needs Restock', value: String(lowCount) },
      ],
      headers: ['Product', 'Category', 'Unit', 'Cost', 'Sell Price', 'Stock', 'Reorder / Target', 'Status'],
      rightAlignCols: [3, 4, 5, 6],
      orientation: 'landscape',
      rows: products.map((p) => [
        p.name,
        p.category,
        p.unit,
        formatPdfMoney(p.purchaseCostPaise),
        formatPdfMoney(p.sellingPricePaise),
        p.currentStock,
        `${p.reorderThreshold} / ${p.targetStock}`,
        getProductStatus(p).replace('_', ' '),
      ]),
    });
    pushToast({ variant: 'success', title: 'Inventory PDF downloaded' });
  };

  const statusLabel = (status: ReturnType<typeof getProductStatus>) => {
    switch (status) {
      case 'low_stock':
        return <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[11px] font-bold">Low stock</span>;
      case 'out_of_stock':
        return <span className="inline-flex px-2 py-0.5 rounded-md bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300 text-[11px] font-bold">Out of stock</span>;
      case 'expiring_soon':
        return <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">Expiring soon</span>;
      case 'expired':
        return <span className="inline-flex px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-[11px] font-bold">Expired</span>;
      default:
        return <span className="inline-flex px-2 py-0.5 rounded-md bg-[#DBEAFE]/80 text-[#0E1322] dark:bg-[#162038] dark:text-[#FBBF24] text-[11px] font-bold">In stock</span>;
    }
  };

  return (
    <AppShell title="Inventory Management">
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl vv-card">
              <p className="text-[11px] font-semibold text-[#64748B]">Inventory Value</p>
              <p className="font-display font-extrabold text-xl tabular-nums text-[#0E1322] dark:text-white mt-0.5">
                {formatINRFromPaise(totalValuePaise)}
              </p>
            </div>
            <div className="p-4 rounded-2xl vv-card">
              <p className="text-[11px] font-semibold text-[#64748B]">Active SKUs</p>
              <p className="font-display font-extrabold text-xl tabular-nums text-[#0E1322] dark:text-white mt-0.5">
                {workspace.products.filter((p) => !p.isArchived).length}
              </p>
            </div>
            <div className="p-4 rounded-2xl vv-card col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold text-[#64748B]">Needs Restock</p>
              <p className="font-display font-extrabold text-xl tabular-nums text-[#D97706] mt-0.5">
                {workspace.products.filter((p) => !p.isArchived && p.currentStock <= p.reorderThreshold).length}
              </p>
            </div>
          </div>
          <div className="md:col-span-4 flex flex-wrap md:justify-end items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB] transition-colors"
            >
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB] transition-colors"
            >
              <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={openNewProduct}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB] shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by product name or SKU..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] overflow-x-auto max-w-full">
            {([
              { id: 'all', label: 'All' },
              { id: 'in_stock', label: 'In stock' },
              { id: 'low_stock', label: 'Low stock' },
              { id: 'out_of_stock', label: 'Out' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold ${
                  statusFilter === f.id ? 'bg-[#0E1322] text-white' : 'text-[#64748B]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] p-1">
            <button type="button" onClick={() => setViewMode('table')} aria-label="Table view" className={`p-1.5 rounded ${viewMode === 'table' ? 'bg-[#F5F6F8] dark:bg-white/10' : ''}`}>
              <List className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setViewMode('grid')} aria-label="Grid view" className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-[#F5F6F8] dark:bg-white/10' : ''}`}>
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        {products.length === 0 ? (
          <div className="p-12 rounded-2xl border border-dashed border-[#CBD2DF] bg-white dark:bg-[#111520] text-center space-y-3">
            <p className="font-semibold text-sm">No products found</p>
            <p className="text-xs text-[#64748B]">Add a product manually or scan sample invoice VV-028 to populate stock.</p>
            <div className="flex justify-center gap-2">
              <Link to="/scanner" className="px-4 py-2 rounded-lg border border-[#2553EB] text-[#2553EB] text-xs font-semibold">
                Go to AI Scanner
              </Link>
              <button type="button" onClick={openNewProduct} className="px-4 py-2 rounded-lg bg-[#0E1322] text-white text-xs font-semibold">
                Add Product
              </button>
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <div className="rounded-2xl vv-card overflow-x-auto">
            <table className="w-full min-w-[680px] text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Cost</th>
                  <th className="py-3 px-3 text-right">Sell Price</th>
                  <th className="py-3 px-3 text-right">Stock</th>
                  <th className="py-3 px-3 text-right">Reorder / Target</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F6F8]/60 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-semibold">
                      <Link to={`/products/${p.id}`} className="text-[#0E1322] dark:text-white hover:text-[#2553EB]">
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-[#64748B]">{p.category}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(p.purchaseCostPaise)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(p.sellingPricePaise)}</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                      {p.currentStock} {p.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-[#64748B] tabular-nums">
                      {p.reorderThreshold} / {p.targetStock}
                    </td>
                    <td className="py-3 px-3">{statusLabel(getProductStatus(p))}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjusting(p);
                          setAdjDelta(0);
                          setAdjNote('');
                        }}
                        aria-label={`Adjust stock for ${p.name}`}
                        className="p-1.5 rounded hover:bg-[#E5E7EB]/60 dark:hover:bg-white/10"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        aria-label={`Edit ${p.name}`}
                        className="p-1.5 rounded hover:bg-[#E5E7EB]/60 dark:hover:bg-white/10"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          archiveProduct(p.id);
                          pushToast({ variant: 'info', title: `${p.name} archived` });
                        }}
                        aria-label={`Archive ${p.name}`}
                        className="p-1.5 rounded text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => (
              <div key={p.id} className="p-5 rounded-2xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-[#64748B]">{p.category}</p>
                    <Link to={`/products/${p.id}`} className="font-display font-bold text-base hover:text-[#2553EB]">
                      {p.name}
                    </Link>
                  </div>
                  <span className="text-xs">{statusLabel(getProductStatus(p))}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-2 border-t border-[#E5E7EB] dark:border-[#252D42]">
                  <div>
                    <p className="text-[#64748B] font-sans text-[11px]">Cost</p>
                    <p className="font-semibold">{formatINRFromPaise(p.purchaseCostPaise)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B] font-sans text-[11px]">Price</p>
                    <p className="font-semibold text-[#2553EB]">{formatINRFromPaise(p.sellingPricePaise)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B] font-sans text-[11px]">Stock</p>
                    <p className="font-semibold">{p.currentStock}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{editing.id ? 'Edit Product' : 'Add Product'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close">
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Product name</label>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <input value={editing.category || ''} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit</label>
                <input value={editing.unit || 'units'} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Purchase cost (₹)</label>
                <input type="number" min={0} step="0.01" value={(editing.purchaseCostPaise || 0) / 100} onChange={(e) => setEditing({ ...editing, purchaseCostPaise: rupeesToPaise(Number(e.target.value) || 0) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Selling price (₹)</label>
                <input type="number" min={0} step="0.01" value={(editing.sellingPricePaise || 0) / 100} onChange={(e) => setEditing({ ...editing, sellingPricePaise: rupeesToPaise(Number(e.target.value) || 0) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Current stock</label>
                <input type="number" min={0} value={editing.currentStock || 0} onChange={(e) => setEditing({ ...editing, currentStock: Math.max(0, Number(e.target.value) || 0) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Reorder threshold</label>
                <input type="number" min={0} value={editing.reorderThreshold || 0} onChange={(e) => setEditing({ ...editing, reorderThreshold: Math.max(0, Number(e.target.value) || 0) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Target stock</label>
                <input type="number" min={0} value={editing.targetStock || 0} onChange={(e) => setEditing({ ...editing, targetStock: Math.max(0, Number(e.target.value) || 0) })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Expiry date (optional)</label>
                <input type="date" value={editing.expiryDate || ''} onChange={(e) => setEditing({ ...editing, expiryDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#2553EB] text-white text-xs font-semibold">
                Save product
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjusting && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] p-6 space-y-4">
            <h3 className="font-display font-bold text-lg">Adjust Stock — {adjusting.name}</h3>
            <p className="text-xs text-[#64748B]">Current stock: {adjusting.currentStock} {adjusting.unit}</p>
            <input
              type="number"
              value={adjDelta}
              onChange={(e) => setAdjDelta(Number(e.target.value) || 0)}
              placeholder="+10 or -2"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono text-sm"
            />
            <input
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="Reason (e.g., recount, damaged pack)"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjusting(null)} className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  adjustProductStock(adjusting.id, adjDelta, adjNote);
                  pushToast({ variant: 'success', title: 'Stock adjusted' });
                  setAdjusting(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#2553EB] text-white text-xs font-semibold"
              >
                Apply adjustment
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export function ProductDetailPage() {
  const { id } = useParams();
  const { workspace } = useAppStore();
  const product = workspace.products.find((p) => p.id === id);
  const history = workspace.movements.filter((m) => m.productId === id);

  if (!product) {
    return (
      <AppShell title="Product Detail">
        <div className="py-12 text-center space-y-3">
          <p className="text-sm text-[#64748B]">Product not found.</p>
          <Link to="/inventory" className="text-xs font-semibold text-[#2553EB] hover:underline">Back to Inventory</Link>
        </div>
      </AppShell>
    );
  }

  const margin = product.sellingPricePaise - product.purchaseCostPaise;
  const marginPct = product.sellingPricePaise > 0 ? Math.round((margin / product.sellingPricePaise) * 1000) / 10 : 0;

  return (
    <AppShell title={product.name}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <Link to="/inventory" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2553EB] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Inventory</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: `product-${product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
                  title: `Product Stock Ledger — ${product.name}`,
                  subtitle: `Category: ${product.category} | Unit: ${product.unit}`,
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Current Stock', value: `${product.currentStock} ${product.unit}` },
                    { label: 'Avg. Cost', value: formatPdfMoney(product.purchaseCostPaise) },
                    { label: 'Sell Price', value: formatPdfMoney(product.sellingPricePaise) },
                  ],
                  headers: ['Date', 'Movement Type', 'Change', 'Balance After', 'Note'],
                  rightAlignCols: [2, 3],
                  rows: history.map((m) => [
                    formatISTDate(m.createdAt),
                    m.movementType.replace('_', ' '),
                    m.quantityDelta >= 0 ? `+${m.quantityDelta}` : String(m.quantityDelta),
                    m.stockAfter,
                    m.note,
                  ]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold"
            >
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
            <p className="text-xs text-[#64748B]">Current stock</p>
            <p className="font-display font-bold text-2xl tabular-nums mt-1">{product.currentStock} {product.unit}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
            <p className="text-xs text-[#64748B]">Avg. purchase cost</p>
            <p className="font-display font-bold text-2xl tabular-nums mt-1">{formatINRFromPaise(product.purchaseCostPaise)}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
            <p className="text-xs text-[#64748B]">Selling price</p>
            <p className="font-display font-bold text-2xl tabular-nums mt-1 text-[#2553EB]">{formatINRFromPaise(product.sellingPricePaise)}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
            <p className="text-xs text-[#64748B]">Unit margin</p>
            <p className="font-display font-bold text-2xl tabular-nums mt-1">{formatINRFromPaise(margin)} ({marginPct}%)</p>
          </div>
        </div>

        <section className="p-5 rounded-2xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
          <h3 className="font-display font-bold text-base mb-3">Stock Movement History</h3>
          {history.length === 0 ? (
            <p className="text-xs text-[#64748B]">No movements recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#252D42] text-xs">
              {history.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold capitalize">{m.movementType.replace('_', ' ')}</p>
                    <p className="text-[#64748B]">{m.note} · {formatISTDate(m.createdAt)}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className={m.quantityDelta >= 0 ? 'text-[#2553EB] font-semibold' : 'text-[#EF4444] font-semibold'}>
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </p>
                    <p className="text-[#64748B]">Balance: {m.stockAfter}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
