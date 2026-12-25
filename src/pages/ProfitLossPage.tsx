import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Receipt,
  Package,
  ShoppingBag,
  FileDown,
  Printer,
  Eye,
  Database,
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  Activity,
  Layers,
  Award,
  AlertTriangle,
  Box,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  ReferenceLine,
  Legend,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { Reveal3D } from '../components/Motion3D';
import { useAppStore } from '../store/useAppStore';
import {
  PNL_PERIOD_OPTIONS,
  buildSamplePnLWorkspace,
  computeProfitLossReport,
  type PnLPeriod,
} from '../lib/profitLossEngine';
import { exportProfitLossReportPDF } from '../lib/pdfExport';
import { formatINRFromPaise } from '../lib/utils';

type ChartMode = 'grouped' | 'net_pnl' | 'cumulative';

const PAYMENT_COLORS = ['#059669', '#073C32', '#6366F1', '#F59E0B'];
const EXPENSE_COLORS = ['#073C32', '#059669', '#10B981', '#6366F1', '#F59E0B', '#0EA5E9', '#64748B'];

function formatShortINR(rupees: number): string {
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function ProfitLossPage() {
  const { workspace, pushToast } = useAppStore();
  const [period, setPeriod] = useState<PnLPeriod>('monthly');
  const [chartMode, setChartMode] = useState<ChartMode>('grouped');
  const [useSamplePreview, setUseSamplePreview] = useState(false);

  const sampleWorkspace = useMemo(() => buildSamplePnLWorkspace(workspace), [workspace]);
  const activeWorkspace = useSamplePreview ? sampleWorkspace : workspace;

  const report = useMemo(
    () => computeProfitLossReport(activeWorkspace, period, new Date(), useSamplePreview),
    [activeWorkspace, period, useSamplePreview]
  );

  const { summary } = report;

  const chartData = useMemo(() => {
    let cumRev = 0;
    let cumNet = 0;
    return report.buckets.map((b) => {
      const revenue = Math.round(b.revenuePaise / 100);
      const cogs = Math.round(b.cogsPaise / 100);
      const grossProfit = Math.round(b.grossProfitPaise / 100);
      const expenses = Math.round(b.expensesPaise / 100);
      const netProfit = Math.round(b.netProfitPaise / 100);
      cumRev += revenue;
      cumNet += netProfit;
      return {
        label: b.label,
        revenue,
        cogs,
        grossProfit,
        expenses,
        netProfit,
        cumRev,
        cumNet,
      };
    });
  }, [report.buckets]);

  const hasChartActivity = useMemo(
    () => report.buckets.some((b) => b.revenuePaise > 0 || b.expensesPaise > 0),
    [report.buckets]
  );

  const handleExportPdf = () => {
    exportProfitLossReportPDF({
      businessName: workspace.business.name,
      businessCity: workspace.business.city,
      gstNumber: workspace.business.gstNumber,
      report,
    });
    pushToast({
      variant: 'success',
      title: `P&L Report (${report.periodLabel}) downloaded`,
      description: 'Includes statement, embedded trend chart, period table & profitability breakdowns.',
    });
  };

  const deltaBadge = (val: number | null) => {
    if (val === null) return null;
    const positive = val >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
          positive
            ? 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]'
            : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
        }`}
      >
        {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {positive ? '+' : ''}
        {val}% vs prev
      </span>
    );
  };

  const waterfallRows = [
    { label: 'Gross Sales Revenue', sub: `${summary.transactionCount} confirmed bill(s)`, amount: summary.grossSalesPaise, tone: 'default' as const },
    { label: 'Less: Customer Discounts', sub: 'Applied at counter', amount: -summary.discountPaise, tone: 'muted' as const },
    { label: 'Net Sales Revenue', sub: 'Realized top-line sales', amount: summary.netSalesPaise, tone: 'bold' as const },
    { label: 'Less: Cost of Goods Sold (COGS)', sub: 'Weighted-average purchase cost', amount: -summary.cogsPaise, tone: 'muted' as const },
    { label: 'Gross Profit', sub: `${summary.grossMarginPct}% gross margin`, amount: summary.grossProfitPaise, tone: 'emerald' as const },
    { label: 'Less: Operating Expenses', sub: 'Rent, salary, electricity, misc.', amount: -summary.operatingExpensesPaise, tone: 'muted' as const },
  ];

  return (
    <AppShell title="Profit, Loss & Sales Dashboard">
      <div className="space-y-6">
        {/* Executive Hero Header */}
        <Reveal3D immediate>
          <section className="rounded-3xl vv-hero-surface text-white p-4 sm:p-6 lg:p-7 shadow-lg border border-[#0D5245] space-y-4 sm:space-y-5">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 sm:gap-5">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#D8F69B]">
                    {summary.isLoss ? <TrendingDown className="h-4 w-4 text-[#FCA5A5] shrink-0" /> : <TrendingUp className="h-4 w-4 shrink-0" />}
                    <span>{report.periodLabel} · {report.dateRangeLabel}</span>
                  </span>
                  {useSamplePreview && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-[#FDE68A] border border-amber-300/30 font-semibold text-[11px]">
                      Sample 12-Month Preview (Read-Only)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
                  <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight tabular-nums">
                    <span className={summary.isLoss ? 'text-[#FCA5A5]' : 'text-[#D8F69B]'}>
                      {summary.isLoss ? `−${formatINRFromPaise(Math.abs(summary.netProfitPaise))}` : formatINRFromPaise(summary.netProfitPaise)}
                    </span>
                  </h2>
                  <span className="text-xs sm:text-sm font-bold text-white/90">
                    {summary.isLoss ? 'Net Operating Loss' : `Net Operating Profit (${summary.netMarginPct}% margin)`}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[#DCEBE6] max-w-2xl leading-relaxed">
                  Computed from confirmed sales revenue minus COGS and operating expenses (Asia/Kolkata IST). Stock purchase invoices are tracked separately to prevent double-counting.
                </p>
              </div>

              {/* Action Controls — crisp 1+2 grid on mobile, inline row on tablet/laptop */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 no-print shrink-0">
                <button
                  type="button"
                  onClick={() => setUseSamplePreview((v) => !v)}
                  className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                    useSamplePreview
                      ? 'bg-amber-300 text-[#052C25] border-amber-200 hover:bg-amber-200'
                      : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                  }`}
                >
                  {useSamplePreview ? <Database className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{useSamplePreview ? 'Switch to My Ledger' : 'Preview 12-Month Demo'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D8F69B] text-[#052C25] text-xs font-extrabold hover:bg-[#c8ee7a] transition-colors shadow-sm whitespace-nowrap"
                >
                  <FileDown className="h-4 w-4 shrink-0" />
                  <span>
                    Export PDF{' '}
                    <span className="hidden sm:inline">
                      ({PNL_PERIOD_OPTIONS.find((p) => p.id === period)?.shortLabel})
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/12 border border-white/20 text-white text-xs font-semibold hover:bg-white/22 transition-colors whitespace-nowrap"
                >
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            {/* Period Selector Tabs — symmetrical 2x3 grid on mobile, inline strip on tablet/laptop */}
            <div className="pt-3.5 sm:pt-4 border-t border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 no-print">
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-black/20 border border-white/10 w-full sm:w-auto" role="tablist" aria-label="Profit and loss period">
                {PNL_PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={period === opt.id}
                    onClick={() => setPeriod(opt.id)}
                    className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11.5px] sm:text-xs font-bold transition-all whitespace-nowrap text-center ${
                      period === opt.id
                        ? 'bg-[#D8F69B] text-[#052C25] shadow-sm'
                        : 'text-[#DCEBE6] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
              <p className="text-[11.5px] sm:text-xs text-[#A7C4BB]">
                {PNL_PERIOD_OPTIONS.find((o) => o.id === period)?.description}
              </p>
            </div>
          </section>
        </Reveal3D>

        {/* 6 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Net Sales Revenue</span>
              <span className="h-9 w-9 rounded-xl bg-[#D1FAE5] dark:bg-[#0D3D31] text-[#073C32] dark:text-[#D8F69B] flex items-center justify-center">
                <IndianRupee className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl tabular-nums text-[#073C32] dark:text-white">
                {formatINRFromPaise(summary.netSalesPaise)}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="text-xs text-[#64748B]">{summary.transactionCount} confirmed bill(s)</span>
                {deltaBadge(summary.revenueDeltaPct)}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Gross Profit</span>
              <span className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#059669] flex items-center justify-center">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl tabular-nums text-[#059669]">
                {formatINRFromPaise(summary.grossProfitPaise)}
              </p>
              <p className="text-xs text-[#64748B] mt-1.5 tabular-nums">
                {summary.grossMarginPct}% margin · COGS {formatINRFromPaise(summary.cogsPaise)}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Operating Expenses</span>
              <span className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-[#D97706] flex items-center justify-center">
                <Receipt className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl tabular-nums text-[#073C32] dark:text-white">
                {formatINRFromPaise(summary.operatingExpensesPaise)}
              </p>
              <p className="text-xs text-[#64748B] mt-1.5">
                Rent, electricity, salary, transport &amp; misc.
              </p>
            </div>
          </div>

          <div
            className={`p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3 border-2 ${
              summary.isLoss
                ? 'border-red-200 dark:border-red-900/60'
                : 'border-[#A7F3D0] dark:border-[#1B5748]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#64748B]">
                {summary.isLoss ? 'Net Operating Loss' : 'Net Operating Profit'}
              </span>
              <span
                className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                  summary.isLoss
                    ? 'bg-red-100 text-[#DC2626] dark:bg-red-950/50 dark:text-red-300'
                    : 'bg-[#073C32] text-[#D8F69B]'
                }`}
              >
                {summary.isLoss ? <TrendingDown className="h-4 w-4" /> : <Award className="h-4 w-4" />}
              </span>
            </div>
            <div>
              <p
                className={`font-display font-extrabold text-2xl tabular-nums ${
                  summary.isLoss ? 'text-[#DC2626] dark:text-red-400' : 'text-[#059669]'
                }`}
              >
                {summary.isLoss ? `−${formatINRFromPaise(Math.abs(summary.netProfitPaise))}` : formatINRFromPaise(summary.netProfitPaise)}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="text-xs text-[#64748B]">Net margin: {summary.netMarginPct}%</span>
                {deltaBadge(summary.netProfitDeltaPct)}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Avg. Bill Value &amp; Returns</span>
              <span className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                <ShoppingBag className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl tabular-nums text-[#073C32] dark:text-white">
                {formatINRFromPaise(summary.avgBillValuePaise)}
              </p>
              <p className="text-xs text-[#64748B] mt-1.5 tabular-nums">
                {summary.reversedCount} returned/reversed ({formatINRFromPaise(summary.reversedValuePaise)})
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Stock Purchases (Memo)</span>
              <span className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#073C32] dark:text-teal-300 flex items-center justify-center">
                <Package className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display font-extrabold text-2xl tabular-nums text-[#073C32] dark:text-white">
                {formatINRFromPaise(summary.purchasesTotalPaise)}
              </p>
              <p className="text-xs text-[#64748B] mt-1.5 tabular-nums">
                Not double-counted · Pending udhaar: {formatINRFromPaise(summary.creditPendingPaise)}
              </p>
            </div>
          </div>
        </div>

        {/* Main Charts Row */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 p-4 sm:p-5 rounded-2xl vv-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
                  {chartMode === 'grouped'
                    ? 'Sales, Gross Profit & Expenses'
                    : chartMode === 'net_pnl'
                      ? 'Net Profit / Loss by Period'
                      : 'Cumulative Sales vs Net Profit'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {chartMode === 'net_pnl'
                    ? `${report.periodLabel} · Green bars = Profit, Red bars = Loss (INR)`
                    : `${report.periodLabel} · All values in INR`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <Link
                  to="/visual-3d"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#073C32] text-[#D8F69B] hover:bg-[#059669] hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>3D View</span>
                </Link>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F6F7F2] dark:bg-white/5 border border-[#E5E7EB] dark:border-[#243D35]">
                  {([
                    { id: 'grouped', label: 'Comparison', icon: BarChart3 },
                    { id: 'net_pnl', label: 'Net P&L', icon: Activity },
                    { id: 'cumulative', label: 'Cumulative', icon: Layers },
                  ] as const).map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChartMode(m.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          chartMode === m.id
                            ? 'bg-[#073C32] text-[#D8F69B]'
                            : 'text-[#64748B] hover:text-[#073C32] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {!hasChartActivity ? (
              <div className="h-72 flex flex-col items-center justify-center text-center border border-dashed border-[#CBD5D0] dark:border-[#243D35] rounded-2xl p-6 space-y-3">
                <BarChart3 className="h-8 w-8 text-[#059669]" />
                <div>
                  <p className="font-semibold text-sm text-[#073C32] dark:text-white">
                    No sales or expenses recorded in this timeframe yet
                  </p>
                  <p className="text-xs text-[#64748B] mt-1 max-w-md">
                    Record sales in the Smart Counter to populate your real ledger charts, or preview a full 12-month sample trend right now.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 no-print">
                  <Link to="/counter" className="px-4 py-2 rounded-xl bg-[#073C32] text-white text-xs font-bold hover:bg-[#059669]">
                    Record Sale
                  </Link>
                  <button
                    type="button"
                    onClick={() => setUseSamplePreview(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8F69B] text-[#052C25] text-xs font-bold hover:bg-[#c8ee7a]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview 12-Month Demo</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === 'grouped' ? (
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} interval={chartData.length > 16 ? 2 : 0} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={formatShortINR} />
                      <Tooltip
                        formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`}
                        contentStyle={{ borderRadius: 12, borderColor: '#E5E7EB', fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="revenue" name="Net Sales" fill="#073C32" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="grossProfit" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="expenses" name="Expenses" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  ) : chartMode === 'net_pnl' ? (
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} interval={chartData.length > 16 ? 2 : 0} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={formatShortINR} />
                      <ReferenceLine y={0} stroke="#64748B" strokeWidth={1.2} />
                      <Tooltip
                        formatter={(val) => {
                          const n = Number(val ?? 0);
                          return [n < 0 ? `-₹${Math.abs(n).toLocaleString('en-IN')} (Loss)` : `₹${n.toLocaleString('en-IN')} (Profit)`, 'Net P&L'];
                        }}
                        contentStyle={{ borderRadius: 12, borderColor: '#E5E7EB', fontSize: 12 }}
                      />
                      <Bar dataKey="netProfit" name="Net Profit / Loss" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {chartData.map((entry, idx) => (
                          <Cell key={`cell-${idx}`} fill={entry.netProfit >= 0 ? '#10B981' : '#EF4444'} />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : (
                    <AreaChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} interval={chartData.length > 16 ? 2 : 0} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={formatShortINR} />
                      <ReferenceLine y={0} stroke="#64748B" strokeDasharray="3 3" />
                      <Tooltip
                        formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`}
                        contentStyle={{ borderRadius: 12, borderColor: '#E5E7EB', fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area
                        type="monotone"
                        dataKey="cumRev"
                        name="Cumulative Sales"
                        stroke="#073C32"
                        fill="#073C32"
                        fillOpacity={0.14}
                        strokeWidth={2.5}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="cumNet"
                        name="Cumulative Net Profit"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.22}
                        strokeWidth={2.5}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Payment Method Donut */}
          <div className="xl:col-span-4 p-4 sm:p-5 rounded-2xl vv-card flex flex-col justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">Sales by Payment Mode</h3>
              <p className="text-xs text-[#64748B] mb-3">UPI, Cash, Card &amp; Credit (Udhaar)</p>
              {report.byPaymentMethod.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-[#64748B] text-center px-4">
                  Confirm sales in Smart Counter to see payment breakdown.
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.byPaymentMethod.map((p) => ({
                          name: p.label,
                          value: Math.round(p.amountPaise / 100),
                        }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={74}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {report.byPaymentMethod.map((entry, idx) => (
                          <Cell key={entry.method} fill={PAYMENT_COLORS[idx % PAYMENT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="space-y-2 mt-2">
              {report.byPaymentMethod.map((p, idx) => (
                <div key={p.method} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: PAYMENT_COLORS[idx % PAYMENT_COLORS.length] }} />
                    <span className="font-medium">{p.label}</span>
                    <span className="text-[#64748B]">({p.count})</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatINRFromPaise(p.amountPaise)} · {p.sharePct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Statement of P&L + Expense Breakdown & Highlights */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Formal P&L Waterfall Statement */}
          <div className="xl:col-span-6 p-4 sm:p-5 rounded-2xl vv-card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
                  Profit &amp; Loss Statement
                </h3>
                <p className="text-xs text-[#64748B]">{report.periodLabel} · {report.dateRangeLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline no-print"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>PDF</span>
              </button>
            </div>
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#243D35] text-sm">
              {waterfallRows.map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p
                      className={
                        row.tone === 'bold' || row.tone === 'emerald'
                          ? 'font-bold text-[#073C32] dark:text-white'
                          : 'text-[#476058] dark:text-[#DCEBE6]'
                      }
                    >
                      {row.label}
                    </p>
                    <p className="text-[11px] text-[#64748B]">{row.sub}</p>
                  </div>
                  <span
                    className={`font-mono tabular-nums whitespace-nowrap ${
                      row.tone === 'emerald'
                        ? 'font-bold text-[#059669]'
                        : row.tone === 'bold'
                          ? 'font-bold text-[#073C32] dark:text-white'
                          : 'text-[#64748B]'
                    }`}
                  >
                    {row.amount < 0 ? `−${formatINRFromPaise(Math.abs(row.amount))}` : formatINRFromPaise(row.amount)}
                  </span>
                </div>
              ))}
              <div
                className={`mt-2 px-4 py-3 rounded-xl flex items-center justify-between gap-3 ${
                  summary.isLoss
                    ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200'
                    : 'bg-[#073C32] text-[#D8F69B]'
                }`}
              >
                <span className="font-display font-extrabold text-sm">
                  {summary.isLoss ? 'Net Operating Loss' : 'Net Operating Profit'}
                </span>
                <span className="font-mono font-extrabold text-lg tabular-nums">
                  {summary.isLoss
                    ? `−${formatINRFromPaise(Math.abs(summary.netProfitPaise))}`
                    : formatINRFromPaise(summary.netProfitPaise)}
                </span>
              </div>
            </div>
          </div>

          {/* Expenses by Category + Best/Worst Highlights */}
          <div className="xl:col-span-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl vv-card space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                  <Award className="h-4 w-4" />
                  <span>Best Period</span>
                </div>
                {summary.bestBucket ? (
                  <>
                    <p className="font-display font-extrabold text-lg text-[#073C32] dark:text-white">
                      {summary.bestBucket.label}
                    </p>
                    <p className="font-mono text-xs font-bold text-[#059669] tabular-nums">
                      {summary.bestBucket.netProfitPaise < 0
                        ? `−${formatINRFromPaise(Math.abs(summary.bestBucket.netProfitPaise))}`
                        : `+${formatINRFromPaise(summary.bestBucket.netProfitPaise)}`}{' '}
                      net · {formatINRFromPaise(summary.bestBucket.revenuePaise)} sales
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[#64748B]">No active period yet</p>
                )}
              </div>

              <div className="p-4 rounded-2xl vv-card space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Lowest / Loss Period</span>
                </div>
                {summary.worstBucket ? (
                  <>
                    <p className="font-display font-extrabold text-lg text-[#073C32] dark:text-white">
                      {summary.worstBucket.label}
                    </p>
                    <p
                      className={`font-mono text-xs font-bold tabular-nums ${
                        summary.worstBucket.netProfitPaise < 0 ? 'text-[#DC2626]' : 'text-[#64748B]'
                      }`}
                    >
                      {summary.worstBucket.netProfitPaise < 0
                        ? `−${formatINRFromPaise(Math.abs(summary.worstBucket.netProfitPaise))} loss`
                        : `${formatINRFromPaise(summary.worstBucket.netProfitPaise)} net`}{' '}
                      · {formatINRFromPaise(summary.worstBucket.expensesPaise)} exp
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[#64748B]">No active period yet</p>
                )}
              </div>
            </div>

            <div className="p-5 rounded-2xl vv-card space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
                  Operating Expenses Breakdown
                </h3>
                <span className="font-mono text-xs font-bold text-[#64748B] tabular-nums">
                  {formatINRFromPaise(summary.operatingExpensesPaise)}
                </span>
              </div>
              {report.byExpenseCategory.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4">No operating expenses recorded in this period.</p>
              ) : (
                <div className="space-y-3">
                  {report.byExpenseCategory.map((e, idx) => (
                    <div key={e.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#073C32] dark:text-white">
                          {e.label} <span className="font-normal text-[#64748B]">({e.count})</span>
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatINRFromPaise(e.amountPaise)} · {e.sharePct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F0F3F0] dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(3, e.sharePct))}%`,
                            backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Product Profitability Table */}
        <section className="rounded-2xl vv-card overflow-x-auto">
          <div className="p-5 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
                Product-Wise Sales &amp; Profit
              </h3>
              <p className="text-xs text-[#64748B]">Ranked by gross profit contribution in {report.periodLabel}</p>
            </div>
          </div>
          <table className="w-full min-w-[640px] text-xs sm:text-[13px]">
            <thead>
              <tr className="border-y border-[#E5E7EB] dark:border-[#243D35] text-left text-[#64748B] bg-[#F6F7F2]/60 dark:bg-white/5">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3 text-right">Qty Sold</th>
                <th className="py-3 px-3 text-right">Net Sales</th>
                <th className="py-3 px-3 text-right">COGS</th>
                <th className="py-3 px-3 text-right">Profit / Loss</th>
                <th className="py-3 px-4 text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
              {report.byProduct.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#64748B]">
                    No product sales in this period yet.
                  </td>
                </tr>
              ) : (
                report.byProduct.map((p) => (
                  <tr key={p.productId} className="hover:bg-[#F6F7F2]/60 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-semibold text-[#073C32] dark:text-white">{p.productName}</td>
                    <td className="py-3 px-3 text-[#64748B]">{p.category}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{p.quantity}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(p.revenuePaise)}</td>
                    <td className="py-3 px-3 text-right font-mono text-[#64748B] tabular-nums">{formatINRFromPaise(p.cogsPaise)}</td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${
                        p.profitPaise < 0 ? 'text-[#DC2626]' : 'text-[#059669]'
                      }`}
                    >
                      {p.profitPaise < 0 ? `−${formatINRFromPaise(Math.abs(p.profitPaise))}` : formatINRFromPaise(p.profitPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.marginPct}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Period-by-Period Breakdown Table */}
        <section className="rounded-2xl vv-card overflow-x-auto">
          <div className="p-5 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
                Period-by-Period Breakdown ({report.periodLabel})
              </h3>
              <p className="text-xs text-[#64748B]">Every day or month in the selected range with net profit/loss status</p>
            </div>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#059669]" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
              >
                <Printer className="h-3.5 w-3.5 text-[#059669]" />
                <span>Print</span>
              </button>
            </div>
          </div>
          <table className="w-full min-w-[660px] text-xs">
            <thead>
              <tr className="border-y border-[#E5E7EB] dark:border-[#243D35] text-left text-[#64748B] bg-[#F6F7F2]/60 dark:bg-white/5">
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-3 text-right">Bills</th>
                <th className="py-3 px-3 text-right">Net Sales</th>
                <th className="py-3 px-3 text-right">COGS</th>
                <th className="py-3 px-3 text-right">Gross Profit</th>
                <th className="py-3 px-3 text-right">Expenses</th>
                <th className="py-3 px-3 text-right">Net P&amp;L</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
              {report.buckets.map((b) => {
                const isLoss = b.netProfitPaise < 0;
                const isFlat = b.revenuePaise === 0 && b.expensesPaise === 0;
                return (
                  <tr key={b.key} className="hover:bg-[#F6F7F2]/60 dark:hover:bg-white/5">
                    <td className="py-2.5 px-4 font-semibold text-[#073C32] dark:text-white whitespace-nowrap">{b.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.txCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(b.revenuePaise)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#64748B] tabular-nums">{formatINRFromPaise(b.cogsPaise)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#059669]">{formatINRFromPaise(b.grossProfitPaise)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#D97706]">{formatINRFromPaise(b.expensesPaise)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                        isLoss ? 'text-[#DC2626]' : b.netProfitPaise > 0 ? 'text-[#059669]' : 'text-[#64748B]'
                      }`}
                    >
                      {isLoss ? `−${formatINRFromPaise(Math.abs(b.netProfitPaise))}` : formatINRFromPaise(b.netProfitPaise)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {isFlat ? (
                        <span className="text-[11px] text-[#64748B]">—</span>
                      ) : isLoss ? (
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300 text-[11px] font-bold">
                          Loss
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B] text-[11px] font-bold">
                          Profit
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </AppShell>
  );
}
