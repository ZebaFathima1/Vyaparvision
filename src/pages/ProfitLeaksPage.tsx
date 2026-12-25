import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  SlidersHorizontal,
  ArrowRight,
  Volume2,
  VolumeX,
  TrendingUp,
  Wallet,
  Sparkles,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import {
  detectProfitLeaks,
  simulateWhatIfProfit,
  type LeakSeverity,
  type WhatIfParams,
} from '../lib/intelligenceEngine';
import { formatINRFromPaise } from '../lib/utils';
import { speakText, stopSpeaking } from '../lib/speech';

type Tab = 'leaks' | 'simulator';

const DEFAULT_SIM: WhatIfParams = {
  priceChangePct: 2,
  stockWasteTrimPct: 40,
  udharToUpiShiftPct: 30,
  expenseTrimPct: 8,
  extraItemBumpRupees: 2,
};

export function ProfitLeaksPage({ initialTab = 'leaks' }: { initialTab?: Tab }) {
  const { workspace, language } = useAppStore();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [severityFilter, setSeverityFilter] = useState<'all' | LeakSeverity>('all');
  const [speaking, setSpeaking] = useState(false);

  const activeProducts = useMemo(() => workspace.products.filter((p) => !p.isArchived), [workspace.products]);

  const [sim, setSim] = useState<WhatIfParams>(() => ({
    ...DEFAULT_SIM,
    selectedProductId: activeProducts[0]?.id,
  }));

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => () => stopSpeaking(), []);

  const report = useMemo(() => detectProfitLeaks(workspace), [workspace]);
  const simResult = useMemo(() => simulateWhatIfProfit(workspace, sim), [workspace, sim]);

  const visibleLeaks = useMemo(
    () =>
      severityFilter === 'all'
        ? report.leaks
        : report.leaks.filter((l) => l.severity === severityFilter),
    [report.leaks, severityFilter]
  );

  const speakSummary = (text: string) => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(text, language, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!ok) setSpeaking(false);
  };

  const leakSpeechText = useMemo(() => {
    const count = report.leaks.length;
    const amt = Math.round(report.totalImpactPaise / 100);
    if (language === 'hi') {
      return count === 0
        ? 'बहुत बढ़िया! अभी आपकी दुकान में कोई प्रॉफिट लीक नहीं मिला।'
        : `आपकी दुकान में ${count} प्रॉफिट लीक मिले हैं, जिनकी कुल कीमत लगभग ${amt} रुपये है। सबसे बड़ी समस्या है: ${report.leaks[0].title}।`;
    }
    if (language === 'te') {
      return count === 0
        ? 'చాలా బాగుంది! ప్రస్తుతం మీ షాప్‌లో ఎలాంటి ప్రాఫిట్ లీక్ లేదు.'
        : `మీ షాప్‌లో ${count} ప్రాఫిట్ లీక్‌లు దొరికాయి, మొత్తం విలువ సుమారు ${amt} రూపాయలు. ప్రధాన సమస్య: ${report.leaks[0].title}.`;
    }
    return count === 0
      ? 'Great news! Profit Leak Detective found zero leaks in your shop right now.'
      : `Profit Leak Detective found ${count} money leaks worth roughly ${amt} rupees. Top priority: ${report.leaks[0].title}.`;
  }, [report, language]);

  const simSpeechText = useMemo(() => {
    const delta = Math.round(simResult.profitDeltaPaise / 100);
    const freed = Math.round(simResult.cashFreedPaise / 100);
    if (language === 'hi') {
      return `इस सिमुलेशन से आपका मुनाफ़ा ${delta >= 0 ? `${delta} रुपये बढ़` : `${Math.abs(delta)} रुपये घट`} सकता है, और लगभग ${freed} रुपये कैश तुरंत हाथ में आ सकता है।`;
    }
    if (language === 'te') {
      return `ఈ సిమ్యులేషన్ ప్రకారం మీ లాభం ${delta >= 0 ? `${delta} రూపాయలు పెరుగుతుంది` : `${Math.abs(delta)} రూపాయలు తగ్గుతుంది`}, మరియు సుమారు ${freed} రూపాయల క్యాష్ మీ చేతికి వస్తుంది.`;
    }
    return `With these sliders, your net profit shifts by ${delta >= 0 ? `plus ${delta}` : delta} rupees, and you free up roughly ${freed} rupees in working cash.`;
  }, [simResult, language]);

  const severityStyles: Record<LeakSeverity, string> = {
    critical: 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/25',
    warning: 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20',
    watch: 'border-[#E5E7EB] dark:border-[#243D35] bg-[#F6F7F2] dark:bg-[#0E1C18]',
  };

  const severityLabel: Record<LeakSeverity, string> = {
    critical: 'Critical',
    warning: 'Warning',
    watch: 'Watch',
  };

  return (
    <AppShell title={tab === 'leaks' ? 'Profit Leak Detective' : 'What-If Profit Simulator'}>
      <div className="space-y-6">
        {/* Hero + Tab Switch */}
        <section className="rounded-3xl vv-hero-surface text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-[#D8F69B] inline-flex items-center gap-1.5">
              {tab === 'leaks' ? <ShieldAlert className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
              <span>Profit Intelligence Suite · Instant local analysis</span>
            </p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              {tab === 'leaks' ? 'Invisible Profit Leak Detective' : '"What-If" Profit Simulator'}
            </h2>
            <p className="text-sm text-[#DCEBE6]">
              {tab === 'leaks'
                ? 'Automatically scans margins, reversals, discounts, dead stock, expenses, and udhar to uncover silent money drains.'
                : 'Move sliders to see how small price tweaks, less waste, and faster UPI collection transform your take-home profit.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setSpeaking(false);
                  setTab('leaks');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                  tab === 'leaks' ? 'bg-[#D8F69B] text-[#073C32]' : 'text-[#DCEBE6] hover:text-white'
                }`}
              >
                Leak Detective ({report.leaks.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setSpeaking(false);
                  setTab('simulator');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                  tab === 'simulator' ? 'bg-[#D8F69B] text-[#073C32]' : 'text-[#DCEBE6] hover:text-white'
                }`}
              >
                What-If Simulator
              </button>
            </div>
            <button
              type="button"
              onClick={() => speakSummary(tab === 'leaks' ? leakSpeechText : simSpeechText)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white"
            >
              {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#D8F69B]" />}
              <span>{speaking ? 'Stop' : 'Speak Report'}</span>
            </button>
          </div>
        </section>

        {tab === 'leaks' ? (
          <>
            {/* KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="vv-card rounded-2xl p-4">
                <p className="text-xs text-[#64748B]">Estimated Money Leak</p>
                <p className="font-display font-extrabold text-2xl text-[#EF4444] tabular-nums mt-1">
                  {formatINRFromPaise(report.totalImpactPaise)}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">{report.leaks.length} finding(s)</p>
              </div>
              <div className="vv-card rounded-2xl p-4">
                <p className="text-xs text-[#64748B]">Profit Health Score</p>
                <p className="font-display font-extrabold text-2xl text-[#073C32] dark:text-[#D8F69B] tabular-nums mt-1">
                  {report.healthScore}/100
                </p>
                <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#243D35] mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${report.healthScore >= 75 ? 'bg-[#059669]' : report.healthScore >= 50 ? 'bg-amber-500' : 'bg-[#EF4444]'}`}
                    style={{ width: `${report.healthScore}%` }}
                  />
                </div>
              </div>
              <div className="vv-card rounded-2xl p-4">
                <p className="text-xs text-[#64748B]">Critical Drains</p>
                <p className="font-display font-extrabold text-2xl text-[#102D25] dark:text-white tabular-nums mt-1">
                  {report.criticalCount}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">Fix immediately</p>
              </div>
              <div className="vv-card rounded-2xl p-4">
                <p className="text-xs text-[#64748B]">Warnings & Watch</p>
                <p className="font-display font-extrabold text-2xl text-[#102D25] dark:text-white tabular-nums mt-1">
                  {report.warningCount + report.watchCount}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">{report.warningCount} warning · {report.watchCount} watch</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Leaks List */}
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', 'critical', 'warning', 'watch'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSeverityFilter(s)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                          severityFilter === s
                            ? 'bg-[#073C32] text-[#D8F69B]'
                            : 'bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] text-[#64748B]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <Link
                    to={`/assistant?q=${encodeURIComponent(
                      language === 'hi'
                        ? 'मेरे प्रॉफिट लीक कैसे बंद करूँ?'
                        : language === 'te'
                          ? 'నా ప్రాఫిట్ లీక్‌లను ఎలా ఆపాలి?'
                          : 'How can I fix my top profit leaks?'
                    )}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Ask AI Action Plan</span>
                  </Link>
                </div>

                {visibleLeaks.length === 0 ? (
                  <div className="vv-card rounded-3xl p-10 text-center space-y-2">
                    <CheckCircle2 className="h-10 w-10 text-[#059669] mx-auto" />
                    <h3 className="font-display font-bold text-lg text-[#073C32] dark:text-white">No leaks in this category</h3>
                    <p className="text-xs text-[#64748B]">Your pricing, discounts, and cash records look healthy here.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleLeaks.map((leak) => (
                      <div key={leak.id} className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${severityStyles[leak.severity]}`}>
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                                leak.severity === 'critical'
                                  ? 'bg-[#EF4444] text-white'
                                  : leak.severity === 'warning'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-[#073C32]/15 text-[#073C32] dark:text-[#D8F69B]'
                              }`}
                            >
                              {severityLabel[leak.severity]}
                            </span>
                            <h3 className="font-display font-bold text-sm sm:text-base text-[#102D25] dark:text-white">
                              {leak.title}
                            </h3>
                          </div>
                          <p className="text-xs sm:text-sm text-[#476058] dark:text-[#DCEBE6]">{leak.summary}</p>
                          <p className="text-[11.5px] text-[#64748B]">{leak.evidence}</p>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <p className="font-display font-extrabold text-lg text-[#073C32] dark:text-[#D8F69B] tabular-nums">
                            {formatINRFromPaise(leak.impactPaise)}
                          </p>
                          <Link
                            to={leak.actionRoute}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669] whitespace-nowrap"
                          >
                            <span>{leak.actionLabel}</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Category Breakdown Chart */}
              <div className="lg:col-span-4 vv-card rounded-3xl p-5 space-y-3 h-fit">
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">Leak Breakdown (₹)</h3>
                {report.byCategory.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-10 text-center">No profit leaks to chart yet.</p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.byCategory} layout="vertical" margin={{ left: 10, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis dataKey="name" type="category" width={78} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                        <Bar dataKey="value" fill="#059669" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Controls */}
            <div className="lg:col-span-5 vv-card rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">Tune Your Scenario</h3>
                <button
                  type="button"
                  onClick={() => setSim({ ...DEFAULT_SIM, selectedProductId: activeProducts[0]?.id })}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#059669]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Safe +2%', patch: { priceChangePct: 2, stockWasteTrimPct: 25, udharToUpiShiftPct: 20, expenseTrimPct: 5, extraItemBumpRupees: 1 } },
                  { label: 'Smart Boost', patch: { priceChangePct: 4, stockWasteTrimPct: 50, udharToUpiShiftPct: 40, expenseTrimPct: 10, extraItemBumpRupees: 2 } },
                  { label: 'High Margin', patch: { priceChangePct: 8, stockWasteTrimPct: 75, udharToUpiShiftPct: 60, expenseTrimPct: 15, extraItemBumpRupees: 5 } },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSim((prev) => ({ ...prev, ...preset.patch }))}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-[#F6F7F2] dark:bg-[#0E1C18] text-xs font-semibold hover:border-[#059669]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Overall Price Change</span>
                    <span className="text-[#059669] tabular-nums">{sim.priceChangePct > 0 ? `+${sim.priceChangePct}%` : `${sim.priceChangePct}%`}</span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={15}
                    step={1}
                    value={sim.priceChangePct}
                    onChange={(e) => setSim((s) => ({ ...s, priceChangePct: Number(e.target.value) }))}
                    className="w-full accent-[#059669]"
                  />
                  <p className="text-[11px] text-[#64748B]">Includes mild demand dip automatically above +5%.</p>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Test Price Bump on One Product</span>
                    <span className="text-[#059669] tabular-nums">+₹{sim.extraItemBumpRupees}</span>
                  </div>
                  <select
                    value={sim.selectedProductId || ''}
                    onChange={(e) => setSim((s) => ({ ...s, selectedProductId: e.target.value }))}
                    className="w-full px-3 py-2 mb-2 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs"
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id} className="text-[#102D25]">
                        {p.name} (₹{(p.sellingPricePaise / 100).toFixed(0)}/{p.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={sim.extraItemBumpRupees}
                    onChange={(e) => setSim((s) => ({ ...s, extraItemBumpRupees: Number(e.target.value) }))}
                    className="w-full accent-[#059669]"
                  />
                  <p className="text-[11px] text-[#64748B]">{simResult.itemBumpLabel}</p>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Shift Udhar (Credit) to UPI/Cash</span>
                    <span className="text-[#059669] tabular-nums">{sim.udharToUpiShiftPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={sim.udharToUpiShiftPct}
                    onChange={(e) => setSim((s) => ({ ...s, udharToUpiShiftPct: Number(e.target.value) }))}
                    className="w-full accent-[#059669]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Clear Dead / Slow Stock</span>
                    <span className="text-[#059669] tabular-nums">{sim.stockWasteTrimPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={sim.stockWasteTrimPct}
                    onChange={(e) => setSim((s) => ({ ...s, stockWasteTrimPct: Number(e.target.value) }))}
                    className="w-full accent-[#059669]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Trim Operating Expenses</span>
                    <span className="text-[#059669] tabular-nums">-{sim.expenseTrimPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    value={sim.expenseTrimPct}
                    onChange={(e) => setSim((s) => ({ ...s, expenseTrimPct: Number(e.target.value) }))}
                    className="w-full accent-[#059669]"
                  />
                </div>
              </div>
            </div>

            {/* Output */}
            <div className="lg:col-span-7 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="vv-card rounded-2xl p-4">
                  <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                    <TrendingUp className="h-3.5 w-3.5 text-[#059669]" /> Simulated Net Profit
                  </div>
                  <p className="font-display font-extrabold text-2xl text-[#073C32] dark:text-[#D8F69B] tabular-nums mt-1">
                    {formatINRFromPaise(simResult.simulatedNetProfitPaise)}
                  </p>
                  <p className={`text-[11.5px] font-semibold mt-0.5 tabular-nums ${simResult.profitDeltaPaise >= 0 ? 'text-[#059669]' : 'text-[#EF4444]'}`}>
                    {simResult.profitDeltaPaise >= 0 ? '+' : ''}
                    {formatINRFromPaise(simResult.profitDeltaPaise)} vs current
                  </p>
                </div>

                <div className="vv-card rounded-2xl p-4">
                  <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                    <Wallet className="h-3.5 w-3.5 text-[#059669]" /> Working Cash Freed
                  </div>
                  <p className="font-display font-extrabold text-2xl text-[#102D25] dark:text-white tabular-nums mt-1">
                    {formatINRFromPaise(simResult.cashFreedPaise)}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">From udhar + slow stock</p>
                </div>

                <div className="vv-card rounded-2xl p-4">
                  <p className="text-xs text-[#64748B]">Gross Margin Shift</p>
                  <p className="font-display font-extrabold text-2xl text-[#102D25] dark:text-white tabular-nums mt-1">
                    {simResult.simulatedMarginPct}%
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">From {simResult.baselineMarginPct}% today</p>
                </div>
              </div>

              <div className="vv-card rounded-3xl p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">Current vs. Simulated (₹)</h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={simResult.chartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="current" name="Current" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="simulated" name="Simulated" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
