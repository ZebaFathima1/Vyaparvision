import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Volume2,
  VolumeX,
  PackageCheck,
  SearchCheck,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { speakText, stopSpeaking } from '../lib/speech';

interface ShelfAuditItem {
  detectedName: string;
  matchedProductId?: string;
  matchedProductName?: string;
  unit: string;
  visualCount: number;
  appStock?: number;
  variance?: number;
  confidence: 'high' | 'medium' | 'low';
  shelfZone?: string;
  notes?: string;
  applied?: boolean;
}

interface ShelfAuditResult {
  summary: string;
  items: ShelfAuditItem[];
  emptyGaps: string[];
  misplacedNotes: string[];
}

export function ShelfAuditPage() {
  const { workspace, language, adjustProductStock, pushToast } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic'>('image/jpeg');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ShelfAuditResult | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualCounts, setManualCounts] = useState<Record<string, string>>({});

  const activeProducts = useMemo(() => workspace.products.filter((p) => !p.isArchived), [workspace.products]);

  const handleFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a JPG, PNG, or WebP shelf photo.');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
    const mime = (allowed.includes(file.type as any) ? file.type : 'image/jpeg') as
      | 'image/jpeg'
      | 'image/png'
      | 'image/webp'
      | 'image/heic';
    setImageMime(mime);
    setError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const runShelfAudit = async () => {
    if (!imagePreview || analyzing) return;
    stopSpeaking();
    setSpeaking(false);
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/shelf-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imagePreview,
          mimeType: imageMime,
          language,
          products: activeProducts.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            unit: p.unit,
            currentStock: p.currentStock,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not analyze shelf photo right now.');
        return;
      }
      setResult(data);
      if (data.summary) {
        speakText(data.summary, language, {
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
          onError: () => setSpeaking(false),
        });
      }
    } catch {
      setError('Network error while contacting Gemini Vision.');
    } finally {
      setAnalyzing(false);
    }
  };

  const updateItemCount = (idx: number, nextCount: number) => {
    setResult((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const item = items[idx];
      const count = Math.max(0, Math.round(nextCount));
      items[idx] = {
        ...item,
        visualCount: count,
        variance: typeof item.appStock === 'number' ? count - item.appStock : undefined,
      };
      return { ...prev, items };
    });
  };

  const applyOneAdjustment = (idx: number) => {
    if (!result) return;
    const item = result.items[idx];
    if (!item.matchedProductId || typeof item.appStock !== 'number') return;
    const delta = item.visualCount - item.appStock;
    if (delta === 0) {
      pushToast({ variant: 'info', title: 'Stock matches', description: `${item.matchedProductName} already equals ${item.visualCount}.` });
      return;
    }
    adjustProductStock(item.matchedProductId, delta, `Photo-to-Shelf Audit (${item.appStock} → ${item.visualCount})`);
    setResult((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      items[idx] = { ...items[idx], appStock: item.visualCount, variance: 0, applied: true };
      return { ...prev, items };
    });
  };

  const applyAllAdjustments = () => {
    if (!result) return;
    let count = 0;
    result.items.forEach((item, idx) => {
      if (item.matchedProductId && typeof item.variance === 'number' && item.variance !== 0 && !item.applied) {
        adjustProductStock(item.matchedProductId, item.variance, `Photo-to-Shelf Audit (${item.appStock} → ${item.visualCount})`);
        count += 1;
      }
      void idx;
    });
    if (count === 0) {
      pushToast({ variant: 'info', title: 'No changes needed', description: 'All matched items already match app stock.' });
      return;
    }
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((i) =>
          i.matchedProductId && typeof i.variance === 'number' && i.variance !== 0
            ? { ...i, appStock: i.visualCount, variance: 0, applied: true }
            : i
        ),
      };
    });
    pushToast({ variant: 'success', title: 'Shelf stock synced', description: `Updated ${count} product(s) from shelf count.` });
  };

  const applyManualCounts = () => {
    let updated = 0;
    for (const p of activeProducts) {
      const raw = manualCounts[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const nextVal = Math.max(0, Math.round(Number(raw)));
      if (!Number.isFinite(nextVal) || nextVal === p.currentStock) continue;
      adjustProductStock(p.id, nextVal - p.currentStock, `Manual Shelf Count (${p.currentStock} → ${nextVal})`);
      updated += 1;
    }
    if (updated === 0) {
      pushToast({ variant: 'info', title: 'Nothing to update', description: 'Enter a different count next to any item to adjust stock.' });
      return;
    }
    setManualCounts({});
    pushToast({ variant: 'success', title: 'Counts applied', description: `Adjusted stock for ${updated} product(s).` });
  };

  const totalPendingChanges = result
    ? result.items.filter((i) => i.matchedProductId && typeof i.variance === 'number' && i.variance !== 0 && !i.applied).length
    : 0;

  return (
    <AppShell title="Photo-to-Shelf Audit">
      <div className="space-y-6">
        {/* Hero */}
        <section className="rounded-3xl vv-hero-surface text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
              <SearchCheck className="h-4 w-4" />
              <span>Point & Count · Gemini Vision</span>
            </div>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              Snap a shelf. Count your stock in seconds.
            </h2>
            <p className="text-sm text-[#CBD5E1]">
              AI counts visible products, spots empty shelf gaps, compares against your app stock, and lets you fix variances in one tap.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setManualMode((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors"
            >
              {manualMode ? 'Back to Photo Audit' : 'Manual Quick Count'}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FBBF24] text-[#0E1322] text-sm font-bold hover:bg-[#F59E0B] transition-colors"
            >
              <Camera className="h-4 w-4" />
              <span>Capture / Upload Shelf</span>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </section>

        {manualMode ? (
          <section className="vv-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Manual Quick Shelf Count</h3>
                <p className="text-xs text-[#64748B]">Enter the physical count you see on your shelf to adjust app stock instantly.</p>
              </div>
              <button
                type="button"
                onClick={applyManualCounts}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB]"
              >
                <PackageCheck className="h-4 w-4" />
                <span>Apply Counts</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-[#E5E7EB] dark:border-[#252D42]">
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">App Stock</th>
                    <th className="py-2.5 pr-4">Physical Shelf Count</th>
                    <th className="py-2.5">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]/60 dark:divide-[#252D42]">
                  {activeProducts.map((p) => {
                    const entered = manualCounts[p.id];
                    const diff = entered !== undefined && entered !== '' ? Math.round(Number(entered)) - p.currentStock : 0;
                    return (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-semibold">{p.name} <span className="text-xs font-normal text-[#64748B]">({p.unit})</span></td>
                        <td className="py-3 pr-4 tabular-nums">{p.currentStock}</td>
                        <td className="py-3 pr-4">
                          <input
                            type="number"
                            min={0}
                            placeholder={String(p.currentStock)}
                            value={entered ?? ''}
                            onChange={(e) => setManualCounts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            className="w-24 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent tabular-nums"
                          />
                        </td>
                        <td className={`py-3 font-semibold tabular-nums ${diff < 0 ? 'text-[#EF4444]' : diff > 0 ? 'text-[#2553EB]' : 'text-[#64748B]'}`}>
                          {entered === undefined || entered === '' ? '—' : diff > 0 ? `+${diff}` : diff}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Upload / Preview */}
            <div className="lg:col-span-5 vv-card rounded-3xl p-5 space-y-4">
              {!imagePreview ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full h-80 rounded-2xl border-2 border-dashed border-[#2553EB]/40 bg-[#F5F6F8] dark:bg-[#0D111A] flex flex-col items-center justify-center gap-3 p-6 text-center hover:border-[#2553EB] transition-colors"
                >
                  <div className="h-14 w-14 rounded-2xl bg-[#DBEAFE] dark:bg-[#162038] text-[#0E1322] dark:text-[#FBBF24] flex items-center justify-center">
                    <Upload className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-display font-bold text-base text-[#0E1322] dark:text-white">Upload a shop shelf photo</p>
                    <p className="text-xs text-[#64748B] mt-1">Good lighting helps Gemini count stacked packets accurately</p>
                  </div>
                </button>
              ) : (
                <div className="space-y-3">
                  <img src={imagePreview} alt="Shop shelf to audit" className="w-full max-h-96 object-contain rounded-2xl bg-black/5 dark:bg-black/30" />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={runShelfAudit}
                      disabled={analyzing}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E1322] text-white text-sm font-bold hover:bg-[#2553EB] disabled:opacity-60"
                    >
                      {analyzing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#FBBF24]" />}
                      <span>{analyzing ? 'Counting shelf items...' : 'Audit Shelf with AI'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] text-xs font-semibold hover:bg-[#F5F6F8] dark:hover:bg-white/10"
                    >
                      Change photo
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <p>{error}</p>
                  <button
                    type="button"
                    onClick={() => setManualMode(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E1322] text-[#FBBF24] text-[11px] font-bold hover:bg-[#2553EB] hover:text-white transition-colors"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>Switch to Manual Quick Count</span>
                  </button>
                </div>
              )}
            </div>

            {/* Audit Results */}
            <div className="lg:col-span-7 space-y-5">
              {!result ? (
                <div className="vv-card rounded-3xl p-8 text-center space-y-3 h-full flex flex-col items-center justify-center min-h-[320px]">
                  <div className="h-12 w-12 rounded-2xl bg-[#DBEAFE] dark:bg-[#162038] text-[#2553EB] flex items-center justify-center">
                    <Camera className="h-6 w-6" />
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Ready to audit your shelves</h3>
                  <p className="text-xs text-[#64748B] max-w-md">
                    We compare what Gemini sees against your {activeProducts.length} active catalog items. Nothing changes in your stock until you confirm.
                  </p>
                </div>
              ) : (
                <>
                  {/* Summary */}
                  <div className="vv-card rounded-3xl p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">Audit Summary</h3>
                        <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">{result.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (speaking) {
                            stopSpeaking();
                            setSpeaking(false);
                          } else {
                            speakText(result.summary, language, {
                              onStart: () => setSpeaking(true),
                              onEnd: () => setSpeaking(false),
                              onError: () => setSpeaking(false),
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E1322]/10 dark:bg-white/10 text-xs font-semibold text-[#0E1322] dark:text-[#FBBF24]"
                      >
                        {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                        <span>{speaking ? 'Stop' : 'Listen'}</span>
                      </button>
                    </div>

                    {result.emptyGaps.length > 0 && (
                      <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3.5 space-y-1.5">
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5" /> Empty Shelf Gaps Spotted
                        </p>
                        <ul className="list-disc pl-5 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                          {result.emptyGaps.map((g, i) => <li key={i}>{g}</li>)}
                        </ul>
                      </div>
                    )}

                    {result.misplacedNotes.length > 0 && (
                      <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E5E7EB] dark:border-[#252D42] p-3.5 space-y-1">
                        <p className="text-xs font-bold text-[#0E1322] dark:text-[#FBBF24]">Shelf Notes / Unmatched Items</p>
                        <ul className="list-disc pl-5 text-xs text-[#475569] dark:text-[#CBD5E1] space-y-0.5">
                          {result.misplacedNotes.map((n, i) => <li key={i}>{n}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Detected items */}
                  <div className="vv-card rounded-3xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">
                        Detected Items ({result.items.length})
                      </h3>
                      {totalPendingChanges > 0 && (
                        <button
                          type="button"
                          onClick={applyAllAdjustments}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2553EB] text-white text-xs font-bold hover:bg-[#047857]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Sync All ({totalPendingChanges})</span>
                        </button>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-[#64748B] border-b border-[#E5E7EB] dark:border-[#252D42]">
                            <th className="py-2 pr-3">Item</th>
                            <th className="py-2 pr-3">Shelf Count</th>
                            <th className="py-2 pr-3">App Stock</th>
                            <th className="py-2 pr-3">Gap</th>
                            <th className="py-2">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]/60 dark:divide-[#252D42]">
                          {result.items.map((item, idx) => (
                            <tr key={`${item.detectedName}-${idx}`}>
                              <td className="py-3 pr-3">
                                <p className="font-semibold text-[#0F172A] dark:text-white">
                                  {item.matchedProductName || item.detectedName}
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {item.matchedProductId ? `Matched · ${item.confidence} confidence` : 'Not in catalog'}
                                  {item.shelfZone ? ` · ${item.shelfZone}` : ''}
                                </p>
                              </td>
                              <td className="py-3 pr-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={item.visualCount}
                                  onChange={(e) => updateItemCount(idx, Number(e.target.value))}
                                  className="w-18 px-2.5 py-1 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent tabular-nums"
                                />
                              </td>
                              <td className="py-3 pr-3 tabular-nums text-[#64748B]">
                                {typeof item.appStock === 'number' ? item.appStock : '—'}
                              </td>
                              <td className="py-3 pr-3 font-semibold tabular-nums">
                                {typeof item.variance === 'number' ? (
                                  <span className={item.variance < 0 ? 'text-[#EF4444]' : item.variance > 0 ? 'text-[#2553EB]' : 'text-[#64748B]'}>
                                    {item.variance > 0 ? `+${item.variance}` : item.variance}
                                  </span>
                                ) : (
                                  <span className="text-[#64748B]">—</span>
                                )}
                              </td>
                              <td className="py-3">
                                {item.applied ? (
                                  <span className="text-xs font-semibold text-[#2553EB]">Synced</span>
                                ) : item.matchedProductId && typeof item.variance === 'number' && item.variance !== 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => applyOneAdjustment(idx)}
                                    className="px-2.5 py-1 rounded-lg bg-[#0E1322] text-white text-xs font-semibold hover:bg-[#2553EB]"
                                  >
                                    Apply
                                  </button>
                                ) : (
                                  <span className="text-xs text-[#64748B]">{item.matchedProductId ? 'Matches' : 'Review'}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
