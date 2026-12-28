import { create } from 'zustand';
import type {
  AIMessage,
  AppNotification,
  Business,
  BusinessWorkspaceState,
  CashDeposit,
  Customer,
  Expense,
  PaymentMethod,
  Product,
  PublicRuntimeConfig,
  Supplier,
  UserProfile,
} from '../types/domain';
import {
  applyConfirmedInvoice,
  applyConfirmedSale,
  createEmptyWorkspace,
  createPurchaseOrderDraft,
  createSeededDemoWorkspace,
  generateId,
  receivePurchaseOrder,
  reverseConfirmedSale,
  settleCustomerCredit,
  type ConfirmInvoiceParams,
  type ConfirmSaleParams,
} from '../lib/businessEngine';
import { getSupabaseClient } from '../lib/supabase';
import {
  addExpenseInSupabase,
  adjustProductStockInSupabase,
  appendAIMessageInSupabase,
  archiveProductInSupabase,
  clearAIConversationInSupabase,
  confirmInvoiceInSupabase,
  createBusinessInSupabase,
  createPOInSupabase,
  isUuid,
  loadWorkspaceFromSupabase,
  markAllNotificationsReadInSupabase,
  markNotificationReadInSupabase,
  pushNotificationInSupabase,
  receivePOInSupabase,
  recordSaleInSupabase,
  reverseExpenseInSupabase,
  reverseSaleInSupabase,
  settleCreditInSupabase,
  updateBusinessInSupabase,
  upsertCustomerInSupabase,
  upsertProductInSupabase,
  upsertSupplierInSupabase,
} from '../lib/supabaseSync';
import { setAppLanguage, type SupportedLanguage } from '../i18n';

const STORAGE_KEY = 'vyaparvision_demo_workspace_v1';
const THEME_KEY = 'vyaparvision_theme';
const DEMO_ACTIVE_KEY = 'vv_demo_active';
const ADMIN_PREVIEW_KEY = 'vv_admin_preview';

export type AuthMode = 'unauthenticated' | 'demo' | 'supabase';

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

interface AppState {
  // Runtime config
  config: PublicRuntimeConfig | null;
  setConfig: (config: PublicRuntimeConfig) => void;

  // UI preferences
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Toast queue
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Auth / session
  authMode: AuthMode;
  user: UserProfile | null;
  workspaceLoading: boolean;
  workspaceSyncError: string | null;
  needsOnboarding: boolean;
  adminPreviewMode: boolean;
  setAdminPreviewMode: (active: boolean) => void;
  setSupabaseUser: (user: UserProfile | null) => Promise<{ needsOnboarding: boolean }>;
  refreshCloudWorkspace: () => Promise<void>;
  createCloudBusiness: (params: {
    name: string;
    category: string;
    businessType: 'retail' | 'wholesale' | 'mixed';
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    gstNumber?: string;
    preferredLanguage: SupportedLanguage;
  }) => Promise<string>;
  enterDemoWorkspace: (seeded?: boolean) => void;
  resetDemoWorkspace: (seeded?: boolean) => void;
  logout: () => Promise<void>;

  // Business workspace state
  workspace: BusinessWorkspaceState;
  updateBusiness: (patch: Partial<Business>) => void;

  // Actions
  confirmInvoice: (params: ConfirmInvoiceParams) => Promise<{ ok: true; invoiceId: string } | { ok: false; error: string }>;
  confirmSale: (params: ConfirmSaleParams) => Promise<{ ok: true; saleId: string; receiptNumber: string } | { ok: false; error: string }>;
  reverseSale: (saleId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  upsertProduct: (product: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  archiveProduct: (productId: string) => void;
  adjustProductStock: (productId: string, delta: number, note: string) => void;
  addExpense: (expense: Omit<Expense, 'id' | 'businessId' | 'status' | 'createdAt'>) => void;
  reverseExpense: (expenseId: string) => void;
  addCashDeposit: (deposit: Omit<CashDeposit, 'id' | 'businessId' | 'status' | 'createdAt'>) => CashDeposit;
  reverseCashDeposit: (depositId: string) => void;
  upsertCustomer: (customer: Omit<Customer, 'id' | 'businessId' | 'payments' | 'createdAt'> & { id?: string }) => void;
  settleCredit: (customerId: string, amountPaise: number, method: PaymentMethod, note?: string) => Promise<{ ok: boolean; error?: string }>;
  upsertSupplier: (supplier: Omit<Supplier, 'id' | 'businessId' | 'createdAt'> & { id?: string }) => void;
  createPO: (params: { supplierName: string; items: { productId?: string; productName: string; quantity: number; unit: string; unitCostPaise: number }[]; notes?: string }) => string;
  markPOReceived: (poId: string) => Promise<{ ok: boolean; alreadyReceived?: boolean; error?: string }>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  pushNotification: (notif: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) => void;
  addAIMessage: (msg: Omit<AIMessage, 'id' | 'timestamp'>) => void;
  clearAIConversation: () => void;
}

function loadInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

function loadWorkspaceFromStorage(): BusinessWorkspaceState {
  if (typeof window === 'undefined') return createSeededDemoWorkspace();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeededDemoWorkspace();
    const parsed = JSON.parse(raw) as BusinessWorkspaceState;
    if (parsed && parsed.business && Array.isArray(parsed.products)) {
      return parsed;
    }
  } catch {
    // ignore invalid local storage
  }
  return createSeededDemoWorkspace();
}

function persistWorkspace(ws: BusinessWorkspaceState, authMode: AuthMode) {
  if (typeof window === 'undefined') return;
  // Never mix cloud tenant data into local demo storage
  if (authMode === 'supabase') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ws));
  } catch {
    // ignore storage quota errors
  }
}

function cashDepositKey(businessId: string): string {
  return `vyaparvision-cash-deposits-${businessId}`;
}

function loadCashDepositsForBusiness(businessId: string): CashDeposit[] {
  if (typeof window === 'undefined' || !businessId) return [];
  try {
    const raw = window.localStorage.getItem(cashDepositKey(businessId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CashDeposit[]) : [];
  } catch {
    return [];
  }
}

function saveCashDepositsForBusiness(businessId: string, deposits: CashDeposit[]) {
  if (typeof window === 'undefined' || !businessId) return;
  try {
    window.localStorage.setItem(cashDepositKey(businessId), JSON.stringify(deposits));
  } catch {
    // ignore storage quota errors
  }
}

function isCloudActive(state: AppState): boolean {
  return state.authMode === 'supabase' && isUuid(state.workspace.business.id);
}

const initialTheme = loadInitialTheme();
applyThemeClass(initialTheme);

const initialLanguage: SupportedLanguage =
  typeof window !== 'undefined' && ['en', 'te', 'hi'].includes(window.localStorage.getItem('vv_lang') || '')
    ? (window.localStorage.getItem('vv_lang') as SupportedLanguage)
    : 'en';

function loadInitialDemoFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(DEMO_ACTIVE_KEY) === '1';
}

function buildDemoUser(preferredLanguage: SupportedLanguage): UserProfile {
  return {
    id: 'demo-owner-1',
    fullName: 'Siri Reddy',
    email: 'demo@vyaparvision.local',
    preferredLanguage,
    role: 'owner',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
}

const initialDemoActive = loadInitialDemoFlag();
const initialAdminPreview =
  typeof window !== 'undefined' && window.sessionStorage.getItem(ADMIN_PREVIEW_KEY) === '1';

export const useAppStore = create<AppState>((set, get) => ({
  config: null,
  setConfig: (config) => set({ config }),

  theme: initialTheme,
  toggleTheme: () => {
    const next = get().theme === 'light' ? 'dark' : 'light';
    applyThemeClass(next);
    if (typeof window !== 'undefined') window.localStorage.setItem(THEME_KEY, next);
    set({ theme: next });
  },
  setTheme: (theme) => {
    applyThemeClass(theme);
    if (typeof window !== 'undefined') window.localStorage.setItem(THEME_KEY, theme);
    set({ theme });
  },

  language: initialLanguage,
  setLanguage: (lang) => {
    setAppLanguage(lang);
    set({ language: lang });
  },

  sidebarCollapsed: false,
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),

  toasts: [],
  pushToast: (toast) => {
    const id = generateId('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  authMode: initialDemoActive ? 'demo' : 'unauthenticated',
  user: initialDemoActive ? buildDemoUser(initialLanguage) : null,
  workspaceLoading: false,
  workspaceSyncError: null,
  needsOnboarding: false,
  adminPreviewMode: initialAdminPreview,
  setAdminPreviewMode: (active) => {
    if (typeof window !== 'undefined') {
      if (active) window.sessionStorage.setItem(ADMIN_PREVIEW_KEY, '1');
      else window.sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    }
    set({ adminPreviewMode: active });
  },

  setSupabaseUser: async (user) => {
    if (!user) {
      set({
        user: null,
        authMode: loadInitialDemoFlag() ? 'demo' : 'unauthenticated',
        needsOnboarding: false,
        workspaceLoading: false,
        workspaceSyncError: null,
      });
      return { needsOnboarding: false };
    }

    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    }

    set({
      user,
      authMode: 'supabase',
      workspaceLoading: true,
      workspaceSyncError: null,
    });

    try {
      const { workspace, isAdmin, businessId } = await loadWorkspaceFromSupabase(user.id);
      const nextRole = isAdmin ? 'platform_admin' : user.role;
      const nextUser: UserProfile = { ...user, role: nextRole };

      if (workspace && businessId) {
        if (workspace.business.preferredLanguage) {
          setAppLanguage(workspace.business.preferredLanguage);
        }
        set({
          user: nextUser,
          workspace,
          language: workspace.business.preferredLanguage || get().language,
          needsOnboarding: false,
          workspaceLoading: false,
          workspaceSyncError: null,
        });
        return { needsOnboarding: false };
      }

      set({
        user: nextUser,
        workspace: createEmptyWorkspace('My Kirana Store', user.id),
        needsOnboarding: true,
        workspaceLoading: false,
        workspaceSyncError: null,
      });
      return { needsOnboarding: true };
    } catch (err: any) {
      const message = err?.message || 'Unable to load your Supabase workspace.';
      set({
        workspaceLoading: false,
        workspaceSyncError: message,
      });
      get().pushToast({
        variant: 'error',
        title: 'Cloud sync error',
        description: message,
      });
      return { needsOnboarding: false };
    }
  },

  refreshCloudWorkspace: async () => {
    const { authMode, user } = get();
    if (authMode !== 'supabase' || !user) return;
    try {
      const { workspace, isAdmin } = await loadWorkspaceFromSupabase(user.id);
      if (workspace) {
        const savedDeposits = loadCashDepositsForBusiness(workspace.business.id);
        set({
          user: { ...user, role: isAdmin ? 'platform_admin' : user.role },
          workspace: { ...workspace, cashDeposits: savedDeposits },
          needsOnboarding: false,
          workspaceSyncError: null,
        });
      }
    } catch (err: any) {
      set({ workspaceSyncError: err?.message || 'Refresh failed' });
    }
  },

  createCloudBusiness: async (params) => {
    const businessId = await createBusinessInSupabase(params);
    await get().refreshCloudWorkspace();
    return businessId;
  },

  enterDemoWorkspace: (seeded = true) => {
    const existingRaw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    const ws = existingRaw ? loadWorkspaceFromStorage() : seeded ? createSeededDemoWorkspace() : createEmptyWorkspace('Siri Demo Kirana', 'demo-owner');
    persistWorkspace(ws, 'demo');
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_ACTIVE_KEY, '1');
    }
    set({
      authMode: 'demo',
      user: buildDemoUser(get().language),
      workspace: ws,
      needsOnboarding: false,
      workspaceSyncError: null,
    });
  },

  resetDemoWorkspace: (seeded = false) => {
    if (get().authMode === 'supabase') return;
    const ws = seeded ? createSeededDemoWorkspace() : createEmptyWorkspace('Siri Demo Kirana', 'demo-owner');
    persistWorkspace(ws, get().authMode);
    set({ workspace: ws });
  },

  logout: async () => {
    const wasSupabase = get().authMode === 'supabase';
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
      window.sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    }
    if (wasSupabase) {
      try {
        const supabase = await getSupabaseClient();
        await supabase?.auth.signOut();
      } catch {
        // ignore signOut errors
      }
    }
    set({
      authMode: 'unauthenticated',
      user: null,
      adminPreviewMode: false,
      needsOnboarding: false,
      workspaceSyncError: null,
      workspace: loadWorkspaceFromStorage(),
    });
  },

  workspace: loadWorkspaceFromStorage(),
  updateBusiness: (patch) => {
    const state = get();
    const next = {
      ...state.workspace,
      business: { ...state.workspace.business, ...patch },
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state)) {
      void updateBusinessInSupabase(state.workspace.business.id, patch).catch((err) => {
        get().pushToast({ variant: 'error', title: 'Could not save store settings', description: err.message });
      });
    }
  },

  confirmInvoice: async (params) => {
    const state = get();
    if (isCloudActive(state)) {
      try {
        const invoiceId = await confirmInvoiceInSupabase(state.workspace.business.id, params);
        const grandTotalPaise = Math.max(
          0,
          params.items.reduce((s, i) => s + Math.round(i.quantity) * Math.round(i.unitCostPaise), 0) -
            Math.round(params.discountPaise || 0) +
            Math.round(params.taxPaise || 0)
        );
        void pushNotificationInSupabase(state.workspace.business.id, {
          title: `Invoice ${params.invoiceNumber} confirmed`,
          message: `${params.items.length} items added from ${params.supplierName} (₹${(grandTotalPaise / 100).toLocaleString('en-IN')}).`,
          severity: 'success',
          actionUrl: '/inventory',
        }).catch(() => undefined);
        await get().refreshCloudWorkspace();
        return { ok: true, invoiceId };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Could not confirm invoice in Supabase.' };
      }
    }

    const res = applyConfirmedInvoice(state.workspace, params);
    if (!res.ok) return { ok: false, error: res.error };
    const nextState: BusinessWorkspaceState = {
      ...res.state,
      notifications: [
        {
          id: generateId('notif'),
          title: `Invoice ${res.invoice.invoiceNumber} confirmed`,
          message: `${res.invoice.items.length} items added from ${res.invoice.supplierName} (₹${(res.invoice.grandTotalPaise / 100).toLocaleString('en-IN')}).`,
          severity: 'success',
          isRead: false,
          actionUrl: '/inventory',
          createdAt: new Date().toISOString(),
        },
        ...res.state.notifications,
      ],
    };
    persistWorkspace(nextState, state.authMode);
    set({ workspace: nextState });
    return { ok: true, invoiceId: res.invoice.id };
  },

  confirmSale: async (params) => {
    const state = get();
    if (isCloudActive(state)) {
      try {
        const saleId = await recordSaleInSupabase(state.workspace.business.id, params);
        await get().refreshCloudWorkspace();
        const savedSale = get().workspace.sales.find((s) => s.id === saleId);
        return {
          ok: true,
          saleId,
          receiptNumber: savedSale?.receiptNumber || `INV-${saleId.slice(0, 6).toUpperCase()}`,
        };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Could not save sale to Supabase.' };
      }
    }

    const res = applyConfirmedSale(state.workspace, params);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state, state.authMode);
    set({ workspace: res.state });
    return { ok: true, saleId: res.sale.id, receiptNumber: res.sale.receiptNumber };
  },

  reverseSale: async (saleId, reason) => {
    const state = get();
    if (isCloudActive(state) && isUuid(saleId)) {
      try {
        const ok = await reverseSaleInSupabase(saleId, reason);
        await get().refreshCloudWorkspace();
        return { ok };
      } catch (err: any) {
        get().pushToast({ variant: 'error', title: 'Could not reverse sale', description: err?.message });
        return { ok: false, error: err?.message };
      }
    }

    const res = reverseConfirmedSale(state.workspace, saleId, reason);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state, state.authMode);
    set({ workspace: res.state });
    return { ok: true };
  },

  upsertProduct: (product) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    let nextProducts: Product[];
    if (product.id) {
      nextProducts = ws.products.map((p) => (p.id === product.id ? { ...p, ...product, updatedAt: now } : p));
    } else {
      const created: Product = {
        ...product,
        id: generateId('prod'),
        businessId: ws.business.id,
        createdAt: now,
        updatedAt: now,
      };
      nextProducts = [created, ...ws.products];
    }
    const next = { ...ws, products: nextProducts };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state)) {
      void upsertProductInSupabase(ws.business.id, product)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Could not save product', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
  },

  archiveProduct: (productId) => {
    const state = get();
    const ws = state.workspace;
    const next = {
      ...ws,
      products: ws.products.map((p) => (p.id === productId ? { ...p, isArchived: true } : p)),
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state) && isUuid(productId)) {
      void archiveProductInSupabase(productId).catch((err) => {
        get().pushToast({ variant: 'error', title: 'Could not archive product', description: err.message });
        void get().refreshCloudWorkspace();
      });
    }
  },

  adjustProductStock: (productId, delta, note) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    const target = ws.products.find((p) => p.id === productId);
    if (!target) return;
    const stockAfter = Math.max(0, target.currentStock + Math.round(delta));
    const next: BusinessWorkspaceState = {
      ...ws,
      products: ws.products.map((p) => (p.id === productId ? { ...p, currentStock: stockAfter, updatedAt: now } : p)),
      movements: [
        {
          id: generateId('mov'),
          businessId: ws.business.id,
          productId,
          productName: target.name,
          movementType: 'adjustment',
          quantityDelta: stockAfter - target.currentStock,
          unitCostPaise: target.purchaseCostPaise,
          stockAfter,
          note: note || 'Manual stock adjustment',
          createdAt: now,
        },
        ...ws.movements,
      ],
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state) && isUuid(productId)) {
      void adjustProductStockInSupabase(ws.business.id, productId, delta, note)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Stock adjustment failed', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
  },

  addExpense: (expense) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    const created: Expense = {
      ...expense,
      id: generateId('exp'),
      businessId: ws.business.id,
      status: 'confirmed',
      createdAt: now,
    };
    const next = { ...ws, expenses: [created, ...ws.expenses] };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state)) {
      void addExpenseInSupabase(ws.business.id, expense)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Could not save expense', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
  },

  reverseExpense: (expenseId) => {
    const state = get();
    const ws = state.workspace;
    const next = {
      ...ws,
      expenses: ws.expenses.map((e) => (e.id === expenseId ? { ...e, status: 'reversed' as const } : e)),
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state) && isUuid(expenseId)) {
      void reverseExpenseInSupabase(expenseId).catch((err) => {
        get().pushToast({ variant: 'error', title: 'Could not reverse expense', description: err.message });
        void get().refreshCloudWorkspace();
      });
    }
  },

  addCashDeposit: (deposit) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    const created: CashDeposit = {
      ...deposit,
      id: generateId('dep'),
      businessId: ws.business.id,
      status: 'confirmed',
      createdAt: now,
    };
    const nextDeposits = [created, ...(ws.cashDeposits || [])];
    const next = { ...ws, cashDeposits: nextDeposits };
    saveCashDepositsForBusiness(ws.business.id, nextDeposits);
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    return created;
  },

  reverseCashDeposit: (depositId) => {
    const state = get();
    const ws = state.workspace;
    const nextDeposits = (ws.cashDeposits || []).map((d) =>
      d.id === depositId ? { ...d, status: 'reversed' as const } : d
    );
    const next = { ...ws, cashDeposits: nextDeposits };
    saveCashDepositsForBusiness(ws.business.id, nextDeposits);
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
  },

  upsertCustomer: (customer) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    const nextCustomers = customer.id
      ? ws.customers.map((c) => (c.id === customer.id ? { ...c, ...customer } : c))
      : [{ ...customer, id: generateId('cust'), businessId: ws.business.id, payments: [], createdAt: now }, ...ws.customers];
    const next = { ...ws, customers: nextCustomers };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state)) {
      void upsertCustomerInSupabase(ws.business.id, customer)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Could not save customer', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
  },

  settleCredit: async (customerId, amountPaise, method, note) => {
    const state = get();
    if (isCloudActive(state) && isUuid(customerId)) {
      try {
        await settleCreditInSupabase(state.workspace.business.id, customerId, amountPaise, method, note);
        await get().refreshCloudWorkspace();
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Could not record payment in Supabase.' };
      }
    }

    const res = settleCustomerCredit(state.workspace, customerId, amountPaise, method, note);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state, state.authMode);
    set({ workspace: res.state });
    return { ok: true };
  },

  upsertSupplier: (supplier) => {
    const state = get();
    const ws = state.workspace;
    const now = new Date().toISOString();
    const nextSuppliers = supplier.id
      ? ws.suppliers.map((s) => (s.id === supplier.id ? { ...s, ...supplier } : s))
      : [{ ...supplier, id: generateId('sup'), businessId: ws.business.id, createdAt: now }, ...ws.suppliers];
    const next = { ...ws, suppliers: nextSuppliers };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });

    if (isCloudActive(state)) {
      void upsertSupplierInSupabase(ws.business.id, supplier)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Could not save supplier', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
  },

  createPO: (params) => {
    const state = get();
    const res = createPurchaseOrderDraft(state.workspace, params);
    persistWorkspace(res.state, state.authMode);
    set({ workspace: res.state });

    if (isCloudActive(state)) {
      void createPOInSupabase(state.workspace.business.id, params)
        .then(() => get().refreshCloudWorkspace())
        .catch((err) => {
          get().pushToast({ variant: 'error', title: 'Could not save purchase order', description: err.message });
          void get().refreshCloudWorkspace();
        });
    }
    return res.po.id;
  },

  markPOReceived: async (poId) => {
    const state = get();
    if (isCloudActive(state) && isUuid(poId)) {
      try {
        const applied = await receivePOInSupabase(poId);
        await get().refreshCloudWorkspace();
        return { ok: true, alreadyReceived: !applied };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Could not mark PO received in Supabase.' };
      }
    }

    const res = receivePurchaseOrder(state.workspace, poId);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state, state.authMode);
    set({ workspace: res.state });
    return { ok: true, alreadyReceived: res.alreadyReceived };
  },

  markNotificationRead: (id) => {
    const state = get();
    const ws = state.workspace;
    const next = { ...ws, notifications: ws.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)) };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state) && isUuid(id)) {
      void markNotificationReadInSupabase(ws.business.id, id).catch(() => undefined);
    }
  },

  markAllNotificationsRead: () => {
    const state = get();
    const ws = state.workspace;
    const next = { ...ws, notifications: ws.notifications.map((n) => ({ ...n, isRead: true })) };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state)) {
      void markAllNotificationsReadInSupabase(ws.business.id).catch(() => undefined);
    }
  },

  pushNotification: (notif) => {
    const state = get();
    const ws = state.workspace;
    const next = {
      ...ws,
      notifications: [
        { ...notif, id: generateId('notif'), isRead: false, createdAt: new Date().toISOString() },
        ...ws.notifications,
      ],
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state)) {
      void pushNotificationInSupabase(ws.business.id, notif).catch(() => undefined);
    }
  },

  addAIMessage: (msg) => {
    const state = get();
    const ws = state.workspace;
    const next = {
      ...ws,
      aiMessages: [
        ...ws.aiMessages,
        { ...msg, id: generateId('msg'), timestamp: new Date().toISOString() },
      ],
    };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state)) {
      void appendAIMessageInSupabase(ws.business.id, msg).catch(() => undefined);
    }
  },

  clearAIConversation: () => {
    const state = get();
    const ws = state.workspace;
    const next = { ...ws, aiMessages: [] };
    persistWorkspace(next, state.authMode);
    set({ workspace: next });
    if (isCloudActive(state)) {
      void clearAIConversationInSupabase(ws.business.id).catch(() => undefined);
    }
  },
}));
