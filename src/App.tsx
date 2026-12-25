import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './i18n';
import { fetchPublicRuntimeConfig, getSupabaseClient } from './lib/supabase';
import { useAppStore } from './store/useAppStore';
import { ToastHost } from './components/ToastHost';
import { BrandSplash3D } from './components/Motion3D';

// Public & Auth
import { LandingPage } from './pages/LandingPage';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
  VerifyEmailPage,
} from './pages/AuthPages';
import { OnboardingPage } from './pages/OnboardingPage';
import { NotFoundPage } from './pages/NotFoundPage';

// Shopkeeper Workspace
import { DashboardPage } from './pages/DashboardPage';
import { SmartCounterPage } from './pages/SmartCounterPage';
import { ScannerPage } from './pages/ScannerPage';
import { InventoryPage, ProductDetailPage } from './pages/InventoryPage';
import { DaybookPage, ExpensesPage } from './pages/DaybookAndExpensesPages';
import { CustomersPage, OrdersPage, SuppliersPage } from './pages/ContactsAndOrdersPages';
import { AssistantPage } from './pages/AssistantPage';
import {
  AnalyticsPage,
  NotificationsPage,
  ProfilePage,
  ReportsPage,
  SettingsPage,
} from './pages/AnalyticsAndReportsPages';
import { ProfitLossPage } from './pages/ProfitLossPage';
import { Visual3DPage } from './pages/Visual3DPage';
import { ShelfAuditPage } from './pages/ShelfAuditPage';
import { ProfitLeaksPage } from './pages/ProfitLeaksPage';
import { CustomerMemoryPage } from './pages/CustomerMemoryPage';

// Admin Console
import {
  AdminAIUsagePage,
  AdminActivityPage,
  AdminAnalyticsPage,
  AdminBusinessesPage,
  AdminDashboardPage,
  AdminLoginPage,
  AdminSettingsPage,
  AdminUsersPage,
} from './pages/AdminPages';

const queryClient = new QueryClient();

function RuntimeBootstrap() {
  const { setConfig, setSupabaseUser, enterDemoWorkspace } = useAppStore();

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;
    (async () => {
      const cfg = await fetchPublicRuntimeConfig();
      if (!active) return;
      setConfig(cfg);

      // Support ?autostart=1 to jump cleanly into the demo workspace
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && useAppStore.getState().authMode === 'unauthenticated') {
        enterDemoWorkspace(true);
      }

      if (cfg.supabaseConfigured) {
        const supabase = await getSupabaseClient();
        if (!supabase || !active) return;
        const { data } = await supabase.auth.getSession();
        if (data.session?.user && active) {
          const u = data.session.user;
          void setSupabaseUser({
            id: u.id,
            fullName: (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || 'Owner',
            email: u.email || '',
            preferredLanguage: 'en',
            role: 'owner',
            status: 'active',
            createdAt: u.created_at,
          });
        }
        const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'INITIAL_SESSION') return;
          if (!session?.user) {
            if (useAppStore.getState().authMode === 'supabase') {
              void setSupabaseUser(null);
            }
            return;
          }
          const u = session.user;
          if (useAppStore.getState().user?.id === u.id && event === 'TOKEN_REFRESHED') return;
          void setSupabaseUser({
            id: u.id,
            fullName: (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || 'Owner',
            email: u.email || '',
            preferredLanguage: 'en',
            role: 'owner',
            status: 'active',
            createdAt: u.created_at,
          });
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      }
    })();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [setConfig, setSupabaseUser, enterDemoWorkspace]);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <BrandSplash3D />
        <RuntimeBootstrap />
        <Routes>
          {/* Public Website */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />

          {/* Shopkeeper Application */}
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/counter" element={<SmartCounterPage />} />
          <Route path="/scanner" element={<ScannerPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/products" element={<Navigate to="/inventory" replace />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/daybook" element={<DaybookPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/profit-loss" element={<ProfitLossPage />} />
          <Route path="/shelf-audit" element={<ShelfAuditPage />} />
          <Route path="/profit-leaks" element={<ProfitLeaksPage initialTab="leaks" />} />
          <Route path="/simulator" element={<ProfitLeaksPage initialTab="simulator" />} />
          <Route path="/customer-memory" element={<CustomerMemoryPage />} />
          <Route path="/visual-3d" element={<Visual3DPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />

          {/* Platform Admin Console */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/businesses" element={<AdminBusinessesPage />} />
          <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="/admin/ai-usage" element={<AdminAIUsagePage />} />
          <Route path="/admin/activity" element={<AdminActivityPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />

          {/* Fallback */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <ToastHost />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
