import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Mic,
  MicOff,
  ScanLine,
  ShoppingCart,
  ArrowRight,
  HelpCircle,
  X,
  Send,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { AudioWaveform } from '../components/AudioWaveform';
import { MorningBriefingCard } from '../components/MorningBriefingCard';
import { OutstandingDuesCard } from '../components/OutstandingDuesCard';
import { ExpiryWatchlistCard } from '../components/ExpiryWatchlistCard';
import { Reveal3D } from '../components/Motion3D';
import { useAppStore } from '../store/useAppStore';
import { buildContextualAIInsights, computeBusinessMetrics } from '../lib/businessEngine';
import { formatINRFromPaise, formatISTTime, getTodayISTKey } from '../lib/utils';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { AIInsightCard } from '../types/domain';

type DateFilter = 'today' | 'yesterday' | '7d' | '30d';

const PIE_COLORS = ['#0E1322', '#2553EB', '#F59E0B', '#0D9488', '#60A5FA', '#DC2626'];

export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, language, pushToast, user } = useAppStore();
  const [dateFilter, setDateFilter] = useState<DateFilter>('30d');
  const [commandInput, setCommandInput] = useState('');
  const [whyInsight, setWhyInsight] = useState<AIInsightCard | null>(null);

  const recorder = useVoiceRecorder({
    language,
    onTranscript: (text) => {
      setCommandInput(text);
      navigate(`/counter?cmd=${encodeURIComponent(text)}`);
    },
    onError: (msg) => pushToast({ variant: 'warning', title: 'Voice input', description: msg }),
  });

  const filteredData = useMemo(() => {
    const now = new Date();
    const todayKey = getTodayISTKey(now);
    const yDate = new Date(now);
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayKey = getTodayISTKey(yDate);

    const matchDate = (iso: string) => {
      const key = getTodayISTKey(new Date(iso));
      if (dateFilter === 'today') return key === todayKey;
      if (dateFilter === 'yesterday') return key === yesterdayKey;
      const days = dateFilter === '7d' ? 7 : 30;
      const diff = (now.getTime() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24);
      return diff <= days;
    };

    const sales = workspace.sales.filter((s) => matchDate(s.createdAt));
    const expenses = workspace.expenses.filter((e) => matchDate(e.expenseDate));
    return { sales, expenses };
  }, [workspace.sales, workspace.expenses, dateFilter]);

  const metrics = useMemo(
    () => computeBusinessMetrics(workspace, filteredData.sales, filteredData.expenses),
    [workspace, filteredData]
  );

  const insights = useMemo(() => buildContextualAIInsights(workspace), [workspace]);

  const salesChartData = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; profit: number; expenses: number }>();
    for (const s of filteredData.sales) {
      if (s.status !== 'confirmed') continue;
      const day = getTodayISTKey(new Date(s.createdAt)).slice(5);
      const cur = map.get(day) ?? { label: day, revenue: 0, profit: 0, expenses: 0 };
      cur.revenue += Math.round(s.totalPaise / 100);
      cur.profit += Math.round(s.grossProfitPaise / 100);
      map.set(day, cur);
    }
    for (const e of filteredData.expenses) {
      if (e.status !== 'confirmed') continue;
      const day = e.expenseDate.slice(5);
      const cur = map.get(day) ?? { label: day, revenue: 0, profit: 0, expenses: 0 };
      cur.expenses += Math.round(e.amountPaise / 100);
      map.set(day, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [filteredData]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of workspace.products) {
      if (p.isArchived) continue;
      const val = Math.round((p.currentStock * p.purchaseCostPaise) / 100);
      map.set(p.category, (map.get(p.category) || 0) + val);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [workspace.products]);

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = commandInput.trim();
    if (!q) return;
    if (/profit|margin|expense|order|restock|customer|credit|summary/i.test(q)) {
      navigate(`/assistant?q=${encodeURIComponent(q)}`);
    } else if (/scan|bill|invoice/i.test(q)) {
      navigate('/scanner');
    } else {
      navigate(`/counter?cmd=${encodeURIComponent(q)}`);
    }
  };

  const metricCells = [
    {
      index: '01',
      label: t('dashboard.todayRevenue'),
      value: formatINRFromPaise(metrics.revenuePaise),
      sub: `${metrics.totalTransactions} confirmed bill(s)`,
      to: '/daybook',
      accent: 'text-[#0E1322] dark:text-white',
    },
    {
      index: '02',
      label: t('dashboard.grossProfit'),
      value: formatINRFromPaise(metrics.grossProfitPaise),
      sub: `${metrics.grossMarginPct}% margin`,
      to: '/profit-loss',
      accent: 'text-[#0D9488] dark:text-teal-300',
    },
    {
      index: '03',
      label: t('dashboard.todayExpenses'),
      value: formatINRFromPaise(metrics.operatingExpensesPaise),
      sub: 'Separate from stock purchases',
      to: '/expenses',
      accent: 'text-[#0E1322] dark:text-white',
    },
    {
      index: '04',
      label: t('dashboard.inventoryValue'),
      value: formatINRFromPaise(metrics.inventoryValuePaise),
      sub: `${workspace.products.filter((p) => !p.isArchived).length} active items`,
      to: '/inventory',
      accent: 'text-[#2553EB] dark:text-blue-400',
    },
    {
      index: '05',
      label: t('dashboard.transactions'),
      value: String(metrics.totalTransactions),
      sub: `Operating: ${formatINRFromPaise(metrics.operatingResultPaise)}`,
      to: '/daybook',
      accent: 'text-[#0E1322] dark:text-white',
    },
    {
      index: '06',
      label: t('dashboard.lowStock'),
      value: String(metrics.lowStockCount),
      sub: metrics.lowStockCount > 0 ? 'Needs restocking review' : 'All stock above threshold',
      to: '/orders',
      accent: metrics.lowStockCount > 0 ? 'text-[#D97706] dark:text-[#FBBF24]' : 'text-[#0D9488] dark:text-teal-300',
    },
  ];

  return (
    <AppShell title={`Namaste, ${user?.fullName?.split(' ')[0] || 'Shop Owner'}`}>
      <div className="space-y-6">
        {/* Architectural Obsidian-Ink AI Command Deck */}
        <Reveal3D immediate>
          <section className="rounded-xl vv-hero-surface text-white p-5 sm:p-6 lg:p-7 border border-[#1F2942] shadow-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#FBBF24] mb-1">Voice &amp; Ledger Command Deck</p>
                  <h2 className="font-display font-extrabold text-2xl lg:text-[28px] tracking-tight text-balance leading-tight">
                    {t('dashboard.commandPrompt')}
                  </h2>
                  <p className="text-sm text-[#CBD5E1] mt-1">
                    Speak in English, Telugu, or Hindi, scan a wholesaler invoice, or check today&apos;s profit.
                  </p>
                </div>

                <form onSubmit={handleCommandSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder={t('dashboard.inputPlaceholder')}
                    aria-label="Natural language business command"
                    className="flex-1 px-4 py-2.5 rounded-lg bg-white/[0.08] border border-white/15 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#FBBF24]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2553EB] text-white text-sm font-semibold hover:bg-[#3B82F6] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    <span>Run command</span>
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/counter"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span>{t('dashboard.recordSale')}</span>
                  </Link>
                  <Link
                    to="/scanner"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <ScanLine className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span>{t('dashboard.scanInvoice')}</span>
                  </Link>
                  {[
                    { label: 'Shelf Audit', route: '/shelf-audit' },
                    { label: 'Leak Detective', route: '/profit-leaks' },
                    { label: 'Profit Simulator', route: '/simulator' },
                    { label: 'VIP Memory', route: '/customer-memory' },
                    { label: '3D Studio', route: '/visual-3d' },
                  ].map((s) => (
                    <Link
                      key={s.label}
                      to={s.route}
                      className="px-3 py-1.5 rounded-md border border-white/[0.12] text-xs text-[#CBD5E1] hover:bg-white/[0.08] hover:text-white transition-colors whitespace-nowrap"
                    >
                      {s.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-4 lg:border-l lg:border-white/10 lg:pl-6 flex flex-row lg:flex-col items-center justify-between lg:justify-center gap-4">
                <button
                  type="button"
                  onClick={recorder.toggleRecording}
                  aria-label={recorder.isRecording ? 'Stop recording' : 'Start voice command'}
                  className={`h-16 w-16 rounded-full flex items-center justify-center transition-all shadow-lg shrink-0 ${
                    recorder.isRecording
                      ? 'bg-[#DC2626] text-white scale-105'
                      : 'bg-[#FBBF24] text-[#090D18] hover:bg-[#F59E0B]'
                  }`}
                >
                  {recorder.isRecording ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                </button>
                <div className="text-left lg:text-center space-y-1.5">
                  <p className="text-xs font-semibold text-white">
                    {recorder.isRecording ? 'Listening now...' : 'Tap to speak a sale'}
                  </p>
                  <div className="flex lg:justify-center">
                    <AudioWaveform active={recorder.isRecording} light bars={10} />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </Reveal3D>

        {/* Swiss Ledger Metric Strip — Unified Hairline Grid (No floating card clones!) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Ledger snapshot</h3>
            </div>
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#111520] border border-[#E2E5EC] dark:border-[#222A3D] w-full sm:w-auto">
              {([
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDateFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    dateFilter === f.id
                      ? 'bg-[#0E1322] text-white dark:bg-[#FBBF24] dark:text-[#090D18]'
                      : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl vv-card overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 border border-[#E2E5EC] dark:border-[#222A3D]">
            {metricCells.map((m, idx) => (
              <Link
                key={m.label}
                to={m.to}
                className={`group p-5 hover:bg-[#F8FAFC] dark:hover:bg-[#161C2B] transition-colors flex flex-col justify-between gap-2.5 ${
                  idx % 3 !== 0 ? 'lg:border-l border-[#E2E5EC] dark:border-[#222A3D]' : ''
                } ${idx >= 3 ? 'lg:border-t border-[#E2E5EC] dark:border-[#222A3D]' : ''} ${
                  idx % 2 !== 0 ? 'sm:border-l lg:border-l border-[#E2E5EC] dark:border-[#222A3D]' : ''
                } ${idx >= 2 ? 'sm:border-t lg:border-t-0 border-[#E2E5EC] dark:border-[#222A3D]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{m.label}</span>
                  <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">{m.index}</span>
                </div>
                <p className={`font-display font-extrabold text-2xl sm:text-[28px] tracking-tight tabular-nums ${m.accent}`}>
                  {m.value}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center justify-between">
                  <span className="truncate">{m.sub}</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all text-[#2553EB] dark:text-[#FBBF24] shrink-0" />
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Studio Morning Audio Shop Briefing */}
        <MorningBriefingCard />

        {/* Customer & Supplier Outstanding Dues */}
        <OutstandingDuesCard />

        {/* Expiry & Clearance Watchlist */}
        <ExpiryWatchlistCard />

        {/* Charts Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 p-5 rounded-xl vv-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">Revenue, Profit &amp; Expenses</h3>
                <p className="text-xs text-[#64748B]">Computed strictly from confirmed ledger records (₹)</p>
              </div>
              <Link to="/profit-loss" className="text-xs font-semibold text-[#2553EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap">
                Open Profit &amp; Loss →
              </Link>
            </div>
            {salesChartData.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#E2E5EC] dark:border-[#252D42] rounded-lg p-6">
                <p className="text-sm font-semibold">No confirmed sales or expenses in this range yet</p>
                <p className="text-xs text-[#64748B] mt-1">Record your first sale in the Smart Counter to populate charts.</p>
                <Link to="/counter" className="mt-3 px-4 py-2 rounded-lg bg-[#2553EB] text-white text-xs font-semibold">
                  Open Smart Counter
                </Link>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EC" opacity={0.5} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                    <Tooltip
                      formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`}
                      contentStyle={{ borderRadius: 8, borderColor: '#E2E5EC', fontSize: 12 }}
                    />
                    <Bar dataKey="revenue" name="Revenue" fill="#0E1322" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="profit" name="Gross Profit" fill="#2553EB" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="expenses" name="Expenses" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 p-5 rounded-xl vv-card">
            <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white mb-1">Inventory by category</h3>
            <p className="text-xs text-[#64748B] mb-4">Valued at weighted-average cost</p>
            {categoryData.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-[#64748B]">
                No stock recorded yet. Scan invoice VV-028 to start.
              </div>
            ) : (
              <>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={72} paddingAngle={2} isAnimationActive={false}>
                        {categoryData.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1.5">
                  {categoryData.map((c, idx) => (
                    <div key={c.name} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 truncate">
                        <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">₹{c.value.toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* AI Insights & Recent Activity */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-6 p-5 rounded-xl vv-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">{t('dashboard.aiInsights')}</h3>
              <span className="text-xs text-[#64748B]">Grounded in your records</span>
            </div>
            {insights.length === 0 ? (
              <p className="text-sm text-[#64748B] py-4">
                All products are well stocked and no anomalies were found in your current ledger.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E5EC] dark:divide-[#222A3D]">
                {insights.map((ins) => (
                  <div key={ins.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0E1322] dark:text-white">{ins.title}</p>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">{ins.summary}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-[#64748B]">{ins.metricLabel}</p>
                        <p className="font-mono text-sm font-bold tabular-nums text-[#2553EB] dark:text-[#FBBF24]">{ins.metricValue}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => setWhyInsight(ins)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2553EB] dark:text-[#60A5FA] hover:underline"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{t('dashboard.whyButton')}</span>
                      </button>
                      <Link to={ins.actionRoute} className="font-semibold text-[#0E1322] dark:text-[#FBBF24] hover:underline">
                        {ins.actionLabel}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-6 p-5 rounded-xl vv-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">Recent stock &amp; bill activity</h3>
              <Link to="/daybook" className="text-xs font-semibold text-[#2553EB] dark:text-[#60A5FA] hover:underline">
                View daybook
              </Link>
            </div>
            {workspace.movements.length === 0 ? (
              <p className="text-sm text-[#64748B] py-4">No movements recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E2E5EC] dark:divide-[#222A3D]">
                {workspace.movements.slice(0, 6).map((mov) => (
                  <div key={mov.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                          mov.quantityDelta >= 0
                            ? 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-[#162038] dark:text-[#93C5FD]'
                            : 'bg-red-50 text-[#DC2626] dark:bg-red-950/40 dark:text-red-300'
                        }`}
                      >
                        {mov.quantityDelta >= 0 ? '↓' : '↑'}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-[#0E1322] dark:text-white">
                          {mov.productName}{' '}
                          <span className="text-xs font-normal text-[#64748B] capitalize">· {mov.movementType.replace('_', ' ')}</span>
                        </p>
                        <p className="text-xs text-[#64748B] truncate">{mov.note || formatISTTime(mov.createdAt)}</p>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums shrink-0">
                      <p className={mov.quantityDelta >= 0 ? 'text-[#0D9488] font-bold' : 'text-[#DC2626] font-bold'}>
                        {mov.quantityDelta >= 0 ? `+${mov.quantityDelta}` : mov.quantityDelta}
                      </p>
                      <p className="text-[#64748B]">Bal: {mov.stockAfter}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Why? Calculation Modal */}
      {whyInsight && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111520] border border-[#E2E5EC] dark:border-[#222A3D] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#2553EB] dark:text-[#60A5FA]">Source explanation</p>
                <h4 className="font-display font-bold text-lg mt-0.5">{whyInsight.title}</h4>
              </div>
              <button type="button" onClick={() => setWhyInsight(null)} aria-label="Close modal">
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">{whyInsight.whyExplanation}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWhyInsight(null)} className="px-4 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#222A3D] text-xs font-semibold">
                Close
              </button>
              <Link
                to={whyInsight.actionRoute}
                onClick={() => setWhyInsight(null)}
                className="px-4 py-2 rounded-lg bg-[#0E1322] dark:bg-[#FBBF24] text-white dark:text-[#090D18] text-xs font-semibold"
              >
                {whyInsight.actionLabel}
              </Link>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
