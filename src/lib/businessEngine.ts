import type {
  AIInsightCard,
  BusinessWorkspaceState,
  Expense,
  Invoice,
  InvoiceLineInput,
  MistakeWarning,
  PaymentMethod,
  Product,
  PurchaseOrder,
  RestockRecommendation,
  Sale,
  SaleLineInput,
  SaleLineRecord,
} from '../types/domain';

export const SAMPLE_INVOICE_VV028 = {
  supplierName: 'Deccan Sample Wholesale',
  buyerName: 'Siri Demo Kirana',
  invoiceNumber: 'VV-028',
  invoiceDate: new Date().toISOString().slice(0, 10),
  discountPaise: 0,
  taxPaise: 0,
  source: 'sample_demo' as const,
  items: [
    {
      productName: 'Rice',
      quantity: 20,
      unit: 'units',
      unitCostPaise: 5000, // ₹50
      sellingPricePaise: 6200, // ₹62
      reorderThreshold: 10,
      targetStock: 40,
    },
    {
      productName: 'Biscuits',
      quantity: 30,
      unit: 'packets',
      unitCostPaise: 1600, // ₹16
      sellingPricePaise: 2000, // ₹20
      reorderThreshold: 25,
      targetStock: 50,
    },
    {
      productName: 'Cooking oil',
      quantity: 10,
      unit: 'units',
      unitCostPaise: 12000, // ₹120
      sellingPricePaise: 14500, // ₹145
      reorderThreshold: 8,
      targetStock: 24,
    },
  ] satisfies InvoiceLineInput[],
};

export function createEmptyWorkspace(name = 'My Kirana Store', ownerId = 'local-demo-owner'): BusinessWorkspaceState {
  const now = new Date().toISOString();
  return {
    business: {
      id: 'biz-siri-demo',
      ownerId,
      name,
      category: 'Kirana & General Store',
      businessType: 'retail',
      phone: '+91 98490 00000',
      city: 'Hyderabad',
      state: 'Telangana',
      pinCode: '500032',
      preferredLanguage: 'en',
      currency: 'INR',
      onboardingCompleted: true,
      status: 'active',
      createdAt: now,
    },
    products: [],
    movements: [],
    invoices: [],
    sales: [],
    expenses: [],
    customers: [],
    suppliers: [],
    purchaseOrders: [],
    notifications: [],
    aiMessages: [],
    auditLogs: [],
  };
}

export function createSeededDemoWorkspace(): BusinessWorkspaceState {
  const base = createEmptyWorkspace('Siri Demo Kirana', 'demo-owner-1');
  const now = new Date();
  const iso = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString();
  };

  // Start by applying VV-028 deterministically so every number is real and consistent
  const res = applyConfirmedInvoice(base, {
    supplierName: SAMPLE_INVOICE_VV028.supplierName,
    buyerName: SAMPLE_INVOICE_VV028.buyerName,
    invoiceNumber: SAMPLE_INVOICE_VV028.invoiceNumber,
    invoiceDate: iso(0).slice(0, 10),
    discountPaise: 0,
    taxPaise: 0,
    source: 'sample_demo',
    idempotencyKey: 'sample-vv-028-initial',
    items: SAMPLE_INVOICE_VV028.items,
  });

  if (!res.ok) return base;
  const state = res.state;

  // Add realistic customers & supplier details for demo exploration
  state.suppliers = state.suppliers.map((s) =>
    s.name === 'Deccan Sample Wholesale'
      ? {
          ...s,
          phone: '+91 40 2345 6789',
          email: 'orders@deccanwholesale.example',
          address: 'Begum Bazar, Hyderabad',
          gstNumber: '36AAACD1234F1Z5',
        }
      : s
  );

  state.customers = [
    {
      id: 'cust-lakshmi',
      businessId: state.business.id,
      name: 'Lakshmi Devi',
      phone: '+91 98480 11223',
      address: 'Road No. 4, Madhapur',
      creditBalancePaise: 45000, // ₹450 pending
      payments: [],
      createdAt: iso(12),
    },
    {
      id: 'cust-ramesh',
      businessId: state.business.id,
      name: 'Ramesh Rao',
      phone: '+91 90001 44556',
      address: 'KPHB Colony, Phase 3',
      creditBalancePaise: 0,
      payments: [
        {
          id: 'cpay-1',
          amountPaise: 24000,
          paymentMethod: 'upi',
          note: 'Settled monthly bill',
          createdAt: iso(2),
        },
      ],
      createdAt: iso(20),
    },
  ];

  // Add one operating expense separate from inventory purchases
  state.expenses = [
    {
      id: 'exp-elec-1',
      businessId: state.business.id,
      category: 'electricity',
      description: 'Monthly shop electricity bill',
      amountPaise: 185000, // ₹1,850
      paymentMethod: 'upi',
      expenseDate: iso(0).slice(0, 10),
      status: 'confirmed',
      createdAt: iso(0),
    },
  ];

  // Ensure notification about ready demo workspace
  state.notifications = [
    {
      id: 'notif-welcome',
      title: 'Sample invoice VV-028 loaded',
      message: 'Rice (20), Biscuits (30), and Cooking oil (10) are ready. Inventory cost: ₹2,680.',
      severity: 'info',
      isRead: false,
      actionUrl: '/inventory',
      createdAt: iso(0),
    },
  ];

  return state;
}

export function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function recalculateInvoiceTotals(
  items: InvoiceLineInput[],
  discountPaise = 0,
  taxPaise = 0
) {
  const safeDiscount = Math.max(0, Math.round(discountPaise || 0));
  const safeTax = Math.max(0, Math.round(taxPaise || 0));
  const lineTotals = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitCost = Math.max(0, Math.round(item.unitCostPaise || 0));
    const itemDiscount = Math.max(0, Math.round(item.discountPaise || 0));
    const itemTax = Math.max(0, Math.round(item.taxPaise || 0));
    return Math.max(0, Math.round(qty * unitCost) - itemDiscount + itemTax);
  });
  const subtotalPaise = lineTotals.reduce((acc, n) => acc + n, 0);
  const grandTotalPaise = Math.max(0, subtotalPaise - safeDiscount + safeTax);
  return { lineTotals, subtotalPaise, discountPaise: safeDiscount, taxPaise: safeTax, grandTotalPaise };
}

export function calculateWeightedAverageCost(
  existingStock: number,
  existingCostPaise: number,
  incomingQty: number,
  incomingCostPaise: number
): number {
  const totalQty = existingStock + incomingQty;
  if (totalQty <= 0) return Math.max(0, Math.round(incomingCostPaise));
  return Math.round(
    (existingStock * existingCostPaise + incomingQty * incomingCostPaise) / totalQty
  );
}

export interface ConfirmInvoiceParams {
  supplierName: string;
  buyerName?: string;
  invoiceNumber: string;
  invoiceDate: string;
  items: InvoiceLineInput[];
  discountPaise?: number;
  taxPaise?: number;
  source: 'gemini_scan' | 'manual' | 'sample_demo';
  idempotencyKey: string;
}

export function applyConfirmedInvoice(
  state: BusinessWorkspaceState,
  params: ConfirmInvoiceParams
): { ok: true; state: BusinessWorkspaceState; invoice: Invoice } | { ok: false; error: string; duplicate?: boolean } {
  const supplierName = params.supplierName.trim();
  const invoiceNumber = params.invoiceNumber.trim();

  if (!supplierName || !invoiceNumber) {
    return { ok: false, error: 'Supplier name and invoice number are required.' };
  }
  if (!params.items.length) {
    return { ok: false, error: 'Invoice must contain at least one line item.' };
  }
  for (const item of params.items) {
    if (!item.productName.trim() || item.quantity <= 0 || item.unitCostPaise < 0) {
      return { ok: false, error: `Invalid item entry: ${item.productName || 'unnamed product'}.` };
    }
  }

  // Duplicate detection: business + supplier + invoice number OR idempotency key
  const duplicate = state.invoices.find(
    (inv) =>
      inv.businessId === state.business.id &&
      (inv.idempotencyKey === params.idempotencyKey ||
        (inv.supplierName.toLowerCase() === supplierName.toLowerCase() &&
          inv.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase()))
  );
  if (duplicate) {
    return {
      ok: false,
      duplicate: true,
      error: `Duplicate invoice detected: ${invoiceNumber} from ${supplierName} has already been confirmed.`,
    };
  }

  const now = new Date().toISOString();
  const totals = recalculateInvoiceTotals(params.items, params.discountPaise, params.taxPaise);

  // Upsert supplier
  let supplier = state.suppliers.find((s) => s.name.toLowerCase() === supplierName.toLowerCase());
  const nextSuppliers = [...state.suppliers];
  if (!supplier) {
    supplier = {
      id: generateId('sup'),
      businessId: state.business.id,
      name: supplierName,
      outstandingPaise: 0,
      createdAt: now,
    };
    nextSuppliers.push(supplier);
  }

  const nextProducts = state.products.map((p) => ({ ...p }));
  const nextMovements = [...state.movements];

  const invoiceId = generateId('inv');

  for (const line of params.items) {
    const cleanName = line.productName.trim();
    const qty = Math.round(line.quantity);
    const unitCost = Math.round(line.unitCostPaise);
    const idx = nextProducts.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());

    if (idx === -1) {
      const defaultSell =
        typeof line.sellingPricePaise === 'number' && line.sellingPricePaise > 0
          ? Math.round(line.sellingPricePaise)
          : Math.round(unitCost * 1.25);
      const newProduct: Product = {
        id: generateId('prod'),
        businessId: state.business.id,
        name: cleanName,
        category: inferCategory(cleanName),
        unit: line.unit || 'units',
        purchaseCostPaise: unitCost,
        sellingPricePaise: defaultSell,
        currentStock: qty,
        reorderThreshold: line.reorderThreshold ?? 10,
        targetStock: line.targetStock ?? 30,
        supplierId: supplier.id,
        supplierName: supplier.name,
        createdAt: now,
        updatedAt: now,
      };
      nextProducts.push(newProduct);
      nextMovements.unshift({
        id: generateId('mov'),
        businessId: state.business.id,
        productId: newProduct.id,
        productName: newProduct.name,
        movementType: 'purchase',
        quantityDelta: qty,
        unitCostPaise: unitCost,
        stockAfter: qty,
        referenceId: invoiceId,
        note: `Invoice ${invoiceNumber} · ${supplierName}`,
        createdAt: now,
      });
    } else {
      const existing = nextProducts[idx];
      const newStock = existing.currentStock + qty;
      const newCost = calculateWeightedAverageCost(
        existing.currentStock,
        existing.purchaseCostPaise,
        qty,
        unitCost
      );
      nextProducts[idx] = {
        ...existing,
        currentStock: newStock,
        purchaseCostPaise: newCost,
        supplierId: existing.supplierId ?? supplier.id,
        supplierName: existing.supplierName ?? supplier.name,
        updatedAt: now,
      };
      nextMovements.unshift({
        id: generateId('mov'),
        businessId: state.business.id,
        productId: existing.id,
        productName: existing.name,
        movementType: 'purchase',
        quantityDelta: qty,
        unitCostPaise: unitCost,
        stockAfter: newStock,
        referenceId: invoiceId,
        note: `Invoice ${invoiceNumber} · ${supplierName} (Weighted avg updated)`,
        createdAt: now,
      });
    }
  }

  const invoice: Invoice = {
    id: invoiceId,
    businessId: state.business.id,
    supplierId: supplier.id,
    supplierName,
    buyerName: params.buyerName || state.business.name,
    invoiceNumber,
    invoiceDate: params.invoiceDate,
    subtotalPaise: totals.subtotalPaise,
    discountPaise: totals.discountPaise,
    taxPaise: totals.taxPaise,
    grandTotalPaise: totals.grandTotalPaise,
    source: params.source,
    status: 'confirmed',
    idempotencyKey: params.idempotencyKey,
    items: params.items,
    createdAt: now,
  };

  return {
    ok: true,
    invoice,
    state: {
      ...state,
      suppliers: nextSuppliers,
      products: nextProducts,
      movements: nextMovements,
      invoices: [invoice, ...state.invoices],
    },
  };
}

function inferCategory(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('rice') || n.includes('dal') || n.includes('wheat') || n.includes('atta')) return 'Grains & Staples';
  if (n.includes('oil') || n.includes('ghee')) return 'Oils & Ghee';
  if (n.includes('biscuit') || n.includes('chip') || n.includes('snack')) return 'Snacks & Biscuits';
  if (n.includes('milk') || n.includes('curd') || n.includes('paneer')) return 'Dairy';
  if (n.includes('soap') || n.includes('shampoo') || n.includes('detergent')) return 'Household';
  if (n.includes('tea') || n.includes('coffee') || n.includes('juice')) return 'Beverages';
  return 'General Grocery';
}

export function detectSaleMistakes(
  products: Product[],
  lines: SaleLineInput[],
  discountPaise = 0
): MistakeWarning[] {
  const warnings: MistakeWarning[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (!line.productId) {
      warnings.push({
        code: 'MISSING_PRODUCT',
        severity: 'error',
        message: 'A line item is missing a matched product from inventory.',
      });
      continue;
    }
    const product = products.find((p) => p.id === line.productId);
    if (!product) {
      warnings.push({
        code: 'MISSING_PRODUCT',
        severity: 'error',
        productName: line.productName,
        message: `Product "${line.productName}" does not exist in inventory.`,
      });
      continue;
    }

    if (seen.has(product.id)) {
      warnings.push({
        code: 'DUPLICATE_ITEM',
        severity: 'warning',
        productId: product.id,
        productName: product.name,
        message: `${product.name} appears more than once in this bill. Combine into a single line to avoid duplicates.`,
      });
    }
    seen.add(product.id);

    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      warnings.push({
        code: 'NEGATIVE_QUANTITY',
        severity: 'error',
        productId: product.id,
        productName: product.name,
        message: `Quantity for ${product.name} must be greater than zero.`,
      });
      continue;
    }

    if (!Number.isFinite(line.unitPricePaise) || line.unitPricePaise <= 0) {
      warnings.push({
        code: 'INVALID_PRICE',
        severity: 'error',
        productId: product.id,
        productName: product.name,
        message: `Selling price for ${product.name} must be greater than ₹0.`,
      });
      continue;
    }

    if (line.quantity > product.currentStock) {
      warnings.push({
        code: 'INSUFFICIENT_STOCK',
        severity: 'error',
        productId: product.id,
        productName: product.name,
        message: `Insufficient stock for ${product.name}. Available: ${product.currentStock} ${product.unit}, requested: ${line.quantity}.`,
      });
    }

    // Check selling below purchase cost (catches total-vs-unit confusion!)
    if (line.unitPricePaise < product.purchaseCostPaise) {
      const revenue = Math.round(line.quantity * line.unitPricePaise);
      const cogs = Math.round(line.quantity * product.purchaseCostPaise);
      const lossPaise = cogs - revenue;
      const lossRupees = Math.round(lossPaise / 100);
      const enteredTotalRupees = Math.round(revenue / 100);
      const looksLikeTotal =
        line.enteredAsTotal || (line.quantity > 1 && revenue >= product.purchaseCostPaise);
      const suggestedUnitPricePaise = looksLikeTotal ? revenue : product.sellingPricePaise;
      const suggestedRupees = Math.round(suggestedUnitPricePaise / 100);

      warnings.push({
        code: 'BELOW_COST_LOSS',
        severity: 'warning',
        productId: product.id,
        productName: product.name,
        lossPaise,
        suggestedUnitPricePaise,
        message: looksLikeTotal
          ? `This sale would result in a ₹${lossRupees} gross loss. Did you mean ₹${enteredTotalRupees} per ${product.unit.replace(/s$/, '')}?`
          : `Selling ${product.name} below purchase cost (₹${product.purchaseCostPaise / 100}) creates a ₹${lossRupees} gross loss. Suggested price: ₹${suggestedRupees}.`,
      });
    }
  }

  // Discount exceeds subtotal check
  const subtotal = lines.reduce(
    (sum, l) => sum + Math.round((l.quantity || 0) * (l.unitPricePaise || 0)),
    0
  );
  if (discountPaise > subtotal && subtotal > 0) {
    warnings.push({
      code: 'INVALID_PRICE',
      severity: 'error',
      message: 'Discount cannot exceed the bill subtotal.',
    });
  }

  return warnings;
}

export function computeSaleTotals(
  products: Product[],
  lines: SaleLineInput[],
  discountPaise = 0
): {
  records: SaleLineRecord[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
} {
  const records: SaleLineRecord[] = lines.map((line) => {
    const product = products.find((p) => p.id === line.productId);
    const unitCost = product?.purchaseCostPaise ?? 0;
    const qty = Math.round(line.quantity);
    const unitPrice = Math.round(line.unitPricePaise);
    const lineTotal = qty * unitPrice;
    const lineCogs = qty * unitCost;
    return {
      ...line,
      quantity: qty,
      unitPricePaise: unitPrice,
      unitCostSnapshotPaise: unitCost,
      lineTotalPaise: lineTotal,
      lineCogsPaise: lineCogs,
      lineProfitPaise: lineTotal - lineCogs,
    };
  });

  const subtotalPaise = records.reduce((acc, r) => acc + r.lineTotalPaise, 0);
  const safeDiscount = Math.max(0, Math.min(subtotalPaise, Math.round(discountPaise || 0)));
  const totalPaise = subtotalPaise - safeDiscount;
  const cogsPaise = records.reduce((acc, r) => acc + r.lineCogsPaise, 0);
  const grossProfitPaise = totalPaise - cogsPaise;

  return { records, subtotalPaise, discountPaise: safeDiscount, totalPaise, cogsPaise, grossProfitPaise };
}

export interface ConfirmSaleParams {
  lines: SaleLineInput[];
  discountPaise?: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  source: 'manual' | 'voice' | 'text_ai';
  notes?: string;
  idempotencyKey: string;
  allowIntentionalLoss?: boolean;
}

export function applyConfirmedSale(
  state: BusinessWorkspaceState,
  params: ConfirmSaleParams
):
  | { ok: true; state: BusinessWorkspaceState; sale: Sale }
  | { ok: false; error: string; warnings?: MistakeWarning[] } {
  const existing = state.sales.find((s) => s.idempotencyKey === params.idempotencyKey);
  if (existing) {
    return { ok: true, state, sale: existing };
  }

  if (!params.lines.length) {
    return { ok: false, error: 'Add at least one item to record a sale.' };
  }

  const warnings = detectSaleMistakes(state.products, params.lines, params.discountPaise);
  const blocking = warnings.filter((w) => w.severity === 'error');
  if (blocking.length > 0) {
    return { ok: false, error: blocking[0].message, warnings };
  }
  const lossWarnings = warnings.filter((w) => w.code === 'BELOW_COST_LOSS');
  if (lossWarnings.length > 0 && !params.allowIntentionalLoss) {
    return { ok: false, error: lossWarnings[0].message, warnings };
  }

  const totals = computeSaleTotals(state.products, params.lines, params.discountPaise);
  const now = new Date().toISOString();
  const saleId = generateId('sale');
  const receiptNumber = `VV-${String(state.sales.length + 101).padStart(4, '0')}`;

  const nextProducts = state.products.map((p) => ({ ...p }));
  const nextMovements = [...state.movements];

  for (const line of totals.records) {
    const idx = nextProducts.findIndex((p) => p.id === line.productId);
    if (idx === -1) return { ok: false, error: `Product missing: ${line.productName}` };
    const newStock = nextProducts[idx].currentStock - line.quantity;
    if (newStock < 0) return { ok: false, error: `Negative inventory blocked for ${line.productName}.` };
    nextProducts[idx] = { ...nextProducts[idx], currentStock: newStock, updatedAt: now };

    nextMovements.unshift({
      id: generateId('mov'),
      businessId: state.business.id,
      productId: line.productId,
      productName: line.productName,
      movementType: 'sale',
      quantityDelta: -line.quantity,
      unitCostPaise: line.unitCostSnapshotPaise,
      stockAfter: newStock,
      referenceId: saleId,
      note: `Sale receipt ${receiptNumber}`,
      createdAt: now,
    });
  }

  const customer = params.customerId
    ? state.customers.find((c) => c.id === params.customerId)
    : undefined;

  const nextCustomers = state.customers.map((c) =>
    params.paymentMethod === 'credit' && c.id === params.customerId
      ? { ...c, creditBalancePaise: c.creditBalancePaise + totals.totalPaise }
      : c
  );

  const sale: Sale = {
    id: saleId,
    businessId: state.business.id,
    customerId: customer?.id,
    customerName: customer?.name,
    receiptNumber,
    subtotalPaise: totals.subtotalPaise,
    discountPaise: totals.discountPaise,
    totalPaise: totals.totalPaise,
    cogsPaise: totals.cogsPaise,
    grossProfitPaise: totals.grossProfitPaise,
    paymentMethod: params.paymentMethod,
    source: params.source,
    notes: params.notes,
    status: 'confirmed',
    idempotencyKey: params.idempotencyKey,
    items: totals.records,
    createdAt: now,
  };

  return {
    ok: true,
    sale,
    state: {
      ...state,
      products: nextProducts,
      movements: nextMovements,
      customers: nextCustomers,
      sales: [sale, ...state.sales],
    },
  };
}

export function reverseConfirmedSale(
  state: BusinessWorkspaceState,
  saleId: string,
  reason = 'Reversed by owner'
): { ok: true; state: BusinessWorkspaceState } | { ok: false; error: string } {
  const sale = state.sales.find((s) => s.id === saleId);
  if (!sale) return { ok: false, error: 'Sale not found.' };
  if (sale.status === 'reversed') return { ok: false, error: 'Sale is already reversed.' };

  const now = new Date().toISOString();
  const nextProducts = state.products.map((p) => ({ ...p }));
  const nextMovements = [...state.movements];

  for (const line of sale.items) {
    const idx = nextProducts.findIndex((p) => p.id === line.productId);
    if (idx !== -1) {
      const stockAfter = nextProducts[idx].currentStock + line.quantity;
      nextProducts[idx] = { ...nextProducts[idx], currentStock: stockAfter, updatedAt: now };
      nextMovements.unshift({
        id: generateId('mov'),
        businessId: state.business.id,
        productId: line.productId,
        productName: line.productName,
        movementType: 'reversal',
        quantityDelta: line.quantity,
        unitCostPaise: line.unitCostSnapshotPaise,
        stockAfter,
        referenceId: sale.id,
        note: `Reversed ${sale.receiptNumber}: ${reason}`,
        createdAt: now,
      });
    }
  }

  const nextCustomers =
    sale.paymentMethod === 'credit' && sale.customerId
      ? state.customers.map((c) =>
          c.id === sale.customerId
            ? { ...c, creditBalancePaise: Math.max(0, c.creditBalancePaise - sale.totalPaise) }
            : c
        )
      : state.customers;

  return {
    ok: true,
    state: {
      ...state,
      products: nextProducts,
      movements: nextMovements,
      customers: nextCustomers,
      sales: state.sales.map((s) =>
        s.id === saleId ? { ...s, status: 'reversed', notes: `${s.notes ? s.notes + ' · ' : ''}Reversed: ${reason}` } : s
      ),
    },
  };
}

export function computeRestockingRecommendations(products: Product[]): RestockRecommendation[] {
  return products
    .filter((p) => !p.isArchived && p.currentStock <= p.reorderThreshold)
    .map((p) => {
      const recommendedQty = Math.max(0, p.targetStock - p.currentStock);
      const estimatedCostPaise = recommendedQty * p.purchaseCostPaise;
      return {
        productId: p.id,
        productName: p.name,
        supplierId: p.supplierId,
        supplierName: p.supplierName || 'Preferred Wholesale Supplier',
        unit: p.unit,
        currentStock: p.currentStock,
        reorderThreshold: p.reorderThreshold,
        targetStock: p.targetStock,
        recommendedQty,
        unitCostPaise: p.purchaseCostPaise,
        estimatedCostPaise,
        explanation: `Current stock (${p.currentStock}) is at or below the reorder threshold (${p.reorderThreshold}). Target stock (${p.targetStock}) minus current stock (${p.currentStock}) = ${recommendedQty} ${p.unit} at last cost ₹${p.purchaseCostPaise / 100}/${p.unit.replace(/s$/, '')}.`,
      };
    })
    .filter((r) => r.recommendedQty > 0)
    .sort((a, b) => b.estimatedCostPaise - a.estimatedCostPaise);
}

export function createPurchaseOrderDraft(
  state: BusinessWorkspaceState,
  params: {
    supplierName: string;
    items: { productId?: string; productName: string; quantity: number; unit: string; unitCostPaise: number }[];
    notes?: string;
  }
): { state: BusinessWorkspaceState; po: PurchaseOrder } {
  const now = new Date().toISOString();
  const items = params.items.map((i) => ({
    ...i,
    quantity: Math.max(1, Math.round(i.quantity)),
    unitCostPaise: Math.max(0, Math.round(i.unitCostPaise)),
    lineTotalPaise: Math.max(1, Math.round(i.quantity)) * Math.max(0, Math.round(i.unitCostPaise)),
  }));
  const totalEstimatedPaise = items.reduce((s, i) => s + i.lineTotalPaise, 0);
  const supplier = state.suppliers.find((s) => s.name.toLowerCase() === params.supplierName.toLowerCase());

  const po: PurchaseOrder = {
    id: generateId('po'),
    businessId: state.business.id,
    supplierId: supplier?.id,
    supplierName: params.supplierName,
    poNumber: `PO-${String(state.purchaseOrders.length + 101).padStart(4, '0')}`,
    status: 'draft',
    totalEstimatedPaise,
    notes: params.notes,
    items,
    createdAt: now,
  };

  // Creating a PO MUST NOT increase inventory
  return {
    po,
    state: {
      ...state,
      purchaseOrders: [po, ...state.purchaseOrders],
    },
  };
}

export function receivePurchaseOrder(
  state: BusinessWorkspaceState,
  poId: string,
  idempotencyKey = `recv-${poId}`
): { ok: true; state: BusinessWorkspaceState; alreadyReceived?: boolean } | { ok: false; error: string } {
  const po = state.purchaseOrders.find((p) => p.id === poId);
  if (!po) return { ok: false, error: 'Purchase order not found.' };
  if (po.status === 'received' || po.receiptIdempotencyKey === idempotencyKey) {
    return { ok: true, state, alreadyReceived: true };
  }
  if (po.status === 'cancelled') {
    return { ok: false, error: 'Cancelled purchase orders cannot be received.' };
  }

  const now = new Date().toISOString();
  const nextProducts = state.products.map((p) => ({ ...p }));
  const nextMovements = [...state.movements];

  for (const item of po.items) {
    const idx = nextProducts.findIndex(
      (p) => (item.productId && p.id === item.productId) || p.name.toLowerCase() === item.productName.toLowerCase()
    );
    if (idx !== -1) {
      const existing = nextProducts[idx];
      const newStock = existing.currentStock + item.quantity;
      const newCost = calculateWeightedAverageCost(
        existing.currentStock,
        existing.purchaseCostPaise,
        item.quantity,
        item.unitCostPaise
      );
      nextProducts[idx] = { ...existing, currentStock: newStock, purchaseCostPaise: newCost, updatedAt: now };
      nextMovements.unshift({
        id: generateId('mov'),
        businessId: state.business.id,
        productId: existing.id,
        productName: existing.name,
        movementType: 'po_receipt',
        quantityDelta: item.quantity,
        unitCostPaise: item.unitCostPaise,
        stockAfter: newStock,
        referenceId: po.id,
        note: `Received ${po.poNumber} from ${po.supplierName}`,
        createdAt: now,
      });
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      products: nextProducts,
      movements: nextMovements,
      purchaseOrders: state.purchaseOrders.map((p) =>
        p.id === poId ? { ...p, status: 'received', receiptIdempotencyKey: idempotencyKey, receivedAt: now } : p
      ),
    },
  };
}

export function settleCustomerCredit(
  state: BusinessWorkspaceState,
  customerId: string,
  amountPaise: number,
  paymentMethod: PaymentMethod,
  note?: string
): { ok: true; state: BusinessWorkspaceState } | { ok: false; error: string } {
  const cust = state.customers.find((c) => c.id === customerId);
  if (!cust) return { ok: false, error: 'Customer not found.' };
  if (amountPaise <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
  if (amountPaise > cust.creditBalancePaise) {
    return { ok: false, error: 'Payment amount cannot exceed outstanding credit balance.' };
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    state: {
      ...state,
      customers: state.customers.map((c) =>
        c.id === customerId
          ? {
              ...c,
              creditBalancePaise: c.creditBalancePaise - amountPaise,
              payments: [
                {
                  id: generateId('cpay'),
                  amountPaise,
                  paymentMethod,
                  note,
                  createdAt: now,
                },
                ...c.payments,
              ],
            }
          : c
      ),
    },
  };
}

export function computeBusinessMetrics(state: BusinessWorkspaceState, filterSales?: Sale[], filterExpenses?: Expense[]) {
  const activeSales = (filterSales ?? state.sales).filter((s) => s.status === 'confirmed');
  const activeExpenses = (filterExpenses ?? state.expenses).filter((e) => e.status === 'confirmed');

  const revenuePaise = activeSales.reduce((acc, s) => acc + s.totalPaise, 0);
  const cogsPaise = activeSales.reduce((acc, s) => acc + s.cogsPaise, 0);
  const grossProfitPaise = activeSales.reduce((acc, s) => acc + s.grossProfitPaise, 0);
  const operatingExpensesPaise = activeExpenses.reduce((acc, e) => acc + e.amountPaise, 0);
  const operatingResultPaise = grossProfitPaise - operatingExpensesPaise;

  const inventoryValuePaise = state.products
    .filter((p) => !p.isArchived)
    .reduce((acc, p) => acc + p.currentStock * p.purchaseCostPaise, 0);

  const lowStockProducts = state.products.filter((p) => !p.isArchived && p.currentStock <= p.reorderThreshold);
  const totalCustomerCreditPaise = state.customers.reduce((acc, c) => acc + c.creditBalancePaise, 0);

  return {
    revenuePaise,
    cogsPaise,
    grossProfitPaise,
    operatingExpensesPaise,
    operatingResultPaise,
    inventoryValuePaise,
    totalTransactions: activeSales.length,
    lowStockCount: lowStockProducts.length,
    totalCustomerCreditPaise,
    grossMarginPct: revenuePaise > 0 ? Math.round((grossProfitPaise / revenuePaise) * 1000) / 10 : 0,
  };
}

export function buildContextualAIInsights(state: BusinessWorkspaceState): AIInsightCard[] {
  const cards: AIInsightCard[] = [];
  const restock = computeRestockingRecommendations(state.products);
  if (restock.length > 0) {
    const top = restock[0];
    cards.push({
      id: `insight-restock-${top.productId}`,
      title: `Restock ${top.productName} soon`,
      summary: `${top.currentStock} ${top.unit} remaining. Order ${top.recommendedQty} ${top.unit} to reach your target of ${top.targetStock}.`,
      severity: top.currentStock === 0 ? 'danger' : 'warning',
      metricLabel: 'Estimated PO',
      metricValue: `₹${(top.estimatedCostPaise / 100).toLocaleString('en-IN')}`,
      whyExplanation: top.explanation,
      actionLabel: 'Create order draft',
      actionRoute: '/orders',
    });
  }

  // Low margin check
  const lowMargin = state.products.find(
    (p) => !p.isArchived && p.sellingPricePaise > 0 && (p.sellingPricePaise - p.purchaseCostPaise) / p.sellingPricePaise < 0.12
  );
  if (lowMargin) {
    const pct = Math.round(((lowMargin.sellingPricePaise - lowMargin.purchaseCostPaise) / lowMargin.sellingPricePaise) * 100);
    cards.push({
      id: `insight-margin-${lowMargin.id}`,
      title: `Tight margin on ${lowMargin.name}`,
      summary: `Selling at ₹${lowMargin.sellingPricePaise / 100} vs cost ₹${lowMargin.purchaseCostPaise / 100} (${pct}% margin).`,
      severity: 'info',
      metricLabel: 'Gross margin',
      metricValue: `${pct}%`,
      whyExplanation: `Margin is computed as (selling price ₹${lowMargin.sellingPricePaise / 100} - weighted average cost ₹${lowMargin.purchaseCostPaise / 100}) / selling price.`,
      actionLabel: 'Review pricing',
      actionRoute: '/inventory',
    });
  }

  // Best-selling product check from actual sales
  const confirmedSales = state.sales.filter((s) => s.status === 'confirmed');
  if (confirmedSales.length > 0) {
    const byProd = new Map<string, { name: string; revenue: number; qty: number; profit: number }>();
    for (const s of confirmedSales) {
      for (const item of s.items) {
        const cur = byProd.get(item.productId) ?? { name: item.productName, revenue: 0, qty: 0, profit: 0 };
        cur.revenue += item.lineTotalPaise;
        cur.qty += item.quantity;
        cur.profit += item.lineProfitPaise;
        byProd.set(item.productId, cur);
      }
    }
    const topSeller = Array.from(byProd.values()).sort((a, b) => b.revenue - a.revenue)[0];
    if (topSeller) {
      cards.push({
        id: 'insight-top-seller',
        title: `${topSeller.name} leads sales`,
        summary: `${topSeller.qty} units sold generating ₹${(topSeller.revenue / 100).toLocaleString('en-IN')} in revenue.`,
        severity: 'success',
        metricLabel: 'Gross profit',
        metricValue: `₹${(topSeller.profit / 100).toLocaleString('en-IN')}`,
        whyExplanation: `Summed from ${confirmedSales.length} confirmed sale receipts in your ledger (excludes reversed bills).`,
        actionLabel: 'View analytics',
        actionRoute: '/analytics',
      });
    }
  }

  // Customer credit check
  const pendingCredit = state.customers.filter((c) => c.creditBalancePaise > 0);
  if (pendingCredit.length > 0) {
    const totalPending = pendingCredit.reduce((acc, c) => acc + c.creditBalancePaise, 0);
    cards.push({
      id: 'insight-credit',
      title: `${pendingCredit.length} customer${pendingCredit.length > 1 ? 's' : ''} with pending credit`,
      summary: `Collect ₹${(totalPending / 100).toLocaleString('en-IN')} in outstanding udhaar balances.`,
      severity: 'info',
      metricLabel: 'Receivables',
      metricValue: `₹${(totalPending / 100).toLocaleString('en-IN')}`,
      whyExplanation: `Aggregated from unpaid customer balances in your customer ledger.`,
      actionLabel: 'View customers',
      actionRoute: '/customers',
    });
  }

  return cards;
}

export function getProductStatus(product: Product): 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired' {
  if (product.expiryDate) {
    const now = new Date();
    const exp = new Date(product.expiryDate);
    const diffDays = (exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < 0) return 'expired';
    if (diffDays <= 30) return 'expiring_soon';
  }
  if (product.currentStock <= 0) return 'out_of_stock';
  if (product.currentStock <= product.reorderThreshold) return 'low_stock';
  return 'in_stock';
}
