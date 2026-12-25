import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_INVOICE_VV028,
  applyConfirmedInvoice,
  applyConfirmedSale,
  createEmptyWorkspace,
} from './businessEngine';
import { buildSamplePnLWorkspace, computeProfitLossReport } from './profitLossEngine';

function buildWorkspaceWithSalesAndExpense() {
  const empty = createEmptyWorkspace('Siri Demo Kirana', 'owner-1');
  const inv = applyConfirmedInvoice(empty, {
    ...SAMPLE_INVOICE_VV028,
    idempotencyKey: 'pnl-vv028',
  });
  if (!inv.ok) throw new Error(inv.error);
  const state = inv.state;
  const rice = state.products.find((p) => p.name === 'Rice')!;
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;

  const s1 = applyConfirmedSale(state, {
    lines: [{ productId: rice.id, productName: rice.name, quantity: 10, unitPricePaise: 6200 }],
    paymentMethod: 'upi',
    source: 'manual',
    idempotencyKey: 'pnl-s1',
  });
  if (!s1.ok) throw new Error(s1.error);

  const s2 = applyConfirmedSale(s1.state, {
    lines: [{ productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPricePaise: 2000 }],
    paymentMethod: 'cash',
    source: 'voice',
    idempotencyKey: 'pnl-s2',
  });
  if (!s2.ok) throw new Error(s2.error);

  // Add an operating expense for today
  const today = new Date().toISOString().slice(0, 10);
  s2.state.expenses.push({
    id: 'exp-1',
    businessId: s2.state.business.id,
    category: 'electricity',
    description: 'Shop electricity',
    amountPaise: 5000, // ₹50
    paymentMethod: 'upi',
    expenseDate: today,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  });

  return s2.state;
}

test('P&L Daily calculates exact revenue, COGS, gross profit, expenses, and net profit in paise', () => {
  const state = buildWorkspaceWithSalesAndExpense();
  const report = computeProfitLossReport(state, 'daily');

  // Rice: 10 * 62 = 620 (cost 500, gp 120); Biscuits: 5 * 20 = 100 (cost 80, gp 20)
  // Total revenue = ₹720, COGS = ₹580, Gross profit = ₹140, Expense = ₹50, Net Profit = ₹90
  assert.equal(report.summary.netSalesPaise, 72000);
  assert.equal(report.summary.cogsPaise, 58000);
  assert.equal(report.summary.grossProfitPaise, 14000);
  assert.equal(report.summary.operatingExpensesPaise, 5000);
  assert.equal(report.summary.netProfitPaise, 9000);
  assert.equal(report.summary.isLoss, false);
  assert.equal(report.summary.transactionCount, 2);
  assert.equal(report.buckets.length, 14);
  assert.equal(report.byPaymentMethod.length, 2);
  assert.equal(report.byProduct.length, 2);
});

test('P&L correctly flags a Net Loss when operating expenses exceed gross profit', () => {
  const state = buildWorkspaceWithSalesAndExpense();
  const today = new Date().toISOString().slice(0, 10);
  state.expenses.push({
    id: 'exp-rent-loss',
    businessId: state.business.id,
    category: 'rent',
    description: 'High rent bill',
    amountPaise: 30000, // ₹300
    paymentMethod: 'bank',
    expenseDate: today,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  });

  const report = computeProfitLossReport(state, 'monthly');
  // Gross profit ₹140 - Expenses ₹350 = -₹210 net loss
  assert.equal(report.summary.netProfitPaise, -21000);
  assert.equal(report.summary.isLoss, true);
  assert.equal(report.buckets.length, 30);
});

test('P&L supports 3m, 6m, and yearly bucket counts and deterministic sample preview', () => {
  const empty = createEmptyWorkspace('Preview Shop', 'owner-1');
  const sample = buildSamplePnLWorkspace(empty, new Date('2026-12-25T10:00:00.000Z'));

  const r3m = computeProfitLossReport(sample, '3m', new Date('2026-12-25T10:00:00.000Z'), true);
  const r6m = computeProfitLossReport(sample, '6m', new Date('2026-12-25T10:00:00.000Z'), true);
  const rYr = computeProfitLossReport(sample, 'yearly', new Date('2026-12-25T10:00:00.000Z'), true);

  assert.equal(r3m.buckets.length, 3);
  assert.equal(r6m.buckets.length, 6);
  assert.equal(rYr.buckets.length, 12);
  assert.ok(rYr.summary.netSalesPaise > r6m.summary.netSalesPaise);
  assert.ok(r6m.summary.netSalesPaise > r3m.summary.netSalesPaise);
  assert.equal(rYr.isSamplePreview, true);
  assert.equal(empty.sales.length, 0, 'Sample preview must never mutate real workspace');
});
