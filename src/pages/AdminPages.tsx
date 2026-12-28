import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Store,
  Users,
  Cpu,
  IndianRupee,
  Eye,
  Search,
  CheckCircle2,
  AlertCircle,
  Globe,
  Activity,
  Lock,
  ArrowRight,
  Mic,
  ScanLine,
  Sparkles,
  FileDown,
  Printer,
  Megaphone,
  Download,
  Server,
  AlertTriangle,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Trophy,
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
  Legend,
} from 'recharts';
import { AdminShell } from '../components/AdminShell';
import { AdminStoreDrawer } from '../components/AdminStoreDrawer';
import { BrandLogo } from '../components/BrandLogo';
import { useAppStore } from '../store/useAppStore';
import { computeBusinessMetrics } from '../lib/businessEngine';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { authedFetch } from '../lib/supabaseSync';
import { formatINRFromPaise, formatISTDate, formatISTTime } from '../lib/utils';

interface AdminOverviewData {
  totalBusinesses: number;
  totalUsers: number;
  totalRevenuePaise: number;
  businesses: Array<{
    id: string;
    name: string;
    city: string;
    status: string;
    skus: number;
    salesCount: number;
    revenuePaise: number;
    grossProfitPaise?: number;
    invValuePaise: number;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    lang: string;
    role: string;
    store: string;
    status: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string;
    reason?: string;
    previous_state?: Record<string, unknown> | null;
    next_state?: Record<string, unknown> | null;
    created_at: string;
  }>;
  languageSplit?: Array<{ name: string; value: number; count: number; color: string }>;
  aiDailyTrend?: Array<{ day: string; scans: number; voiceBills: number; assistant: number; tts: number }>;
  aiFeatureBreakdown?: Array<{ feature: string; success: number; error: number }>;
}

function useAdminOverview(isLiveAdmin: boolean, refreshKey = 0) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  useEffect(() => {
    if (!isLiveAdmin) {
      setData(null);
      return;
    }
    let active = true;
    authedFetch('/api/admin/overview')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isLiveAdmin, refreshKey]);
  return data;
}

interface AIUsageSummary {
  totalRequests: number;
  successCount: number;
  errorCount: number;
  avgLatencyMs: number;
  model: string;
  logs: Array<{
    id: string;
    feature: string;
    model: string;
    status: 'success' | 'error';
    latencyMs: number;
    errorCode?: string;
    timestamp: string;
  }>;
}

const SAMPLE_PLATFORM_TREND = [
  { day: 'Mon', scans: 14, voiceBills: 48, assistant: 22 },
  { day: 'Tue', scans: 19, voiceBills: 62, assistant: 29 },
  { day: 'Wed', scans: 12, voiceBills: 54, assistant: 26 },
  { day: 'Thu', scans: 24, voiceBills: 78, assistant: 38 },
  { day: 'Fri', scans: 21, voiceBills: 84, assistant: 44 },
  { day: 'Sat', scans: 32, voiceBills: 112, assistant: 51 },
  { day: 'Sun', scans: 27, voiceBills: 96, assistant: 41 },
];

const SAMPLE_LANGUAGE_SPLIT = [
  { name: 'English', value: 46, color: '#0E1322' },
  { name: 'Telugu (తెలుగు)', value: 34, color: '#3B82F6' },
  { name: 'Hindi (हिन्दी)', value: 20, color: '#FBBF24' },
];

const SAMPLE_USERS = [
  { name: 'Siri Reddy', email: 'demo@vyaparvision.local', role: 'Owner', lang: 'EN / TE', store: 'Siri Demo Kirana', status: 'Active' },
  { name: 'Ramesh Rao', email: 'ramesh.sample@example.local', role: 'Owner', lang: 'TE', store: 'Sri Lakshmi General', status: 'Preview Sample' },
  { name: 'Ananya Verma', email: 'ananya.sample@example.local', role: 'Cashier', lang: 'HI', store: 'Verma Daily Mart', status: 'Preview Sample' },
  { name: 'Karthik Nair', email: 'karthik.sample@example.local', role: 'Owner', lang: 'EN', store: 'Nair Super Store', status: 'Preview Sample' },
];

const SAMPLE_AUDIT_LOGS = [
  { id: 'log-1', actor: 'System Guard', action: 'RLS Policy Check', detail: '24 tenant tables enforced with business_id isolation', time: 'Today, 09:00 IST', severity: 'ok' },
  { id: 'log-2', actor: 'Siri Demo Kirana', action: 'Invoice Confirmed', detail: 'Invoice VV-028 validated (3 line items, ₹2,680)', time: 'Today, 10:14 IST', severity: 'ok' },
  { id: 'log-3', actor: 'Mistake Guard', action: 'Loss Warning Shown', detail: 'Flagged below-cost entry on Biscuits draft (₹20 total vs ₹80 cost)', time: 'Today, 11:32 IST', severity: 'warn' },
  { id: 'log-4', actor: 'Admin Guard', action: 'Preview Session Started', detail: 'Read-only Admin UI preview opened (no live cloud privileges granted)', time: 'Just now', severity: 'info' },
];

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { user, authMode, config, setAdminPreviewMode, enterDemoWorkspace } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';

  const handleOpenDemoAdmin = () => {
    enterDemoWorkspace(true);
    setAdminPreviewMode(true);
    navigate('/admin/dashboard');
  };

  return (
    <div className="min-h-screen vv-hero-surface text-white flex items-center justify-center p-5">
      <div className="w-full max-w-lg rounded-3xl bg-[#090D18]/92 backdrop-blur border border-white/15 p-7 sm:p-9 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo inverted size="lg" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold text-[#FBBF24]">
            <Lock className="h-3 w-3" />
            {isLiveAdmin ? 'Admin Verified' : 'Restricted'}
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
            Platform Admin Console
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Monitor registered stores, AI usage latency, language adoption, and immutable security audit logs.
          </p>
        </div>

        {/* Clear security status box */}
        <div className="rounded-2xl bg-white/8 border border-white/12 p-4 text-xs space-y-2">
          <div className="flex items-start gap-2.5 text-[#FDE68A]">
            {isLiveAdmin ? (
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#3B82F6]" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <p className={`font-semibold ${isLiveAdmin ? 'text-[#DBEAFE]' : ''}`}>
              {isLiveAdmin
                ? 'Your account is verified as a Platform Administrator'
                : 'Live admin access requires verified Supabase role'}
            </p>
          </div>
          <p className="text-[#CBD5E1] leading-relaxed">
            {isLiveAdmin
              ? 'You can now open the live Admin Console with full real-time Supabase metrics, stores, users, and AI usage logs.'
              : 'For security, nobody can self-create an admin account on this page. Sign up normally first, then promote your email in Supabase using the SQL steps in '}
            {!isLiveAdmin && <code className="font-mono text-[#FBBF24]">supabase/README.md</code>}
            {!isLiveAdmin && '.'}
          </p>
          <p className="text-[#8294B2] font-mono text-[11px]">
            Account: {user?.email || 'unauthenticated'} ({user?.role || 'none'}) · Supabase: {config?.supabaseConfigured ? 'configured' : 'not configured'}
          </p>
        </div>

        {/* Clear action choices */}
        <div className="flex flex-col gap-2.5">
          {isLiveAdmin ? (
            <button
              type="button"
              onClick={() => navigate('/admin/dashboard')}
              className="w-full py-3 px-4 rounded-xl bg-[#FBBF24] text-[#090D18] text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#34D399] transition-colors shadow-lg"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Open Live Admin Console</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              <Link
                to="/login?next=/admin/dashboard"
                className="w-full py-3 px-4 rounded-xl bg-[#FBBF24] text-[#090D18] text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#F59E0B] transition-colors shadow-lg"
              >
                <span>Sign in with Supabase</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <button
                type="button"
                onClick={handleOpenDemoAdmin}
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 border border-white/15 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white/18 transition-colors"
              >
                <Eye className="h-4 w-4" />
                <span>Preview Admin Console (Demo UI)</span>
              </button>
            </>
          )}

          <Link
            to="/dashboard"
            className="w-full py-2 text-center text-xs text-[#CBD5E1] hover:text-[#FBBF24] hover:underline transition-colors"
          >
            Return to shopkeeper dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function AdminAccessGuard({ title, children }: { title: string; children: React.ReactNode }) {
  const { user, authMode, adminPreviewMode, setAdminPreviewMode } = useAppStore();

  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';

  // Allow live verified Supabase admins OR explicit read-only UI Preview Mode (never bypasses real API auth!)
  if (!isLiveAdmin && !adminPreviewMode) {
    return (
      <AdminShell title={title}>
        <div className="max-w-lg mx-auto mt-10 p-8 rounded-3xl vv-card text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-[#EF4444] flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="font-display font-extrabold text-xl text-[#0E1322] dark:text-white">403 — Access Denied</h2>
          <p className="text-sm text-[#64748B] leading-relaxed">
            Administrator role verification is required to view live platform metrics, user accounts, and audit logs.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAdminPreviewMode(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FBBF24] text-[#090D18] text-xs font-extrabold hover:bg-[#F59E0B] transition-colors"
            >
              <Eye className="h-4 w-4" />
              <span>Open Demo UI Preview</span>
            </button>
            <Link
              to="/admin/login"
              className="px-5 py-2.5 rounded-xl bg-[#0E1322] text-white text-xs font-semibold hover:bg-[#2553EB] transition-colors"
            >
              Admin Sign In
            </Link>
          </div>
        </div>
      </AdminShell>
    );
  }

  return <AdminShell title={title}>{children}</AdminShell>;
}

export function AdminDashboardPage() {
  const { workspace, config, authMode, user } = useAppStore();
  const navigate = useNavigate();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [refreshKey, setRefreshKey] = useState(0);
  const overview = useAdminOverview(isLiveAdmin, refreshKey);
  const [health, setHealth] = useState<AdminHealthData | null>(null);
  const [drawerBizId, setDrawerBizId] = useState<string | null>(null);
  const [drawerBizName, setDrawerBizName] = useState<string | undefined>(undefined);
  const metrics = computeBusinessMetrics(workspace, workspace.sales, workspace.expenses);

  useEffect(() => {
    if (!isLiveAdmin) {
      setHealth(null);
      return;
    }
    let active = true;
    authedFetch('/api/admin/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j) setHealth(j);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isLiveAdmin, refreshKey]);

  const errorRatePct =
    health && health.requests24h > 0
      ? Math.round((health.errors24h / health.requests24h) * 100)
      : 0;
  const alertThreshold = config?.platformControls?.errorRateAlertPct ?? 15;
  const showHealthAlert =
    (isLiveAdmin && health && (!health.supabaseOk || !health.geminiConfigured || errorRatePct >= alertThreshold)) ||
    !config?.geminiConfigured;

  const trendData = isLiveAdmin && overview?.aiDailyTrend?.length ? overview.aiDailyTrend : SAMPLE_PLATFORM_TREND.map((d) => ({ ...d, tts: 0 }));
  const langData = isLiveAdmin && overview?.languageSplit?.length ? overview.languageSplit : SAMPLE_LANGUAGE_SPLIT;
  const isRealData = Boolean(isLiveAdmin && overview);

  const kpis = [
    {
      label: 'Active Stores',
      value: isLiveAdmin ? String(overview?.totalBusinesses ?? '—') : '1 Local + 3 Sample',
      sub: isLiveAdmin ? 'Live Supabase tenants' : workspace.business.name,
      icon: Store,
      tone: 'bg-[#DBEAFE] text-[#0E1322] dark:bg-[#162038] dark:text-[#FBBF24]',
    },
    {
      label: 'Registered Users',
      value: isLiveAdmin ? String(overview?.totalUsers ?? '—') : '4 Preview Profiles',
      sub: 'Owners & cashiers isolated via RLS',
      icon: Users,
      tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    },
    {
      label: isLiveAdmin ? 'Platform Revenue' : 'Local Store Revenue',
      value: formatINRFromPaise(isLiveAdmin ? (overview?.totalRevenuePaise ?? 0) : metrics.revenuePaise),
      sub: isLiveAdmin ? 'Across all active stores' : `${metrics.totalTransactions} confirmed local bill(s)`,
      icon: IndianRupee,
      tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    },
    {
      label: 'AI Health (24h)',
      value: isLiveAdmin && health ? `${health.requests24h} req` : config?.geminiModel || 'gemini-helium',
      sub:
        isLiveAdmin && health
          ? `${errorRatePct}% error rate · ${health.dbLatencyMs}ms DB`
          : config?.geminiConfigured
            ? 'Live API key active'
            : 'Key not set yet',
      icon: Cpu,
      tone:
        showHealthAlert
          ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    },
  ];

  const handleExportExecutivePdf = () => {
    const stores = overview?.businesses || [];
    exportTablePDF({
      filename: 'vyaparvision-executive-report.pdf',
      title: 'VyaparVision AI · Executive Platform Report',
      businessName: 'Platform Administration',
      summary: [
        { label: 'Active Stores', value: String(overview?.totalBusinesses ?? 1) },
        { label: 'Registered Users', value: String(overview?.totalUsers ?? 1) },
        { label: 'Platform Revenue', value: formatPdfMoney(isLiveAdmin ? (overview?.totalRevenuePaise ?? 0) : metrics.revenuePaise) },
        { label: '24h AI Requests', value: String(health?.requests24h ?? 0) },
      ],
      headers: ['Store', 'City', 'Status', 'SKUs', 'Bills', 'Revenue'],
      rightAlignCols: [3, 4, 5],
      rows:
        stores.length > 0
          ? stores.map((b) => [b.name, b.city, b.status.toUpperCase(), b.skus, b.salesCount, formatPdfMoney(b.revenuePaise)])
          : [[workspace.business.name, workspace.business.city || 'Hyderabad', 'ACTIVE', workspace.products.length, workspace.sales.length, formatPdfMoney(metrics.revenuePaise)]],
    });
  };

  return (
    <AdminAccessGuard title="Platform Overview">
      <div className="space-y-6">
        {/* Executive hero strip */}
        <section className="rounded-3xl vv-hero-surface text-white p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-md">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
              <ShieldCheck className="h-4 w-4" />
              <span>{isLiveAdmin ? 'Verified Supabase Platform Admin · Live Telemetry' : 'Admin UI Preview · Read-Only Sample Overview'}</span>
            </div>
            <h2 className="font-display font-extrabold text-2xl lg:text-3xl tracking-tight">
              VyaparVision AI Command Center
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] max-w-2xl">
              Live multi-tenant monitoring across <code className="font-mono text-[#FBBF24]">profiles</code>, <code className="font-mono text-[#FBBF24]">businesses</code>, <code className="font-mono text-[#FBBF24]">sales</code>, <code className="font-mono text-[#FBBF24]">audit_logs</code> &amp; <code className="font-mono text-[#FBBF24]">ai_usage_logs</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link to="/admin/settings" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FBBF24] text-[#090D18] text-xs font-extrabold hover:bg-[#F59E0B]">
              <Megaphone className="h-3.5 w-3.5" />
              <span>Broadcast Notice</span>
            </Link>
            <Link to="/admin/ai-usage" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 border border-white/15 text-white text-xs font-semibold hover:bg-white/20">
              <Cpu className="h-3.5 w-3.5" />
              <span>AI Errors</span>
            </Link>
            <Link to="/admin/activity" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 border border-white/15 text-white text-xs font-semibold hover:bg-white/20">
              <Activity className="h-3.5 w-3.5" />
              <span>Audit Logs</span>
            </Link>
            <button
              type="button"
              onClick={handleExportExecutivePdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 border border-white/15 text-white text-xs font-semibold hover:bg-white/20"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Executive PDF</span>
            </button>
          </div>
        </section>

        {/* Live Health Alert Strip */}
        {showHealthAlert && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 font-semibold">
              <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
              <span>
                {!config?.geminiConfigured
                  ? 'GEMINI_API_KEY is not configured on the server — AI features are using offline fallback.'
                  : `Live AI error rate is ${errorRatePct}% (threshold: ${alertThreshold}%) across ${health?.requests24h ?? 0} requests in 24h.`}
              </span>
            </div>
            <Link to="/admin/ai-usage" className="text-xs font-bold text-amber-900 dark:text-amber-200 underline whitespace-nowrap">
              Inspect telemetry
            </Link>
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">{k.label}</span>
                  <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${k.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div>
                  <p className="font-display font-extrabold text-xl sm:text-2xl text-[#0E1322] dark:text-white tabular-nums truncate">
                    {k.value}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1 truncate">{k.sub}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 p-5 rounded-2xl vv-card space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base">
                  AI Feature Usage {isRealData ? '(Live · Last 7 Days)' : '(Sample Preview)'}
                </h3>
                <p className="text-xs text-[#64748B]">Voice bills, invoice scans, assistant chats &amp; Hindi/Telugu TTS</p>
              </div>
              <Link to="/admin/analytics" className="text-xs font-semibold text-[#2553EB] hover:underline">
                Full analytics
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E5E7EB', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="voiceBills" name="Voice Bills" fill="#0E1322" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="scans" name="Invoice Scans" fill="#3B82F6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="assistant" name="Assistant" fill="#6366F1" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="tts" name="AI Voice (TTS)" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 p-5 rounded-2xl vv-card flex flex-col justify-between">
            <div>
              <h3 className="font-display font-bold text-base">
                Language Split {isRealData ? '(Live)' : '(Sample)'}
              </h3>
              <p className="text-xs text-[#64748B] mb-3">English, Telugu &amp; Hindi adoption</p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={langData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={70} paddingAngle={3} isAnimationActive={false}>
                      {langData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `${Number(val ?? 0)}%`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="space-y-1.5 mt-2">
              {langData.map((l) => (
                <div key={l.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: l.color }} />
                    <span>{l.name}</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums">{l.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Stores Leaderboard (click to open drill-down drawer!) */}
        {isRealData && overview && overview.businesses.length > 0 && (
          <div className="p-5 rounded-2xl vv-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#F59E0B]" />
                <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">Top Stores Leaderboard</h3>
              </div>
              <Link to="/admin/businesses" className="text-xs font-semibold text-[#2553EB] hover:underline">
                View all stores
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#64748B] border-b border-[#E2E5EC] dark:border-[#252D42]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">#</th>
                    <th className="py-2 pr-3 font-semibold">Store</th>
                    <th className="py-2 pr-3 font-semibold">City</th>
                    <th className="py-2 pr-3 font-semibold text-right">SKUs</th>
                    <th className="py-2 pr-3 font-semibold text-right">Bills</th>
                    <th className="py-2 pr-3 font-semibold text-right">Revenue</th>
                    <th className="py-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5EC] dark:divide-[#252D42]">
                  {overview.businesses.slice(0, 6).map((b, i) => (
                    <tr key={b.id} className="hover:bg-[#F5F6F8]/70 dark:hover:bg-white/5">
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#64748B]">{i + 1}</td>
                      <td className="py-2.5 pr-3 font-bold text-[#0E1322] dark:text-white">
                        {b.name}
                        {b.status === 'suspended' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px]">Suspended</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-[#64748B]">{b.city}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{b.skus}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{b.salesCount}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#2553EB]">{formatINRFromPaise(b.revenuePaise)}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerBizId(b.id);
                            setDrawerBizName(b.name);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E1322]/10 dark:bg-white/10 text-[#0E1322] dark:text-[#FBBF24] font-semibold hover:bg-[#2553EB] hover:text-white transition-colors"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Security & Config quick matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl vv-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Supabase Database</span>
              {config?.supabaseConfigured ? (
                <CheckCircle2 className="h-4 w-4 text-[#2553EB]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#F59E0B]" />
              )}
            </div>
            <p className="font-display font-bold text-base">
              {config?.supabaseConfigured ? 'Connected' : 'Pending secrets'}
            </p>
            <p className="text-xs text-[#64748B]">
              {health ? `Verified live ping: ${health.dbLatencyMs}ms` : 'Row Level Security active across all tenant tables.'}
            </p>
          </div>
          <div className="p-5 rounded-2xl vv-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Server-Side Gemini API</span>
              {config?.geminiConfigured ? (
                <CheckCircle2 className="h-4 w-4 text-[#2553EB]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#F59E0B]" />
              )}
            </div>
            <p className="font-display font-bold text-base">
              {config?.geminiConfigured ? 'Live & Proxied' : 'Pending GEMINI_API_KEY'}
            </p>
            <p className="text-xs text-[#64748B]">
              API keys never touch the browser; requests route through Express <code className="font-mono">/api/gemini/*</code>.
            </p>
          </div>
          <div className="p-5 rounded-2xl vv-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Admin Guardrails</span>
              <Lock className="h-4 w-4 text-[#2553EB]" />
            </div>
            <p className="font-display font-bold text-base">Zero hardcoded creds</p>
            <p className="text-xs text-[#64748B]">
              Real admin access enforces <code className="font-mono">platform_admins</code> verification server-side.
            </p>
          </div>
        </div>
      </div>

      <AdminStoreDrawer
        businessId={drawerBizId}
        businessNameHint={drawerBizName}
        isLiveAdmin={isLiveAdmin}
        onClose={() => setDrawerBizId(null)}
        onStatusChanged={() => setRefreshKey((k) => k + 1)}
        onMessageStore={(bizId) => {
          setDrawerBizId(null);
          navigate(`/admin/settings?target=${bizId}`);
        }}
      />
    </AdminAccessGuard>
  );
}

export function AdminUsersPage() {
  const { authMode, user, pushToast } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [refreshKey, setRefreshKey] = useState(0);
  const overview = useAdminOverview(isLiveAdmin, refreshKey);
  const [search, setSearch] = useState('');
  const [pendingAction, setPendingAction] = useState<{ id: string; nextStatus: 'active' | 'suspended'; name: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const sourceUsers = isLiveAdmin && overview
    ? overview.users
    : SAMPLE_USERS.map((u) => ({ ...u, id: '' }));
  const filtered = sourceUsers.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.store.toLowerCase().includes(search.toLowerCase())
  );

  const submitStatusChange = async () => {
    if (!pendingAction || reason.trim().length < 3) {
      pushToast({ variant: 'warning', title: 'Provide a short reason (min 3 chars)' });
      return;
    }
    setBusy(true);
    try {
      const res = await authedFetch('/api/admin/entity-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'user',
          targetId: pendingAction.id,
          status: pendingAction.nextStatus,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ variant: 'error', title: 'Update failed', description: data.error });
        return;
      }
      pushToast({
        variant: 'success',
        title: `User ${pendingAction.nextStatus === 'active' ? 'reactivated' : 'suspended'}`,
        description: `${pendingAction.name} updated and logged to Audit Logs.`,
      });
      setPendingAction(null);
      setReason('');
      setRefreshKey((k) => k + 1);
    } catch {
      pushToast({ variant: 'error', title: 'Network error updating user status' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminAccessGuard title="User Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[180px] w-full sm:w-auto sm:max-w-sm">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users or stores..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <span className="text-xs text-[#64748B] mr-1 hidden sm:inline">
              {isLiveAdmin ? 'Live Supabase directory' : 'Preview directory'}
            </span>
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: 'vyaparvision-admin-users.pdf',
                  title: 'Platform Users Directory (Admin)',
                  businessName: 'VyaparVision AI Platform Admin',
                  summary: [{ label: 'Users Shown', value: String(filtered.length) }],
                  headers: ['Name', 'Email', 'Store', 'Role', 'Language', 'Status'],
                  rows: filtered.map((u) => [u.name, u.email, u.store, u.role, u.lang, u.status]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {pendingAction && (
          <div className="p-4 rounded-2xl vv-card border border-amber-300 dark:border-amber-800 flex flex-wrap items-center gap-3">
            <p className="text-xs font-semibold">
              {pendingAction.nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} <strong>{pendingAction.name}</strong>:
            </p>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required audit reason..."
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={submitStatusChange}
              className="px-3.5 py-1.5 rounded-lg bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB] disabled:opacity-60"
            >
              Confirm
            </button>
            <button type="button" onClick={() => setPendingAction(null)} className="text-xs text-[#64748B]">
              Cancel
            </button>
          </div>
        )}

        <div className="rounded-2xl vv-card overflow-x-auto">
          <table className="w-full min-w-[680px] text-xs sm:text-[13px]">
            <thead>
              <tr className="border-b border-[#E2E5EC] dark:border-[#252D42] text-left text-[#64748B]">
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-3">Store</th>
                <th className="py-3.5 px-3">Role</th>
                <th className="py-3.5 px-3">Language</th>
                <th className="py-3.5 px-3">Status</th>
                {isLiveAdmin && <th className="py-3.5 px-4 text-right no-print">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5EC] dark:divide-[#252D42]">
              {filtered.map((u) => {
                const isActive = u.status === 'Active';
                const isSelf = Boolean(u.id && user?.id === u.id);
                return (
                  <tr key={u.email} className="hover:bg-[#F5F6F8]/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <span className="h-8 w-8 rounded-full bg-[#0E1322] text-[#FBBF24] font-bold text-xs flex items-center justify-center shrink-0">
                          {u.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </span>
                        <div>
                          <p className="font-semibold text-[#0E1322] dark:text-white">{u.name}</p>
                          <p className="text-[11.5px] text-[#64748B] font-mono">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-medium">{u.store}</td>
                    <td className="py-3.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#DBEAFE]/70 dark:bg-[#162038] text-[#0E1322] dark:text-[#FBBF24] text-[11px] font-semibold">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-[#64748B]">{u.lang}</td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          isActive
                            ? 'bg-[#DBEAFE] text-[#0E1322]'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    {isLiveAdmin && (
                      <td className="py-3.5 px-4 text-right no-print">
                        {isSelf ? (
                          <span className="text-[11px] text-[#64748B]">You</span>
                        ) : u.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReason('');
                              setPendingAction({
                                id: u.id,
                                name: u.name,
                                nextStatus: isActive ? 'suspended' : 'active',
                              });
                            }}
                            className={`text-xs font-semibold hover:underline ${isActive ? 'text-[#EF4444]' : 'text-[#2553EB]'}`}
                          >
                            {isActive ? 'Suspend' : 'Reactivate'}
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminBusinessesPage() {
  const { workspace, authMode, user } = useAppStore();
  const navigate = useNavigate();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [refreshKey, setRefreshKey] = useState(0);
  const overview = useAdminOverview(isLiveAdmin, refreshKey);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedBiz, setSelectedBiz] = useState<{ id: string; name: string } | null>(null);

  const invValue = workspace.products
    .filter((p) => !p.isArchived)
    .reduce((sum, p) => sum + p.currentStock * p.purchaseCostPaise, 0);

  const stores =
    isLiveAdmin && overview
      ? overview.businesses.map((b) => ({
          id: b.id,
          name: b.name,
          city: b.city,
          skus: b.skus,
          sales: b.salesCount,
          revenuePaise: b.revenuePaise,
          invValue: b.invValuePaise,
          status: b.status || 'active',
          mode: 'Supabase Cloud',
          isCurrent: b.id === workspace.business.id,
        }))
      : [
          {
            id: workspace.business.id,
            name: workspace.business.name,
            city: workspace.business.city || 'Hyderabad',
            skus: workspace.products.filter((p) => !p.isArchived).length,
            sales: workspace.sales.length,
            revenuePaise: 0,
            invValue,
            status: 'active',
            mode: authMode === 'supabase' ? 'Supabase Cloud' : 'Local Demo Workspace',
            isCurrent: true,
          },
          { id: 'sample-1', name: 'Sri Lakshmi General (Sample)', city: 'Secunderabad', skus: 42, sales: 118, revenuePaise: 6200000, invValue: 4820000, status: 'active', mode: 'Sample Preview', isCurrent: false },
          { id: 'sample-2', name: 'Verma Daily Mart (Sample)', city: 'Hyderabad', skus: 68, sales: 204, revenuePaise: 12450000, invValue: 9150000, status: 'active', mode: 'Sample Preview', isCurrent: false },
        ];

  const filtered = stores.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (!search.trim()) return true;
    return `${s.name} ${s.city}`.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <AdminAccessGuard title="Business Management">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search stores or cities..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              />
            </div>
            <div className="inline-flex rounded-lg bg-white dark:bg-[#111520] border border-[#E2E5EC] dark:border-[#252D42] p-0.5 text-[11px] font-semibold">
              {(['all', 'active', 'suspended'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md capitalize ${
                    statusFilter === st ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: 'vyaparvision-admin-businesses.pdf',
                  title: 'Platform Stores Directory (Admin)',
                  businessName: 'VyaparVision AI Platform Admin',
                  summary: [{ label: 'Total Stores', value: String(filtered.length) }],
                  headers: ['Store Name', 'City', 'Status', 'SKUs', 'Bills', 'Stock Value'],
                  rightAlignCols: [3, 4, 5],
                  rows: filtered.map((s) => [s.name, s.city, s.status.toUpperCase(), s.skus, s.sales, formatPdfMoney(s.invValue)]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Print</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => setSelectedBiz({ id: s.id, name: s.name })}
            className="text-left p-5 rounded-2xl vv-card vv-card-hover space-y-4 hover:border-[#2553EB] transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#0E1322] text-[#FBBF24] flex items-center justify-center shrink-0">
                  <Store className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm sm:text-base truncate">{s.name}</h3>
                  <p className="text-xs text-[#64748B]">{s.city}</p>
                </div>
              </div>
              {s.status === 'suspended' ? (
                <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-[10.5px] font-bold shrink-0">
                  Suspended
                </span>
              ) : s.isCurrent ? (
                <span className="px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[#0E1322] text-[10.5px] font-bold shrink-0">
                  Your store
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E2E5EC] dark:border-[#252D42] text-center">
              <div>
                <p className="text-[10.5px] text-[#64748B]">SKUs</p>
                <p className="font-mono font-bold text-sm tabular-nums">{s.skus}</p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#64748B]">Bills</p>
                <p className="font-mono font-bold text-sm tabular-nums">{s.sales}</p>
              </div>
              <div>
                <p className="text-[10.5px] text-[#64748B]">Stock Val</p>
                <p className="font-mono font-bold text-xs tabular-nums">{formatINRFromPaise(s.invValue)}</p>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#2553EB]">{s.mode}</span>
              <span className="font-bold text-[#0E1322] dark:text-[#FBBF24] inline-flex items-center gap-1">
                <span>Inspect</span>
                <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          </button>
        ))}
        </div>
      </div>

      <AdminStoreDrawer
        businessId={selectedBiz?.id || null}
        businessNameHint={selectedBiz?.name}
        isLiveAdmin={isLiveAdmin}
        onClose={() => setSelectedBiz(null)}
        onStatusChanged={() => setRefreshKey((k) => k + 1)}
        onMessageStore={(bizId) => {
          setSelectedBiz(null);
          navigate(`/admin/settings?target=${bizId}`);
        }}
      />
    </AdminAccessGuard>
  );
}

export function AdminAnalyticsPage() {
  const { authMode, user } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const overview = useAdminOverview(isLiveAdmin);
  const isLive = Boolean(isLiveAdmin && overview);

  const trend = isLive && overview?.aiDailyTrend?.length ? overview.aiDailyTrend : SAMPLE_PLATFORM_TREND.map((d) => ({ ...d, tts: 0 }));
  const totalVoice = trend.reduce((a, d) => a + d.voiceBills, 0);
  const totalScans = trend.reduce((a, d) => a + d.scans, 0);
  const totalTts = trend.reduce((a, d) => a + d.tts, 0);
  const totalAll = Math.max(1, totalVoice + totalScans + totalTts + trend.reduce((a, d) => a + d.assistant, 0));
  const voiceSharePct = Math.round((totalVoice / totalAll) * 100);

  const langSplit = isLive && overview?.languageSplit?.length ? overview.languageSplit : SAMPLE_LANGUAGE_SPLIT;
  const nonEnPct = langSplit
    .filter((l) => !l.name.startsWith('English'))
    .reduce((a, l) => a + l.value, 0);

  const storeRevenueBars = isLive && overview?.businesses?.length
    ? overview.businesses.slice(0, 8).map((b) => ({
        name: b.name.length > 14 ? `${b.name.slice(0, 14)}…` : b.name,
        revenue: Math.round(b.revenuePaise / 100),
      }))
    : [];

  return (
    <AdminAccessGuard title="Platform Analytics">
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#64748B]">
            {isLive ? 'Live 7-day telemetry from Supabase sales, profiles & ai_usage_logs' : 'Preview sample analytics — sign in as live admin for real platform totals'}
          </p>
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${isLive ? 'bg-[#DBEAFE] text-[#0E1322]' : 'bg-amber-100 text-amber-800'}`}>
            {isLive ? 'Live Data' : 'Sample Preview'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-[#DBEAFE] text-[#0E1322] flex items-center justify-center shrink-0">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Voice Billing Share (7d)</p>
              <p className="font-display font-extrabold text-xl tabular-nums">{isLive ? `${voiceSharePct}%` : '61%'}</p>
            </div>
          </div>
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Invoice Scans (7d)</p>
              <p className="font-display font-extrabold text-xl tabular-nums">{isLive ? totalScans : 149}</p>
            </div>
          </div>
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Telugu / Hindi Adoption</p>
              <p className="font-display font-extrabold text-xl tabular-nums">{nonEnPct}% <span className="text-xs font-medium text-[#64748B]">TE / HI</span></p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-6 rounded-2xl vv-card space-y-4">
            <h3 className="font-display font-bold text-base">
              Weekly Multimodal AI Trend {isLive ? '(Live)' : '(Sample Preview)'}
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E5E7EB', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="voiceBills" name="Voice Sales" fill="#0E1322" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="scans" name="Invoice Scans" fill="#3B82F6" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="assistant" name="Assistant" fill="#6366F1" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="tts" name="AI Voice (TTS)" fill="#F59E0B" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 rounded-2xl vv-card space-y-4">
            <h3 className="font-display font-bold text-base">Top Stores by Revenue (₹)</h3>
            {storeRevenueBars.length === 0 ? (
              <p className="py-16 text-center text-xs text-[#64748B]">Sign in as live admin to compare store revenue.</p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={storeRevenueBars} layout="vertical" margin={{ left: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                    <Bar dataKey="revenue" name="Revenue" fill="#2553EB" radius={[0, 5, 5, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminAccessGuard>
  );
}

interface AdminHealthData {
  supabaseOk: boolean;
  dbLatencyMs: number;
  geminiConfigured: boolean;
  geminiModel: string;
  requests24h: number;
  errors24h: number;
  rateLimits24h: number;
  counts: { businesses: number; users: number; sales: number; products: number };
  checkedAt: string;
}

export function AdminAIUsagePage() {
  const { config, authMode, user, pushToast } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [usage, setUsage] = useState<AIUsageSummary | null>(null);
  const [health, setHealth] = useState<AdminHealthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [featureFilter, setFeatureFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [search, setSearch] = useState('');

  const load = async () => {
    setError(null);
    if (!isLiveAdmin) return;
    setLoading(true);
    try {
      const [uRes, hRes] = await Promise.all([
        authedFetch('/api/admin/ai-usage'),
        authedFetch('/api/admin/health'),
      ]);
      if (!uRes.ok) {
        const d = await uRes.json();
        setError(d.error || 'Unauthorized');
        return;
      }
      setUsage(await uRes.json());
      if (hRes.ok) setHealth(await hRes.json());
    } catch {
      setError('Failed to fetch AI usage telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLiveAdmin]);

  const featureOptions = usage
    ? Array.from(new Set(usage.logs.map((l) => l.feature))).sort()
    : [];

  const filteredLogs = usage
    ? usage.logs.filter((l) => {
        if (featureFilter !== 'all' && l.feature !== featureFilter) return false;
        if (statusFilter !== 'all' && l.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            l.feature.toLowerCase().includes(q) ||
            l.model.toLowerCase().includes(q) ||
            (l.errorCode || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
    : [];

  const chartByFeature = usage
    ? Object.values(
        usage.logs.reduce<Record<string, { feature: string; success: number; error: number }>>((acc, l) => {
          if (!acc[l.feature]) acc[l.feature] = { feature: l.feature, success: 0, error: 0 };
          acc[l.feature][l.status] += 1;
          return acc;
        }, {})
      )
    : [];

  const errorCodeCounts = usage
    ? Object.entries(
        usage.logs.reduce<Record<string, number>>((acc, l) => {
          if (l.status === 'error') {
            const code = l.errorCode || 'UNKNOWN';
            acc[code] = (acc[code] || 0) + 1;
          }
          return acc;
        }, {})
      )
    : [];

  const successRate = usage && usage.totalRequests > 0
    ? Math.round((usage.successCount / usage.totalRequests) * 100)
    : 0;

  const exportCsv = () => {
    if (!filteredLogs.length) return;
    const header = 'timestamp,feature,model,status,latency_ms,error_code';
    const rows = filteredLogs.map((l) =>
      [l.timestamp, l.feature, l.model, l.status, l.latencyMs, l.errorCode || ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyaparvision-ai-usage-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ variant: 'success', title: 'CSV exported', description: `${filteredLogs.length} log row(s) downloaded.` });
  };

  return (
    <AdminAccessGuard title="AI Usage Monitoring">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <Sparkles className="h-4 w-4 text-[#2553EB]" />
            <span>
              Configured model: <code className="font-mono font-bold">{config?.geminiModel || 'gemini-helium'}</code>
            </span>
          </div>
          {isLiveAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              {filteredLogs.length > 0 && (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
                >
                  <Download className="h-3.5 w-3.5 text-[#2553EB]" /> Export CSV
                </button>
              )}
              <button
                type="button"
                onClick={load}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          )}
        </div>

        {/* Live System Health Strip */}
        {health && (
          <div className="p-4 rounded-2xl vv-card grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Server className={`h-4 w-4 shrink-0 ${health.supabaseOk ? 'text-[#2553EB]' : 'text-[#EF4444]'}`} />
              <div>
                <p className="text-[#64748B]">Supabase DB</p>
                <p className="font-bold font-mono">{health.supabaseOk ? `Healthy · ${health.dbLatencyMs}ms` : 'Issue detected'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Sparkles className={`h-4 w-4 shrink-0 ${health.geminiConfigured ? 'text-[#2553EB]' : 'text-amber-500'}`} />
              <div>
                <p className="text-[#64748B]">Gemini API</p>
                <p className="font-bold font-mono">{health.geminiConfigured ? 'Configured' : 'Missing Key'}</p>
              </div>
            </div>
            <div>
              <p className="text-[#64748B]">24h Errors / 429 Quota</p>
              <p className="font-bold font-mono">
                <span className={health.errors24h > 0 ? 'text-[#EF4444]' : 'text-[#2553EB]'}>{health.errors24h}</span>
                {' / '}
                <span className={health.rateLimits24h > 0 ? 'text-amber-600' : 'text-[#2553EB]'}>{health.rateLimits24h} quota</span>
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Database Scale</p>
              <p className="font-bold font-mono">
                {health.counts.businesses} shop · {health.counts.sales} bills · {health.counts.products} SKUs
              </p>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-[#EF4444]">{error}</p>}

        {usage ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Total requests</p><p className="text-2xl font-extrabold font-mono">{usage.totalRequests}</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Success rate</p><p className="text-2xl font-extrabold font-mono text-[#2553EB]">{successRate}%</p><p className="text-[11px] text-[#64748B]">{usage.successCount} ok</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Errors</p><p className="text-2xl font-extrabold font-mono text-[#EF4444]">{usage.errorCount}</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Avg latency</p><p className="text-2xl font-extrabold font-mono">{usage.avgLatencyMs}ms</p></div>
            </div>

            {/* Feature chart & error breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 p-5 rounded-2xl vv-card space-y-3">
                <h3 className="font-display font-bold text-sm text-[#0E1322] dark:text-white">Requests by Feature</h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartByFeature}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="feature" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="success" name="Success" fill="#2553EB" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="error" name="Error" fill="#EF4444" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 p-5 rounded-2xl vv-card space-y-3">
                <h3 className="font-display font-bold text-sm text-[#0E1322] dark:text-white">Error Breakdown</h3>
                {errorCodeCounts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#2553EB] font-semibold">
                    Zero errors recorded in recent logs!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {errorCodeCounts.map(([code, count]) => (
                      <div key={code} className="flex items-center justify-between px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs">
                        <span className="font-mono font-bold text-red-700 dark:text-red-300">{code}</span>
                        <span className="font-mono font-bold text-red-800 dark:text-red-200">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search feature, model, or error..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
                />
              </div>
              <select
                value={featureFilter}
                onChange={(e) => setFeatureFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              >
                <option value="all">All features</option>
                {featureOptions.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'error')}
                className="px-3 py-1.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              >
                <option value="all">All statuses</option>
                <option value="success">Success only</option>
                <option value="error">Errors only</option>
              </select>
              <span className="text-xs text-[#64748B] ml-auto">Showing {filteredLogs.length} of {usage.logs.length}</span>
            </div>

            <div className="rounded-2xl vv-card p-4 text-xs divide-y divide-[#E2E5EC] dark:divide-[#252D42]">
              {filteredLogs.length === 0 ? (
                <p className="py-6 text-center text-[#64748B]">No logs match your current filter.</p>
              ) : (
                filteredLogs.map((l) => (
                  <div key={l.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold uppercase ${
                          l.status === 'success'
                            ? 'bg-[#DBEAFE] text-[#0E1322]'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        }`}
                      >
                        {l.status}
                      </span>
                      <span className="font-medium font-mono">{l.feature}</span>
                      <span className="text-[#64748B] font-mono">{l.model}</span>
                      {l.errorCode && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-mono font-bold">
                          {l.errorCode}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[#64748B]">{l.latencyMs}ms · {formatISTDate(l.timestamp)} {formatISTTime(l.timestamp)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Invoice Extraction Endpoint</p>
                <p className="font-mono text-sm font-bold text-[#0E1322] dark:text-[#FBBF24]">/api/gemini/invoice-extract</p>
                <p className="text-xs text-[#64748B]">Zod-validated JSON schema output</p>
              </div>
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Voice Command Parser</p>
                <p className="font-mono text-sm font-bold text-[#0E1322] dark:text-[#FBBF24]">/api/gemini/parse-command</p>
                <p className="text-xs text-[#64748B]">EN / TE / HI conversational corrections</p>
              </div>
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Shelf Audit &amp; Morning Briefing</p>
                <p className="font-mono text-sm font-bold text-[#0E1322] dark:text-[#FBBF24]">/api/gemini/shelf-audit</p>
                <p className="text-xs text-[#64748B]">Vision shelf count + spoken daily updates</p>
              </div>
            </div>
            <div className="p-6 rounded-2xl vv-card text-xs text-[#64748B] leading-relaxed">
              Live request telemetry from <code className="font-mono">/api/admin/ai-usage</code> is protected by Supabase admin verification. Sign in with your verified admin account to view per-request latency logs and error breakdowns.
            </div>
          </div>
        )}
      </div>
    </AdminAccessGuard>
  );
}

export function AdminActivityPage() {
  const { authMode, user, pushToast } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const overview = useAdminOverview(isLiveAdmin);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'ok' | 'warn' | 'info'>('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const logs = isLiveAdmin && overview
    ? overview.auditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        actor: `${l.target_type} · ${l.target_id.slice(0, 14)}`,
        detail: l.reason || 'Recorded in Supabase audit_logs',
        time: `${formatISTDate(l.created_at)} ${formatISTTime(l.created_at)}`,
        severity: (l.action.includes('suspend') ? 'warn' : l.action.includes('broadcast') || l.action.includes('controls') ? 'info' : 'ok') as 'ok' | 'warn' | 'info',
        previousState: l.previous_state || null,
        nextState: l.next_state || null,
      }))
    : SAMPLE_AUDIT_LOGS.map((l) => ({ ...l, previousState: null as Record<string, unknown> | null, nextState: null as Record<string, unknown> | null }));

  const actionTypes = Array.from(new Set(logs.map((l) => l.action))).sort();

  const filtered = logs.filter((l) => {
    if (severityFilter !== 'all' && l.severity !== severityFilter) return false;
    if (actionFilter !== 'all' && l.action !== actionFilter) return false;
    if (!search.trim()) return true;
    return `${l.action} ${l.actor} ${l.detail}`.toLowerCase().includes(search.toLowerCase());
  });

  const downloadFile = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header = 'time,action,target,detail,severity';
    const rows = filtered.map((l) =>
      [l.time, l.action, l.actor, l.detail, l.severity].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
    );
    downloadFile([header, ...rows].join('\n'), 'text/csv;charset=utf-8;', 'vyaparvision-audit-logs.csv');
    pushToast({ variant: 'success', title: 'Audit CSV exported', description: `${filtered.length} event(s) downloaded.` });
  };

  const handleExportJson = () => {
    downloadFile(JSON.stringify(filtered, null, 2), 'application/json', 'vyaparvision-audit-logs.json');
    pushToast({ variant: 'success', title: 'Audit JSON exported', description: `${filtered.length} event(s) downloaded.` });
  };

  return (
    <AdminAccessGuard title="Activity & Audit Logs">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search audit events..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
            >
              <option value="all">All actions</option>
              {actionTypes.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'ok' | 'warn' | 'info')}
              className="px-2.5 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
            >
              <option value="all">All levels</option>
              <option value="ok">OK</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <Download className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <Download className="h-3.5 w-3.5 text-[#6366F1]" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: 'vyaparvision-admin-audit-logs.pdf',
                  title: 'Platform Activity & Audit Logs',
                  businessName: 'VyaparVision AI Platform Admin',
                  summary: [{ label: 'Log Entries', value: String(filtered.length) }],
                  headers: ['Time', 'Action', 'Target', 'Detail', 'Level'],
                  rows: filtered.map((l) => [l.time, l.action, l.actor, l.detail, l.severity.toUpperCase()]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>PDF</span>
            </button>
          </div>
        </div>
        <div className="rounded-2xl vv-card divide-y divide-[#E2E5EC] dark:divide-[#252D42]">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#64748B]">No audit log entries match your filters.</p>
          ) : (
            filtered.map((l) => {
              const hasDiff = Boolean(l.previousState || l.nextState);
              const isOpen = expandedId === l.id;
              return (
                <div key={l.id} className="p-4 space-y-2 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                          l.severity === 'ok'
                            ? 'bg-[#DBEAFE] text-[#0E1322]'
                            : l.severity === 'warn'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        <Activity className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-semibold text-[#0E1322] dark:text-white">
                          {l.action} <span className="text-xs font-normal text-[#64748B]">· {l.actor}</span>
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">{l.detail}</p>
                        {hasDiff && (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : l.id)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2553EB] hover:underline"
                          >
                            {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            <span>{isOpen ? 'Hide state diff' : 'View before / after diff'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#64748B] whitespace-nowrap">{l.time}</span>
                  </div>
                  {isOpen && hasDiff && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pl-11">
                      <div className="rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-red-700 mb-1">Before</p>
                        <pre className="text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">{JSON.stringify(l.previousState || {}, null, 2)}</pre>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-emerald-700 mb-1">After</p>
                        <pre className="text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">{JSON.stringify(l.nextState || {}, null, 2)}</pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminSettingsPage() {
  const { config, authMode, user, pushToast } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [refreshKey, setRefreshKey] = useState(0);
  const overview = useAdminOverview(isLiveAdmin, refreshKey);

  // Pre-fill target store when navigating from Store Drill-Down Drawer (?target=<id>)
  const initialTarget = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('target') || 'all' : 'all';
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bSeverity, setBSeverity] = useState<'info' | 'warning' | 'success' | 'danger'>('info');
  const [bTarget, setBTarget] = useState<string>(initialTarget);
  const [sending, setSending] = useState(false);

  // Platform Controls (Maintenance Banner + AI Feature Switches + Alert Thresholds)
  const [bannerEnabled, setBannerEnabled] = useState(Boolean(config?.maintenanceBanner?.enabled));
  const [bannerMsg, setBannerMsg] = useState(config?.maintenanceBanner?.message || '');
  const [bannerSeverity, setBannerSeverity] = useState<'info' | 'warning' | 'danger'>(config?.maintenanceBanner?.severity || 'info');
  const [aiFeatures, setAiFeatures] = useState({
    voiceBilling: config?.platformControls?.aiFeatures?.voiceBilling ?? true,
    invoiceScanner: config?.platformControls?.aiFeatures?.invoiceScanner ?? true,
    assistantChat: config?.platformControls?.aiFeatures?.assistantChat ?? true,
    shelfAudit: config?.platformControls?.aiFeatures?.shelfAudit ?? true,
    cloudTts: config?.platformControls?.aiFeatures?.cloudTts ?? true,
  });
  const [dailyAiSoftLimit, setDailyAiSoftLimit] = useState(config?.platformControls?.dailyAiSoftLimit ?? 500);
  const [errorRateAlertPct, setErrorRateAlertPct] = useState(config?.platformControls?.errorRateAlertPct ?? 15);
  const [savingControls, setSavingControls] = useState(false);

  useEffect(() => {
    if (config?.maintenanceBanner) {
      setBannerEnabled(config.maintenanceBanner.enabled);
      setBannerMsg(config.maintenanceBanner.message);
      setBannerSeverity(config.maintenanceBanner.severity);
    }
    if (config?.platformControls) {
      setAiFeatures(config.platformControls.aiFeatures);
      setDailyAiSoftLimit(config.platformControls.dailyAiSoftLimit);
      setErrorRateAlertPct(config.platformControls.errorRateAlertPct);
    }
  }, [config]);

  const handleSaveControls = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingControls(true);
    try {
      const res = await authedFetch('/api/admin/platform-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          maintenanceBanner: {
            enabled: bannerEnabled,
            message: bannerMsg.trim(),
            severity: bannerSeverity,
          },
          aiFeatures,
          dailyAiSoftLimit: Number(dailyAiSoftLimit) || 500,
          errorRateAlertPct: Number(errorRateAlertPct) || 15,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ variant: 'error', title: 'Save failed', description: data.error });
        return;
      }
      setRefreshKey((k) => k + 1);
      // Update global config cache in store so AppShell banner reflects immediately
      useAppStore.setState((s) => ({
        config: s.config
          ? {
              ...s.config,
              maintenanceBanner: {
                enabled: bannerEnabled,
                message: bannerMsg.trim(),
                severity: bannerSeverity,
              },
              platformControls: data.platformControls,
            }
          : s.config,
      }));
      pushToast({
        variant: 'success',
        title: 'Platform controls saved',
        description: bannerEnabled ? 'Maintenance banner is now live for all shops.' : 'AI feature switches & thresholds updated.',
      });
    } catch {
      pushToast({ variant: 'error', title: 'Network error saving platform controls' });
    } finally {
      setSavingControls(false);
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMessage.trim()) return;
    setSending(true);
    try {
      const res = await authedFetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: bTitle.trim(),
          message: bMessage.trim(),
          severity: bSeverity,
          targetBusinessId: bTarget === 'all' ? undefined : bTarget,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ variant: 'error', title: 'Broadcast failed', description: data.error });
        return;
      }
      setBTitle('');
      setBMessage('');
      setRefreshKey((k) => k + 1);
      pushToast({
        variant: 'success',
        title: 'Announcement sent',
        description: `Delivered to ${data.deliveredCount} store${data.deliveredCount > 1 ? 's' : ''} and logged to Audit Logs.`,
      });
    } catch {
      pushToast({ variant: 'error', title: 'Network error sending announcement' });
    } finally {
      setSending(false);
    }
  };

  const sentAnnouncements = (overview?.auditLogs || []).filter((l) => l.action === 'admin_broadcast').slice(0, 6);

  const checks = [
    { label: 'SUPABASE_URL', ok: Boolean(config?.supabaseConfigured), desc: 'PostgreSQL + Auth + Storage endpoint' },
    { label: 'SUPABASE_PUBLISHABLE_KEY', ok: Boolean(config?.supabaseConfigured), desc: 'Browser-safe anon/publishable key' },
    { label: 'GEMINI_API_KEY', ok: Boolean(config?.geminiConfigured), desc: 'Server-only key for voice, scanner, assistant & TTS' },
    { label: 'Default Timezone', ok: true, desc: 'Asia/Kolkata (IST) with integer-paise arithmetic' },
  ];

  const aiToggleLabels: Array<{ key: keyof typeof aiFeatures; label: string; desc: string }> = [
    { key: 'voiceBilling', label: 'Smart Counter Voice Billing', desc: 'Multilingual voice & text draft billing' },
    { key: 'invoiceScanner', label: 'AI Invoice Scanner', desc: 'PDF/Photo wholesaler bill extraction' },
    { key: 'assistantChat', label: 'Vyapar Assistant Chat', desc: 'Live store Q&A with grounded offline fallback' },
    { key: 'shelfAudit', label: 'Photo-to-Shelf Audit', desc: 'Camera shelf counting & variance detection' },
    { key: 'cloudTts', label: 'Hindi / Telugu AI Voice (TTS)', desc: 'Natural spoken Morning Briefing & replies' },
  ];

  return (
    <AdminAccessGuard title="Platform Controls & Settings">
      <div className="space-y-5 max-w-3xl">
        {/* Global Maintenance Banner + AI Feature Flags + Alert Thresholds */}
        <form onSubmit={handleSaveControls} className="p-6 rounded-2xl vv-card space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0E1322] text-[#FBBF24] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Platform Controls &amp; Feature Flags</h2>
              <p className="text-xs text-[#64748B]">Control the global maintenance banner, AI modules &amp; health alerts</p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E2E5EC] dark:border-[#252D42] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#0E1322] dark:text-white">Global Maintenance Banner</p>
                <p className="text-xs text-[#64748B]">Displayed live at the top of every shopkeeper screen</p>
              </div>
              <input
                type="checkbox"
                checked={bannerEnabled}
                onChange={(e) => setBannerEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#2553EB]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                value={bannerMsg}
                onChange={(e) => setBannerMsg(e.target.value)}
                placeholder="e.g. Scheduled maintenance tonight 11:30 PM – 12:00 AM IST"
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              />
              <select
                value={bannerSeverity}
                onChange={(e) => setBannerSeverity(e.target.value as 'info' | 'warning' | 'danger')}
                className="px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="danger">Critical</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">AI Module Feature Flags</p>
            <div className="divide-y divide-[#E2E5EC] dark:divide-[#252D42] rounded-xl border border-[#E2E5EC] dark:border-[#252D42] px-3.5">
              {aiToggleLabels.map((f) => (
                <label key={f.key} className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs sm:text-sm font-semibold">{f.label}</p>
                    <p className="text-[11px] text-[#64748B]">{f.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={aiFeatures[f.key]}
                    onChange={(e) => setAiFeatures((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                    className="h-4.5 w-4.5 accent-[#2553EB]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#64748B]">Daily AI Soft Quota Alert (requests/day)</label>
              <input
                type="number"
                min={10}
                max={100000}
                value={dailyAiSoftLimit}
                onChange={(e) => setDailyAiSoftLimit(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-transparent text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#64748B]">Error Rate Alert Threshold (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={errorRateAlertPct}
                onChange={(e) => setErrorRateAlertPct(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-transparent text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isLiveAdmin || savingControls}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2553EB] text-white text-xs font-bold hover:bg-[#0E1322] disabled:opacity-50"
          >
            <span>{savingControls ? 'Saving...' : isLiveAdmin ? 'Save Platform Controls' : 'Requires live admin login'}</span>
          </button>
        </form>

        {/* Broadcast Announcement Composer */}
        <form onSubmit={sendBroadcast} className="p-6 rounded-2xl vv-card space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0E1322] text-[#FBBF24] flex items-center justify-center shrink-0">
              <Megaphone className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Broadcast Announcement</h2>
              <p className="text-xs text-[#64748B]">Send an in-app notification directly to shopkeepers</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              value={bTitle}
              onChange={(e) => setBTitle(e.target.value)}
              placeholder="Announcement title"
              className="px-3.5 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-transparent text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={bSeverity}
                onChange={(e) => setBSeverity(e.target.value as 'info' | 'warning' | 'success' | 'danger')}
                className="px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              >
                <option value="info">Info</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
                <option value="danger">Alert</option>
              </select>
              <select
                value={bTarget}
                onChange={(e) => setBTarget(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
              >
                <option value="all">All active shops</option>
                {(overview?.businesses || []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            required
            rows={3}
            value={bMessage}
            onChange={(e) => setBMessage(e.target.value)}
            placeholder="Write your message for shopkeepers (feature update, maintenance notice, festival tip...)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-transparent text-sm"
          />

          <button
            type="submit"
            disabled={!isLiveAdmin || sending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB] disabled:opacity-50"
          >
            <Megaphone className="h-3.5 w-3.5 text-[#FBBF24]" />
            <span>{sending ? 'Sending...' : isLiveAdmin ? 'Send Announcement' : 'Requires live admin login'}</span>
          </button>

          {sentAnnouncements.length > 0 && (
            <div className="pt-3 border-t border-[#E2E5EC] dark:border-[#252D42] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Recent Sent History</p>
              {sentAnnouncements.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">{a.reason}</span>
                  <span className="font-mono text-[#64748B] whitespace-nowrap">{formatISTDate(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="p-6 rounded-2xl vv-card space-y-4">
          <h2 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">Runtime Environment Checklist</h2>
          <div className="divide-y divide-[#E2E5EC] dark:divide-[#252D42]">
            {checks.map((c) => (
              <div key={c.label} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-xs sm:text-sm font-bold">{c.label}</p>
                  <p className="text-xs text-[#64748B]">{c.desc}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    c.ok ? 'bg-[#DBEAFE] text-[#0E1322]' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {c.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                  {c.ok ? 'Ready' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl vv-card space-y-3">
          <h3 className="font-display font-bold text-base text-[#0E1322] dark:text-white">
            How to Grant Your First Live Admin User
          </h3>
          <ol className="list-decimal list-inside text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] space-y-2 leading-relaxed">
            <li>Configure Supabase &amp; Gemini secrets in AI Studio <strong>Settings → Secrets</strong>.</li>
            <li>Run <code className="font-mono">supabase/migrations/0001_initial_schema.sql</code> in the Supabase SQL Editor.</li>
            <li>Sign up normally inside the app so your account exists in <code className="font-mono">auth.users</code>.</li>
            <li>Promote your email via the one-time SQL insert documented in <code className="font-mono">supabase/README.md</code> into <code className="font-mono">public.platform_admins</code>.</li>
          </ol>
        </div>
      </div>
    </AdminAccessGuard>
  );
}
