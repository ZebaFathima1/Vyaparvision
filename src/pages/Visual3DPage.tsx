import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Activity,
  Layers,
  ChevronDown,
  ChevronUp,
  Camera,
  Database,
  Eye,
  TrendingUp,
  TrendingDown,
  FileDown,
  X,
  RotateCcw,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Scene3DCanvas, type Scene3DCanvasHandle } from '../components/Scene3DCanvas';
import { useAppStore } from '../store/useAppStore';
import { buildSamplePnLWorkspace, computeProfitLossReport, type PnLPeriod } from '../lib/profitLossEngine';
import { buildVisual3DDataset } from '../lib/visual3d/dataAdapter';
import type { Visual3DCameraPreset, Visual3DMode, Visual3DSelectionInfo } from '../lib/visual3d/types';
import { formatINRFromPaise } from '../lib/utils';

const MODE_OPTIONS: Array<{ id: Visual3DMode; label: string; shortLabel: string; icon: typeof BarChart3 }> = [
  { id: 'pnl_comparison', label: 'Sales vs Profit', shortLabel: 'Comparison', icon: BarChart3 },
  { id: 'net_pnl', label: 'Net P&L', shortLabel: 'Net P&L', icon: Activity },
  { id: 'categories', label: 'Categories', shortLabel: 'Categories', icon: Layers },
];

const PERIOD_OPTIONS: Array<{ id: PnLPeriod; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'monthly', label: 'Monthly' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: 'yearly', label: 'Yearly' },
];

const CAMERA_OPTIONS: Array<{ id: Visual3DCameraPreset; label: string }> = [
  { id: 'iso', label: 'Iso' },
  { id: 'front', label: 'Front' },
  { id: 'top', label: 'Top' },
  { id: 'side', label: 'Side' },
];

export function Visual3DPage() {
  const { workspace, pushToast } = useAppStore();
  const canvasRef = useRef<Scene3DCanvasHandle | null>(null);

  // Default to read-only 12-month demo preview when live workspace has no confirmed sales yet
  const hasLiveSales = useMemo(
    () => workspace.sales.some((s) => s.status === 'confirmed'),
    [workspace.sales]
  );

  const [mode, setMode] = useState<Visual3DMode>('pnl_comparison');
  const [period, setPeriod] = useState<PnLPeriod>('yearly');
  const [useSamplePreview, setUseSamplePreview] = useState<boolean>(() => !hasLiveSales);
  const [cameraPreset, setCameraPreset] = useState<Visual3DCameraPreset>('iso');
  const [presetVersion, setPresetVersion] = useState(0);
  const [dockOpen, setDockOpen] = useState(true);
  const [selected, setSelected] = useState<Visual3DSelectionInfo | null>(null);
  const [hovered, setHovered] = useState<Visual3DSelectionInfo | null>(null);

  // Stable reference date for the session so preview data stays consistent
  const refNow = useMemo(() => new Date(), []);
  const sampleWorkspace = useMemo(
    () => buildSamplePnLWorkspace(workspace, refNow),
    [workspace, refNow]
  );
  const activeWorkspace = useSamplePreview ? sampleWorkspace : workspace;

  const report = useMemo(
    () => computeProfitLossReport(activeWorkspace, period, refNow, useSamplePreview),
    [activeWorkspace, period, refNow, useSamplePreview]
  );

  const dataset = useMemo(
    () => buildVisual3DDataset(report, mode, activeWorkspace),
    [report, mode, activeWorkspace]
  );

  // Clear stale bar selection whenever dataset shape changes
  useEffect(() => {
    setSelected(null);
    setHovered(null);
  }, [mode, period, useSamplePreview]);

  // Keyboard shortcut 'H' toggles Cinema / Zen mode (collapse bottom dock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handlePresetClick = useCallback((next: Visual3DCameraPreset) => {
    setCameraPreset(next);
    setPresetVersion((v) => v + 1);
  }, []);

  const handleSnapshot = useCallback(() => {
    const dataUrl = canvasRef.current?.captureSnapshot();
    if (!dataUrl) {
      pushToast({ variant: 'error', title: 'Could not capture snapshot', description: 'Try again once the 3D scene finishes loading.' });
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `vyaparvision-3d-${mode}-${period}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    pushToast({ variant: 'success', title: '3D Snapshot Saved', description: `Downloaded ${mode.replace('_', ' ')} view as PNG.` });
  }, [mode, period, pushToast]);

  const activeInfo = selected ?? hovered;
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode)!;

  return (
    <AppShell title="3D Business Visual">
      <div className="relative w-full h-[calc(100svh-196px)] sm:h-[calc(100vh-152px)] min-h-[480px] sm:min-h-[560px] max-h-[820px] rounded-2xl sm:rounded-3xl overflow-hidden border border-[#1F2942] bg-[#06231D] shadow-xl">
        {/* Isolated Full-Viewport WebGL Mount */}
        <Scene3DCanvas
          ref={canvasRef}
          dataset={dataset}
          cameraPreset={cameraPreset}
          presetVersion={presetVersion}
          selectedId={selected?.id ?? null}
          onSelect={setSelected}
          onHover={setHovered}
        />

        {/* Minimal Top-Left Spec Badge (NO backdrop-blur over WebGL, NO pulsating dots) */}
        <div
          className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-10 max-w-[min(320px,calc(100%-24px))] rounded-2xl border border-white/15 px-3.5 py-2.5 text-white shadow-lg"
          style={{ backgroundColor: 'rgba(5, 40, 33, 0.92)' }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#FBBF24]">
            {dataset.isOverallLoss ? (
              <TrendingDown className="h-3.5 w-3.5 text-[#FDA4AF] shrink-0" />
            ) : (
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{activeModeMeta.label}</span>
            <span className="text-[#8294B2]">· {dataset.periodLabel}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <span
              className={`font-display text-lg sm:text-xl font-extrabold tabular-nums tracking-tight ${
                dataset.isOverallLoss ? 'text-[#FDA4AF]' : 'text-white'
              }`}
            >
              {dataset.isOverallLoss
                ? `−${formatINRFromPaise(Math.abs(dataset.totalNetProfitPaise))}`
                : formatINRFromPaise(dataset.totalNetProfitPaise)}
            </span>
            <span className="text-[11px] text-[#94A3B8]">
              {dataset.isInventoryFallback
                ? 'Est. margin'
                : dataset.isOverallLoss
                  ? 'Net loss'
                  : 'Net profit'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#94A3B8]">
            <span>Sales {formatINRFromPaise(dataset.totalNetSalesPaise)}</span>
            {dataset.isSamplePreview && (
              <span className="rounded px-1.5 py-0.5 bg-amber-400/20 text-[#FDE68A] border border-amber-300/30 font-semibold">
                Sample Demo
              </span>
            )}
          </div>
          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-semibold text-[#CBD5E1]">
            {mode === 'pnl_comparison' ? (
              <>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#0F766E]" />Sales</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#3B82F6]" />Profit</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#F59E0B]" />Expenses</span>
              </>
            ) : mode === 'net_pnl' ? (
              <>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#3B82F6]" />Profit (Up)</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#D4B16A]" />Zero</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#E11D48]" />Loss (Down)</span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#0F766E]" />{dataset.isInventoryFallback ? 'Retail' : 'Revenue'}</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#3B82F6]" />{dataset.isInventoryFallback ? 'Margin' : 'Profit'}</span>
              </>
            )}
          </div>
        </div>

        {/* Transient Selected / Hovered Column Inspector (only visible when interacting with a tower) */}
        {activeInfo && (
          <div
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 w-[212px] sm:w-[238px] rounded-2xl border border-[#FBBF24]/35 p-3 text-white shadow-xl"
            style={{ backgroundColor: 'rgba(5, 40, 33, 0.94)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                  {selected ? 'Selected Tower' : 'Inspecting'}
                </p>
                <p className="font-display font-bold text-sm truncate">{activeInfo.label}</p>
              </div>
              {selected && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Clear selected column"
                  className="p-1 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="mt-2 pt-2 border-t border-white/10 space-y-1 text-[11px] font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8] font-sans">
                  {activeInfo.isInventoryFallback ? 'Retail Value' : 'Net Sales'}
                </span>
                <span className="font-bold text-[#5EEAD4]">{formatINRFromPaise(activeInfo.revenuePaise)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8] font-sans">
                  {activeInfo.isInventoryFallback ? 'Est. Margin' : 'Gross Profit'}
                </span>
                <span className="font-bold text-[#6EE7B7]">{formatINRFromPaise(activeInfo.grossProfitPaise)}</span>
              </div>
              {activeInfo.expensesPaise > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#94A3B8] font-sans">Expenses</span>
                  <span className="font-bold text-[#FCD34D]">{formatINRFromPaise(activeInfo.expensesPaise)}</span>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-white font-sans font-semibold">
                  {activeInfo.isLoss ? 'Net Loss' : 'Net Profit'}
                </span>
                <span className={`font-extrabold ${activeInfo.isLoss ? 'text-[#FDA4AF]' : 'text-[#FBBF24]'}`}>
                  {activeInfo.isLoss
                    ? `−${formatINRFromPaise(Math.abs(activeInfo.netProfitPaise))}`
                    : formatINRFromPaise(activeInfo.netProfitPaise)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[10.5px]">
                <span className="text-[#94A3B8] font-sans">Margin</span>
                <span>{activeInfo.marginPct}%</span>
              </div>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Side Panels, Zero backdrop-blur) */}
        <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[calc(100%-20px)] w-auto pointer-events-none">
          {/* Collapse / Expand Toggle Handle */}
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            aria-expanded={dockOpen}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/15 text-[11px] font-semibold text-[#CBD5E1] hover:text-white transition-colors shadow-md"
            style={{ backgroundColor: 'rgba(5, 40, 33, 0.94)' }}
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
          </button>

          {dockOpen && (
            <div
              className="pointer-events-auto max-w-full rounded-2xl border border-white/15 px-2 py-2 sm:px-2.5 sm:py-2 shadow-2xl overflow-x-auto"
              style={{ backgroundColor: 'rgba(5, 40, 33, 0.95)' }}
            >
              <div className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-max">
                {/* 3D Mode Switcher */}
                <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-black/25 border border-white/10" role="tablist" aria-label="3D visualization mode">
                  {MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setMode(opt.id)}
                        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#FBBF24] text-[#090D18]'
                            : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden 2xl:inline">{opt.label}</span>
                        <span className="2xl:hidden">{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Timeframe Switcher */}
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-black/25 border border-white/10" role="tablist" aria-label="Timeframe">
                  {PERIOD_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={period === p.id}
                      onClick={() => setPeriod(p.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11.5px] font-bold transition-colors whitespace-nowrap ${
                        period === p.id
                          ? 'bg-[#FBBF24] text-[#090D18]'
                          : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Data Source Toggle */}
                <button
                  type="button"
                  onClick={() => setUseSamplePreview((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition-colors whitespace-nowrap ${
                    useSamplePreview
                      ? 'bg-amber-300 text-[#090D18] border-amber-200 hover:bg-amber-200'
                      : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                  }`}
                >
                  {useSamplePreview ? <Eye className="h-3.5 w-3.5" /> : <Database className="h-3.5 w-3.5" />}
                  <span>{useSamplePreview ? '12M Demo' : 'My Ledger'}</span>
                </button>

                {/* Camera Preset Buttons */}
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-black/25 border border-white/10">
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handlePresetClick(cam.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        cameraPreset === cam.id
                          ? 'bg-white/20 text-[#FBBF24]'
                          : 'text-[#94A3B8] hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handlePresetClick('iso')}
                    title="Reset camera"
                    aria-label="Reset camera view"
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Utility Actions: Save PNG Snapshot & Open PDF Dashboard */}
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSnapshot}
                    title="Save 3D view as PNG"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11.5px] font-semibold text-white hover:bg-white/20 whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">PNG</span>
                  </button>
                  <Link
                    to="/profit-loss"
                    title="Open Profit & Loss PDF Report"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1F2942] border border-[#3B82F6]/40 text-[11.5px] font-semibold text-[#FBBF24] hover:bg-[#2553EB] hover:text-white whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">P&amp;L PDF</span>
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
