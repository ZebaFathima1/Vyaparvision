import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSamplePnLWorkspace, computeProfitLossReport } from '../profitLossEngine';
import { createEmptyWorkspace } from '../businessEngine';
import { buildVisual3DDataset } from './dataAdapter';

describe('buildVisual3DDataset', () => {
  const fixedNow = new Date('2026-12-25T10:00:00.000Z');
  const emptyWs = createEmptyWorkspace('Preview Shop', 'owner-1');
  const sampleWs = buildSamplePnLWorkspace(emptyWs, fixedNow);

  it('produces 12 normalized monthly items for yearly comparison mode', () => {
    const report = computeProfitLossReport(sampleWs, 'yearly', fixedNow, true);
    const ds = buildVisual3DDataset(report, 'pnl_comparison', sampleWs);

    assert.equal(ds.items.length, 12);
    assert.equal(ds.isSamplePreview, true);
    assert.equal(ds.isInventoryFallback, false);
    assert.ok(ds.maxPositiveRupees > 0);
    for (const item of ds.items) {
      assert.ok(item.primaryNorm >= 0 && item.primaryNorm <= 1);
      assert.ok(item.secondaryNorm >= 0 && item.secondaryNorm <= 1);
      assert.ok(item.tertiaryNorm >= 0 && item.tertiaryNorm <= 1);
    }
  });

  it('surfaces negative loss month in net_pnl diverging mode', () => {
    const report = computeProfitLossReport(sampleWs, 'yearly', fixedNow, true);
    const ds = buildVisual3DDataset(report, 'net_pnl', sampleWs);

    assert.equal(ds.items.length, 12);
    assert.ok(ds.maxNegativeRupees > 0, 'Expected at least one loss month in sample 12-month preview');
    const lossItems = ds.items.filter((i) => i.isLoss);
    assert.ok(lossItems.length >= 1);
    assert.ok(lossItems[0].signedNorm < 0);
  });

  it('groups 30-day rolling buckets down to <= 14 stations for clean 3D legibility', () => {
    const report = computeProfitLossReport(sampleWs, 'monthly', fixedNow, true);
    const ds = buildVisual3DDataset(report, 'pnl_comparison', sampleWs);

    assert.ok(report.buckets.length === 30);
    assert.ok(ds.items.length <= 14);
    assert.ok(ds.items.length >= 6);
  });

  it('falls back to live inventory category value when sales are empty', () => {
    const seededWs = {
      ...emptyWs,
      products: [
        {
          id: 'p1',
          businessId: emptyWs.business.id,
          name: 'Basmati Rice',
          category: 'Grains & Staples',
          unit: 'kg',
          purchaseCostPaise: 5000,
          sellingPricePaise: 6500,
          currentStock: 20,
          reorderThreshold: 5,
          targetStock: 40,
          createdAt: fixedNow.toISOString(),
          updatedAt: fixedNow.toISOString(),
        },
        {
          id: 'p2',
          businessId: emptyWs.business.id,
          name: 'Cooking Oil',
          category: 'Oils & Ghee',
          unit: 'L',
          purchaseCostPaise: 12000,
          sellingPricePaise: 15000,
          currentStock: 10,
          reorderThreshold: 4,
          targetStock: 25,
          createdAt: fixedNow.toISOString(),
          updatedAt: fixedNow.toISOString(),
        },
      ],
    };
    const report = computeProfitLossReport(seededWs, 'monthly', fixedNow, false);
    const ds = buildVisual3DDataset(report, 'categories', seededWs);

    assert.equal(ds.isInventoryFallback, true);
    assert.equal(ds.items.length, 2);
    assert.ok(ds.totalNetSalesPaise > ds.totalNetProfitPaise);
  });
});
