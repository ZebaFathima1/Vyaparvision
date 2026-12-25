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
import { AdminShell } from '../components/AdminShell';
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
    created_at: string;
  }>;
}

function useAdminOverview(isLiveAdmin: boolean) {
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
  }, [isLiveAdmin]);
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
  { name: 'English', value: 46, color: '#073C32' },
  { name: 'Telugu (తెలుగు)', value: 34, color: '#10B981' },
  { name: 'Hindi (हिन्दी)', value: 20, color: '#D8F69B' },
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
      <div className="w-full max-w-lg rounded-3xl bg-[#052C25]/92 backdrop-blur border border-white/15 p-7 sm:p-9 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo inverted size="lg" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold text-[#D8F69B]">
            <Lock className="h-3 w-3" />
            {isLiveAdmin ? 'Admin Verified' : 'Restricted'}
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
            Platform Admin Console
          </h1>
          <p className="text-xs sm:text-sm text-[#A7C4BB] leading-relaxed">
            Monitor registered stores, AI usage latency, language adoption, and immutable security audit logs.
          </p>
        </div>

        {/* Clear security status box */}
        <div className="rounded-2xl bg-white/8 border border-white/12 p-4 text-xs space-y-2">
          <div className="flex items-start gap-2.5 text-[#FDE68A]">
            {isLiveAdmin ? (
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#10B981]" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <p className={`font-semibold ${isLiveAdmin ? 'text-[#D1FAE5]' : ''}`}>
              {isLiveAdmin
                ? 'Your account is verified as a Platform Administrator'
                : 'Live admin access requires verified Supabase role'}
            </p>
          </div>
          <p className="text-[#DCEBE6] leading-relaxed">
            {isLiveAdmin
              ? 'You can now open the live Admin Console with full real-time Supabase metrics, stores, users, and AI usage logs.'
              : 'For security, nobody can self-create an admin account on this page. Sign up normally first, then promote your email in Supabase using the SQL steps in '}
            {!isLiveAdmin && <code className="font-mono text-[#D8F69B]">supabase/README.md</code>}
            {!isLiveAdmin && '.'}
          </p>
          <p className="text-[#8EB3A8] font-mono text-[11px]">
            Account: {user?.email || 'unauthenticated'} ({user?.role || 'none'}) · Supabase: {config?.supabaseConfigured ? 'configured' : 'not configured'}
          </p>
        </div>

        {/* Clear action choices */}
        <div className="flex flex-col gap-2.5">
          {isLiveAdmin ? (
            <button
              type="button"
              onClick={() => navigate('/admin/dashboard')}
              className="w-full py-3 px-4 rounded-xl bg-[#10B981] text-[#052C25] text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#34D399] transition-colors shadow-lg"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Open Live Admin Console</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              <Link
                to="/login?next=/admin/dashboard"
                className="w-full py-3 px-4 rounded-xl bg-[#D8F69B] text-[#052C25] text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#c8ee7a] transition-colors shadow-lg"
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
            className="w-full py-2 text-center text-xs text-[#DCEBE6] hover:text-[#D8F69B] hover:underline transition-colors"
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
          <h2 className="font-display font-extrabold text-xl text-[#073C32] dark:text-white">403 — Access Denied</h2>
          <p className="text-sm text-[#64748B] leading-relaxed">
            Administrator role verification is required to view live platform metrics, user accounts, and audit logs.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAdminPreviewMode(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D8F69B] text-[#052C25] text-xs font-extrabold hover:bg-[#c8ee7a] transition-colors"
            >
              <Eye className="h-4 w-4" />
              <span>Open Demo UI Preview</span>
            </button>
            <Link
              to="/admin/login"
              className="px-5 py-2.5 rounded-xl bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669] transition-colors"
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
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const overview = useAdminOverview(isLiveAdmin);
  const metrics = computeBusinessMetrics(workspace, workspace.sales, workspace.expenses);

  const kpis = [
    {
      label: 'Active Stores',
      value: isLiveAdmin ? String(overview?.totalBusinesses ?? '—') : '1 Local + 3 Sample',
      sub: isLiveAdmin ? 'Live Supabase tenants' : workspace.business.name,
      icon: Store,
      tone: 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]',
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
      label: 'AI Model Alias',
      value: config?.geminiModel || 'gemini-helium',
      sub: config?.geminiConfigured ? 'Live API key active' : 'Key not set yet',
      icon: Cpu,
      tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    },
  ];

  return (
    <AdminAccessGuard title="Platform Overview">
      <div className="space-y-6">
        {/* Executive hero strip */}
        <section className="rounded-3xl vv-hero-surface text-white p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-md">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#D8F69B]">
              <ShieldCheck className="h-4 w-4" />
              <span>{isLiveAdmin ? 'Verified Supabase Platform Admin' : 'Admin UI Preview · Read-Only Sample Overview'}</span>
            </div>
            <h2 className="font-display font-extrabold text-2xl lg:text-3xl tracking-tight">
              VyaparVision AI Health &amp; Activity
            </h2>
            <p className="text-xs sm:text-sm text-[#DCEBE6] max-w-2xl">
              Live database tables include <code className="font-mono text-[#D8F69B]">profiles</code>, <code className="font-mono text-[#D8F69B]">businesses</code>, <code className="font-mono text-[#D8F69B]">sales</code>, and <code className="font-mono text-[#D8F69B]">ai_usage_logs</code> protected with Row Level Security.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/admin/ai-usage"
              className="px-4 py-2.5 rounded-xl bg-[#D8F69B] text-[#052C25] text-xs font-extrabold hover:bg-[#c8ee7a] transition-colors"
            >
              Inspect AI Usage
            </Link>
            <Link
              to="/admin/settings"
              className="px-4 py-2.5 rounded-xl bg-white/12 border border-white/15 text-white text-xs font-semibold hover:bg-white/20 transition-colors"
            >
              Check Setup Status
            </Link>
          </div>
        </section>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="p-5 rounded-2xl vv-card vv-card-hover flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#64748B] dark:text-[#9CB3AA]">{k.label}</span>
                  <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${k.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div>
                  <p className="font-display font-extrabold text-xl sm:text-2xl text-[#073C32] dark:text-white tabular-nums truncate">
                    {k.value}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#9CB3AA] mt-1 truncate">{k.sub}</p>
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
                <h3 className="font-display font-bold text-base">AI Feature Usage (Sample Preview)</h3>
                <p className="text-xs text-[#64748B]">Invoice scans, voice billing drafts &amp; assistant queries</p>
              </div>
              <Link to="/admin/analytics" className="text-xs font-semibold text-[#059669] hover:underline">
                Full analytics
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={SAMPLE_PLATFORM_TREND}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E5E7EB', fontSize: 12 }} />
                  <Bar dataKey="voiceBills" name="Voice Bills" fill="#073C32" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="scans" name="Invoice Scans" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="assistant" name="AI Assistant" fill="#6366F1" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 p-5 rounded-2xl vv-card flex flex-col justify-between">
            <div>
              <h3 className="font-display font-bold text-base">Language Split (Sample)</h3>
              <p className="text-xs text-[#64748B] mb-3">English, Telugu &amp; Hindi adoption</p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={SAMPLE_LANGUAGE_SPLIT} dataKey="value" nameKey="name" innerRadius={42} outerRadius={70} paddingAngle={3} isAnimationActive={false}>
                      {SAMPLE_LANGUAGE_SPLIT.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `${Number(val ?? 0)}%`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="space-y-1.5 mt-2">
              {SAMPLE_LANGUAGE_SPLIT.map((l) => (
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

        {/* Security & Config quick matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl vv-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Supabase Database</span>
              {config?.supabaseConfigured ? (
                <CheckCircle2 className="h-4 w-4 text-[#059669]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#F59E0B]" />
              )}
            </div>
            <p className="font-display font-bold text-base">
              {config?.supabaseConfigured ? 'Connected' : 'Pending secrets'}
            </p>
            <p className="text-xs text-[#64748B]">
              24-table migration with Row Level Security ready in <code className="font-mono">supabase/migrations/</code>.
            </p>
          </div>
          <div className="p-5 rounded-2xl vv-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">Server-Side Gemini API</span>
              {config?.geminiConfigured ? (
                <CheckCircle2 className="h-4 w-4 text-[#059669]" />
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
              <Lock className="h-4 w-4 text-[#059669]" />
            </div>
            <p className="font-display font-bold text-base">Zero hardcoded creds</p>
            <p className="text-xs text-[#64748B]">
              Real admin access enforces <code className="font-mono">platform_admins</code> verification server-side.
            </p>
          </div>
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminUsersPage() {
  const { authMode, user } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const overview = useAdminOverview(isLiveAdmin);
  const [search, setSearch] = useState('');
  const sourceUsers = isLiveAdmin && overview ? overview.users : SAMPLE_USERS;
  const filtered = sourceUsers.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.store.toLowerCase().includes(search.toLowerCase())
  );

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
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <span className="text-xs text-[#64748B] mr-1 hidden sm:inline">Preview directory</span>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl vv-card overflow-x-auto">
          <table className="w-full min-w-[600px] text-xs sm:text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E9E4] dark:border-[#243D35] text-left text-[#64748B]">
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-3">Store</th>
                <th className="py-3.5 px-3">Role</th>
                <th className="py-3.5 px-3">Language</th>
                <th className="py-3.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
              {filtered.map((u) => (
                <tr key={u.email} className="hover:bg-[#F6F7F2]/60 dark:hover:bg-white/5 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <span className="h-8 w-8 rounded-full bg-[#073C32] text-[#D8F69B] font-bold text-xs flex items-center justify-center shrink-0">
                        {u.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                      </span>
                      <div>
                        <p className="font-semibold text-[#073C32] dark:text-white">{u.name}</p>
                        <p className="text-[11.5px] text-[#64748B] font-mono">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 font-medium">{u.store}</td>
                  <td className="py-3.5 px-3">
                    <span className="px-2 py-0.5 rounded-md bg-[#D1FAE5]/70 dark:bg-[#0D3D31] text-[#073C32] dark:text-[#D8F69B] text-[11px] font-semibold">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-[#64748B]">{u.lang}</td>
                  <td className="py-3.5 px-4 text-right">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[11px] font-semibold text-[#476058] dark:text-[#DCEBE6]">
                      {u.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminBusinessesPage() {
  const { workspace, authMode, user } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const overview = useAdminOverview(isLiveAdmin);
  const invValue = workspace.products
    .filter((p) => !p.isArchived)
    .reduce((sum, p) => sum + p.currentStock * p.purchaseCostPaise, 0);

  const stores =
    isLiveAdmin && overview
      ? overview.businesses.map((b) => ({
          name: b.name,
          city: b.city,
          skus: b.skus,
          sales: b.salesCount,
          invValue: b.invValuePaise,
          mode: 'Supabase Cloud',
          isCurrent: b.id === workspace.business.id,
        }))
      : [
          {
            name: workspace.business.name,
            city: workspace.business.city || 'Hyderabad',
            skus: workspace.products.filter((p) => !p.isArchived).length,
            sales: workspace.sales.length,
            invValue,
            mode: authMode === 'supabase' ? 'Supabase Cloud' : 'Local Demo Workspace',
            isCurrent: true,
          },
          { name: 'Sri Lakshmi General (Sample)', city: 'Secunderabad', skus: 42, sales: 118, invValue: 4820000, mode: 'Sample Preview', isCurrent: false },
          { name: 'Verma Daily Mart (Sample)', city: 'Hyderabad', skus: 68, sales: 204, invValue: 9150000, mode: 'Sample Preview', isCurrent: false },
        ];

  return (
    <AdminAccessGuard title="Business Management">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <p className="text-xs text-[#64748B]">Registered &amp; preview stores isolated via Row Level Security</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: 'vyaparvision-admin-businesses.pdf',
                  title: 'Platform Stores Directory (Admin)',
                  businessName: 'VyaparVision AI Platform Admin',
                  summary: [{ label: 'Total Stores', value: String(stores.length) }],
                  headers: ['Store Name', 'City', 'SKUs', 'Bills', 'Stock Value', 'Mode'],
                  rightAlignCols: [2, 3, 4],
                  rows: stores.map((s) => [s.name, s.city, s.skus, s.sales, formatPdfMoney(s.invValue), s.mode]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {stores.map((s) => (
          <div key={s.name} className="p-5 rounded-2xl vv-card vv-card-hover space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#073C32] text-[#D8F69B] flex items-center justify-center shrink-0">
                  <Store className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm sm:text-base truncate">{s.name}</h3>
                  <p className="text-xs text-[#64748B]">{s.city}</p>
                </div>
              </div>
              {s.isCurrent && (
                <span className="px-2 py-0.5 rounded-md bg-[#D1FAE5] text-[#073C32] text-[10.5px] font-bold shrink-0">
                  Your store
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E4E9E4] dark:border-[#243D35] text-center">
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
            <p className="text-[11px] font-medium text-[#059669]">{s.mode}</p>
          </div>
        ))}
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminAnalyticsPage() {
  return (
    <AdminAccessGuard title="Platform Analytics">
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-[#D1FAE5] text-[#073C32] flex items-center justify-center shrink-0">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Voice Billing Share</p>
              <p className="font-display font-extrabold text-xl tabular-nums">61% <span className="text-xs font-medium text-[#64748B]">(sample)</span></p>
            </div>
          </div>
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Invoice Scan Adoption</p>
              <p className="font-display font-extrabold text-xl tabular-nums">149 <span className="text-xs font-medium text-[#64748B]">bills/wk</span></p>
            </div>
          </div>
          <div className="p-5 rounded-2xl vv-card flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Multilingual Queries</p>
              <p className="font-display font-extrabold text-xl tabular-nums">54% <span className="text-xs font-medium text-[#64748B]">TE / HI</span></p>
            </div>
          </div>
        </div>

        <div className="p-6 rounded-2xl vv-card space-y-4">
          <h3 className="font-display font-bold text-base">Weekly Multimodal Usage Trend (Sample Preview)</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={SAMPLE_PLATFORM_TREND}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E5E7EB', fontSize: 12 }} />
                <Bar dataKey="voiceBills" name="Voice Sales" fill="#073C32" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="scans" name="Invoice Scans" fill="#10B981" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="assistant" name="Assistant Chats" fill="#6366F1" radius={[5, 5, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminAIUsagePage() {
  const { config, authMode, user } = useAppStore();
  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';
  const [usage, setUsage] = useState<AIUsageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    if (!isLiveAdmin) return;
    try {
      const res = await authedFetch('/api/admin/ai-usage');
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'Unauthorized');
        return;
      }
      setUsage(await res.json());
    } catch {
      setError('Failed to fetch AI usage telemetry.');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLiveAdmin]);

  return (
    <AdminAccessGuard title="AI Usage Monitoring">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <Sparkles className="h-4 w-4 text-[#059669]" />
            <span>
              Configured model: <code className="font-mono font-bold">{config?.geminiModel || 'gemini-helium'}</code>
            </span>
          </div>
          {isLiveAdmin && (
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E4E9E4] bg-white dark:bg-[#13241F] text-xs font-semibold">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          )}
        </div>

        {error && <p className="text-xs text-[#EF4444]">{error}</p>}

        {usage ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Total requests</p><p className="text-2xl font-extrabold font-mono">{usage.totalRequests}</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Success</p><p className="text-2xl font-extrabold font-mono text-[#059669]">{usage.successCount}</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Errors</p><p className="text-2xl font-extrabold font-mono text-[#EF4444]">{usage.errorCount}</p></div>
              <div className="p-4 rounded-2xl vv-card"><p className="text-xs text-[#64748B]">Avg latency</p><p className="text-2xl font-extrabold font-mono">{usage.avgLatencyMs}ms</p></div>
            </div>
            <div className="rounded-2xl vv-card p-4 text-xs divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
              {usage.logs.map((l) => (
                <div key={l.id} className="py-2.5 flex justify-between gap-4">
                  <span className="font-medium">{l.feature} · {l.model}</span>
                  <span className="font-mono text-[#64748B]">{l.status} · {l.latencyMs}ms · {formatISTDate(l.timestamp)} {formatISTTime(l.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Invoice Extraction Endpoint</p>
                <p className="font-mono text-sm font-bold text-[#073C32] dark:text-[#D8F69B]">/api/gemini/invoice-extract</p>
                <p className="text-xs text-[#64748B]">Zod-validated JSON schema output</p>
              </div>
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Voice Command Parser</p>
                <p className="font-mono text-sm font-bold text-[#073C32] dark:text-[#D8F69B]">/api/gemini/parse-command</p>
                <p className="text-xs text-[#64748B]">EN / TE / HI conversational corrections</p>
              </div>
              <div className="p-5 rounded-2xl vv-card space-y-1">
                <p className="text-xs text-[#64748B]">Assistant Function Calling</p>
                <p className="font-mono text-sm font-bold text-[#073C32] dark:text-[#D8F69B]">/api/gemini/assistant</p>
                <p className="text-xs text-[#64748B]">10+ read-only grounded business tools</p>
              </div>
            </div>
            <div className="p-6 rounded-2xl vv-card text-xs text-[#64748B] leading-relaxed">
              Live request telemetry from <code className="font-mono">/api/admin/ai-usage</code> is protected by Supabase admin verification. Configure <code className="font-mono">GEMINI_API_KEY</code> and Supabase secrets to inspect real per-request token latency logs.
            </div>
          </div>
        )}
      </div>
    </AdminAccessGuard>
  );
}

export function AdminActivityPage() {
  return (
    <AdminAccessGuard title="Activity & Audit Logs">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <p className="text-xs text-[#64748B]">Immutable platform security &amp; activity trail</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportTablePDF({
                  filename: 'vyaparvision-admin-audit-logs.pdf',
                  title: 'Platform Activity & Audit Logs',
                  businessName: 'VyaparVision AI Platform Admin',
                  summary: [{ label: 'Log Entries', value: String(SAMPLE_AUDIT_LOGS.length) }],
                  headers: ['Time', 'Action', 'Actor', 'Detail', 'Level'],
                  rows: SAMPLE_AUDIT_LOGS.map((l) => [l.time, l.action, l.actor, l.detail, l.severity.toUpperCase()]),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>
        <div className="rounded-2xl vv-card divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
        {SAMPLE_AUDIT_LOGS.map((l) => (
          <div key={l.id} className="p-4 flex flex-wrap items-start justify-between gap-3 text-sm">
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                  l.severity === 'ok'
                    ? 'bg-[#D1FAE5] text-[#073C32]'
                    : l.severity === 'warn'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                <Activity className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-[#073C32] dark:text-white">
                  {l.action} <span className="text-xs font-normal text-[#64748B]">· {l.actor}</span>
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">{l.detail}</p>
              </div>
            </div>
            <span className="font-mono text-xs text-[#64748B] whitespace-nowrap">{l.time}</span>
          </div>
        ))}
        </div>
      </div>
    </AdminAccessGuard>
  );
}

export function AdminSettingsPage() {
  const { config } = useAppStore();

  const checks = [
    { label: 'SUPABASE_URL', ok: Boolean(config?.supabaseConfigured), desc: 'PostgreSQL + Auth + Storage endpoint' },
    { label: 'SUPABASE_PUBLISHABLE_KEY', ok: Boolean(config?.supabaseConfigured), desc: 'Browser-safe anon/publishable key' },
    { label: 'GEMINI_API_KEY', ok: Boolean(config?.geminiConfigured), desc: 'Server-only key for voice, scanner & assistant' },
    { label: 'Default Timezone', ok: true, desc: 'Asia/Kolkata (IST) with integer-paise arithmetic' },
  ];

  return (
    <AdminAccessGuard title="Platform Settings & Setup Guide">
      <div className="space-y-5 max-w-3xl">
        <div className="p-6 rounded-2xl vv-card space-y-4">
          <h2 className="font-display font-bold text-lg text-[#073C32] dark:text-white">Runtime Environment Checklist</h2>
          <div className="divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
            {checks.map((c) => (
              <div key={c.label} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-xs sm:text-sm font-bold">{c.label}</p>
                  <p className="text-xs text-[#64748B]">{c.desc}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    c.ok ? 'bg-[#D1FAE5] text-[#073C32]' : 'bg-amber-100 text-amber-900'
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
          <h3 className="font-display font-bold text-base text-[#073C32] dark:text-white">
            How to Grant Your First Live Admin User
          </h3>
          <ol className="list-decimal list-inside text-xs sm:text-sm text-[#476058] dark:text-[#DCEBE6] space-y-2 leading-relaxed">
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
