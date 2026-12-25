import { getSupabaseClient } from './supabase';
import type {
  AIMessage,
  AppNotification,
  Business,
  BusinessWorkspaceState,
  Customer,
  Expense,
  InventoryMovement,
  Invoice,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Sale,
  Supplier,
} from '../types/domain';
import type { ConfirmInvoiceParams, ConfirmSaleParams } from './businessEngine';
import { createEmptyWorkspace, generateId } from './businessEngine';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_RE.test(value));
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function mapExpenseMethod(m: string): 'cash' | 'upi' | 'card' | 'bank' {
  if (m === 'upi' || m === 'card' || m === 'bank') return m;
  return 'cash';
}

function mapSettlementMethod(m: PaymentMethod): 'cash' | 'upi' | 'card' | 'bank' {
  if (m === 'upi' || m === 'card') return m;
  return 'cash';
}

async function getAccessToken(): Promise<string | null> {
  const supabase = await getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function authedFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(url, { ...options, headers });
}

export async function checkSupabaseAccess(userId: string): Promise<{
  isAdmin: boolean;
  businessId: string | null;
}> {
  const supabase = await getSupabaseClient();
  if (!supabase) return { isAdmin: false, businessId: null };

  const [adminRes, memberRes] = await Promise.all([
    supabase
      .from('platform_admins')
      .select('is_active')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle(),
    supabase
      .from('business_members')
      .select('business_id')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    isAdmin: Boolean(adminRes.data?.is_active),
    businessId: (memberRes.data?.business_id as string | undefined) ?? null,
  };
}

export async function loadWorkspaceFromSupabase(userId: string): Promise<{
  workspace: BusinessWorkspaceState | null;
  isAdmin: boolean;
  businessId: string | null;
}> {
  const supabase = await getSupabaseClient();
  if (!supabase) return { workspace: null, isAdmin: false, businessId: null };

  const { isAdmin, businessId } = await checkSupabaseAccess(userId);
  if (!businessId) {
    return { workspace: null, isAdmin, businessId: null };
  }

  const [
    bizRes,
    catRes,
    supRes,
    custRes,
    custPayRes,
    prodRes,
    movRes,
    invRes,
    salesRes,
    expRes,
    poRes,
    notifRes,
    convoRes,
  ] = await Promise.all([
    supabase.from('businesses').select('*').eq('id', businessId).single(),
    supabase.from('categories').select('*').eq('business_id', businessId),
    supabase.from('suppliers').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('customers').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('customer_payments').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('products').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('inventory_movements').select('*').eq('business_id', businessId).order('created_at', { ascending: false }).limit(200),
    supabase.from('invoices').select('*, invoice_items(*)').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('sales').select('*, sale_items(*)').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('purchase_orders').select('*, purchase_order_items(*)').eq('business_id', businessId).order('created_at', { ascending: false }),
    supabase.from('notifications').select('*').eq('business_id', businessId).order('created_at', { ascending: false }).limit(100),
    supabase
      .from('ai_conversations')
      .select('id, ai_messages(*)')
      .eq('business_id', businessId)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (bizRes.error || !bizRes.data) {
    throw new Error(bizRes.error?.message || 'Could not load your business record from Supabase.');
  }

  const b = bizRes.data;
  const business: Business = {
    id: b.id,
    ownerId: b.owner_id,
    name: b.name,
    category: b.category || 'Kirana & General Store',
    businessType: b.business_type || 'retail',
    phone: b.phone || undefined,
    address: b.address || undefined,
    city: b.city || undefined,
    state: b.state || undefined,
    pinCode: b.pin_code || undefined,
    gstNumber: b.gst_number || undefined,
    preferredLanguage: (b.preferred_language as 'en' | 'te' | 'hi') || 'en',
    currency: 'INR',
    logoUrl: b.logo_url || undefined,
    onboardingCompleted: Boolean(b.onboarding_completed),
    status: b.status || 'active',
    createdAt: b.created_at,
  };

  const categoryById = new Map<string, string>();
  for (const c of catRes.data || []) categoryById.set(c.id, c.name);

  const suppliers: Supplier[] = (supRes.data || []).map((s: any) => ({
    id: s.id,
    businessId: s.business_id,
    name: s.name,
    phone: s.phone || undefined,
    email: s.email || undefined,
    address: s.address || undefined,
    gstNumber: s.gst_number || undefined,
    outstandingPaise: toNum(s.outstanding_paise),
    createdAt: s.created_at,
  }));
  const supplierById = new Map<string, string>();
  for (const s of suppliers) supplierById.set(s.id, s.name);

  const paymentsByCustomer = new Map<string, Customer['payments']>();
  for (const p of custPayRes.data || []) {
    const arr = paymentsByCustomer.get(p.customer_id) ?? [];
    arr.push({
      id: p.id,
      amountPaise: toNum(p.amount_paise),
      paymentMethod: (p.payment_method === 'bank' ? 'upi' : p.payment_method) as PaymentMethod,
      note: p.note || undefined,
      createdAt: p.created_at,
    });
    paymentsByCustomer.set(p.customer_id, arr);
  }

  const customers: Customer[] = (custRes.data || []).map((c: any) => ({
    id: c.id,
    businessId: c.business_id,
    name: c.name,
    phone: c.phone || undefined,
    address: c.address || undefined,
    creditBalancePaise: toNum(c.credit_balance_paise),
    payments: paymentsByCustomer.get(c.id) ?? [],
    createdAt: c.created_at,
  }));
  const customerById = new Map<string, string>();
  for (const c of customers) customerById.set(c.id, c.name);

  const products: Product[] = (prodRes.data || []).map((p: any) => ({
    id: p.id,
    businessId: p.business_id,
    name: p.name,
    sku: p.sku || undefined,
    barcode: p.barcode || undefined,
    category: (p.category_id && categoryById.get(p.category_id)) || 'General',
    unit: p.unit || 'units',
    purchaseCostPaise: toNum(p.purchase_cost_paise),
    sellingPricePaise: toNum(p.selling_price_paise),
    currentStock: toNum(p.current_stock),
    reorderThreshold: toNum(p.reorder_threshold, 10),
    targetStock: toNum(p.target_stock, 30),
    supplierId: p.supplier_id || undefined,
    supplierName: (p.supplier_id && supplierById.get(p.supplier_id)) || undefined,
    expiryDate: p.expiry_date || undefined,
    imageUrl: p.image_url || undefined,
    isArchived: Boolean(p.is_archived),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));
  const productById = new Map<string, string>();
  for (const p of products) productById.set(p.id, p.name);

  const movements: InventoryMovement[] = (movRes.data || []).map((m: any) => ({
    id: m.id,
    businessId: m.business_id,
    productId: m.product_id,
    productName: productById.get(m.product_id) || 'Product',
    movementType: m.movement_type,
    quantityDelta: toNum(m.quantity_delta),
    unitCostPaise: toNum(m.unit_cost_paise),
    stockAfter: toNum(m.stock_after),
    referenceId: m.reference_id || undefined,
    note: m.note || undefined,
    createdAt: m.created_at,
  }));

  const invoices: Invoice[] = (invRes.data || []).map((inv: any) => ({
    id: inv.id,
    businessId: inv.business_id,
    supplierId: inv.supplier_id || undefined,
    supplierName: inv.supplier_name,
    invoiceNumber: inv.invoice_number,
    invoiceDate: inv.invoice_date,
    subtotalPaise: toNum(inv.subtotal_paise),
    discountPaise: toNum(inv.discount_paise),
    taxPaise: toNum(inv.tax_paise),
    grandTotalPaise: toNum(inv.grand_total_paise),
    source: inv.source || 'manual',
    status: inv.status || 'confirmed',
    idempotencyKey: inv.idempotency_key,
    items: (inv.invoice_items || []).map((li: any) => ({
      productName: li.product_name,
      quantity: toNum(li.quantity, 1),
      unit: li.unit || 'units',
      unitCostPaise: toNum(li.unit_cost_paise),
      discountPaise: toNum(li.discount_paise),
      taxPaise: toNum(li.tax_paise),
    })),
    createdAt: inv.created_at,
  }));

  const sales: Sale[] = (salesRes.data || []).map((s: any) => ({
    id: s.id,
    businessId: s.business_id,
    customerId: s.customer_id || undefined,
    customerName: (s.customer_id && customerById.get(s.customer_id)) || undefined,
    receiptNumber: s.receipt_number,
    subtotalPaise: toNum(s.subtotal_paise),
    discountPaise: toNum(s.discount_paise),
    totalPaise: toNum(s.total_paise),
    cogsPaise: toNum(s.cogs_paise),
    grossProfitPaise: toNum(s.gross_profit_paise),
    paymentMethod: s.payment_method,
    source: s.source || 'manual',
    notes: s.notes || undefined,
    status: s.status || 'confirmed',
    idempotencyKey: s.idempotency_key,
    items: (s.sale_items || []).map((si: any) => ({
      productId: si.product_id,
      productName: si.product_name,
      quantity: toNum(si.quantity, 1),
      unitPricePaise: toNum(si.unit_price_paise),
      unitCostSnapshotPaise: toNum(si.unit_cost_snapshot_paise),
      lineTotalPaise: toNum(si.line_total_paise),
      lineCogsPaise: toNum(si.line_cogs_paise),
      lineProfitPaise: toNum(si.line_profit_paise),
    })),
    createdAt: s.created_at,
  }));

  const expenses: Expense[] = (expRes.data || []).map((e: any) => ({
    id: e.id,
    businessId: e.business_id,
    category: e.category,
    description: e.description,
    amountPaise: toNum(e.amount_paise),
    paymentMethod: mapExpenseMethod(e.payment_method),
    expenseDate: e.expense_date,
    status: e.status || 'confirmed',
    createdAt: e.created_at,
  }));

  const purchaseOrders: PurchaseOrder[] = (poRes.data || []).map((po: any) => ({
    id: po.id,
    businessId: po.business_id,
    supplierId: po.supplier_id || undefined,
    supplierName: po.supplier_name,
    poNumber: po.po_number,
    status: po.status || 'draft',
    totalEstimatedPaise: toNum(po.total_estimated_paise),
    notes: po.notes || undefined,
    receiptIdempotencyKey: po.receipt_idempotency_key || undefined,
    receivedAt: po.received_at || undefined,
    items: (po.purchase_order_items || []).map((pi: any) => ({
      productId: pi.product_id || undefined,
      productName: pi.product_name,
      quantity: toNum(pi.quantity, 1),
      unit: pi.unit || 'units',
      unitCostPaise: toNum(pi.unit_cost_paise),
      lineTotalPaise: toNum(pi.line_total_paise),
    })),
    createdAt: po.created_at,
  }));

  const notifications: AppNotification[] = (notifRes.data || []).map((n: any) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    severity: n.severity || 'info',
    isRead: Boolean(n.is_read),
    actionUrl: n.action_url || undefined,
    createdAt: n.created_at,
  }));

  const rawMsgs = ((convoRes.data as any)?.ai_messages || []) as any[];
  rawMsgs.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const aiMessages: AIMessage[] = rawMsgs
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      language: m.language || 'en',
      timestamp: m.created_at,
      toolUsed: m.structured_payload?.toolUsed,
      chartData: m.structured_payload?.chartData,
      actionCard: m.structured_payload?.actionCard,
    }));

  const empty = createEmptyWorkspace(business.name, business.ownerId);
  return {
    isAdmin,
    businessId,
    workspace: {
      ...empty,
      business,
      products,
      movements,
      invoices,
      sales,
      expenses,
      customers,
      suppliers,
      purchaseOrders,
      notifications,
      aiMessages,
    },
  };
}

export async function createBusinessInSupabase(params: {
  name: string;
  category: string;
  businessType: 'retail' | 'wholesale' | 'mixed';
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  gstNumber?: string;
  preferredLanguage: 'en' | 'te' | 'hi';
}): Promise<string> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.rpc('create_business_with_owner', {
    p_name: params.name,
    p_category: params.category,
    p_business_type: params.businessType,
    p_phone: params.phone || null,
    p_address: params.address || null,
    p_city: params.city || null,
    p_state: params.state || null,
    p_pin_code: params.pinCode || null,
    p_gst_number: params.gstNumber || null,
    p_preferred_language: params.preferredLanguage,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function updateBusinessInSupabase(businessId: string, patch: Partial<Business>): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) return;
  const dbPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.category !== undefined) dbPatch.category = patch.category;
  if (patch.businessType !== undefined) dbPatch.business_type = patch.businessType;
  if (patch.phone !== undefined) dbPatch.phone = patch.phone || null;
  if (patch.address !== undefined) dbPatch.address = patch.address || null;
  if (patch.city !== undefined) dbPatch.city = patch.city || null;
  if (patch.state !== undefined) dbPatch.state = patch.state || null;
  if (patch.pinCode !== undefined) dbPatch.pin_code = patch.pinCode || null;
  if (patch.gstNumber !== undefined) dbPatch.gst_number = patch.gstNumber || null;
  if (patch.preferredLanguage !== undefined) dbPatch.preferred_language = patch.preferredLanguage;
  if (patch.onboardingCompleted !== undefined) dbPatch.onboarding_completed = patch.onboardingCompleted;

  if (Object.keys(dbPatch).length === 0) return;
  const { error } = await supabase.from('businesses').update(dbPatch).eq('id', businessId);
  if (error) throw new Error(error.message);
}

export async function confirmInvoiceInSupabase(
  businessId: string,
  params: ConfirmInvoiceParams
): Promise<string> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const pItems = params.items.map((item) => ({
    product_name: item.productName.trim(),
    quantity: Math.round(item.quantity),
    unit: item.unit || 'units',
    unit_cost_paise: Math.round(item.unitCostPaise),
  }));

  const { data, error } = await supabase.rpc('confirm_invoice', {
    p_business_id: businessId,
    p_supplier_name: params.supplierName.trim(),
    p_invoice_number: params.invoiceNumber.trim(),
    p_invoice_date: params.invoiceDate,
    p_items: pItems,
    p_discount_paise: Math.round(params.discountPaise || 0),
    p_tax_paise: Math.round(params.taxPaise || 0),
    p_idempotency_key: params.idempotencyKey || generateId('inv-key'),
    p_source: params.source || 'manual',
    p_storage_path: null,
  });

  if (error) throw new Error(error.message);

  // Apply optional custom selling prices / thresholds supplied in the scanner table
  for (const item of params.items) {
    if (item.sellingPricePaise || item.reorderThreshold || item.targetStock) {
      const update: Record<string, unknown> = {};
      if (item.sellingPricePaise && item.sellingPricePaise > 0) update.selling_price_paise = Math.round(item.sellingPricePaise);
      if (item.reorderThreshold && item.reorderThreshold >= 0) update.reorder_threshold = Math.round(item.reorderThreshold);
      if (item.targetStock && item.targetStock >= 0) update.target_stock = Math.round(item.targetStock);
      if (Object.keys(update).length > 0) {
        await supabase
          .from('products')
          .update(update)
          .eq('business_id', businessId)
          .ilike('name', item.productName.trim());
      }
    }
  }

  return data as string;
}

export async function recordSaleInSupabase(
  businessId: string,
  params: ConfirmSaleParams
): Promise<string> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const pItems = params.lines.map((line) => ({
    product_id: line.productId,
    quantity: Math.round(line.quantity),
    unit_price_paise: Math.round(line.unitPricePaise),
  }));

  const { data, error } = await supabase.rpc('record_sale', {
    p_business_id: businessId,
    p_items: pItems,
    p_discount_paise: Math.round(params.discountPaise || 0),
    p_payment_method: params.paymentMethod,
    p_idempotency_key: params.idempotencyKey || generateId('sale-key'),
    p_customer_id: params.customerId && isUuid(params.customerId) ? params.customerId : null,
    p_source: params.source || 'manual',
    p_notes: params.notes || null,
  });

  if (error) throw new Error(error.message);
  return data as string;
}

export async function reverseSaleInSupabase(saleId: string, reason: string): Promise<boolean> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('reverse_sale', {
    p_sale_id: saleId,
    p_reason: reason || 'Customer return',
  });
  if (error) throw new Error(error.message);
  return Boolean(data);
}

async function ensureCategoryId(businessId: string, categoryName: string): Promise<string | null> {
  const trimmed = (categoryName || '').trim();
  if (!trimmed) return null;
  const supabase = await getSupabaseClient();
  if (!supabase) return null;
  const { data: existing } = await supabase
    .from('categories')
    .select('id')
    .eq('business_id', businessId)
    .ilike('name', trimmed)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data: inserted } = await supabase
    .from('categories')
    .insert({ business_id: businessId, name: trimmed })
    .select('id')
    .single();
  return inserted?.id ?? null;
}

export async function upsertProductInSupabase(
  businessId: string,
  product: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const categoryId = await ensureCategoryId(businessId, product.category);

  const payload = {
    business_id: businessId,
    category_id: categoryId,
    supplier_id: product.supplierId && isUuid(product.supplierId) ? product.supplierId : null,
    name: product.name.trim(),
    sku: product.sku || null,
    barcode: product.barcode || null,
    unit: product.unit || 'units',
    purchase_cost_paise: Math.max(0, Math.round(product.purchaseCostPaise)),
    selling_price_paise: Math.max(0, Math.round(product.sellingPricePaise)),
    current_stock: Math.max(0, Math.round(product.currentStock)),
    reorder_threshold: Math.max(0, Math.round(product.reorderThreshold)),
    target_stock: Math.max(0, Math.round(product.targetStock)),
    expiry_date: product.expiryDate || null,
    image_url: product.imageUrl || null,
    is_archived: Boolean(product.isArchived),
  };

  if (product.id && isUuid(product.id)) {
    const { error } = await supabase.from('products').update(payload).eq('id', product.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('products').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function archiveProductInSupabase(productId: string): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('products').update({ is_archived: true }).eq('id', productId);
  if (error) throw new Error(error.message);
}

export async function adjustProductStockInSupabase(
  businessId: string,
  productId: string,
  delta: number,
  note: string
): Promise<void> {
  const res = await authedFetch('/api/inventory/adjust', {
    method: 'POST',
    body: JSON.stringify({ businessId, productId, delta: Math.round(delta), note }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Could not adjust stock in Supabase.');
  }
}

export async function addExpenseInSupabase(
  businessId: string,
  expense: Omit<Expense, 'id' | 'businessId' | 'status' | 'createdAt'>
): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('expenses').insert({
    business_id: businessId,
    category: expense.category,
    description: expense.description,
    amount_paise: Math.round(expense.amountPaise),
    payment_method: mapExpenseMethod(expense.paymentMethod),
    expense_date: expense.expenseDate,
    status: 'confirmed',
  });
  if (error) throw new Error(error.message);
}

export async function reverseExpenseInSupabase(expenseId: string): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('expenses').update({ status: 'reversed' }).eq('id', expenseId);
  if (error) throw new Error(error.message);
}

export async function upsertCustomerInSupabase(
  businessId: string,
  customer: Omit<Customer, 'id' | 'businessId' | 'payments' | 'createdAt'> & { id?: string }
): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const payload = {
    business_id: businessId,
    name: customer.name.trim(),
    phone: customer.phone || null,
    address: customer.address || null,
    credit_balance_paise: Math.max(0, Math.round(customer.creditBalancePaise || 0)),
  };
  if (customer.id && isUuid(customer.id)) {
    const { error } = await supabase.from('customers').update(payload).eq('id', customer.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('customers').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function settleCreditInSupabase(
  businessId: string,
  customerId: string,
  amountPaise: number,
  method: PaymentMethod,
  note?: string
): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.rpc('settle_customer_credit', {
    p_business_id: businessId,
    p_customer_id: customerId,
    p_amount_paise: Math.round(amountPaise),
    p_payment_method: mapSettlementMethod(method),
    p_idempotency_key: generateId('cpay-key'),
    p_note: note || 'Confirmed settlement',
  });
  if (error) throw new Error(error.message);
}

export async function upsertSupplierInSupabase(
  businessId: string,
  supplier: Omit<Supplier, 'id' | 'businessId' | 'createdAt'> & { id?: string }
): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const payload = {
    business_id: businessId,
    name: supplier.name.trim(),
    phone: supplier.phone || null,
    email: supplier.email || null,
    address: supplier.address || null,
    gst_number: supplier.gstNumber || null,
    outstanding_paise: Math.max(0, Math.round(supplier.outstandingPaise || 0)),
  };
  if (supplier.id && isUuid(supplier.id)) {
    const { error } = await supabase.from('suppliers').update(payload).eq('id', supplier.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('suppliers').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function createPOInSupabase(
  businessId: string,
  params: {
    supplierName: string;
    items: { productId?: string; productName: string; quantity: number; unit: string; unitCostPaise: number }[];
    notes?: string;
  }
): Promise<string> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const totalPaise = params.items.reduce((s, i) => s + Math.round(i.quantity) * Math.round(i.unitCostPaise), 0);
  const poNumber = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

  const { data: supplier } = await supabase
    .from('suppliers')
    .select('id')
    .eq('business_id', businessId)
    .ilike('name', params.supplierName.trim())
    .maybeSingle();

  const { data: po, error } = await supabase
    .from('purchase_orders')
    .insert({
      business_id: businessId,
      supplier_id: supplier?.id || null,
      supplier_name: params.supplierName.trim(),
      po_number: poNumber,
      status: 'draft',
      total_estimated_paise: totalPaise,
      notes: params.notes || null,
    })
    .select('id')
    .single();
  if (error || !po) throw new Error(error?.message || 'Could not create purchase order.');

  const lineRows = params.items.map((item) => ({
    purchase_order_id: po.id,
    product_id: item.productId && isUuid(item.productId) ? item.productId : null,
    product_name: item.productName,
    quantity: Math.max(1, Math.round(item.quantity)),
    unit: item.unit || 'units',
    unit_cost_paise: Math.max(0, Math.round(item.unitCostPaise)),
    line_total_paise: Math.max(1, Math.round(item.quantity)) * Math.max(0, Math.round(item.unitCostPaise)),
  }));
  const { error: lineErr } = await supabase.from('purchase_order_items').insert(lineRows);
  if (lineErr) throw new Error(lineErr.message);

  return po.id as string;
}

export async function receivePOInSupabase(poId: string): Promise<boolean> {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('receive_purchase_order', {
    p_po_id: poId,
    p_idempotency_key: generateId('po-rcpt'),
  });
  if (error) throw new Error(error.message);
  return Boolean(data);
}

export async function markNotificationReadInSupabase(businessId: string, id: string): Promise<void> {
  await authedFetch('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ businessId, id }),
  });
}

export async function markAllNotificationsReadInSupabase(businessId: string): Promise<void> {
  await authedFetch('/api/notifications/read-all', {
    method: 'POST',
    body: JSON.stringify({ businessId }),
  });
}

export async function pushNotificationInSupabase(
  businessId: string,
  notif: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>
): Promise<void> {
  await authedFetch('/api/notifications', {
    method: 'POST',
    body: JSON.stringify({ businessId, ...notif }),
  });
}

export async function appendAIMessageInSupabase(
  businessId: string,
  msg: Omit<AIMessage, 'id' | 'timestamp'>
): Promise<void> {
  await authedFetch('/api/ai-conversations/message', {
    method: 'POST',
    body: JSON.stringify({ businessId, ...msg }),
  });
}

export async function clearAIConversationInSupabase(businessId: string): Promise<void> {
  await authedFetch('/api/ai-conversations/clear', {
    method: 'POST',
    body: JSON.stringify({ businessId }),
  });
}
