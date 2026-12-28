import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  Store,
  BarChart3,
  Cpu,
  History,
  Settings,
  ArrowLeft,
  Menu,
  X,
  Sun,
  Moon,
  Eye,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../lib/utils';

export function AdminShell({ children, title }: { children: ReactNode; title: string }) {
  const navigate = useNavigate();
  const { theme, toggleTheme, adminPreviewMode, setAdminPreviewMode, authMode, user } = useAppStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLiveAdmin = authMode === 'supabase' && user?.role === 'platform_admin';

  const items = [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/businesses', label: 'Businesses', icon: Store },
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/admin/ai-usage', label: 'AI Usage', icon: Cpu },
    { to: '/admin/activity', label: 'Audit Logs', icon: History },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const handleExit = () => {
    setAdminPreviewMode(false);
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 xl:w-64 shrink-0 bg-[#090D18] text-white border-r border-[#1F2942] sticky top-0 h-screen">
        <div className="h-16 px-4 flex items-center border-b border-white/[0.08]">
          <Link to="/admin/dashboard" aria-label="VyaparVision AI Admin Home">
            <BrandLogo inverted />
          </Link>
        </div>

        <div className="mx-3 mt-3 px-3.5 py-2.5 rounded-lg bg-[#141A2E] border border-white/[0.08] flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#2553EB]/25 text-[#FBBF24] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">Admin Console</p>
            <p className="text-[11px] text-[#FBBF24] truncate">
              {isLiveAdmin ? 'Verified admin' : adminPreviewMode ? 'UI preview' : 'Restricted access'}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Admin navigation">
          <p className="px-3 mb-2 text-[11px] font-medium text-[#7C8CA8]">
            Platform Control
          </p>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150',
                    isActive
                      ? 'bg-[#FBBF24] text-[#090D18] font-bold shadow-sm'
                      : 'text-[#CBD5E1] hover:bg-white/[0.07] hover:text-white'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={handleExit}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to shop app</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#090D18] text-white flex flex-col h-full shadow-2xl border-r border-[#1F2942]">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.08]">
              <BrandLogo inverted />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close admin menu"
                className="p-2 rounded-lg text-[#CBD5E1] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium',
                        isActive ? 'bg-[#FBBF24] text-[#090D18] font-bold' : 'text-[#CBD5E1] hover:bg-white/[0.08]'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleExit();
                }}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:bg-white/10"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to shop app</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur-md border-b border-[#E2E5EC] dark:border-[#1E2536] px-3.5 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-[#F5F6F8] dark:hover:bg-white/10 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-[15px] sm:text-[17px] lg:text-[19px] text-[#0E1322] dark:text-white leading-tight truncate">
                {title}
              </h1>
              <p className="hidden sm:block text-[11.5px] text-[#64748B] truncate">
                VyaparVision AI Platform Administration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] hover:bg-[#F5F6F8] dark:hover:bg-white/10 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleExit}
              className="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] text-[11px] sm:text-xs font-semibold text-[#0E1322] dark:text-[#FBBF24] hover:border-[#2553EB] transition-colors whitespace-nowrap"
            >
              <span className="sm:hidden">Exit</span>
              <span className="hidden sm:inline">Exit admin</span>
            </button>
          </div>
        </header>

        {/* Honest Preview Banner when viewing Demo UI */}
        {!isLiveAdmin && adminPreviewMode && (
          <div className="bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-800/60 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100">
            <span className="inline-flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Admin UI Preview Mode</strong> · Showing sample platform layout alongside your local store data. Real cloud admin actions stay locked until Supabase{' '}
                <code className="font-mono font-semibold">platform_admins</code> verification is configured.
              </span>
            </span>
            <Link to="/admin/settings" className="font-bold underline hover:no-underline whitespace-nowrap">
              Setup guide
            </Link>
          </div>
        )}

        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
