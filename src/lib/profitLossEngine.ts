import type { BusinessWorkspaceState, ExpenseCategory, PaymentMethod } from '../types/domain';
import { getTodayISTKey } from './utils';

export type PnLPeriod = 'daily' | 'monthly' | '3m' | '6m' | 'yearly' | 'all';

export const PNL_PERIOD_OPTIONS: Array<{ id: PnLPeriod; label: string; shortLabel: string; description: string }> = [
  { id: 'daily', label: 'Daily (14 Days)', shortLabel: 'Daily', description: 'Day-by-day sales, expenses & P&L for the last 14 days' },
  { id: 'monthly', label: 'Monthly (30 Days)', shortLabel: 'Monthly', description: 'Full 30-day rolling daily trend & monthly totals' },
  { id: '3m', label: '3 Months', shortLabel: '3 Months', description: 'Quarter view across the last 3 calendar months' },
  { id: '6m', label: '6 Months', shortLabel: '6 Months', description: 'Half-yearly performance across the last 6 months' },
  { id: 'yearly', label: 'Yearly (12 Months)', shortLabel: 'Yearly', description: 'Full 12-month annual Profit & Loss overview' },
  { id: 'all', label: 'All Time', shortLabel: 'All Time', description: 'Complete history across all recorded entries' },
];

export interface PnLBucket {
  key: string;
  label: string;
  revenuePaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  expensesPaise: number;
  netProfitPaise: number;
  purchasesPaise: number;
  txCount: number;
  marginPct: number;
}

export interface PnLPaymentBreakdown {
  method: PaymentMethod;
  label: string;
  amountPaise: number;
  count: number;
  sharePct: number;
}

export interface PnLExpenseBreakdown {
  category: ExpenseCategory;
  label: string;
  amountPaise: number;
  count: number;
  sharePct: number;
}

export interface PnLProductBreakdown {
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  revenuePaise: number;
  cogsPaise: number;
  profitPaise: number;
  marginPct: number;
}

export interface PnLCategoryBreakdown {
  category: string;
  revenuePaise: number;
  profitPaise: number;
  sharePct: number;
}

export interface ProfitLossReport {
  period: PnLPeriod;
  periodLabel: string;
  dateRangeLabel: string;
  isSamplePreview: boolean;
  summary: {
    grossSalesPaise: number;
    discountPaise: number;
    netSalesPaise: number;
    cogsPaise: number;
    grossProfitPaise: number;
    grossMarginPct: number;
    operatingExpensesPaise: number;
    netProfitPaise: number;
    netMarginPct: number;
    isLoss: boolean;
    purchasesTotalPaise: number;
    transactionCount: number;
    reversedCount: number;
    reversedValuePaise: number;
    avgBillValuePaise: number;
    creditPendingPaise: number;
    inventoryValuePaise: number;
    revenueDeltaPct: number | null;
    netProfitDeltaPct: number | null;
    bestBucket: PnLBucket | null;
    worstBucket: PnLBucket | null;
  };
  buckets: PnLBucket[];
  byPaymentMethod: PnLPaymentBreakdown[];
  byExpenseCategory: PnLExpenseBreakdown[];
  byProduct: PnLProductBreakdown[];
  byCategory: PnLCategoryBreakdown[];
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  credit: 'Credit (Udhaar)',
};

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Rent',
  electricity: 'Electricity',
  salary: 'Salary',
  transportation: 'Transport',
  packaging: 'Packaging',
  maintenance: 'Maintenance',
  other: 'Other',
};

function toDateKey(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return getTodayISTKey(new Date());
  return getTodayISTKey(parsed);
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function formatDayShort(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  return `${dayNum} ${MONTH_NAMES[monthIdx] || ''}`.trim();
}

function formatMonthShort(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const monthIdx = Number(parts[1]) - 1;
  const yr = parts[0].slice(2);
  return `${MONTH_NAMES[monthIdx] || ''} '${yr}`.trim();
}

function monthKeyFromDate(d: Date): string {
  return getTodayISTKey(d).slice(0, 7);
}

function shiftMonthKey(year: number, monthZeroIdx: number, deltaMonths: number): string {
  const d = new Date(Date.UTC(year, monthZeroIdx + deltaMonths, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  const delta = Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  if (!Number.isFinite(delta) || Math.abs(delta) > 500) return null;
  return delta;
}

function roundPct(num: number, den: number): number {
  if (den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

interface PeriodWindow {
  startKey: string;
  endKey: string;
  prevStartKey: string | null;
  prevEndKey: string | null;
  bucketMode: 'day' | 'month';
  orderedBucketKeys: string[];
  label: string;
  dateRangeLabel: string;
}

function resolveWindow(period: PnLPeriod, now: Date, allDateKeys: string[]): PeriodWindow {
  const todayKey = getTodayISTKey(now);
  const [curYear, curMonth1] = todayKey.split('-').map(Number);
  const curMonth0 = curMonth1 - 1;

  if (period === 'daily' || period === 'monthly') {
    const days = period === 'daily' ? 14 : 30;
    const keys: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      keys.push(getTodayISTKey(addDays(now, -i)));
    }
    const prevEnd = getTodayISTKey(addDays(now, -days));
    const prevStart = getTodayISTKey(addDays(now, -(days * 2 - 1)));
    return {
      startKey: keys[0],
      endKey: keys[keys.length - 1],
      prevStartKey: prevStart,
      prevEndKey: prevEnd,
      bucketMode: 'day',
      orderedBucketKeys: keys,
      label: period === 'daily' ? 'Daily (Last 14 Days)' : 'Monthly (Last 30 Days)',
      dateRangeLabel: `${formatDayShort(keys[0])} – ${formatDayShort(keys[keys.length - 1])}`,
    };
  }

  if (period === '3m' || period === '6m' || period === 'yearly') {
    const count = period === '3m' ? 3 : period === '6m' ? 6 : 12;
    const keys: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      keys.push(shiftMonthKey(curYear, curMonth0, -i));
    }
    const startKey = `${keys[0]}-01`;
    const endKey = todayKey;
    const hasPrevWindow = period !== 'yearly';
    const prevStartMonth = shiftMonthKey(curYear, curMonth0, -(count * 2 - 1));
    const prevEndMonth = shiftMonthKey(curYear, curMonth0, -count);
    return {
      startKey,
      endKey,
      prevStartKey: hasPrevWindow ? `${prevStartMonth}-01` : null,
      prevEndKey: hasPrevWindow ? `${prevEndMonth}-31` : null,
      bucketMode: 'month',
      orderedBucketKeys: keys,
      label: period === '3m' ? 'Last 3 Months' : period === '6m' ? 'Last 6 Months' : 'Yearly (Last 12 Months)',
      dateRangeLabel: `${formatMonthShort(keys[0])} – ${formatMonthShort(keys[keys.length - 1])}`,
    };
  }

  // 'all'
  const sorted = [...allDateKeys].sort();
  const minMonth = sorted.length > 0 ? sorted[0].slice(0, 7) : monthKeyFromDate(now);
  const maxMonth = monthKeyFromDate(now);
  const [minY, minM] = minMonth.split('-').map(Number);
  const [maxY, maxM] = maxMonth.split('-').map(Number);
  const totalMonths = Math.max(1, Math.min(36, (maxY - minY) * 12 + (maxM - minM) + 1));
  const keys: string[] = [];
  for (let i = totalMonths - 1; i >= 0; i--) {
    keys.push(shiftMonthKey(maxY, maxM - 1, -i));
  }
  return {
    startKey: sorted[0] || `${keys[0]}-01`,
    endKey: todayKey,
    prevStartKey: null,
    prevEndKey: null,
    bucketMode: 'month',
    orderedBucketKeys: keys,
    label: 'All Time',
    dateRangeLabel: `${formatMonthShort(keys[0])} – ${formatMonthShort(keys[keys.length - 1])}`,
  };
}

export function computeProfitLossReport(
  state: BusinessWorkspaceState,
  period: PnLPeriod,
  now: Date = new Date(),
  isSamplePreview = false
): ProfitLossReport {
  const allDateKeys = [
    ...state.sales.map((s) => toDateKey(s.createdAt)),
    ...state.expenses.map((e) => toDateKey(e.expenseDate)),
    ...state.invoices.map((i) => toDateKey(i.invoiceDate)),
  ];

  const win = resolveWindow(period, now, allDateKeys);
  const inRange = (key: string, start: string | null, end: string | null) => {
    if (!start || !end) return false;
    return key >= start && key <= end;
  };

  const salesInPeriod = state.sales.filter((s) => inRange(toDateKey(s.createdAt), win.startKey, win.endKey));
  const expensesInPeriod = state.expenses.filter((e) => inRange(toDateKey(e.expenseDate), win.startKey, win.endKey));
  const invoicesInPeriod = state.invoices.filter((i) => inRange(toDateKey(i.invoiceDate), win.startKey, win.endKey));

  const confirmedSales = salesInPeriod.filter((s) => s.status === 'confirmed');
  const reversedSales = salesInPeriod.filter((s) => s.status === 'reversed');
  const confirmedExpenses = expensesInPeriod.filter((e) => e.status === 'confirmed');
  const confirmedInvoices = invoicesInPeriod.filter((i) => i.status === 'confirmed');

  // Previous window delta comparison
  let prevRevenue = 0;
  let prevNetProfit = 0;
  if (win.prevStartKey && win.prevEndKey) {
    const prevSales = state.sales.filter(
      (s) => s.status === 'confirmed' && inRange(toDateKey(s.createdAt), win.prevStartKey, win.prevEndKey)
    );
    const prevExp = state.expenses.filter(
      (e) => e.status === 'confirmed' && inRange(toDateKey(e.expenseDate), win.prevStartKey, win.prevEndKey)
    );
    prevRevenue = prevSales.reduce((a, s) => a + s.totalPaise, 0);
    const prevGP = prevSales.reduce((a, s) => a + s.grossProfitPaise, 0);
    const prevExpTotal = prevExp.reduce((a, e) => a + e.amountPaise, 0);
    prevNetProfit = prevGP - prevExpTotal;
  }

  // Headline totals (integer paise)
  const grossSalesPaise = confirmedSales.reduce((a, s) => a + s.subtotalPaise, 0);
  const discountPaise = confirmedSales.reduce((a, s) => a + s.discountPaise, 0);
  const netSalesPaise = confirmedSales.reduce((a, s) => a + s.totalPaise, 0);
  const cogsPaise = confirmedSales.reduce((a, s) => a + s.cogsPaise, 0);
  const grossProfitPaise = confirmedSales.reduce((a, s) => a + s.grossProfitPaise, 0);
  const operatingExpensesPaise = confirmedExpenses.reduce((a, e) => a + e.amountPaise, 0);
  const netProfitPaise = grossProfitPaise - operatingExpensesPaise;
  const purchasesTotalPaise = confirmedInvoices.reduce((a, i) => a + i.grandTotalPaise, 0);
  const reversedValuePaise = reversedSales.reduce((a, s) => a + s.totalPaise, 0);
  const inventoryValuePaise = state.products
    .filter((p) => !p.isArchived)
    .reduce((a, p) => a + p.currentStock * p.purchaseCostPaise, 0);
  const creditPendingPaise = state.customers.reduce((a, c) => a + c.creditBalancePaise, 0);

  // Buckets
  const bucketMap = new Map<string, PnLBucket>();
  for (const key of win.orderedBucketKeys) {
    bucketMap.set(key, {
      key,
      label: win.bucketMode === 'day' ? formatDayShort(key) : formatMonthShort(key),
      revenuePaise: 0,
      cogsPaise: 0,
      grossProfitPaise: 0,
      expensesPaise: 0,
      netProfitPaise: 0,
      purchasesPaise: 0,
      txCount: 0,
      marginPct: 0,
    });
  }

  const getBucketKey = (dateKey: string) => (win.bucketMode === 'day' ? dateKey : dateKey.slice(0, 7));

  for (const s of confirmedSales) {
    const bKey = getBucketKey(toDateKey(s.createdAt));
    const bucket = bucketMap.get(bKey);
    if (!bucket) continue;
    bucket.revenuePaise += s.totalPaise;
    bucket.cogsPaise += s.cogsPaise;
    bucket.grossProfitPaise += s.grossProfitPaise;
    bucket.txCount += 1;
  }
  for (const e of confirmedExpenses) {
    const bKey = getBucketKey(toDateKey(e.expenseDate));
    const bucket = bucketMap.get(bKey);
    if (!bucket) continue;
    bucket.expensesPaise += e.amountPaise;
  }
  for (const inv of confirmedInvoices) {
    const bKey = getBucketKey(toDateKey(inv.invoiceDate));
    const bucket = bucketMap.get(bKey);
    if (!bucket) continue;
    bucket.purchasesPaise += inv.grandTotalPaise;
  }

  const buckets: PnLBucket[] = win.orderedBucketKeys.map((key) => {
    const b = bucketMap.get(key)!;
    const net = b.grossProfitPaise - b.expensesPaise;
    return {
      ...b,
      netProfitPaise: net,
      marginPct: roundPct(b.grossProfitPaise, b.revenuePaise),
    };
  });

  const activeBuckets = buckets.filter((b) => b.revenuePaise > 0 || b.expensesPaise > 0);
  const bestBucket =
    activeBuckets.length > 0
      ? activeBuckets.reduce((best, cur) => (cur.netProfitPaise > best.netProfitPaise ? cur : best))
      : null;
  const worstBucket =
    activeBuckets.length > 0
      ? activeBuckets.reduce((worst, cur) => (cur.netProfitPaise < worst.netProfitPaise ? cur : worst))
      : null;

  // Payment method breakdown
  const payMap = new Map<PaymentMethod, { amountPaise: number; count: number }>();
  for (const s of confirmedSales) {
    const cur = payMap.get(s.paymentMethod) ?? { amountPaise: 0, count: 0 };
    cur.amountPaise += s.totalPaise;
    cur.count += 1;
    payMap.set(s.paymentMethod, cur);
  }
  const byPaymentMethod: PnLPaymentBreakdown[] = (['upi', 'cash', 'card', 'credit'] as PaymentMethod[])
    .filter((m) => payMap.has(m))
    .map((m) => {
      const entry = payMap.get(m)!;
      return {
        method: m,
        label: PAYMENT_LABELS[m],
        amountPaise: entry.amountPaise,
        count: entry.count,
        sharePct: roundPct(entry.amountPaise, netSalesPaise),
      };
    })
    .sort((a, b) => b.amountPaise - a.amountPaise);

  // Expense category breakdown
  const expMap = new Map<ExpenseCategory, { amountPaise: number; count: number }>();
  for (const e of confirmedExpenses) {
    const cur = expMap.get(e.category) ?? { amountPaise: 0, count: 0 };
    cur.amountPaise += e.amountPaise;
    cur.count += 1;
    expMap.set(e.category, cur);
  }
  const byExpenseCategory: PnLExpenseBreakdown[] = Array.from(expMap.entries())
    .map(([category, v]) => ({
      category,
      label: EXPENSE_LABELS[category] || category,
      amountPaise: v.amountPaise,
      count: v.count,
      sharePct: roundPct(v.amountPaise, operatingExpensesPaise),
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  // Product & Category profitability
  const productCatLookup = new Map<string, string>();
  for (const p of state.products) {
    productCatLookup.set(p.id, p.category);
  }
  const prodMap = new Map<string, PnLProductBreakdown>();
  const catMap = new Map<string, { revenuePaise: number; profitPaise: number }>();
  for (const s of confirmedSales) {
    for (const item of s.items) {
      const cat = productCatLookup.get(item.productId) || 'General Grocery';
      const cur = prodMap.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productName,
        category: cat,
        quantity: 0,
        revenuePaise: 0,
        cogsPaise: 0,
        profitPaise: 0,
        marginPct: 0,
      };
      cur.quantity += item.quantity;
      cur.revenuePaise += item.lineTotalPaise;
      cur.cogsPaise += item.lineCogsPaise;
      cur.profitPaise += item.lineProfitPaise;
      prodMap.set(item.productId, cur);

      const cc = catMap.get(cat) ?? { revenuePaise: 0, profitPaise: 0 };
      cc.revenuePaise += item.lineTotalPaise;
      cc.profitPaise += item.lineProfitPaise;
      catMap.set(cat, cc);
    }
  }
  const byProduct = Array.from(prodMap.values())
    .map((p) => ({ ...p, marginPct: roundPct(p.profitPaise, p.revenuePaise) }))
    .sort((a, b) => b.profitPaise - a.profitPaise);

  const byCategory: PnLCategoryBreakdown[] = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      revenuePaise: v.revenuePaise,
      profitPaise: v.profitPaise,
      sharePct: roundPct(v.revenuePaise, netSalesPaise),
    }))
    .sort((a, b) => b.revenuePaise - a.revenuePaise);

  return {
    period,
    periodLabel: win.label,
    dateRangeLabel: win.dateRangeLabel,
    isSamplePreview,
    summary: {
      grossSalesPaise,
      discountPaise,
      netSalesPaise,
      cogsPaise,
      grossProfitPaise,
      grossMarginPct: roundPct(grossProfitPaise, netSalesPaise),
      operatingExpensesPaise,
      netProfitPaise,
      netMarginPct: roundPct(netProfitPaise, netSalesPaise),
      isLoss: netProfitPaise < 0,
      purchasesTotalPaise,
      transactionCount: confirmedSales.length,
      reversedCount: reversedSales.length,
      reversedValuePaise,
      avgBillValuePaise: confirmedSales.length > 0 ? Math.round(netSalesPaise / confirmedSales.length) : 0,
      creditPendingPaise,
      inventoryValuePaise,
      revenueDeltaPct: win.prevStartKey ? pctDelta(netSalesPaise, prevRevenue) : null,
      netProfitDeltaPct: win.prevStartKey ? pctDelta(netProfitPaise, prevNetProfit) : null,
      bestBucket,
      worstBucket,
    },
    buckets,
    byPaymentMethod,
    byExpenseCategory,
    byProduct,
    byCategory,
  };
}

/**
 * Deterministic read-only 12-month preview workspace for exploring charts before real sales accumulate.
 * Never mutates the live user ledger!
 */
export function buildSamplePnLWorkspace(base: BusinessWorkspaceState, now: Date = new Date()): BusinessWorkspaceState {
  const sampleProducts = [
    { id: 'sp-rice', name: 'Basmati Rice (1 kg)', category: 'Grains & Staples', cost: 5000, sell: 6400 },
    { id: 'sp-oil', name: 'Sunflower Cooking Oil (1 L)', category: 'Oils & Ghee', cost: 12000, sell: 14600 },
    { id: 'sp-biscuit', name: 'Cream Biscuits', category: 'Snacks & Biscuits', cost: 1600, sell: 2100 },
    { id: 'sp-dal', name: 'Toor Dal (1 kg)', category: 'Grains & Staples', cost: 11800, sell: 14500 },
    { id: 'sp-tea', name: 'Masala Chai Powder (250 g)', category: 'Beverages', cost: 9200, sell: 12200 },
    { id: 'sp-dairy', name: 'Fresh Milk & Curd Pack', category: 'Dairy', cost: 2800, sell: 3500 },
    { id: 'sp-soap', name: 'Detergent & Soap Combo', category: 'Household', cost: 7400, sell: 9800 },
  ];

  // Simple deterministic LCG pseudo-random generator
  let seed = 20261225;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const sales: BusinessWorkspaceState['sales'] = [];
  const expenses: BusinessWorkspaceState['expenses'] = [];
  const invoices: BusinessWorkspaceState['invoices'] = [];
  const methods: PaymentMethod[] = ['upi', 'upi', 'cash', 'cash', 'card', 'credit'];

  // Generate 365 days of realistic kirana sales with festive spikes and one slow monsoon month (July)
  for (let daysAgo = 364; daysAgo >= 0; daysAgo--) {
    const d = addDays(now, -daysAgo);
    const dateKey = getTodayISTKey(d);
    const monthNum = Number(dateKey.slice(5, 7));
    const isMonsoonDip = monthNum === 7;
    // Festive lift Oct/Nov/Dec, monsoon slowdown in Jul so yearly/6m charts show real Profit & Loss contrast
    const seasonal = isMonsoonDip ? 0.72 : monthNum >= 10 ? 1.24 : monthNum <= 2 ? 1.06 : 0.98;
    const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;

    // Occasional slow/clearance day so Daily & Monthly charts clearly show red Loss bars
    const slowDay = daysAgo === 4 || daysAgo === 19 || daysAgo === 145;
    const billsToday = slowDay ? 1 : isMonsoonDip ? (isWeekend ? 4 : 3) : isWeekend ? 6 : 5;

    for (let b = 0; b < billsToday; b++) {
      const itemsCount = slowDay ? 1 : 2 + Math.floor(rand() * 3);
      const items = [];
      for (let k = 0; k < itemsCount; k++) {
        const prod = sampleProducts[Math.floor(rand() * sampleProducts.length)];
        const qty = slowDay ? 1 : Math.max(1, Math.round((1.5 + rand() * 4.5) * seasonal));
        const unitSell = slowDay ? Math.round(prod.cost * 0.95) : prod.sell;
        items.push({
          productId: prod.id,
          productName: prod.name,
          quantity: qty,
          unitPricePaise: unitSell,
          unitCostSnapshotPaise: prod.cost,
          lineTotalPaise: qty * unitSell,
          lineCogsPaise: qty * prod.cost,
          lineProfitPaise: qty * (unitSell - prod.cost),
        });
      }
      const subtotalPaise = items.reduce((a, i) => a + i.lineTotalPaise, 0);
      const discountPaise = rand() > 0.72 ? Math.round(subtotalPaise * 0.03) : 0;
      const totalPaise = Math.max(0, subtotalPaise - discountPaise);
      const cogsPaise = items.reduce((a, i) => a + i.lineCogsPaise, 0);
      const grossProfitPaise = totalPaise - cogsPaise;

      sales.push({
        id: `sample-sale-${daysAgo}-${b}`,
        businessId: base.business.id,
        receiptNumber: `SMP-${1000 + sales.length}`,
        subtotalPaise,
        discountPaise,
        totalPaise,
        cogsPaise,
        grossProfitPaise,
        paymentMethod: methods[Math.floor(rand() * methods.length)],
        source: rand() > 0.5 ? 'voice' : 'manual',
        status: daysAgo === 9 && b === 0 ? 'reversed' : 'confirmed',
        idempotencyKey: `sample-key-${daysAgo}-${b}`,
        items,
        createdAt: `${dateKey}T${String(9 + b * 2).padStart(2, '0')}:30:00.000Z`,
      });
    }

    // Operating expenses: monthly fixed (rent, salary, electricity) on day 1 of month + weekly transport/packaging
    if (dateKey.endsWith('-01')) {
      expenses.push(
        {
          id: `sample-exp-rent-${dateKey}`,
          businessId: base.business.id,
          category: 'rent',
          description: 'Monthly shop rent',
          amountPaise: 950000, // ₹9,500
          paymentMethod: 'bank',
          expenseDate: dateKey,
          status: 'confirmed',
          createdAt: `${dateKey}T10:00:00.000Z`,
        },
        {
          id: `sample-exp-sal-${dateKey}`,
          businessId: base.business.id,
          category: 'salary',
          description: 'Helper staff salary',
          amountPaise: 850000, // ₹8,500
          paymentMethod: 'upi',
          expenseDate: dateKey,
          status: 'confirmed',
          createdAt: `${dateKey}T11:00:00.000Z`,
        },
        {
          id: `sample-exp-elec-${dateKey}`,
          businessId: base.business.id,
          category: 'electricity',
          description: 'Electricity & freezer bill',
          amountPaise: 185000 + Math.round(rand() * 65000),
          paymentMethod: 'upi',
          expenseDate: dateKey,
          status: 'confirmed',
          createdAt: `${dateKey}T12:00:00.000Z`,
        }
      );
      invoices.push({
        id: `sample-inv-${dateKey}`,
        businessId: base.business.id,
        supplierName: 'Deccan Sample Wholesale',
        invoiceNumber: `INV-${dateKey.slice(0, 7)}`,
        invoiceDate: dateKey,
        subtotalPaise: 4200000 + Math.round(rand() * 1400000),
        discountPaise: 0,
        taxPaise: 0,
        grandTotalPaise: 4200000 + Math.round(rand() * 1400000),
        source: 'sample_demo',
        status: 'confirmed',
        idempotencyKey: `sample-inv-key-${dateKey}`,
        items: [],
        createdAt: `${dateKey}T09:00:00.000Z`,
      });
    } else if (daysAgo % 7 === 0) {
      expenses.push({
        id: `sample-exp-misc-${dateKey}`,
        businessId: base.business.id,
        category: rand() > 0.5 ? 'transportation' : 'packaging',
        description: rand() > 0.5 ? 'Wholesale auto delivery' : 'Carry bags & packing rolls',
        amountPaise: 45000 + Math.round(rand() * 35000),
        paymentMethod: 'cash',
        expenseDate: dateKey,
        status: 'confirmed',
        createdAt: `${dateKey}T15:00:00.000Z`,
      });
    }
  }

  return {
    ...base,
    products: sampleProducts.map((p) => ({
      id: p.id,
      businessId: base.business.id,
      name: p.name,
      category: p.category,
      unit: 'units',
      purchaseCostPaise: p.cost,
      sellingPricePaise: p.sell,
      currentStock: 25,
      reorderThreshold: 10,
      targetStock: 40,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    })),
    sales,
    expenses,
    invoices,
  };
}
