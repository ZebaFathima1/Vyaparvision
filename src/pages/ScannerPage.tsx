import { useRef, useState } from 'react';
import { Upload, Camera, FileText, Plus, Trash2, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Brand3DCube } from '../components/Motion3D';
import { useAppStore } from '../store/useAppStore';
import { SAMPLE_INVOICE_VV028, generateId, recalculateInvoiceTotals } from '../lib/businessEngine';
import { formatINRFromPaise, formatISTDate, rupeesToPaise } from '../lib/utils';
import type { InvoiceLineInput } from '../types/domain';

export function ScannerPage() {
  const { workspace, confirmInvoice, pushToast } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Editable invoice draft
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState<'gemini_scan' | 'manual' | 'sample_demo'>('manual');
  const [discountRupees, setDiscountRupees] = useState(0);
  const [taxRupees, setTaxRupees] = useState(0);
  const [items, setItems] = useState<InvoiceLineInput[]>([]);

  const totals = recalculateInvoiceTotals(items, rupeesToPaise(discountRupees), rupeesToPaise(taxRupees));

  const isDuplicate = Boolean(
    supplierName.trim() &&
      invoiceNumber.trim() &&
      workspace.invoices.some(
        (i) =>
          i.supplierName.toLowerCase() === supplierName.trim().toLowerCase() &&
          i.invoiceNumber.toLowerCase() === invoiceNumber.trim().toLowerCase()
      )
  );

  const handleFile = async (file: File) => {
    setError(null);
    setWarnings([]);
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setError('Please upload a JPG, PNG, WebP image or PDF document.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('File size must be under 8 MB.');
      return;
    }

    setFileName(file.name);
    setPreviewType(file.type);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = String(reader.result || '');
      setPreviewUrl(base64Data);
      setScanning(true);
      try {
        const res = await fetch('/api/gemini/invoice-extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64Data, mimeType: file.type, fileName: file.name }),
        });
        const data = await res.json();
        if (!res.ok) {
          // NEVER return sample VV-028 for unrelated uploaded files
          setError(data.error || 'Gemini could not extract this invoice. You can fill in the items manually below.');
          return;
        }
        setSupplierName(data.supplierName || '');
        setInvoiceNumber(data.invoiceNumber || '');
        setInvoiceDate(data.invoiceDate || new Date().toISOString().slice(0, 10));
        setDiscountRupees((data.discountPaise || 0) / 100);
        setTaxRupees((data.taxPaise || 0) / 100);
        setItems(data.items || []);
        setWarnings(data.warnings || []);
        setSource('gemini_scan');
        pushToast({ variant: 'success', title: 'Invoice extracted', description: 'Review the rows below before confirming.' });
      } catch {
        setError('Unable to reach server extraction route. Enter items manually below.');
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const loadSampleVV028 = () => {
    setError(null);
    setWarnings([]);
    setPreviewUrl(null);
    setFileName('Sample Invoice VV-028');
    setSupplierName(SAMPLE_INVOICE_VV028.supplierName);
    setInvoiceNumber(SAMPLE_INVOICE_VV028.invoiceNumber);
    setInvoiceDate(SAMPLE_INVOICE_VV028.invoiceDate);
    setDiscountRupees(0);
    setTaxRupees(0);
    setItems(SAMPLE_INVOICE_VV028.items.map((i) => ({ ...i })));
    setSource('sample_demo');
    pushToast({ variant: 'info', title: 'Sample invoice VV-028 loaded', description: 'Review values and click Confirm & Update Inventory.' });
  };

  const updateRow = (idx: number, patch: Partial<InvoiceLineInput>) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const addEmptyRow = () => {
    setSource('manual');
    setItems((prev) => [...prev, { productName: '', quantity: 1, unit: 'units', unitCostPaise: 0 }]);
  };

  const handleConfirmImport = async () => {
    const res = await confirmInvoice({
      supplierName,
      invoiceNumber,
      invoiceDate,
      items,
      discountPaise: rupeesToPaise(discountRupees),
      taxPaise: rupeesToPaise(taxRupees),
      source,
      idempotencyKey: `${source}-${supplierName.trim()}-${invoiceNumber.trim()}-${generateId('k')}`,
    });

    if (!res.ok) {
      setError(res.error);
      pushToast({ variant: 'error', title: 'Invoice rejected', description: res.error });
      return;
    }

    pushToast({
      variant: 'success',
      title: `Invoice ${invoiceNumber} confirmed`,
      description: `Added ${items.length} line items (${formatINRFromPaise(totals.grandTotalPaise)}) to inventory.`,
    });
    setItems([]);
    setSupplierName('');
    setInvoiceNumber('');
    setPreviewUrl(null);
    setFileName('');
    setError(null);
  };

  return (
    <AppShell title="AI Invoice Scanner">
      <div className="space-y-6">
        {/* Upload & Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              className="rounded-3xl border-2 border-dashed border-[#CBD2DF] dark:border-[#252D42] hover:border-[#2553EB] bg-white dark:bg-[#111520] p-8 text-center space-y-4 transition-colors shadow-sm"
            >
              <div className="h-14 w-14 rounded-2xl bg-[#DBEAFE]/70 dark:bg-[#162038] text-[#2553EB] dark:text-[#FBBF24] flex items-center justify-center mx-auto">
                <Upload className="h-7 w-7" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-[#0E1322] dark:text-white">Drop purchase invoice here</h2>
                <p className="text-xs text-[#64748B] mt-1">Supports JPG, PNG, WebP, or PDF up to 8 MB</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB] shadow-sm transition-colors"
                >
                  <Camera className="h-4 w-4" />
                  <span>Upload / Camera</span>
                </button>
                <button
                  type="button"
                  onClick={loadSampleVV028}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#2553EB] text-[#2553EB] text-xs font-bold hover:bg-[#DBEAFE]/40 transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Try sample invoice (VV-028)</span>
                </button>
              </div>
            </div>

            {previewUrl && (
              <div className="rounded-2xl vv-card p-3">
                <p className="text-xs font-medium text-[#64748B] mb-2 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span className="truncate">{fileName}</span>
                </p>
                {previewType === 'application/pdf' ? (
                  <p className="text-xs py-10 text-center text-[#64748B]">PDF document attached ({fileName})</p>
                ) : (
                  <img src={previewUrl} alt="Uploaded invoice preview" className="w-full max-h-72 object-contain rounded-xl bg-[#F5F6F8]" />
                )}
              </div>
            )}

            {scanning && (
              <div className="rounded-2xl vv-hero-surface text-white p-4 text-xs flex items-center gap-4 shadow-lg border border-[#1F2942]">
                <Brand3DCube size="sm" />
                <div>
                  <p className="font-semibold text-[#FBBF24]">Reading invoice with Vision AI</p>
                  <p className="text-[#CBD5E1] mt-0.5">Extracting structured line items securely on the server...</p>
                </div>
              </div>
            )}
          </div>

          {/* Right: Structured Review & Confirmation Table */}
          <div className="lg:col-span-7 rounded-3xl vv-card p-5 lg:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Review Extracted Invoice</h2>
              <button
                type="button"
                onClick={addEmptyRow}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2553EB] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add row</span>
              </button>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 px-4 py-3 text-xs text-red-700 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {isDuplicate && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Duplicate detected: Invoice <strong>{invoiceNumber}</strong> from <strong>{supplierName}</strong> is already confirmed. Submitting again will be blocked.</span>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
                {warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Supplier name</label>
                <input
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Deccan Sample Wholesale"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Invoice number</label>
                <input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="VV-028"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Invoice date</label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs"
                />
              </div>
            </div>

            {items.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#64748B] border border-dashed border-[#E5E7EB] dark:border-[#252D42] rounded-xl">
                Upload a bill, click &quot;Try sample invoice (VV-028)&quot;, or add rows manually to begin.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                      <th className="py-2 pr-2">Product</th>
                      <th className="py-2 px-1">Qty</th>
                      <th className="py-2 px-1">Unit</th>
                      <th className="py-2 px-1">Cost (₹)</th>
                      <th className="py-2 pl-2 text-right">Line Total</th>
                      <th className="py-2 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                    {items.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-2">
                          <input
                            value={row.productName}
                            onChange={(e) => updateRow(idx, { productName: e.target.value })}
                            className="w-full min-w-[110px] px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="number"
                            min={1}
                            value={row.quantity}
                            onChange={(e) => updateRow(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-14 px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            value={row.unit}
                            onChange={(e) => updateRow(idx, { unit: e.target.value })}
                            className="w-16 px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent"
                          />
                        </td>
                        <td className="py-2 px-1">
                          <input
                            type="number"
                            min={0}
                            value={row.unitCostPaise / 100}
                            onChange={(e) => updateRow(idx, { unitCostPaise: rupeesToPaise(Number(e.target.value) || 0) })}
                            className="w-18 px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums">
                          {formatINRFromPaise(totals.lineTotals[idx] || 0)}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Remove invoice line"
                            className="text-[#64748B] hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#252D42] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5">
                  <span className="text-[#64748B]">Discount ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={discountRupees}
                    onChange={(e) => setDiscountRupees(Math.max(0, Number(e.target.value) || 0))}
                    className="w-16 px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-[#64748B]">Tax ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={taxRupees}
                    onChange={(e) => setTaxRupees(Math.max(0, Number(e.target.value) || 0))}
                    className="w-16 px-2 py-1 rounded border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono tabular-nums"
                  />
                </label>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#64748B]">Recalculated grand total</p>
                <p className="font-display font-extrabold text-xl tabular-nums text-[#0E1322] dark:text-white">
                  {formatINRFromPaise(totals.grandTotalPaise)}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={items.length === 0 || !supplierName.trim() || !invoiceNumber.trim()}
              onClick={handleConfirmImport}
              className="w-full py-3 rounded-xl bg-[#2553EB] text-white text-sm font-bold hover:bg-[#0E1322] disabled:opacity-50 transition-colors"
            >
              Confirm &amp; Update Inventory
            </button>
          </div>
        </div>

        {/* Confirmed Invoice History */}
        <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] p-5">
          <h3 className="font-display font-bold text-base mb-3">Confirmed Invoice History</h3>
          {workspace.invoices.length === 0 ? (
            <p className="text-xs text-[#64748B]">No confirmed invoices yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                    <th className="py-2 pr-3">Invoice</th>
                    <th className="py-2 px-3">Supplier</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Source</th>
                    <th className="py-2 px-3">Items</th>
                    <th className="py-2 pl-3 text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                  {workspace.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#2553EB]" />
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3">{inv.supplierName}</td>
                      <td className="py-2.5 px-3 text-[#64748B]">{formatISTDate(inv.invoiceDate)}</td>
                      <td className="py-2.5 px-3 text-[#64748B] capitalize">{inv.source.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3 tabular-nums">{inv.items.length}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums">
                        {formatINRFromPaise(inv.grandTotalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
