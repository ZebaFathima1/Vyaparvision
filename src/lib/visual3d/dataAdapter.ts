import type { ProfitLossReport } from '../profitLossEngine';
import type { BusinessWorkspaceState } from '../../types/domain';
import type { Visual3DDataset, Visual3DItem, Visual3DMode } from './types';

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function compactBucketLabel(label: string): string {
  // Turn "12 Dec" -> "12 Dec", "Nov '26" -> "Nov '26"
  return label.length > 10 ? label.slice(0, 9) + '…' : label;
}

/**
 * Pure adapter converting a ProfitLossReport (plus optional workspace products for
 * inventory fallback) into normalized, evenly spaced 3D column items.
 * Never mutates input state.
 */
export function buildVisual3DDataset(
  report: ProfitLossReport,
  mode: Visual3DMode,
  workspace?: BusinessWorkspaceState
): Visual3DDataset {
  if (mode === 'categories') {
    const hasSalesCats = report.byCategory.length > 0;

    if (hasSalesCats) {
      const sorted = report.byCategory.slice(0, 10);
      const maxRev = Math.max(1, ...sorted.map((c) => Math.max(0, c.revenuePaise)));
      const items: Visual3DItem[] = sorted.map((c) => {
        const marginPct = c.revenuePaise > 0 ? Math.round((c.profitPaise / c.revenuePaise) * 1000) / 10 : 0;
        const cogsPaise = Math.max(0, c.revenuePaise - c.profitPaise);
        return {
          id: `cat-${c.category}`,
          label: c.category,
          shortLabel: c.category.length > 11 ? c.category.split(' ')[0].slice(0, 10) : c.category,
          revenuePaise: c.revenuePaise,
          cogsPaise,
          grossProfitPaise: c.profitPaise,
          expensesPaise: 0,
          netProfitPaise: c.profitPaise,
          txCount: 0,
          marginPct,
          isLoss: c.profitPaise < 0,
          primaryNorm: clamp01(c.revenuePaise / maxRev),
          secondaryNorm: clamp01(Math.max(0, c.profitPaise) / maxRev),
          tertiaryNorm: clamp01(c.sharePct / 100),
          signedNorm: c.profitPaise / Math.max(1, maxRev),
        };
      });

      return {
        mode,
        periodLabel: report.periodLabel,
        dateRangeLabel: report.dateRangeLabel,
        isSamplePreview: report.isSamplePreview,
        isInventoryFallback: false,
        items,
        maxPositiveRupees: Math.round(maxRev / 100),
        maxNegativeRupees: 0,
        totalNetSalesPaise: report.summary.netSalesPaise,
        totalNetProfitPaise: report.summary.netProfitPaise,
        isOverallLoss: report.summary.isLoss,
      };
    }

    // Fallback: visualize live inventory value & retail potential by category
    const map = new Map<string, { costPaise: number; retailPaise: number; units: number }>();
    for (const p of workspace?.products ?? []) {
      if (p.isArchived) continue;
      const cur = map.get(p.category) ?? { costPaise: 0, retailPaise: 0, units: 0 };
      cur.costPaise += Math.round(p.currentStock * p.purchaseCostPaise);
      cur.retailPaise += Math.round(p.currentStock * p.sellingPricePaise);
      cur.units += p.currentStock;
      map.set(p.category, cur);
    }

    const entries = Array.from(map.entries())
      .map(([cat, v]) => ({ category: cat, ...v }))
      .sort((a, b) => b.retailPaise - a.retailPaise)
      .slice(0, 10);

    const maxVal = Math.max(1, ...entries.map((e) => Math.max(e.retailPaise, e.costPaise)));
    const totalCost = entries.reduce((a, e) => a + e.costPaise, 0);
    const totalRetail = entries.reduce((a, e) => a + e.retailPaise, 0);

    const items: Visual3DItem[] = entries.map((e) => {
      const potentialProfit = e.retailPaise - e.costPaise;
      const marginPct = e.retailPaise > 0 ? Math.round((potentialProfit / e.retailPaise) * 1000) / 10 : 0;
      return {
        id: `inv-${e.category}`,
        label: e.category,
        shortLabel: e.category.length > 11 ? e.category.split(' ')[0].slice(0, 10) : e.category,
        revenuePaise: e.retailPaise,
        cogsPaise: e.costPaise,
        grossProfitPaise: potentialProfit,
        expensesPaise: 0,
        netProfitPaise: potentialProfit,
        txCount: Math.round(e.units),
        marginPct,
        isLoss: potentialProfit < 0,
        primaryNorm: clamp01(e.retailPaise / maxVal),
        secondaryNorm: clamp01(Math.max(0, potentialProfit) / maxVal),
        tertiaryNorm: clamp01(e.costPaise / maxVal),
        signedNorm: potentialProfit / maxVal,
      };
    });

    return {
      mode,
      periodLabel: 'Live Stock by Category',
      dateRangeLabel: 'Retail value vs cost',
      isSamplePreview: report.isSamplePreview,
      isInventoryFallback: true,
      items,
      maxPositiveRupees: Math.round(maxVal / 100),
      maxNegativeRupees: 0,
      totalNetSalesPaise: totalRetail,
      totalNetProfitPaise: totalRetail - totalCost,
      isOverallLoss: totalRetail < totalCost,
    };
  }

  // Time-series modes: 'pnl_comparison' and 'net_pnl'
  // Cap displayed buckets cleanly at 14 so 3D towers stay crisp and legible
  const rawBuckets = report.buckets;
  let displayBuckets = rawBuckets;

  if (rawBuckets.length > 14) {
    // Group rolling 30-day data into ~10 evenly distributed bins (summing values so totals stay exact)
    const targetCount = 10;
    const chunkSize = Math.ceil(rawBuckets.length / targetCount);
    const grouped: typeof rawBuckets = [];
    for (let i = 0; i < rawBuckets.length; i += chunkSize) {
      const slice = rawBuckets.slice(i, i + chunkSize);
      const first = slice[0];
      const last = slice[slice.length - 1];
      const rev = slice.reduce((a, b) => a + b.revenuePaise, 0);
      const cogs = slice.reduce((a, b) => a + b.cogsPaise, 0);
      const gp = slice.reduce((a, b) => a + b.grossProfitPaise, 0);
      const exp = slice.reduce((a, b) => a + b.expensesPaise, 0);
      const net = gp - exp;
      const purchases = slice.reduce((a, b) => a + b.purchasesPaise, 0);
      const txCount = slice.reduce((a, b) => a + b.txCount, 0);
      grouped.push({
        key: `${first.key}_${last.key}`,
        label: slice.length > 1 ? `${first.label.split(' ')[0]}–${last.label}` : first.label,
        revenuePaise: rev,
        cogsPaise: cogs,
        grossProfitPaise: gp,
        expensesPaise: exp,
        netProfitPaise: net,
        purchasesPaise: purchases,
        txCount,
        marginPct: rev > 0 ? Math.round((gp / rev) * 1000) / 10 : 0,
      });
    }
    displayBuckets = grouped;
  }

  const maxMetric = Math.max(
    1,
    ...displayBuckets.map((b) => Math.max(b.revenuePaise, Math.abs(b.grossProfitPaise), b.expensesPaise))
  );
  const maxPosNet = Math.max(0, ...displayBuckets.map((b) => b.netProfitPaise));
  const maxNegNet = Math.max(0, ...displayBuckets.map((b) => (b.netProfitPaise < 0 ? Math.abs(b.netProfitPaise) : 0)));
  const absNetScale = Math.max(1, maxPosNet, maxNegNet);

  const items: Visual3DItem[] = displayBuckets.map((b) => ({
    id: b.key,
    label: b.label,
    shortLabel: compactBucketLabel(b.label),
    revenuePaise: b.revenuePaise,
    cogsPaise: b.cogsPaise,
    grossProfitPaise: b.grossProfitPaise,
    expensesPaise: b.expensesPaise,
    netProfitPaise: b.netProfitPaise,
    txCount: b.txCount,
    marginPct: b.marginPct,
    isLoss: b.netProfitPaise < 0,
    primaryNorm: clamp01(b.revenuePaise / maxMetric),
    secondaryNorm: clamp01(Math.max(0, b.grossProfitPaise) / maxMetric),
    tertiaryNorm: clamp01(b.expensesPaise / maxMetric),
    signedNorm: Math.max(-1, Math.min(1, b.netProfitPaise / absNetScale)),
  }));

  return {
    mode,
    periodLabel: report.periodLabel,
    dateRangeLabel: report.dateRangeLabel,
    isSamplePreview: report.isSamplePreview,
    isInventoryFallback: false,
    items,
    maxPositiveRupees: Math.round((mode === 'net_pnl' ? maxPosNet : maxMetric) / 100),
    maxNegativeRupees: Math.round(maxNegNet / 100),
    totalNetSalesPaise: report.summary.netSalesPaise,
    totalNetProfitPaise: report.summary.netProfitPaise,
    isOverallLoss: report.summary.isLoss,
  };
}
