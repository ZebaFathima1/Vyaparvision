import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Mic,
  MicOff,
  ScanLine,
  ShoppingCart,
  TrendingUp,
  IndianRupee,
  Receipt,
  Package,
  AlertTriangle,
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
import { Reveal3D, Tilt3D } from '../components/Motion3D';
import { useAppStore } from '../store/useAppStore';
import { buildContextualAIInsights, computeBusinessMetrics } from '../lib/businessEngine';
import { formatINRFromPaise, formatISTTime, getTodayISTKey } from '../lib/utils';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { AIInsightCard } from '../types/domain';

type DateFilter = 'today' | 'yesterday' | '7d' | '30d';

const PIE_COLORS = ['#059669', '#073C32', '#10B981', '#D8F69B', '#6366F1', '#F59E0B'];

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

  const metricCards = [
    {
      label: t('dashboard.todayRevenue'),
      value: formatINRFromPaise(metrics.revenuePaise),
      sub: `${metrics.totalTransactions} confirmed bill(s)`,
      icon: IndianRupee,
      to: '/daybook',
      iconTone: 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]',
    },
    {
      label: t('dashboard.grossProfit'),
      value: formatINRFromPaise(metrics.grossProfitPaise),
      sub: `${metrics.grossMarginPct}% margin`,
      icon: TrendingUp,
      to: '/profit-loss',
      iconTone: 'bg-emerald-50 text-[#059669] dark:bg-emerald-950/50 dark:text-emerald-300',
    },
    {
      label: t('dashboard.todayExpenses'),
      value: formatINRFromPaise(metrics.operatingExpensesPaise),
      sub: 'Separate from stock purchases',
      icon: Receipt,
      to: '/expenses',
      iconTone: 'bg-slate-100 text-[#476058] dark:bg-white/10 dark:text-[#DCEBE6]',
    },
    {
      label: t('dashboard.inventoryValue'),
      value: formatINRFromPaise(metrics.inventoryValuePaise),
      sub: `${workspace.products.filter((p) => !p.isArchived).length} active items`,
      icon: Package,
      to: '/inventory',
      iconTone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    },
    {
      label: t('dashboard.transactions'),
      value: String(metrics.totalTransactions),
      sub: `Operating: ${formatINRFromPaise(metrics.operatingResultPaise)}`,
      icon: ShoppingCart,
      to: '/daybook',
      iconTone: 'bg-teal-50 text-[#073C32] dark:bg-teal-950/50 dark:text-teal-300',
    },
    {
      label: t('dashboard.lowStock'),
      value: String(metrics.lowStockCount),
      sub: metrics.lowStockCount > 0 ? 'Needs restocking review' : 'All stock above threshold',
      icon: AlertTriangle,
      to: '/orders',
      highlight: metrics.lowStockCount > 0,
      iconTone: metrics.lowStockCount > 0
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
        : 'bg-[#D1FAE5] text-[#059669] dark:bg-[#0D3D31] dark:text-[#D8F69B]',
    },
  ];

  return (
    <AppShell title={`Namaste, ${user?.fullName?.split(' ')[0] || 'Shop Owner'}`}>
      <div className="space-y-6">
        {/* Emerald-Green AI Command Centre */}
        <Reveal3D immediate>
          <Tilt3D maxTilt={2.2} className="rounded-3xl">
            <section className="rounded-3xl vv-hero-surface text-white p-4 sm:p-6 lg:p-8 shadow-lg border border-[#0D5245]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-semibold text-[#D8F69B]">AI Command Centre</p>
              <h2 className="font-display font-extrabold text-2xl lg:text-3xl tracking-tight">
                {t('dashboard.commandPrompt')}
              </h2>
              <p className="text-sm text-[#DCEBE6]">
                Speak in English, Telugu, or Hindi, scan a wholesaler invoice, or ask about today&apos;s profit.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={recorder.toggleRecording}
                aria-label={recorder.isRecording ? 'Stop recording' : 'Start voice command'}
                className={`h-14 w-14 rounded-full flex items-center justify-center transition-colors shadow-lg ${
                  recorder.isRecording
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-[#D8F69B] text-[#073C32] hover:bg-[#c8ee7a]'
                }`}
              >
                {recorder.isRecording ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>
              <AudioWaveform active={recorder.isRecording} light bars={10} />
            </div>
          </div>

          <form onSubmit={handleCommandSubmit} className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder={t('dashboard.inputPlaceholder')}
              aria-label="Natural language business command"
              className="flex-1 px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-[#A7C4BB] focus:outline-none focus:ring-2 focus:ring-[#D8F69B]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#10B981] text-[#052C25] text-sm font-bold hover:bg-[#D8F69B] transition-colors whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>Run command</span>
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              to="/counter"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>{t('dashboard.recordSale')}</span>
            </Link>
            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>{t('dashboard.scanInvoice')}</span>
            </Link>
            {[
              { label: 'Photo-to-Shelf Audit', route: '/shelf-audit' },
              { label: 'Leak Detective', route: '/profit-leaks' },
              { label: 'What-If Simulator', route: '/simulator' },
              { label: 'VIP Memory Cards', route: '/customer-memory' },
              { label: '3D Visual Studio', route: '/visual-3d' },
            ].map((s) => (
              <Link
                key={s.label}
                to={s.route}
                className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-[#DCEBE6] hover:bg-white/10 transition-colors"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </section>
          </Tilt3D>
        </Reveal3D>

        {/* Radio-Style Morning Audio Shop Briefing */}
        <MorningBriefingCard />

        {/* Customer & Supplier Outstanding Dues with One-Click SMS Reminders */}
        <OutstandingDuesCard />

        {/* Product Expiry & Clearance Watchlist (renders only when items expire within 30 days) */}
        <ExpiryWatchlistCard />

        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-bold text-lg text-[#073C32] dark:text-white">Business snapshot</h3>
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] w-full sm:w-auto">
            {([
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: '7d', label: 'Last 7 days' },
              { id: '30d', label: 'Last 30 days' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDateFilter(f.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  dateFilter === f.id
                    ? 'bg-[#073C32] text-white dark:bg-[#10B981] dark:text-[#052C25]'
                    : 'text-[#64748B] hover:text-[#102D25] dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Clickable Business Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {metricCards.map((m, idx) => {
            const Icon = m.icon;
            return (
              <Reveal3D key={m.label} immediate delay={0.04 * idx}>
                <Link
                  to={m.to}
                  className="group p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3.5 h-full"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#64748B] dark:text-[#9CB3AA]">{m.label}</span>
                    <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${m.iconTone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <div>
                    <p className="font-display font-extrabold text-2xl sm:text-[26px] tracking-tight tabular-nums text-[#073C32] dark:text-white">
                      {m.value}
                    </p>
                    <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#9CB3AA] flex items-center justify-between">
                      <span>{m.sub}</span>
                      <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all text-[#059669]" />
                    </p>
                  </div>
                </Link>
              </Reveal3D>
            );
          })}
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 p-4 sm:p-5 rounded-2xl vv-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display font-bold text-base">Revenue, Profit &amp; Expenses</h3>
                <p className="text-xs text-[#64748B]">Computed strictly from confirmed ledger records (₹)</p>
              </div>
              <Link to="/profit-loss" className="text-xs font-semibold text-[#059669] hover:underline">
                Open Profit &amp; Loss →
              </Link>
            </div>
            {salesChartData.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E7EB] dark:border-[#243D35] rounded-xl p-6">
                <p className="text-sm font-semibold">No confirmed sales or expenses in this range yet</p>
                <p className="text-xs text-[#64748B] mt-1">Record your first sale in the Smart Counter to populate charts.</p>
                <Link to="/counter" className="mt-3 px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold">
                  Open Smart Counter
                </Link>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                    <Tooltip
                      formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`}
                      contentStyle={{ borderRadius: 10, borderColor: '#E5E7EB', fontSize: 12 }}
                    />
                    <Bar dataKey="revenue" name="Revenue" fill="#073C32" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="profit" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="expenses" name="Expenses" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 p-4 sm:p-5 rounded-2xl vv-card">
            <h3 className="font-display font-bold text-base mb-1">Inventory by category</h3>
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
                      <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={2} isAnimationActive={false}>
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
          <div className="xl:col-span-6 p-4 sm:p-5 rounded-2xl vv-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">{t('dashboard.aiInsights')}</h3>
              <span className="text-xs text-[#64748B]">Grounded in your records</span>
            </div>
            {insights.length === 0 ? (
              <p className="text-sm text-[#64748B] py-4">
                All products are well stocked and no anomalies were found in your current ledger.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
                {insights.map((ins) => (
                  <div key={ins.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{ins.title}</p>
                        <p className="text-xs text-[#64748B] dark:text-[#9CB3AA] mt-0.5">{ins.summary}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-[#64748B]">{ins.metricLabel}</p>
                        <p className="font-mono text-sm font-bold tabular-nums text-[#059669]">{ins.metricValue}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => setWhyInsight(ins)}
                        className="inline-flex items-center gap-1 font-semibold text-[#6366F1] hover:underline"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{t('dashboard.whyButton')}</span>
                      </button>
                      <Link to={ins.actionRoute} className="font-semibold text-[#059669] hover:underline">
                        {ins.actionLabel}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-6 p-4 sm:p-5 rounded-2xl vv-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Recent stock &amp; bill activity</h3>
              <Link to="/daybook" className="text-xs font-semibold text-[#059669] hover:underline">
                View daybook
              </Link>
            </div>
            {workspace.movements.length === 0 ? (
              <p className="text-sm text-[#64748B] py-4">No movements recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
                {workspace.movements.slice(0, 6).map((mov) => (
                  <div key={mov.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                          mov.quantityDelta >= 0
                            ? 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]'
                            : 'bg-red-50 text-[#EF4444] dark:bg-red-950/40 dark:text-red-300'
                        }`}
                      >
                        {mov.quantityDelta >= 0 ? '↓' : '↑'}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-[#073C32] dark:text-white">
                          {mov.productName}{' '}
                          <span className="text-xs font-normal text-[#64748B] capitalize">· {mov.movementType.replace('_', ' ')}</span>
                        </p>
                        <p className="text-xs text-[#64748B] truncate">{mov.note || formatISTTime(mov.createdAt)}</p>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums shrink-0">
                      <p className={mov.quantityDelta >= 0 ? 'text-[#059669] font-bold' : 'text-[#EF4444] font-bold'}>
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
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6366F1]">Source explanation</p>
                <h4 className="font-display font-bold text-lg mt-0.5">{whyInsight.title}</h4>
              </div>
              <button type="button" onClick={() => setWhyInsight(null)} aria-label="Close modal">
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <p className="text-sm text-[#476058] dark:text-[#DCEBE6] leading-relaxed">{whyInsight.whyExplanation}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWhyInsight(null)} className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold">
                Close
              </button>
              <Link
                to={whyInsight.actionRoute}
                onClick={() => setWhyInsight(null)}
                className="px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold"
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
