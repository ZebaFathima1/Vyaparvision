export type UserRole = 'owner' | 'cashier' | 'platform_admin';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit';
export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'salary'
  | 'transportation'
  | 'packaging'
  | 'maintenance'
  | 'other';

export interface PublicRuntimeConfig {
  supabaseConfigured: boolean;
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
  geminiConfigured: boolean;
  geminiModel: string;
  maintenanceBanner?: {
    enabled: boolean;
    message: string;
    severity: 'info' | 'warning' | 'danger';
  };
  platformControls?: {
    aiFeatures: {
      voiceBilling: boolean;
      invoiceScanner: boolean;
      assistantChat: boolean;
      shelfAudit: boolean;
      cloudTts: boolean;
    };
    dailyAiSoftLimit: number;
    errorRateAlertPct: number;
  };
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  preferredLanguage: 'en' | 'te' | 'hi';
  role: UserRole;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  businessType: 'retail' | 'wholesale' | 'mixed';
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  gstNumber?: string;
  upiId?: string;
  preferredLanguage: 'en' | 'te' | 'hi';
  currency: 'INR';
  logoUrl?: string;
  onboardingCompleted: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  unit: string;
  purchaseCostPaise: number;
  sellingPricePaise: number;
  currentStock: number;
  reorderThreshold: number;
  targetStock: number;
  supplierId?: string;
  supplierName?: string;
  expiryDate?: string;
  imageUrl?: string;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  movementType: 'purchase' | 'sale' | 'return' | 'adjustment' | 'po_receipt' | 'reversal';
  quantityDelta: number;
  unitCostPaise: number;
  stockAfter: number;
  referenceId?: string;
  note?: string;
  createdAt: string;
}

export interface InvoiceLineInput {
  productName: string;
  quantity: number;
  unit: string;
  unitCostPaise: number;
  discountPaise?: number;
  taxPaise?: number;
  sellingPricePaise?: number;
  reorderThreshold?: number;
  targetStock?: number;
}

export interface Invoice {
  id: string;
  businessId: string;
  supplierId?: string;
  supplierName: string;
  buyerName?: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  source: 'gemini_scan' | 'manual' | 'sample_demo';
  status: 'draft' | 'confirmed' | 'reversed';
  idempotencyKey: string;
  items: InvoiceLineInput[];
  createdAt: string;
}

export interface SaleLineInput {
  productId: string;
  productName: string;
  quantity: number;
  unitPricePaise: number;
  enteredAsTotal?: boolean;
}

export interface SaleLineRecord extends SaleLineInput {
  unitCostSnapshotPaise: number;
  lineTotalPaise: number;
  lineCogsPaise: number;
  lineProfitPaise: number;
}

export interface Sale {
  id: string;
  businessId: string;
  customerId?: string;
  customerName?: string;
  receiptNumber: string;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  paymentMethod: PaymentMethod;
  source: 'manual' | 'voice' | 'text_ai';
  notes?: string;
  status: 'confirmed' | 'reversed';
  idempotencyKey: string;
  items: SaleLineRecord[];
  createdAt: string;
}

export interface Expense {
  id: string;
  businessId: string;
  category: ExpenseCategory;
  description: string;
  amountPaise: number;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank';
  expenseDate: string;
  status: 'confirmed' | 'reversed';
  createdAt: string;
}

export type CashDepositDestination = 'bank' | 'upi' | 'safe' | 'owner_draw';

export interface CashDeposit {
  id: string;
  businessId: string;
  destination: CashDepositDestination;
  amountPaise: number;
  note: string;
  source: 'voice' | 'text_ai' | 'manual';
  depositDate: string;
  status: 'confirmed' | 'reversed';
  createdAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone?: string;
  address?: string;
  creditBalancePaise: number;
  payments: {
    id: string;
    amountPaise: number;
    paymentMethod: PaymentMethod;
    note?: string;
    createdAt: string;
  }[];
  createdAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstNumber?: string;
  outstandingPaise: number;
  createdAt: string;
}

export interface PurchaseOrderItem {
  productId?: string;
  productName: string;
  quantity: number;
  unit: string;
  unitCostPaise: number;
  lineTotalPaise: number;
}

export interface PurchaseOrder {
  id: string;
  businessId: string;
  supplierId?: string;
  supplierName: string;
  poNumber: string;
  status: 'draft' | 'ordered' | 'received' | 'cancelled';
  totalEstimatedPaise: number;
  notes?: string;
  receiptIdempotencyKey?: string;
  receivedAt?: string;
  items: PurchaseOrderItem[];
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'danger';
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface MistakeWarning {
  code:
    | 'NEGATIVE_QUANTITY'
    | 'INVALID_PRICE'
    | 'INSUFFICIENT_STOCK'
    | 'BELOW_COST_LOSS'
    | 'DUPLICATE_ITEM'
    | 'MISSING_PRODUCT';
  severity: 'warning' | 'error';
  productId?: string;
  productName?: string;
  message: string;
  suggestedUnitPricePaise?: number;
  lossPaise?: number;
}

export interface RestockRecommendation {
  productId: string;
  productName: string;
  supplierId?: string;
  supplierName: string;
  unit: string;
  currentStock: number;
  reorderThreshold: number;
  targetStock: number;
  recommendedQty: number;
  unitCostPaise: number;
  estimatedCostPaise: number;
  explanation: string;
}

export interface AIInsightCard {
  id: string;
  title: string;
  summary: string;
  severity: 'info' | 'warning' | 'success' | 'danger';
  metricLabel: string;
  metricValue: string;
  whyExplanation: string;
  actionLabel: string;
  actionRoute: string;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language?: 'en' | 'te' | 'hi';
  timestamp: string;
  toolUsed?: string[];
  chartData?: { name: string; value: number }[];
  actionCard?: {
    title: string;
    description: string;
    route: string;
    buttonLabel: string;
  };
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  previousStatus?: string;
  newStatus?: string;
  createdAt: string;
}

export interface BusinessWorkspaceState {
  business: Business;
  products: Product[];
  movements: InventoryMovement[];
  invoices: Invoice[];
  sales: Sale[];
  expenses: Expense[];
  cashDeposits?: CashDeposit[];
  customers: Customer[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  notifications: AppNotification[];
  aiMessages: AIMessage[];
  auditLogs: AuditLogEntry[];
}
