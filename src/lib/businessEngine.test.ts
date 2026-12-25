import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_INVOICE_VV028,
  applyConfirmedInvoice,
  applyConfirmedSale,
  computeBusinessMetrics,
  computeRestockingRecommendations,
  createEmptyWorkspace,
  createPurchaseOrderDraft,
  detectSaleMistakes,
  receivePurchaseOrder,
  reverseConfirmedSale,
  settleCustomerCredit,
} from './businessEngine';

function buildVV028State() {
  const empty = createEmptyWorkspace('Siri Demo Kirana', 'owner-1');
  const imported = applyConfirmedInvoice(empty, {
    ...SAMPLE_INVOICE_VV028,
    idempotencyKey: 'vv-028-test-key',
  });
  if (!imported.ok) throw new Error(imported.error);
  return imported.state;
}

test('TEST 3: Invoice VV-028 imports Rice 20, Biscuits 30, Cooking oil 10 totaling ₹2,680', () => {
  const state = buildVV028State();
  const rice = state.products.find((p) => p.name === 'Rice');
  const biscuits = state.products.find((p) => p.name === 'Biscuits');
  const oil = state.products.find((p) => p.name === 'Cooking oil');

  assert.equal(rice?.currentStock, 20);
  assert.equal(biscuits?.currentStock, 30);
  assert.equal(oil?.currentStock, 10);

  const metrics = computeBusinessMetrics(state);
  assert.equal(metrics.inventoryValuePaise, 268000);
});

test('TEST 6: Duplicate invoice VV-028 submission is rejected and inventory increases once', () => {
  const state = buildVV028State();
  const second = applyConfirmedInvoice(state, {
    ...SAMPLE_INVOICE_VV028,
    idempotencyKey: 'vv-028-different-key',
  });
  assert.equal(second.ok, false);
  if (!second.ok) {
    assert.equal(second.duplicate, true);
  }
  const metrics = computeBusinessMetrics(state);
  assert.equal(metrics.inventoryValuePaise, 268000);
});

test('TEST 4: Selling 5 biscuit packets at ₹20 gives ₹100 revenue, ₹80 COGS, ₹20 profit, 25 left, ₹2,600 inventory', () => {
  const state = buildVV028State();
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;

  const saleRes = applyConfirmedSale(state, {
    lines: [{ productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPricePaise: 2000 }],
    paymentMethod: 'cash',
    source: 'voice',
    idempotencyKey: 'sale-5-biscuits',
  });
  if (!saleRes.ok) throw new Error(saleRes.error);

  assert.equal(saleRes.sale.totalPaise, 10000);
  assert.equal(saleRes.sale.cogsPaise, 8000);
  assert.equal(saleRes.sale.grossProfitPaise, 2000);

  const updatedBiscuits = saleRes.state.products.find((p) => p.name === 'Biscuits')!;
  assert.equal(updatedBiscuits.currentStock, 25);

  const metrics = computeBusinessMetrics(saleRes.state);
  assert.equal(metrics.inventoryValuePaise, 260000);
});

test('TEST 5: Smart Restocking recommends 25 biscuit packets (₹400) when stock hits threshold 25 with target 50', () => {
  const state = buildVV028State();
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;
  const saleRes = applyConfirmedSale(state, {
    lines: [{ productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPricePaise: 2000 }],
    paymentMethod: 'cash',
    source: 'voice',
    idempotencyKey: 'sale-5-biscuits-restock',
  });
  if (!saleRes.ok) throw new Error(saleRes.error);

  const recs = computeRestockingRecommendations(saleRes.state.products);
  const biscuitRec = recs.find((r) => r.productName === 'Biscuits');
  assert.ok(biscuitRec);
  assert.equal(biscuitRec.recommendedQty, 25);
  assert.equal(biscuitRec.estimatedCostPaise, 40000);
});

test('TEST 7: Conversational correction from 5 to 7 packets yields ₹140 revenue, ₹28 profit, 23 left', () => {
  const state = buildVV028State();
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;

  const saleRes = applyConfirmedSale(state, {
    lines: [{ productId: biscuits.id, productName: biscuits.name, quantity: 7, unitPricePaise: 2000 }],
    paymentMethod: 'upi',
    source: 'voice',
    idempotencyKey: 'sale-7-biscuits-corrected',
  });
  if (!saleRes.ok) throw new Error(saleRes.error);

  assert.equal(saleRes.sale.totalPaise, 14000);
  assert.equal(saleRes.sale.grossProfitPaise, 2800);
  assert.equal(saleRes.state.products.find((p) => p.name === 'Biscuits')?.currentStock, 23);
});

test('Smart Mistake Detection flags ₹20 total for 5 biscuits as ₹60 gross loss', () => {
  const state = buildVV028State();
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;

  const warnings = detectSaleMistakes(state.products, [
    { productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPricePaise: 400, enteredAsTotal: true },
  ]);
  const loss = warnings.find((w) => w.code === 'BELOW_COST_LOSS');
  assert.ok(loss);
  assert.equal(loss.lossPaise, 6000);
  assert.equal(loss.suggestedUnitPricePaise, 2000);
  assert.match(loss.message, /₹60 gross loss/);
});

test('Purchase Order draft does not increase stock until received, and receipt is idempotent', () => {
  const state = buildVV028State();
  const biscuits = state.products.find((p) => p.name === 'Biscuits')!;

  const draft = createPurchaseOrderDraft(state, {
    supplierName: 'Deccan Sample Wholesale',
    items: [{ productId: biscuits.id, productName: 'Biscuits', quantity: 25, unit: 'packets', unitCostPaise: 1600 }],
  });
  assert.equal(draft.state.products.find((p) => p.name === 'Biscuits')?.currentStock, 30);

  const recv1 = receivePurchaseOrder(draft.state, draft.po.id);
  if (!recv1.ok) throw new Error(recv1.error);
  assert.equal(recv1.state.products.find((p) => p.name === 'Biscuits')?.currentStock, 55);

  const recv2 = receivePurchaseOrder(recv1.state, draft.po.id);
  if (!recv2.ok) throw new Error(recv2.error);
  assert.equal(recv2.alreadyReceived, true);
  assert.equal(recv2.state.products.find((p) => p.name === 'Biscuits')?.currentStock, 55);
});

test('Sale reversal restores stock accurately', () => {
  const state = buildVV028State();
  const rice = state.products.find((p) => p.name === 'Rice')!;
  const sold = applyConfirmedSale(state, {
    lines: [{ productId: rice.id, productName: rice.name, quantity: 4, unitPricePaise: 6200 }],
    paymentMethod: 'cash',
    source: 'manual',
    idempotencyKey: 'rice-sale-rev-test',
  });
  if (!sold.ok) throw new Error(sold.error);
  assert.equal(sold.state.products.find((p) => p.name === 'Rice')?.currentStock, 16);

  const rev = reverseConfirmedSale(sold.state, sold.sale.id, 'Customer returned');
  if (!rev.ok) throw new Error(rev.error);
  assert.equal(rev.state.products.find((p) => p.name === 'Rice')?.currentStock, 20);
});

test('Customer credit settlement updates balance without going negative', () => {
  const state = buildVV028State();
  state.customers.push({
    id: 'c1',
    businessId: state.business.id,
    name: 'Test Customer',
    creditBalancePaise: 50000,
    payments: [],
    createdAt: new Date().toISOString(),
  });

  const over = settleCustomerCredit(state, 'c1', 60000, 'cash');
  assert.equal(over.ok, false);

  const valid = settleCustomerCredit(state, 'c1', 20000, 'upi', 'Part payment');
  if (!valid.ok) throw new Error(valid.error);
  assert.equal(valid.state.customers[0].creditBalancePaise, 30000);
});

test('Weighted average cost updates properly across multiple purchase lots', () => {
  const state = buildVV028State();
  const second = applyConfirmedInvoice(state, {
    supplierName: 'Deccan Sample Wholesale',
    invoiceNumber: 'VV-029',
    invoiceDate: new Date().toISOString().slice(0, 10),
    discountPaise: 0,
    taxPaise: 0,
    source: 'manual',
    idempotencyKey: 'vv-029-wac',
    items: [{ productName: 'Rice', quantity: 20, unit: 'units', unitCostPaise: 6000 }],
  });
  if (!second.ok) throw new Error(second.error);
  const rice = second.state.products.find((p) => p.name === 'Rice')!;
  assert.equal(rice.currentStock, 40);
  assert.equal(rice.purchaseCostPaise, 5500);
});
