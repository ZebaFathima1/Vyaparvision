import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Mic,
  ScanLine,
  Package,
  BookOpen,
  Receipt,
  Users,
  Truck,
  ClipboardList,
  Sparkles,
  BarChart3,
  FileText,
  Settings,
  LogOut,
  Bell,
  Search,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  ShieldCheck,
  UserCircle2,
  Globe,
  TrendingUp,
  Box,
  Camera,
  ShieldAlert,
  SlidersHorizontal,
  Crown,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAppStore } from '../store/useAppStore';
import { cn, formatISTDate } from '../lib/utils';
import type { SupportedLanguage } from '../i18n';

interface AppShellProps {
  children: ReactNode;
  title?: string;
}

export function AppShell({ children, title }: AppShellProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    theme,
    toggleTheme,
    language,
    setLanguage,
    sidebarCollapsed,
    setSidebarCollapsed,
    workspace,
    user,
    authMode,
    workspaceLoading,
    logout,
    config,
  } = useAppStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;

  const advancedTools = [
    { to: '/customer-memory', label: 'VIP Memory', icon: Crown },
    { to: '/shelf-audit', label: 'Shelf Audit', icon: Camera },
    { to: '/profit-leaks', label: 'Leak Detective', icon: ShieldAlert },
    { to: '/simulator', label: 'Profit Simulator', icon: SlidersHorizontal },
    { to: '/visual-3d', label: t('nav.visual3d'), icon: Box },
    { to: '/analytics', label: t('nav.analytics'), icon: BarChart3 },
  ];
  const isAdvancedActive = advancedTools.some((item) => location.pathname === item.to);
  const [moreOpen, setMoreOpen] = useState(isAdvancedActive);

  const navGroups = [
    {
      label: 'Daily Shop',
      items: [
        { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
        { to: '/counter', label: t('nav.counter'), icon: Mic },
        { to: '/scanner', label: t('nav.scanner'), icon: ScanLine },
        { to: '/inventory', label: t('nav.inventory'), icon: Package },
        { to: '/daybook', label: t('nav.daybook'), icon: BookOpen },
        { to: '/expenses', label: t('nav.expenses'), icon: Receipt },
      ],
    },
    {
      label: 'Parties & Orders',
      items: [
        { to: '/customers', label: t('nav.customers'), icon: Users },
        { to: '/suppliers', label: t('nav.suppliers'), icon: Truck },
        { to: '/orders', label: t('nav.orders'), icon: ClipboardList },
      ],
    },
    {
      label: 'Money & AI',
      items: [
        { to: '/profit-loss', label: t('nav.profitLoss'), icon: TrendingUp },
        { to: '/reports', label: t('nav.reports'), icon: FileText },
        { to: '/assistant', label: t('nav.assistant'), icon: Sparkles },
      ],
    },
    {
      label: 'Account',
      items: [
        { to: '/settings', label: t('nav.settings'), icon: Settings },
        { to: '/admin/login', label: t('nav.admin'), icon: ShieldCheck },
      ],
    },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/inventory?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery('');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] text-[#0F172A] dark:bg-[#090B10] dark:text-[#F1F5F9]">
      {/* Architectural Midnight-Ink Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col shrink-0 bg-[#0E1322] text-[#F1F5F9] border-r border-[#1F2942] transition-[width] duration-200 sticky top-0 h-screen no-print',
          sidebarCollapsed ? 'w-[76px]' : 'w-[252px]'
        )}
      >
        <div className={cn('h-16 flex items-center border-b border-white/[0.08] px-4', sidebarCollapsed ? 'justify-center' : 'justify-between')}>
          <Link to="/dashboard" aria-label="VyaparVision AI Home">
            <BrandLogo inverted compact={sidebarCollapsed} />
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.08]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Active Store Summary Strip */}
        {!sidebarCollapsed && (
          <div className="mx-3 mt-3 px-3 py-2.5 rounded-lg bg-[#161D33] border border-white/[0.08]">
            <p className="text-[11px] font-medium text-[#94A3B8]">Active store</p>
            <p className="text-[13px] font-bold text-white truncate mt-0.5">{workspace.business.name}</p>
            <p className="text-[11px] text-[#FBBF24] truncate mt-0.5">
              {authMode === 'supabase'
                ? workspaceLoading
                  ? 'Syncing cloud ledger...'
                  : 'Cloud ledger synced'
                : authMode === 'demo'
                  ? 'Local demo workspace'
                  : 'Local preview'}
            </p>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3" aria-label="Workspace navigation">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <p className="px-2.5 mb-1 text-[11px] font-medium text-[#7C8CA8]">{group.label}</p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to || (item.to === '/inventory' && location.pathname.startsWith('/products'));
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 whitespace-nowrap',
                        sidebarCollapsed && 'justify-center px-0',
                        active
                          ? 'bg-[#FBBF24] text-[#090D18] font-bold shadow-sm'
                          : 'text-[#CBD5E1] hover:bg-white/[0.07] hover:text-white'
                      )}
                    >
                      <Icon className="h-[16px] w-[16px] shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Collapsible Advanced AI Tools */}
          <div className="pt-1 border-t border-white/[0.08]">
            {!sidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#94A3B8] hover:text-white hover:bg-white/[0.05] transition-colors"
              >
                <span>AI Studio Tools ({advancedTools.length})</span>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', (moreOpen || isAdvancedActive) && 'rotate-180')} />
              </button>
            ) : null}
            {(moreOpen || isAdvancedActive || sidebarCollapsed) && (
              <div className="space-y-0.5 mt-1">
                {advancedTools.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 whitespace-nowrap',
                        sidebarCollapsed && 'justify-center px-0',
                        active
                          ? 'bg-[#FBBF24] text-[#090D18] font-bold shadow-sm'
                          : 'text-[#CBD5E1] hover:bg-white/[0.07] hover:text-white'
                      )}
                    >
                      <Icon className="h-[16px] w-[16px] shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="p-2.5 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-[#CBD5E1] hover:bg-white/[0.08] hover:text-white transition-colors',
              sidebarCollapsed && 'justify-center px-0'
            )}
          >
            <LogOut className="h-[16px] w-[16px] shrink-0" />
            {!sidebarCollapsed && <span>{t('nav.logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#0E1322] text-white flex flex-col h-full shadow-2xl border-r border-[#1F2942]">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.08]">
              <BrandLogo inverted />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#CBD5E1] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-1.5 text-[11px] font-medium text-[#8294B2]">{group.label}</p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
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
                </div>
              ))}
              <div>
                <p className="px-3 mb-1.5 text-[11px] font-medium text-[#8294B2]">AI Studio Tools</p>
                {advancedTools.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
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
              </div>
            </nav>
            <div className="p-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#CBD5E1] hover:bg-white/10"
              >
                <LogOut className="h-4 w-4" />
                <span>{t('nav.logout')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp Architectural Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur-md border-b border-[#E2E5EC] dark:border-[#1E2536] px-3.5 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="hidden sm:block text-[16px] md:text-[17.5px] font-bold font-display tracking-tight text-[#0E1322] dark:text-white truncate">
                {title || workspace.business.name}
              </h1>
              <div className="sm:hidden">
                <BrandLogo size="sm" compact />
              </div>
              <p className="hidden sm:block text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {workspace.business.name} · {formatISTDate(new Date().toISOString(), { weekday: 'short', day: 'numeric', month: 'short' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Search — desktop XL+ */}
            <form onSubmit={handleSearch} className="hidden xl:flex items-center relative">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('common.search')}
                aria-label="Global inventory search"
                className="w-48 2xl:w-64 pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-[#F5F6F8] dark:bg-[#111520] text-[#0F172A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
              />
            </form>

            {/* Language Selector */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] px-2 py-1">
              <Globe className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                aria-label="Select language"
                className="text-xs font-medium bg-transparent text-[#0F172A] dark:text-white focus:outline-none"
              >
                <option value="en" className="text-[#0F172A]">EN</option>
                <option value="te" className="text-[#0F172A]">తెలుగు</option>
                <option value="hi" className="text-[#0F172A]">हिन्दी</option>
              </select>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative p-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10 transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#2553EB] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>

            {/* Profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-label="Account menu"
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] hover:bg-[#F5F6F8] dark:hover:bg-white/10 transition-colors"
              >
                <UserCircle2 className="h-6 w-6 text-[#2553EB] dark:text-[#60A5FA]" />
                <span className="hidden lg:inline text-xs font-semibold text-[#0F172A] dark:text-white max-w-[100px] truncate">
                  {user?.fullName || 'Shop Owner'}
                </span>
              </button>
              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 mt-2 w-52 z-20 rounded-xl border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520] shadow-xl py-1.5">
                    <div className="px-3.5 py-2 border-b border-[#E2E5EC] dark:border-[#252D42]">
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-white truncate">{user?.fullName}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{user?.email}</p>
                    </div>
                    <Link to="/profile" onClick={() => setProfileOpen(false)} className="block px-3.5 py-2 text-xs text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10">
                      Profile
                    </Link>
                    <Link to="/settings" onClick={() => setProfileOpen(false)} className="block px-3.5 py-2 text-xs text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10">
                      Business Settings
                    </Link>
                    <Link to="/onboarding" onClick={() => setProfileOpen(false)} className="block px-3.5 py-2 text-xs text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F6F8] dark:hover:bg-white/10">
                      Setup Wizard
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Global Platform Maintenance Banner controlled from Admin Settings */}
        {config?.maintenanceBanner?.enabled && config.maintenanceBanner.message && (
          <div
            className={cn(
              'px-3.5 sm:px-5 lg:px-6 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center no-print border-b',
              config.maintenanceBanner.severity === 'danger'
                ? 'bg-red-600 text-white border-red-700'
                : config.maintenanceBanner.severity === 'warning'
                  ? 'bg-[#FBBF24] text-[#090D18] border-amber-500'
                  : 'bg-[#0E1322] text-[#FBBF24] border-[#1F2942]'
            )}
          >
            <span>{config.maintenanceBanner.message}</span>
          </div>
        )}

        {/* Honest mode banner when running Local Demo or preview without Supabase session */}
        {authMode !== 'supabase' && (
          <div className="bg-[#DBEAFE]/70 dark:bg-[#162038] border-b border-[#BFDBFE] dark:border-[#2C3C63] px-3.5 sm:px-5 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] sm:text-xs leading-snug text-[#0E1322] dark:text-[#DBEAFE] no-print">
            <span>
              <strong>{authMode === 'demo' ? 'Local Demo' : 'Local Preview'}</strong> · Saved locally in this browser.
              <span className="hidden sm:inline">
                {!config?.supabaseConfigured ? ' Configure Supabase secrets for cloud sync & multi-user auth.' : ' Sign in to connect your cloud workspace.'}
              </span>
            </span>
            <Link to="/settings" className="font-semibold underline hover:no-underline whitespace-nowrap">
              View setup status
            </Link>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur border-t border-[#E2E5EC] dark:border-[#1E2536] grid grid-cols-5 items-center px-2 no-print"
      >
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px] font-medium', isActive ? 'text-[#2553EB] dark:text-[#FBBF24]' : 'text-[#64748B]')
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/scanner"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px] font-medium', isActive ? 'text-[#2553EB] dark:text-[#FBBF24]' : 'text-[#64748B]')
          }
        >
          <ScanLine className="h-5 w-5" />
          <span>Scan</span>
        </NavLink>
        <div className="flex justify-center">
          <Link
            to="/counter"
            aria-label="Open Smart Voice Counter"
            className="-mt-5 h-13 w-13 rounded-full bg-[#0E1322] text-[#FBBF24] shadow-lg border-4 border-[#F5F6F8] dark:border-[#090B10] flex items-center justify-center hover:bg-[#2553EB] hover:text-white transition-colors"
          >
            <Mic className="h-6 w-6" />
          </Link>
        </div>
        <NavLink
          to="/inventory"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px] font-medium', isActive ? 'text-[#2553EB] dark:text-[#FBBF24]' : 'text-[#64748B]')
          }
        >
          <Package className="h-5 w-5" />
          <span>Stock</span>
        </NavLink>
        <NavLink
          to="/assistant"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px] font-medium', isActive ? 'text-[#2553EB] dark:text-[#FBBF24]' : 'text-[#64748B]')
          }
        >
          <Sparkles className="h-5 w-5" />
          <span>AI</span>
        </NavLink>
      </nav>
    </div>
  );
}
