import type { BusinessWorkspaceState, Customer, Product } from '../types/domain';
import type { SupportedLanguage } from '../i18n';

export type LeakSeverity = 'critical' | 'warning' | 'watch';
export type LeakCategory =
  | 'below_cost'
  | 'thin_margin'
  | 'reversals'
  | 'discounts'
  | 'dead_stock'
  | 'udhar_exposure'
  | 'expense_ratio';

export interface ProfitLeak {
  id: string;
  category: LeakCategory;
  severity: LeakSeverity;
  title: string;
  summary: string;
  evidence: string;
  impactPaise: number;
  actionLabel: string;
  actionRoute: string;
}

export interface LeakAuditReport {
  leaks: ProfitLeak[];
  totalImpactPaise: number;
  criticalCount: number;
  warningCount: number;
  watchCount: number;
  healthScore: number;
  byCategory: { name: string; value: number }[];
}

export function detectProfitLeaks(workspace: BusinessWorkspaceState): LeakAuditReport {
  const leaks: ProfitLeak[] = [];
  const activeProducts = workspace.products.filter((p) => !p.isArchived);
  const confirmedSales = workspace.sales.filter((s) => s.status === 'confirmed');
  const reversedSales = workspace.sales.filter((s) => s.status === 'reversed');
  const confirmedExpenses = workspace.expenses.filter((e) => e.status === 'confirmed');

  const totalRevenuePaise = confirmedSales.reduce((acc, s) => acc + s.totalPaise, 0);
  const totalExpensesPaise = confirmedExpenses.reduce((acc, e) => acc + e.amountPaise, 0);

  // 1. Products priced below or equal to purchase cost
  const belowCostProducts = activeProducts.filter(
    (p) => p.purchaseCostPaise > 0 && p.sellingPricePaise > 0 && p.sellingPricePaise < p.purchaseCostPaise
  );
  for (const p of belowCostProducts) {
    const lossPerUnit = p.purchaseCostPaise - p.sellingPricePaise;
    const impact = lossPerUnit * Math.max(1, p.currentStock);
    leaks.push({
      id: `below-cost-${p.id}`,
      category: 'below_cost',
      severity: 'critical',
      title: `${p.name} is priced below cost`,
      summary: `Selling at ₹${(p.sellingPricePaise / 100).toFixed(2)} while cost is ₹${(p.purchaseCostPaise / 100).toFixed(2)}.`,
      evidence: `Loss of ₹${(lossPerUnit / 100).toFixed(2)} per ${p.unit} across ${p.currentStock} unit(s) in stock.`,
      impactPaise: impact,
      actionLabel: 'Fix selling price',
      actionRoute: `/products/${p.id}`,
    });
  }

  // 2. Confirmed sales lines sold at a loss (price override / mistake / discount)
  let saleLossCount = 0;
  let saleLossPaise = 0;
  for (const sale of confirmedSales) {
    if (sale.grossProfitPaise < 0) {
      saleLossCount += 1;
      saleLossPaise += Math.abs(sale.grossProfitPaise);
    }
  }
  if (saleLossCount > 0) {
    leaks.push({
      id: 'sale-loss-lines',
      category: 'below_cost',
      severity: 'critical',
      title: `${saleLossCount} bill${saleLossCount > 1 ? 's' : ''} closed below cost`,
      summary: 'Recent bills had negative gross profit after price edits or heavy discounts.',
      evidence: `Total direct loss recorded: ₹${Math.round(saleLossPaise / 100).toLocaleString('en-IN')}.`,
      impactPaise: saleLossPaise,
      actionLabel: 'Inspect Daybook',
      actionRoute: '/daybook',
    });
  }

  // 3. Missing cost/selling prices creating blind spots
  const unpriced = activeProducts.filter((p) => p.purchaseCostPaise <= 0 || p.sellingPricePaise <= 0);
  if (unpriced.length > 0) {
    leaks.push({
      id: 'unpriced-blindspot',
      category: 'thin_margin',
      severity: 'warning',
      title: `${unpriced.length} item${unpriced.length > 1 ? 's have' : ' has'} missing cost or price`,
      summary: `Profit cannot be tracked accurately for: ${unpriced.slice(0, 3).map((p) => p.name).join(', ')}${unpriced.length > 3 ? '...' : ''}.`,
      evidence: 'Missing pricing hides real margins and can mask accidental losses.',
      impactPaise: unpriced.reduce((s, p) => s + Math.max(0, p.currentStock) * Math.max(p.sellingPricePaise, p.purchaseCostPaise, 1000), 0) * 0.05,
      actionLabel: 'Update catalog',
      actionRoute: '/inventory',
    });
  }

  // 4. Thin margin items (< 8%)
  const thinMargin = activeProducts.filter((p) => {
    if (p.purchaseCostPaise <= 0 || p.sellingPricePaise <= p.purchaseCostPaise) return false;
    const margin = (p.sellingPricePaise - p.purchaseCostPaise) / p.sellingPricePaise;
    return margin < 0.08;
  });
  for (const p of thinMargin.slice(0, 3)) {
    const pct = (((p.sellingPricePaise - p.purchaseCostPaise) / p.sellingPricePaise) * 100).toFixed(1);
    const potentialGain = Math.round(p.sellingPricePaise * 0.05) * Math.max(1, p.currentStock);
    leaks.push({
      id: `thin-${p.id}`,
      category: 'thin_margin',
      severity: 'watch',
      title: `Razor-thin margin on ${p.name} (${pct}%)`,
      summary: 'A small supplier price hike or bag cost can wipe out your entire profit on this item.',
      evidence: `Cost ₹${(p.purchaseCostPaise / 100).toFixed(2)} vs Sell ₹${(p.sellingPricePaise / 100).toFixed(2)}.`,
      impactPaise: potentialGain,
      actionLabel: 'Review margin',
      actionRoute: `/products/${p.id}`,
    });
  }

  // 5. Reversed bills (potential billing mistakes or shrinkage)
  if (reversedSales.length > 0) {
    const reversedTotal = reversedSales.reduce((acc, s) => acc + s.totalPaise, 0);
    leaks.push({
      id: 'reversed-bills',
      category: 'reversals',
      severity: reversedSales.length >= 3 ? 'warning' : 'watch',
      title: `${reversedSales.length} reversed bill${reversedSales.length > 1 ? 's' : ''} detected`,
      summary: 'Frequent bill cancellations can signal counter entry mistakes or cash shrinkage.',
      evidence: `Reversed turnover totals ₹${Math.round(reversedTotal / 100).toLocaleString('en-IN')}.`,
      impactPaise: Math.round(reversedTotal * 0.15),
      actionLabel: 'Audit reversals',
      actionRoute: '/daybook',
    });
  }

  // 6. Heavy discounts (> 8% of subtotal)
  const heavyDiscountSales = confirmedSales.filter((s) => s.subtotalPaise > 0 && s.discountPaise / s.subtotalPaise > 0.08);
  if (heavyDiscountSales.length > 0) {
    const discountSum = heavyDiscountSales.reduce((acc, s) => acc + s.discountPaise, 0);
    leaks.push({
      id: 'heavy-discounts',
      category: 'discounts',
      severity: 'warning',
      title: `Heavy discounts given on ${heavyDiscountSales.length} bill${heavyDiscountSales.length > 1 ? 's' : ''}`,
      summary: 'Over 8% discount was applied — this directly cuts your net take-home profit.',
      evidence: `Discount leak across those bills: ₹${Math.round(discountSum / 100).toLocaleString('en-IN')}.`,
      impactPaise: discountSum,
      actionLabel: 'Review bills',
      actionRoute: '/daybook',
    });
  }

  // 7. Dead / slow-moving stock tying up working capital
  const soldProductIds = new Set<string>();
  for (const s of confirmedSales) {
    for (const item of s.items) soldProductIds.add(item.productId);
  }
  const deadStock = activeProducts.filter(
    (p) => p.currentStock > 0 && !soldProductIds.has(p.id) && p.purchaseCostPaise > 0
  );
  if (deadStock.length > 0 && confirmedSales.length >= 2) {
    const tiedCapital = deadStock.reduce((acc, p) => acc + p.currentStock * p.purchaseCostPaise, 0);
    leaks.push({
      id: 'dead-stock-cash',
      category: 'dead_stock',
      severity: tiedCapital > 500000 ? 'warning' : 'watch',
      title: `${deadStock.length} unsold item${deadStock.length > 1 ? 's' : ''} tying up cash`,
      summary: `${deadStock.slice(0, 3).map((p) => p.name).join(', ')} have zero confirmed sales so far.`,
      evidence: `Cash locked in shelf stock: ₹${Math.round(tiedCapital / 100).toLocaleString('en-IN')}.`,
      impactPaise: Math.round(tiedCapital * 0.1),
      actionLabel: 'Plan clearance',
      actionRoute: '/inventory',
    });
  }

  // 8. Pending udhar / credit exposure
  const pendingCreditPaise = workspace.customers.reduce((acc, c) => acc + Math.max(0, c.creditBalancePaise), 0);
  if (pendingCreditPaise > 0) {
    const debtors = workspace.customers.filter((c) => c.creditBalancePaise > 0);
    const ratio = totalRevenuePaise > 0 ? pendingCreditPaise / totalRevenuePaise : 1;
    leaks.push({
      id: 'udhar-exposure',
      category: 'udhar_exposure',
      severity: ratio > 0.35 || pendingCreditPaise > 500000 ? 'warning' : 'watch',
      title: `₹${Math.round(pendingCreditPaise / 100).toLocaleString('en-IN')} locked in pending udhar`,
      summary: `${debtors.length} customer${debtors.length > 1 ? 's owe' : ' owes'} unpaid credit that slows down your restock cash.`,
      evidence: ratio > 0 ? `Credit dues equal ${Math.round(ratio * 100)}% of your recorded sales.` : 'Collect dues early to avoid bad debts.',
      impactPaise: Math.round(pendingCreditPaise * 0.12),
      actionLabel: 'Send reminders',
      actionRoute: '/customer-memory',
    });
  }

  // 9. Operating expenses exceeding 40% of revenue
  if (totalRevenuePaise > 0 && totalExpensesPaise > totalRevenuePaise * 0.35) {
    const excess = Math.round(totalExpensesPaise - totalRevenuePaise * 0.25);
    leaks.push({
      id: 'expense-ratio',
      category: 'expense_ratio',
      severity: totalExpensesPaise > totalRevenuePaise ? 'critical' : 'warning',
      title: `Operating expenses are ${Math.round((totalExpensesPaise / totalRevenuePaise) * 100)}% of revenue`,
      summary: 'High fixed overhead (rent, electricity, salary) is eating too much of your margin.',
      evidence: `Expenses ₹${Math.round(totalExpensesPaise / 100).toLocaleString('en-IN')} vs Sales ₹${Math.round(totalRevenuePaise / 100).toLocaleString('en-IN')}.`,
      impactPaise: Math.max(0, excess),
      actionLabel: 'Inspect expenses',
      actionRoute: '/expenses',
    });
  }

  const severityOrder: Record<LeakSeverity, number> = { critical: 0, warning: 1, watch: 2 };
  leaks.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || b.impactPaise - a.impactPaise);

  const totalImpactPaise = leaks.reduce((acc, l) => acc + Math.max(0, Math.round(l.impactPaise)), 0);
  const criticalCount = leaks.filter((l) => l.severity === 'critical').length;
  const warningCount = leaks.filter((l) => l.severity === 'warning').length;
  const watchCount = leaks.filter((l) => l.severity === 'watch').length;
  const healthScore = Math.max(18, Math.min(100, 100 - criticalCount * 18 - warningCount * 9 - watchCount * 4));

  const catLabels: Record<LeakCategory, string> = {
    below_cost: 'Below Cost',
    thin_margin: 'Thin Margin',
    reversals: 'Reversals',
    discounts: 'Discounts',
    dead_stock: 'Dead Stock',
    udhar_exposure: 'Udhar Risk',
    expense_ratio: 'Overhead',
  };
  const catMap = new Map<string, number>();
  for (const l of leaks) {
    const label = catLabels[l.category];
    catMap.set(label, (catMap.get(label) || 0) + Math.round(l.impactPaise / 100));
  }

  return {
    leaks,
    totalImpactPaise,
    criticalCount,
    warningCount,
    watchCount,
    healthScore,
    byCategory: Array.from(catMap.entries()).map(([name, value]) => ({ name, value })),
  };
}

export interface WhatIfParams {
  priceChangePct: number; // -5 to +15
  stockWasteTrimPct: number; // 0 to 100 (percent of dead stock value freed over time)
  udharToUpiShiftPct: number; // 0 to 100
  expenseTrimPct: number; // 0 to 30
  extraItemBumpRupees: number; // 0 to 10
  selectedProductId?: string;
}

export interface WhatIfResult {
  baselineRevenuePaise: number;
  baselineCogsPaise: number;
  baselineGrossProfitPaise: number;
  baselineExpensesPaise: number;
  baselineNetProfitPaise: number;
  baselinePendingCreditPaise: number;
  simulatedRevenuePaise: number;
  simulatedGrossProfitPaise: number;
  simulatedExpensesPaise: number;
  simulatedNetProfitPaise: number;
  profitDeltaPaise: number;
  cashFreedPaise: number;
  simulatedMarginPct: number;
  baselineMarginPct: number;
  itemBumpGainPaise: number;
  itemBumpLabel: string;
  chartData: { name: string; current: number; simulated: number }[];
}

export function simulateWhatIfProfit(
  workspace: BusinessWorkspaceState,
  params: WhatIfParams
): WhatIfResult {
  const confirmedSales = workspace.sales.filter((s) => s.status === 'confirmed');
  const confirmedExpenses = workspace.expenses.filter((e) => e.status === 'confirmed');
  const activeProducts = workspace.products.filter((p) => !p.isArchived);

  const baselineRevenuePaise = confirmedSales.reduce((acc, s) => acc + s.totalPaise, 0);
  const baselineCogsPaise = confirmedSales.reduce((acc, s) => acc + s.cogsPaise, 0);
  const baselineGrossProfitPaise = baselineRevenuePaise - baselineCogsPaise;
  const baselineExpensesPaise = confirmedExpenses.reduce((acc, e) => acc + e.amountPaise, 0);
  const baselineNetProfitPaise = baselineGrossProfitPaise - baselineExpensesPaise;
  const baselinePendingCreditPaise = workspace.customers.reduce(
    (acc, c) => acc + Math.max(0, c.creditBalancePaise),
    0
  );

  // Price bump with mild realistic elasticity (only 0.15x volume drop for every +1% above 5%)
  const pct = params.priceChangePct;
  const volumeMultiplier = pct > 5 ? Math.max(0.85, 1 - (pct - 5) * 0.015) : 1;
  const priceRevenuePaise = Math.round(baselineRevenuePaise * (1 + pct / 100) * volumeMultiplier);
  const priceCogsPaise = Math.round(baselineCogsPaise * volumeMultiplier);

  // Selected product bump test (+₹X per unit sold, or assuming current stock turnover)
  const chosenProduct: Product | undefined =
    activeProducts.find((p) => p.id === params.selectedProductId) || activeProducts[0];
  let itemBumpUnits = 0;
  if (chosenProduct) {
    for (const s of confirmedSales) {
      for (const line of s.items) {
        if (line.productId === chosenProduct.id) itemBumpUnits += line.quantity;
      }
    }
    if (itemBumpUnits === 0) itemBumpUnits = Math.max(10, chosenProduct.currentStock);
  }
  const itemBumpGainPaise = Math.round(params.extraItemBumpRupees * 100 * itemBumpUnits);

  const simulatedRevenuePaise = priceRevenuePaise + itemBumpGainPaise;
  const simulatedGrossProfitPaise = simulatedRevenuePaise - priceCogsPaise;
  const simulatedExpensesPaise = Math.round(baselineExpensesPaise * (1 - params.expenseTrimPct / 100));

  // Dead stock cash freed
  const soldIds = new Set<string>();
  for (const s of confirmedSales) {
    for (const item of s.items) soldIds.add(item.productId);
  }
  const slowStockValuePaise = activeProducts
    .filter((p) => p.currentStock > 0 && !soldIds.has(p.id) && p.purchaseCostPaise > 0)
    .reduce((acc, p) => acc + p.currentStock * p.purchaseCostPaise, 0);
  const stockCashFreedPaise = Math.round(slowStockValuePaise * (params.stockWasteTrimPct / 100));
  const udharCashFreedPaise = Math.round(baselinePendingCreditPaise * (params.udharToUpiShiftPct / 100));
  const cashFreedPaise = stockCashFreedPaise + udharCashFreedPaise;

  const simulatedNetProfitPaise = simulatedGrossProfitPaise - simulatedExpensesPaise;
  const profitDeltaPaise = simulatedNetProfitPaise - baselineNetProfitPaise;

  const baselineMarginPct =
    baselineRevenuePaise > 0 ? Number(((baselineGrossProfitPaise / baselineRevenuePaise) * 100).toFixed(1)) : 0;
  const simulatedMarginPct =
    simulatedRevenuePaise > 0 ? Number(((simulatedGrossProfitPaise / simulatedRevenuePaise) * 100).toFixed(1)) : 0;

  return {
    baselineRevenuePaise,
    baselineCogsPaise,
    baselineGrossProfitPaise,
    baselineExpensesPaise,
    baselineNetProfitPaise,
    baselinePendingCreditPaise,
    simulatedRevenuePaise,
    simulatedGrossProfitPaise,
    simulatedExpensesPaise,
    simulatedNetProfitPaise,
    profitDeltaPaise,
    cashFreedPaise,
    simulatedMarginPct,
    baselineMarginPct,
    itemBumpGainPaise,
    itemBumpLabel: chosenProduct
      ? `${chosenProduct.name} (+₹${params.extraItemBumpRupees} × ~${itemBumpUnits} ${chosenProduct.unit})`
      : 'No product selected',
    chartData: [
      { name: 'Revenue', current: Math.round(baselineRevenuePaise / 100), simulated: Math.round(simulatedRevenuePaise / 100) },
      { name: 'Gross Profit', current: Math.round(baselineGrossProfitPaise / 100), simulated: Math.round(simulatedGrossProfitPaise / 100) },
      { name: 'Expenses', current: Math.round(baselineExpensesPaise / 100), simulated: Math.round(simulatedExpensesPaise / 100) },
      { name: 'Net Profit', current: Math.round(baselineNetProfitPaise / 100), simulated: Math.round(simulatedNetProfitPaise / 100) },
    ],
  };
}

export interface CustomerMemoryProfile {
  customer: Customer;
  totalSpentPaise: number;
  orderCount: number;
  avgBillPaise: number;
  lastVisitIso?: string;
  tier: 'VIP' | 'Regular' | 'New';
  topItems: { productId: string; productName: string; totalQty: number; typicalQty: number; unitPricePaise: number; lastBoughtIso: string }[];
  repeatBasketCommand: string;
  summarySpeech: Record<SupportedLanguage, string>;
  messages: {
    offer: Record<SupportedLanguage, string>;
    udhar: Record<SupportedLanguage, string>;
  };
}

export function buildCustomerMemory(
  workspace: BusinessWorkspaceState,
  customerId: string
): CustomerMemoryProfile | null {
  const customer = workspace.customers.find((c) => c.id === customerId);
  if (!customer) return null;

  const custSales = workspace.sales.filter(
    (s) =>
      s.status === 'confirmed' &&
      (s.customerId === customer.id ||
        (s.customerName && s.customerName.trim().toLowerCase() === customer.name.trim().toLowerCase()))
  );

  const totalSpentPaise = custSales.reduce((acc, s) => acc + s.totalPaise, 0);
  const orderCount = custSales.length;
  const avgBillPaise = orderCount > 0 ? Math.round(totalSpentPaise / orderCount) : 0;
  const lastVisitIso = custSales
    .map((s) => s.createdAt)
    .sort((a, b) => b.localeCompare(a))[0];

  const itemAgg = new Map<
    string,
    { productId: string; productName: string; totalQty: number; times: number; lastPricePaise: number; lastBoughtIso: string }
  >();
  for (const s of custSales) {
    for (const line of s.items) {
      const existing = itemAgg.get(line.productId);
      if (existing) {
        existing.totalQty += line.quantity;
        existing.times += 1;
        if (s.createdAt > existing.lastBoughtIso) {
          existing.lastBoughtIso = s.createdAt;
          existing.lastPricePaise = line.unitPricePaise;
        }
      } else {
        itemAgg.set(line.productId, {
          productId: line.productId,
          productName: line.productName,
          totalQty: line.quantity,
          times: 1,
          lastPricePaise: line.unitPricePaise,
          lastBoughtIso: s.createdAt,
        });
      }
    }
  }

  const topItems = Array.from(itemAgg.values())
    .sort((a, b) => b.totalQty - a.totalQty)
    .slice(0, 5)
    .map((i) => ({
      productId: i.productId,
      productName: i.productName,
      totalQty: i.totalQty,
      typicalQty: Math.max(1, Math.round(i.totalQty / i.times)),
      unitPricePaise: i.lastPricePaise,
      lastBoughtIso: i.lastBoughtIso,
    }));

  const repeatBasketCommand =
    topItems.length > 0
      ? topItems.slice(0, 4).map((i) => `${i.typicalQty} ${i.productName}`).join(', ')
      : '';

  const tier: 'VIP' | 'Regular' | 'New' =
    totalSpentPaise >= 200000 || orderCount >= 4 ? 'VIP' : orderCount >= 1 ? 'Regular' : 'New';

  const dueRs = Math.round(customer.creditBalancePaise / 100);
  const spentRs = Math.round(totalSpentPaise / 100);
  const shop = workspace.business.name;
  const favNames = topItems.slice(0, 3).map((i) => i.productName).join(', ');

  const summarySpeech: Record<SupportedLanguage, string> = {
    en: topItems.length
      ? `${customer.name} is a ${tier} customer with ${orderCount} orders worth ${spentRs} rupees. Usually buys ${favNames}.${dueRs > 0 ? ` Pending balance is ${dueRs} rupees.` : ' No pending dues.'}`
      : `${customer.name} has ${orderCount} recorded orders so far.${dueRs > 0 ? ` Pending balance is ${dueRs} rupees.` : ' No pending dues.'}`,
    hi: topItems.length
      ? `${customer.name} आपके ${tier === 'VIP' ? 'वीआईपी' : 'नियमित'} ग्राहक हैं। उन्होंने ${orderCount} बार में कुल ${spentRs} रुपये की खरीदारी की है और ज़्यादातर ${favNames} लेते हैं।${dueRs > 0 ? ` उनका ${dueRs} रुपये उधार बाकी है।` : ' कोई उधार बाकी नहीं है।'}`
      : `${customer.name} की अभी तक कोई बिल हिस्ट्री नहीं मिली।${dueRs > 0 ? ` उनका ${dueRs} रुपये उधार बाकी है।` : ' कोई उधार बाकी नहीं है।'}`,
    te: topItems.length
      ? `${customer.name} మీ ${tier === 'VIP' ? 'వీఐపీ' : 'రెగ్యులర్'} కస్టమర్. మొత్తం ${orderCount} ఆర్డర్లలో ${spentRs} రూపాయలు కొన్నారు. సాధారణంగా ${favNames} తీసుకుంటారు.${dueRs > 0 ? ` ${dueRs} రూపాయల బకాయి ఉంది.` : ' ఎలాంటి బకాయి లేదు.'}`
      : `${customer.name} యొక్క కొనుగోలు వివరాలు ఇంకా లేవు.${dueRs > 0 ? ` ${dueRs} రూపాయల బకాయి ఉంది.` : ' ఎలాంటి బకాయి లేదు.'}`,
  };

  return {
    customer,
    totalSpentPaise,
    orderCount,
    avgBillPaise,
    lastVisitIso,
    tier,
    topItems,
    repeatBasketCommand,
    summarySpeech,
    messages: {
      offer: {
        en: `Namaste ${customer.name} ji! Thank you for being a valued customer at ${shop}. Fresh stock of ${favNames || 'your daily essentials'} has arrived — visit today for a special regular-customer discount!`,
        hi: `नमस्ते ${customer.name} जी! ${shop} से जुड़े रहने के लिए धन्यवाद। आपका पसंदीदा सामान ${favNames || 'ताज़ा स्टॉक'} आ चुका है — आज आने पर खास छूट पाएँ!`,
        te: `నమస్తే ${customer.name} గారు! ${shop} లో మీరు మా విలువైన కస్టమర్. మీకు ఇష్టమైన ${favNames || 'కొత్త స్టాక్'} వచ్చింది — ఈరోజు వస్తే ప్రత్యేక డిస్కౌంట్ ఉంటుంది!`,
      },
      udhar: {
        en: `Namaste ${customer.name} ji! Friendly reminder from ${shop}: your pending balance is ₹${dueRs.toLocaleString('en-IN')}. Please pay at your convenience via Cash or UPI. Thank you!`,
        hi: `नमस्ते ${customer.name} जी! ${shop} की ओर से विनम्र याद: आपका ₹${dueRs.toLocaleString('en-IN')} का उधार बाकी है। सुविधा के अनुसार नकद या UPI से भुगतान कर दें। धन्यवाद!`,
        te: `నమస్తే ${customer.name} గారు! ${shop} నుండి చిన్న రిమైండర్: మీ బకాయి ₹${dueRs.toLocaleString('en-IN')} ఉంది. వీలైనప్పుడు క్యాష్ లేదా UPI ద్వారా చెల్లించగలరు. ధన్యవాదాలు!`,
      },
    },
  };
}

export function findCustomerByQuery(customers: Customer[], query: string): Customer | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const direct = customers.find((c) => c.name.toLowerCase() === q);
  if (direct) return direct;
  const contained = customers.find((c) => q.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(q));
  if (contained) return contained;
  // Match first name token (e.g. "Ravi" in "What does Ravi usually buy?")
  for (const c of customers) {
    const first = c.name.toLowerCase().split(/\s+/)[0];
    if (first.length >= 2 && q.includes(first)) return c;
  }
  return null;
}

export function buildLocalMorningBriefing(
  workspace: BusinessWorkspaceState,
  language: SupportedLanguage
): {
  script: string;
  stats: {
    revenueRupees: number;
    profitRupees: number;
    expensesRupees: number;
    transactions: number;
    lowStockNames: string[];
    topProductName?: string;
    pendingCreditRupees: number;
    topDebtorName?: string;
    topDebtorRupees?: number;
    leakCount: number;
    totalLeakRupees: number;
  };
} {
  const confirmedSales = workspace.sales.filter((s) => s.status === 'confirmed');
  const confirmedExpenses = workspace.expenses.filter((e) => e.status === 'confirmed');
  const revenueRupees = Math.round(confirmedSales.reduce((acc, s) => acc + s.totalPaise, 0) / 100);
  const profitRupees = Math.round(confirmedSales.reduce((acc, s) => acc + s.grossProfitPaise, 0) / 100);
  const expensesRupees = Math.round(confirmedExpenses.reduce((acc, e) => acc + e.amountPaise, 0) / 100);
  const transactions = confirmedSales.length;

  const lowStockNames = workspace.products
    .filter((p) => !p.isArchived && p.currentStock <= p.reorderThreshold)
    .slice(0, 3)
    .map((p) => p.name);

  const itemTotals = new Map<string, number>();
  for (const s of confirmedSales) {
    for (const line of s.items) {
      itemTotals.set(line.productName, (itemTotals.get(line.productName) || 0) + line.lineTotalPaise);
    }
  }
  const topProductName = Array.from(itemTotals.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

  const debtors = workspace.customers
    .filter((c) => c.creditBalancePaise > 0)
    .sort((a, b) => b.creditBalancePaise - a.creditBalancePaise);
  const pendingCreditRupees = Math.round(debtors.reduce((acc, c) => acc + c.creditBalancePaise, 0) / 100);
  const topDebtorName = debtors[0]?.name;
  const topDebtorRupees = debtors[0] ? Math.round(debtors[0].creditBalancePaise / 100) : undefined;

  const leakReport = detectProfitLeaks(workspace);
  const leakCount = leakReport.leaks.length;
  const totalLeakRupees = Math.round(leakReport.totalImpactPaise / 100);

  const nowMs = Date.now();
  const expiringCount = workspace.products.filter(
    (p) => !p.isArchived && p.expiryDate && p.currentStock > 0 && Math.ceil((new Date(p.expiryDate).getTime() - nowMs) / 86400000) <= 30
  ).length;
  const agingReport = computeDuesAgingReport(workspace);
  const overdue30Rupees = Math.round(agingReport.overdue30PlusPaise / 100);

  const shop = workspace.business.name;
  let script = '';
  if (language === 'hi') {
    script = `सुप्रभात! यह है ${shop} का मॉर्निंग ब्रीफिंग। अब तक ${transactions} बिल में आपकी कुल बिक्री ${revenueRupees} रुपये और ग्रॉस मुनाफ़ा ${profitRupees} रुपये है।${lowStockNames.length ? ` ${lowStockNames.join(', ')} का स्टॉक कम है, इन्हें आज रीस्टॉक करें।` : ' आपका स्टॉक अभी संतुलित है।'}${expiringCount > 0 ? ` ${expiringCount} आइटम अगले 30 दिनों में एक्सपायर हो रहे हैं।` : ''}${pendingCreditRupees > 0 ? ` कुल उधार ${pendingCreditRupees} रुपये बाकी है${topDebtorName ? `, सबसे ज़्यादा ${topDebtorName} से ${topDebtorRupees} रुपये` : ''}${overdue30Rupees > 0 ? ` (${overdue30Rupees} रुपये 30+ दिन से ओवरड्यू)` : ''}।` : ''}${leakCount > 0 ? ` लीक डिटेक्टिव ने ${leakCount} जगह लगभग ${totalLeakRupees} रुपये बचाने का मौका पकड़ा है। शुभ दिन!` : ' आपका कारोबार बढ़िया चल रहा है। शुभ दिन!'}`;
  } else if (language === 'te') {
    script = `శుభోదయం! ఇది ${shop} ఉదయం బ్రీఫింగ్. ఇప్పటివరకు ${transactions} బిల్లులలో మీ మొత్తం అమ్మకాలు ${revenueRupees} రూపాయలు, గ్రాస్ లాభం ${profitRupees} రూపాయలు.${lowStockNames.length ? ` ${lowStockNames.join(', ')} స్టాక్ తక్కువగా ఉంది, ఈరోజు రీస్టాక్ చేయండి.` : ' మీ స్టాక్ బాగుంది.'}${expiringCount > 0 ? ` ${expiringCount} ఐటమ్స్ వచ్చే 30 రోజుల్లో గడువు ముగుస్తున్నాయి.` : ''}${pendingCreditRupees > 0 ? ` మొత్తం బకాయి ${pendingCreditRupees} రూపాయలు${topDebtorName ? `, అందులో ఎక్కువగా ${topDebtorName} నుండి ${topDebtorRupees} రూపాయలు` : ''}${overdue30Rupees > 0 ? ` (${overdue30Rupees} రూపాయలు 30+ రోజులుగా పెండింగ్)` : ''}.` : ''}${leakCount > 0 ? ` లీక్ డిటెక్టివ్ ${leakCount} చోట్ల సుమారు ${totalLeakRupees} రూపాయలు ఆదా చేసే అవకాశం గుర్తించింది. శుభ దినం!` : ' మీ వ్యాపారం బాగా సాగుతోంది. శుభ దినం!'}`;
  } else {
    script = `Good morning! Here is your ${shop} briefing. Across ${transactions} bills, your recorded sales stand at ${revenueRupees} rupees with ${profitRupees} rupees in gross profit.${lowStockNames.length ? ` Stock alert: ${lowStockNames.join(', ')} are running low and need reordering.` : ' All stocked items look healthy right now.'}${expiringCount > 0 ? ` Expiry alert: ${expiringCount} stocked item(s) expire within 30 days.` : ''}${pendingCreditRupees > 0 ? ` Pending credit totals ${pendingCreditRupees} rupees${topDebtorName ? `, led by ${topDebtorName} at ${topDebtorRupees} rupees` : ''}${overdue30Rupees > 0 ? `, with ${overdue30Rupees} rupees overdue beyond 30 days` : ''}.` : ''}${leakCount > 0 ? ` Profit Leak Detective spotted ${leakCount} opportunity areas worth roughly ${totalLeakRupees} rupees. Have a profitable day!` : ' Zero profit leaks detected. Have a great day!'}`;
  }

  return {
    script,
    stats: {
      revenueRupees,
      profitRupees,
      expensesRupees,
      transactions,
      lowStockNames,
      topProductName,
      pendingCreditRupees,
      topDebtorName,
      topDebtorRupees,
      leakCount,
      totalLeakRupees,
    },
  };
}

export type AgingBucketKey = '0-7' | '8-30' | '31-60' | '60+';

export interface DuesAgingEntry {
  id: string;
  kind: 'customers' | 'suppliers';
  name: string;
  phone?: string;
  amountPaise: number;
  ageDays: number;
  bucket: AgingBucketKey;
  referenceDateIso: string;
}

export interface DuesAgingBucketSummary {
  key: AgingBucketKey;
  label: string;
  customersPaise: number;
  customersCount: number;
  suppliersPaise: number;
  suppliersCount: number;
  totalPaise: number;
  totalCount: number;
}

export interface DuesAgingReport {
  entries: DuesAgingEntry[];
  buckets: DuesAgingBucketSummary[];
  totalReceivablePaise: number;
  totalPayablePaise: number;
  overdue30PlusPaise: number;
  overdue30PlusCount: number;
  avgAgeDays: number;
}

function getBucketForDays(days: number): AgingBucketKey {
  if (days <= 7) return '0-7';
  if (days <= 30) return '8-30';
  if (days <= 60) return '31-60';
  return '60+';
}

function daysSince(iso?: string, nowMs = Date.now()): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / (1000 * 60 * 60 * 24)));
}

export function computeDuesAgingReport(workspace: BusinessWorkspaceState): DuesAgingReport {
  const nowMs = Date.now();
  const entries: DuesAgingEntry[] = [];

  for (const c of workspace.customers) {
    if (c.creditBalancePaise <= 0) continue;
    const creditSales = workspace.sales
      .filter((s) => s.status === 'confirmed' && s.paymentMethod === 'credit' && (s.customerId === c.id || s.customerName?.toLowerCase() === c.name.toLowerCase()))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // Oldest credit sale represents start of pending balance aging; fallback to createdAt
    const refIso = creditSales[0]?.createdAt || c.createdAt;
    const ageDays = daysSince(refIso, nowMs);
    entries.push({
      id: c.id,
      kind: 'customers',
      name: c.name,
      phone: c.phone,
      amountPaise: c.creditBalancePaise,
      ageDays,
      bucket: getBucketForDays(ageDays),
      referenceDateIso: refIso,
    });
  }

  for (const s of workspace.suppliers) {
    if (s.outstandingPaise <= 0) continue;
    const invs = workspace.invoices
      .filter((i) => i.status === 'confirmed' && (i.supplierId === s.id || i.supplierName.toLowerCase() === s.name.toLowerCase()))
      .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
    const refIso = invs[0]?.invoiceDate || s.createdAt;
    const ageDays = daysSince(refIso, nowMs);
    entries.push({
      id: s.id,
      kind: 'suppliers',
      name: s.name,
      phone: s.phone,
      amountPaise: s.outstandingPaise,
      ageDays,
      bucket: getBucketForDays(ageDays),
      referenceDateIso: refIso,
    });
  }

  const bucketDefs: { key: AgingBucketKey; label: string }[] = [
    { key: '0-7', label: '0–7 days' },
    { key: '8-30', label: '8–30 days' },
    { key: '31-60', label: '31–60 days' },
    { key: '60+', label: '60+ days' },
  ];

  const buckets: DuesAgingBucketSummary[] = bucketDefs.map((def) => {
    const cust = entries.filter((e) => e.kind === 'customers' && e.bucket === def.key);
    const supp = entries.filter((e) => e.kind === 'suppliers' && e.bucket === def.key);
    const customersPaise = cust.reduce((a, e) => a + e.amountPaise, 0);
    const suppliersPaise = supp.reduce((a, e) => a + e.amountPaise, 0);
    return {
      key: def.key,
      label: def.label,
      customersPaise,
      customersCount: cust.length,
      suppliersPaise,
      suppliersCount: supp.length,
      totalPaise: customersPaise + suppliersPaise,
      totalCount: cust.length + supp.length,
    };
  });

  const totalReceivablePaise = entries.filter((e) => e.kind === 'customers').reduce((a, e) => a + e.amountPaise, 0);
  const totalPayablePaise = entries.filter((e) => e.kind === 'suppliers').reduce((a, e) => a + e.amountPaise, 0);
  const overdue30 = entries.filter((e) => e.ageDays > 30);
  const avgAgeDays = entries.length
    ? Math.round(entries.reduce((a, e) => a + e.ageDays, 0) / entries.length)
    : 0;

  return {
    entries: entries.sort((a, b) => b.ageDays - a.ageDays || b.amountPaise - a.amountPaise),
    buckets,
    totalReceivablePaise,
    totalPayablePaise,
    overdue30PlusPaise: overdue30.reduce((a, e) => a + e.amountPaise, 0),
    overdue30PlusCount: overdue30.length,
    avgAgeDays,
  };
}

