import { create } from 'zustand';
import type {
  AIMessage,
  AppNotification,
  Business,
  BusinessWorkspaceState,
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
  adminPreviewMode: boolean;
  setAdminPreviewMode: (active: boolean) => void;
  setSupabaseUser: (user: UserProfile | null) => void;
  enterDemoWorkspace: (seeded?: boolean) => void;
  resetDemoWorkspace: (seeded?: boolean) => void;
  logout: () => void;

  // Business workspace state
  workspace: BusinessWorkspaceState;
  updateBusiness: (patch: Partial<Business>) => void;

  // Actions
  confirmInvoice: (params: ConfirmInvoiceParams) => { ok: true; invoiceId: string } | { ok: false; error: string };
  confirmSale: (params: ConfirmSaleParams) => { ok: true; saleId: string; receiptNumber: string } | { ok: false; error: string };
  reverseSale: (saleId: string, reason: string) => { ok: boolean; error?: string };
  upsertProduct: (product: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  archiveProduct: (productId: string) => void;
  adjustProductStock: (productId: string, delta: number, note: string) => void;
  addExpense: (expense: Omit<Expense, 'id' | 'businessId' | 'status' | 'createdAt'>) => void;
  reverseExpense: (expenseId: string) => void;
  upsertCustomer: (customer: Omit<Customer, 'id' | 'businessId' | 'payments' | 'createdAt'> & { id?: string }) => void;
  settleCredit: (customerId: string, amountPaise: number, method: PaymentMethod, note?: string) => { ok: boolean; error?: string };
  upsertSupplier: (supplier: Omit<Supplier, 'id' | 'businessId' | 'createdAt'> & { id?: string }) => void;
  createPO: (params: { supplierName: string; items: { productId?: string; productName: string; quantity: number; unit: string; unitCostPaise: number }[]; notes?: string }) => string;
  markPOReceived: (poId: string) => { ok: boolean; alreadyReceived?: boolean; error?: string };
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

function persistWorkspace(ws: BusinessWorkspaceState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ws));
  } catch {
    // ignore storage quota errors
  }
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
  adminPreviewMode: initialAdminPreview,
  setAdminPreviewMode: (active) => {
    if (typeof window !== 'undefined') {
      if (active) window.sessionStorage.setItem(ADMIN_PREVIEW_KEY, '1');
      else window.sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    }
    set({ adminPreviewMode: active });
  },
  setSupabaseUser: (user) => {
    if (user && typeof window !== 'undefined') {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    }
    set({
      user,
      authMode: user ? 'supabase' : 'unauthenticated',
    });
  },

  enterDemoWorkspace: (seeded = true) => {
    const existingRaw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    const ws = existingRaw ? loadWorkspaceFromStorage() : seeded ? createSeededDemoWorkspace() : createEmptyWorkspace('Siri Demo Kirana', 'demo-owner');
    persistWorkspace(ws);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_ACTIVE_KEY, '1');
    }
    set({
      authMode: 'demo',
      user: buildDemoUser(get().language),
      workspace: ws,
    });
  },

  resetDemoWorkspace: (seeded = false) => {
    const ws = seeded ? createSeededDemoWorkspace() : createEmptyWorkspace('Siri Demo Kirana', 'demo-owner');
    persistWorkspace(ws);
    set({ workspace: ws });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
      window.sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    }
    set({
      authMode: 'unauthenticated',
      user: null,
      adminPreviewMode: false,
    });
  },

  workspace: loadWorkspaceFromStorage(),
  updateBusiness: (patch) => {
    const next = {
      ...get().workspace,
      business: { ...get().workspace.business, ...patch },
    };
    persistWorkspace(next);
    set({ workspace: next });
  },

  confirmInvoice: (params) => {
    const res = applyConfirmedInvoice(get().workspace, params);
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
    persistWorkspace(nextState);
    set({ workspace: nextState });
    return { ok: true, invoiceId: res.invoice.id };
  },

  confirmSale: (params) => {
    const res = applyConfirmedSale(get().workspace, params);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state);
    set({ workspace: res.state });
    return { ok: true, saleId: res.sale.id, receiptNumber: res.sale.receiptNumber };
  },

  reverseSale: (saleId, reason) => {
    const res = reverseConfirmedSale(get().workspace, saleId, reason);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state);
    set({ workspace: res.state });
    return { ok: true };
  },

  upsertProduct: (product) => {
    const ws = get().workspace;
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
    persistWorkspace(next);
    set({ workspace: next });
  },

  archiveProduct: (productId) => {
    const ws = get().workspace;
    const next = {
      ...ws,
      products: ws.products.map((p) => (p.id === productId ? { ...p, isArchived: true } : p)),
    };
    persistWorkspace(next);
    set({ workspace: next });
  },

  adjustProductStock: (productId, delta, note) => {
    const ws = get().workspace;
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
    persistWorkspace(next);
    set({ workspace: next });
  },

  addExpense: (expense) => {
    const ws = get().workspace;
    const now = new Date().toISOString();
    const created: Expense = {
      ...expense,
      id: generateId('exp'),
      businessId: ws.business.id,
      status: 'confirmed',
      createdAt: now,
    };
    const next = { ...ws, expenses: [created, ...ws.expenses] };
    persistWorkspace(next);
    set({ workspace: next });
  },

  reverseExpense: (expenseId) => {
    const ws = get().workspace;
    const next = {
      ...ws,
      expenses: ws.expenses.map((e) => (e.id === expenseId ? { ...e, status: 'reversed' as const } : e)),
    };
    persistWorkspace(next);
    set({ workspace: next });
  },

  upsertCustomer: (customer) => {
    const ws = get().workspace;
    const now = new Date().toISOString();
    const nextCustomers = customer.id
      ? ws.customers.map((c) => (c.id === customer.id ? { ...c, ...customer } : c))
      : [{ ...customer, id: generateId('cust'), businessId: ws.business.id, payments: [], createdAt: now }, ...ws.customers];
    const next = { ...ws, customers: nextCustomers };
    persistWorkspace(next);
    set({ workspace: next });
  },

  settleCredit: (customerId, amountPaise, method, note) => {
    const res = settleCustomerCredit(get().workspace, customerId, amountPaise, method, note);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state);
    set({ workspace: res.state });
    return { ok: true };
  },

  upsertSupplier: (supplier) => {
    const ws = get().workspace;
    const now = new Date().toISOString();
    const nextSuppliers = supplier.id
      ? ws.suppliers.map((s) => (s.id === supplier.id ? { ...s, ...supplier } : s))
      : [{ ...supplier, id: generateId('sup'), businessId: ws.business.id, createdAt: now }, ...ws.suppliers];
    const next = { ...ws, suppliers: nextSuppliers };
    persistWorkspace(next);
    set({ workspace: next });
  },

  createPO: (params) => {
    const res = createPurchaseOrderDraft(get().workspace, params);
    persistWorkspace(res.state);
    set({ workspace: res.state });
    return res.po.id;
  },

  markPOReceived: (poId) => {
    const res = receivePurchaseOrder(get().workspace, poId);
    if (!res.ok) return { ok: false, error: res.error };
    persistWorkspace(res.state);
    set({ workspace: res.state });
    return { ok: true, alreadyReceived: res.alreadyReceived };
  },

  markNotificationRead: (id) => {
    const ws = get().workspace;
    const next = { ...ws, notifications: ws.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)) };
    persistWorkspace(next);
    set({ workspace: next });
  },

  markAllNotificationsRead: () => {
    const ws = get().workspace;
    const next = { ...ws, notifications: ws.notifications.map((n) => ({ ...n, isRead: true })) };
    persistWorkspace(next);
    set({ workspace: next });
  },

  pushNotification: (notif) => {
    const ws = get().workspace;
    const next = {
      ...ws,
      notifications: [
        { ...notif, id: generateId('notif'), isRead: false, createdAt: new Date().toISOString() },
        ...ws.notifications,
      ],
    };
    persistWorkspace(next);
    set({ workspace: next });
  },

  addAIMessage: (msg) => {
    const ws = get().workspace;
    const next = {
      ...ws,
      aiMessages: [
        ...ws.aiMessages,
        { ...msg, id: generateId('msg'), timestamp: new Date().toISOString() },
      ],
    };
    persistWorkspace(next);
    set({ workspace: next });
  },

  clearAIConversation: () => {
    const ws = get().workspace;
    const next = { ...ws, aiMessages: [] };
    persistWorkspace(next);
    set({ workspace: next });
  },
}));
