import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileDown, Printer, CheckCheck, RefreshCw, ShieldCheck, TrendingUp, ArrowRight, Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { computeBusinessMetrics } from '../lib/businessEngine';
import { computeDuesAgingReport } from '../lib/intelligenceEngine';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate } from '../lib/utils';
import type { SupportedLanguage } from '../i18n';

export function AnalyticsPage() {
  const { workspace, pushToast } = useAppStore();
  const metrics = useMemo(() => computeBusinessMetrics(workspace), [workspace]);

  const productProfitability = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; profit: number; qty: number }>();
    for (const s of workspace.sales) {
      if (s.status !== 'confirmed') continue;
      for (const item of s.items) {
        const cur = map.get(item.productId) ?? { name: item.productName, revenue: 0, profit: 0, qty: 0 };
        cur.revenue += Math.round(item.lineTotalPaise / 100);
        cur.profit += Math.round(item.lineProfitPaise / 100);
        cur.qty += item.quantity;
        map.set(item.productId, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [workspace.sales]);

  const exportAnalyticsPDF = () => {
    exportTablePDF({
      filename: 'vyaparvision-analytics.pdf',
      title: 'Business Intelligence & Profitability Report',
      businessName: workspace.business.name,
      businessCity: workspace.business.city,
      gstNumber: workspace.business.gstNumber,
      summary: [
        { label: 'Confirmed Revenue', value: formatPdfMoney(metrics.revenuePaise) },
        { label: `Gross Profit (${metrics.grossMarginPct}%)`, value: formatPdfMoney(metrics.grossProfitPaise) },
        { label: 'Operating Expenses', value: formatPdfMoney(metrics.operatingExpensesPaise) },
        { label: 'Operating Result', value: formatPdfMoney(metrics.operatingResultPaise) },
      ],
      headers: ['Product', 'Current Stock', 'Weighted Cost', 'Sell Price', 'Stock Value'],
      rightAlignCols: [1, 2, 3, 4],
      rows: workspace.products
        .filter((p) => !p.isArchived)
        .map((p) => [
          p.name,
          `${p.currentStock} ${p.unit}`,
          formatPdfMoney(p.purchaseCostPaise),
          formatPdfMoney(p.sellingPricePaise),
          formatPdfMoney(p.currentStock * p.purchaseCostPaise),
        ]),
    });
    pushToast({ variant: 'success', title: 'Analytics PDF downloaded' });
  };

  return (
    <AppShell title="Business Intelligence & Analytics">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <p className="text-xs text-[#64748B]">All calculations use integer-paise arithmetic in Asia/Kolkata (IST).</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportAnalyticsPDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
            <p className="text-xs text-[#64748B]">Confirmed revenue</p>
            <p className="font-display font-extrabold text-2xl tabular-nums mt-1">{formatINRFromPaise(metrics.revenuePaise)}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
            <p className="text-xs text-[#64748B]">Gross profit ({metrics.grossMarginPct}%)</p>
            <p className="font-display font-extrabold text-2xl tabular-nums mt-1 text-[#059669]">{formatINRFromPaise(metrics.grossProfitPaise)}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
            <p className="text-xs text-[#64748B]">Operating expenses</p>
            <p className="font-display font-extrabold text-2xl tabular-nums mt-1">{formatINRFromPaise(metrics.operatingExpensesPaise)}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
            <p className="text-xs text-[#64748B]">Estimated operating result</p>
            <p className={`font-display font-extrabold text-2xl tabular-nums mt-1 ${metrics.operatingResultPaise >= 0 ? 'text-[#059669]' : 'text-[#EF4444]'}`}>
              {formatINRFromPaise(metrics.operatingResultPaise)}
            </p>
          </div>
        </div>

        <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
          <h2 className="font-display font-bold text-base mb-1">Product Profitability</h2>
          <p className="text-xs text-[#64748B] mb-4">Revenue vs Gross Profit per product (INR)</p>
          {productProfitability.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#64748B]">Confirm sales in the Smart Counter to view product profitability.</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productProfitability}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                  <Bar dataKey="revenue" name="Revenue" fill="#073C32" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35]">
          <h2 className="font-display font-bold text-base mb-3">Inventory Valuation Snapshot</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#243D35] text-left text-[#64748B]">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Weighted Cost</th>
                  <th className="py-2 px-3 text-right">Sell Price</th>
                  <th className="py-2 pl-3 text-right">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
                {workspace.products.filter((p) => !p.isArchived).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.currentStock}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(p.purchaseCostPaise)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRFromPaise(p.sellingPricePaise)}</td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums">
                      {formatINRFromPaise(p.currentStock * p.purchaseCostPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export function ReportsPage() {
  const { workspace, pushToast } = useAppStore();
  const metrics = computeBusinessMetrics(workspace);
  const lowStockProducts = workspace.products.filter((p) => !p.isArchived && p.currentStock <= p.reorderThreshold);
  const agingReport = useMemo(() => computeDuesAgingReport(workspace), [workspace]);

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csv = [
      headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ variant: 'success', title: 'CSV exported', description: `${rows.length} row(s) saved to ${filename}.` });
  };

  const exportPnLPDF = () => {
    exportTablePDF({
      filename: 'vyaparvision-profit-and-loss.pdf',
      title: 'Profit & Loss Statement',
      subtitle: 'Timezone: Asia/Kolkata (IST) | Currency: INR',
      businessName: workspace.business.name,
      businessCity: workspace.business.city,
      gstNumber: workspace.business.gstNumber,
      summary: [
        { label: 'Sales Revenue', value: formatPdfMoney(metrics.revenuePaise) },
        { label: 'Gross Profit', value: formatPdfMoney(metrics.grossProfitPaise) },
        { label: 'Operating Result', value: formatPdfMoney(metrics.operatingResultPaise) },
      ],
      headers: ['Line Item', 'Amount (INR)'],
      rightAlignCols: [1],
      rows: [
        ['Sales Revenue', formatPdfMoney(metrics.revenuePaise)],
        ['Cost of Goods Sold (COGS)', `- ${formatPdfMoney(metrics.cogsPaise)}`],
        ['Gross Profit', formatPdfMoney(metrics.grossProfitPaise)],
        ['Operating Expenses', `- ${formatPdfMoney(metrics.operatingExpensesPaise)}`],
        ['Estimated Operating Result', formatPdfMoney(metrics.operatingResultPaise)],
      ],
    });
    pushToast({ variant: 'success', title: 'Profit & Loss PDF downloaded' });
  };

  return (
    <AppShell title="Reports & Exports">
      <div className="space-y-5">
        <div className="rounded-2xl vv-hero-surface text-white p-5 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3.5">
            <span className="h-11 w-11 rounded-xl bg-[#D8F69B] text-[#052C25] flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display font-extrabold text-base sm:text-lg">
                Profit, Loss &amp; Sales Charts Dashboard
              </h2>
              <p className="text-xs text-[#DCEBE6]">
                View Daily, Monthly, 3 Months, 6 Months, Yearly &amp; All-Time P&amp;L charts and export detailed PDF reports.
              </p>
            </div>
          </div>
          <Link
            to="/profit-loss"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D8F69B] text-[#052C25] text-xs font-extrabold hover:bg-[#c8ee7a] transition-colors shrink-0"
          >
            <span>Open P&amp;L Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3">
          <h2 className="font-display font-bold text-base">Profit &amp; Loss Summary</h2>
          <p className="text-xs text-[#64748B]">Timezone: Asia/Kolkata (IST) · Currency: INR</p>
          <div className="space-y-1.5 text-sm font-mono tabular-nums border-y border-[#E5E7EB] dark:border-[#243D35] py-3">
            <div className="flex justify-between"><span>Sales Revenue</span><span>{formatINRFromPaise(metrics.revenuePaise)}</span></div>
            <div className="flex justify-between text-[#64748B]"><span>COGS</span><span>−{formatINRFromPaise(metrics.cogsPaise)}</span></div>
            <div className="flex justify-between font-semibold text-[#059669]"><span>Gross Profit</span><span>{formatINRFromPaise(metrics.grossProfitPaise)}</span></div>
            <div className="flex justify-between text-[#64748B]"><span>Operating Expenses</span><span>−{formatINRFromPaise(metrics.operatingExpensesPaise)}</span></div>
            <div className="flex justify-between font-bold pt-1"><span>Operating Result</span><span>{formatINRFromPaise(metrics.operatingResultPaise)}</span></div>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <button
              type="button"
              onClick={exportPnLPDF}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#073C32] text-[#D8F69B] text-xs font-bold hover:bg-[#059669] hover:text-white transition-colors"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669] transition-colors"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">Export Ledgers (PDF)</h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline no-print"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                exportTablePDF({
                  filename: 'vyaparvision-sales-report.pdf',
                  title: 'Sales Ledger Report',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Total Receipts', value: String(workspace.sales.length) },
                    { label: 'Confirmed Revenue', value: formatPdfMoney(metrics.revenuePaise) },
                    { label: 'Gross Profit', value: formatPdfMoney(metrics.grossProfitPaise) },
                  ],
                  headers: ['Receipt', 'Date', 'Payment', 'Total', 'COGS', 'Gross Profit', 'Status'],
                  rightAlignCols: [3, 4, 5],
                  rows: workspace.sales.map((s) => [
                    s.receiptNumber,
                    formatISTDate(s.createdAt),
                    s.paymentMethod.toUpperCase(),
                    formatPdfMoney(s.totalPaise),
                    formatPdfMoney(s.cogsPaise),
                    formatPdfMoney(s.grossProfitPaise),
                    s.status,
                  ]),
                });
                pushToast({ variant: 'success', title: 'Sales Ledger PDF downloaded' });
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:bg-[#F6F7F2] dark:hover:bg-white/5"
            >
              <span>Sales Ledger PDF ({workspace.sales.length} rows)</span>
              <FileDown className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() => {
                const totalVal = workspace.products.reduce((a, p) => a + p.currentStock * p.purchaseCostPaise, 0);
                exportTablePDF({
                  filename: 'vyaparvision-inventory-report.pdf',
                  title: 'Inventory Valuation Report',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Active SKUs', value: String(workspace.products.filter((p) => !p.isArchived).length) },
                    { label: 'Total Valuation', value: formatPdfMoney(totalVal) },
                  ],
                  headers: ['Product', 'Stock', 'Cost', 'Sell Price', 'Stock Value'],
                  rightAlignCols: [1, 2, 3, 4],
                  rows: workspace.products.map((p) => [
                    p.name,
                    `${p.currentStock} ${p.unit}`,
                    formatPdfMoney(p.purchaseCostPaise),
                    formatPdfMoney(p.sellingPricePaise),
                    formatPdfMoney(p.currentStock * p.purchaseCostPaise),
                  ]),
                });
                pushToast({ variant: 'success', title: 'Inventory Valuation PDF downloaded' });
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:bg-[#F6F7F2] dark:hover:bg-white/5"
            >
              <span>Inventory Valuation PDF ({workspace.products.length} rows)</span>
              <FileDown className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() => {
                exportTablePDF({
                  filename: 'vyaparvision-expenses-report.pdf',
                  title: 'Operating Expenses Report',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Entries', value: String(workspace.expenses.length) },
                    { label: 'Total Confirmed', value: formatPdfMoney(metrics.operatingExpensesPaise) },
                  ],
                  headers: ['Date', 'Category', 'Description', 'Amount', 'Method', 'Status'],
                  rightAlignCols: [3],
                  rows: workspace.expenses.map((e) => [
                    formatISTDate(e.expenseDate),
                    e.category,
                    e.description,
                    formatPdfMoney(e.amountPaise),
                    e.paymentMethod.toUpperCase(),
                    e.status,
                  ]),
                });
                pushToast({ variant: 'success', title: 'Expenses Ledger PDF downloaded' });
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:bg-[#F6F7F2] dark:hover:bg-white/5"
            >
              <span>Expenses Ledger PDF ({workspace.expenses.length} rows)</span>
              <FileDown className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() => {
                const totalUdhaar = workspace.customers.reduce((a, c) => a + c.creditBalancePaise, 0);
                exportTablePDF({
                  filename: 'vyaparvision-credit-ledger.pdf',
                  title: 'Customer Credit (Udhaar) Report',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Customers', value: String(workspace.customers.length) },
                    { label: 'Total Pending Udhaar', value: formatPdfMoney(totalUdhaar) },
                  ],
                  headers: ['Customer', 'Phone', 'Pending Credit', 'Status'],
                  rightAlignCols: [2],
                  rows: workspace.customers.map((c) => [
                    c.name,
                    c.phone || '—',
                    formatPdfMoney(c.creditBalancePaise),
                    c.creditBalancePaise > 0 ? 'Pending' : 'Settled',
                  ]),
                });
                pushToast({ variant: 'success', title: 'Customer Credit PDF downloaded' });
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:bg-[#F6F7F2] dark:hover:bg-white/5"
            >
              <span>Customer Credit Ledger PDF ({workspace.customers.length} rows)</span>
              <FileDown className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() => {
                exportTablePDF({
                  filename: 'vyaparvision-low-stock-reorder.pdf',
                  title: 'Low Stock Reorder List',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [{ label: 'Products Below Threshold', value: String(lowStockProducts.length) }],
                  headers: ['Product', 'Current Stock', 'Reorder At', 'Target Stock', 'Suggested Order', 'Supplier'],
                  rightAlignCols: [1, 2, 3, 4],
                  rows: lowStockProducts.map((p) => [
                    p.name,
                    `${p.currentStock} ${p.unit}`,
                    p.reorderThreshold,
                    p.targetStock,
                    Math.max(0, p.targetStock - p.currentStock),
                    p.supplierName || '—',
                  ]),
                });
                pushToast({ variant: 'success', title: 'Low Stock Reorder PDF downloaded' });
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:bg-[#F6F7F2] dark:hover:bg-white/5"
            >
              <span>Low Stock Reorder List PDF ({lowStockProducts.length} rows)</span>
              <FileDown className="h-4 w-4 text-[#059669]" />
            </button>
          </div>
        </div>
        </div>

        {/* CSV / GSTR-1 Exports */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3 no-print">
          <div>
            <h2 className="font-display font-bold text-base">Export Spreadsheets (CSV / Excel &amp; GSTR-1 Ready)</h2>
            <p className="text-xs text-[#64748B]">Clean spreadsheet exports ready for Excel, Google Sheets, or your CA.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `gstr1-sales-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Receipt #', 'Date (IST)', 'Customer', 'Payment Mode', 'Subtotal (INR)', 'Discount (INR)', 'Net Total (INR)', 'COGS (INR)', 'Gross Profit (INR)', 'Status'],
                  workspace.sales.map((s) => [
                    s.receiptNumber,
                    formatISTDate(s.createdAt),
                    s.customerName || 'Walk-in',
                    s.paymentMethod.toUpperCase(),
                    (s.subtotalPaise / 100).toFixed(2),
                    (s.discountPaise / 100).toFixed(2),
                    (s.totalPaise / 100).toFixed(2),
                    (s.cogsPaise / 100).toFixed(2),
                    (s.grossProfitPaise / 100).toFixed(2),
                    s.status,
                  ])
                )
              }
              className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
            >
              <span>GSTR-1 Sales CSV</span>
              <Download className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `inventory-expiry-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Product', 'SKU', 'Category', 'Stock', 'Unit', 'Cost (INR)', 'Sell Price (INR)', 'Expiry Date', 'Reorder At'],
                  workspace.products.map((p) => [
                    p.name,
                    p.sku || '',
                    p.category,
                    p.currentStock,
                    p.unit,
                    (p.purchaseCostPaise / 100).toFixed(2),
                    (p.sellingPricePaise / 100).toFixed(2),
                    p.expiryDate || '',
                    p.reorderThreshold,
                  ])
                )
              }
              className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
            >
              <span>Inventory &amp; Expiry CSV</span>
              <Download className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Date', 'Category', 'Description', 'Amount (INR)', 'Method', 'Status'],
                  workspace.expenses.map((e) => [
                    formatISTDate(e.expenseDate),
                    e.category,
                    e.description,
                    (e.amountPaise / 100).toFixed(2),
                    e.paymentMethod.toUpperCase(),
                    e.status,
                  ])
                )
              }
              className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
            >
              <span>Expenses CSV</span>
              <Download className="h-4 w-4 text-[#059669]" />
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `dues-aging-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Type', 'Party Name', 'Phone', 'Since', 'Age (Days)', 'Bucket', 'Amount (INR)'],
                  agingReport.entries.map((e) => [
                    e.kind === 'customers' ? 'Customer' : 'Supplier',
                    e.name,
                    e.phone || '',
                    formatISTDate(e.referenceDateIso),
                    e.ageDays,
                    e.bucket,
                    (e.amountPaise / 100).toFixed(2),
                  ])
                )
              }
              className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
            >
              <span>Dues Aging CSV</span>
              <Download className="h-4 w-4 text-[#059669]" />
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export function NotificationsPage() {
  const { workspace, markNotificationRead, markAllNotificationsRead } = useAppStore();
  return (
    <AppShell title="Notification Centre">
      <div className="max-w-3xl space-y-4">
        <div className="flex justify-end">
          <button type="button" onClick={markAllNotificationsRead} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
            <CheckCheck className="h-4 w-4" />
            <span>Mark all as read</span>
          </button>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
          {workspace.notifications.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#64748B]">You&apos;re all caught up.</p>
          ) : (
            workspace.notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => markNotificationRead(n.id)}
                className={`w-full text-left p-4 flex items-start justify-between gap-4 hover:bg-[#F6F7F2]/60 dark:hover:bg-white/5 ${n.isRead ? 'opacity-70' : ''}`}
              >
                <div>
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">{n.message}</p>
                </div>
                <span className="text-[11px] text-[#64748B] shrink-0">{formatISTDate(n.createdAt)}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function ProfilePage() {
  const { user, workspace, language, setLanguage } = useAppStore();
  return (
    <AppShell title="User Profile">
      <div className="max-w-xl p-6 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-4">
        <div>
          <p className="text-xs text-[#64748B]">Full name</p>
          <p className="font-semibold text-base">{user?.fullName || 'Shop Owner'}</p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Email</p>
          <p className="text-sm font-mono">{user?.email || 'Not signed in'}</p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Active business</p>
          <p className="text-sm font-semibold">{workspace.business.name}</p>
        </div>
        <div>
          <label className="block text-xs text-[#64748B] mb-1">Language preference</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-sm"
          >
            <option value="en">English</option>
            <option value="te">తెలుగు (Telugu)</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </select>
        </div>
      </div>
    </AppShell>
  );
}

export function SettingsPage() {
  const { workspace, updateBusiness, config, authMode, resetDemoWorkspace, pushToast, theme, toggleTheme } = useAppStore();
  const [name, setName] = useState(workspace.business.name);
  const [city, setCity] = useState(workspace.business.city || '');
  const [gst, setGst] = useState(workspace.business.gstNumber || '');
  const [phone, setPhone] = useState(workspace.business.phone || '');
  const [upiId, setUpiId] = useState(workspace.business.upiId || '');

  return (
    <AppShell title="Business Settings">
      <div className="max-w-3xl space-y-6">
        {/* Integration Status */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#059669]" />
            <span>Environment Configuration</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F6F7F2] dark:bg-[#0E1C18]">
              <p className="text-[#64748B]">Supabase Cloud Backend</p>
              <p className={`font-semibold mt-0.5 ${config?.supabaseConfigured ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                {config?.supabaseConfigured
                  ? authMode === 'supabase'
                    ? 'Connected & Synced'
                    : 'Ready (sign in to sync cloud workspace)'
                  : 'Not configured (using Local Demo Workspace)'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F7F2] dark:bg-[#0E1C18]">
              <p className="text-[#64748B]">Gemini Server API ({config?.geminiModel || 'gemini-helium'})</p>
              <p className={`font-semibold mt-0.5 ${config?.geminiConfigured ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                {config?.geminiConfigured ? 'Configured on server (with offline fallback)' : 'Offline fallback active (add GEMINI_API_KEY in Secrets)'}
              </p>
            </div>
          </div>
          <p className="text-xs text-[#64748B]">
            SQL migrations, Row Level Security policies, and first-admin setup instructions are located in <code className="font-mono">supabase/README.md</code>.
          </p>
        </section>

        {/* Business Details */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-4">
          <h2 className="font-display font-bold text-base">Store &amp; UPI Payment Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Shop name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent" />
            </div>
            <div>
              <label className="block font-semibold mb-1">City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Shop Phone (shown in reminders)</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 9876543210" className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Shop UPI ID (for QR &amp; WhatsApp pay links)</label>
              <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="e.g. yourshop@ybl" className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent font-mono" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">GST Number (optional)</label>
              <input value={gst} onChange={(e) => setGst(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent font-mono" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={toggleTheme} className="px-4 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold">
              Theme: {theme === 'dark' ? 'Dark' : 'Light'} (switch)
            </button>
            <button
              type="button"
              onClick={() => {
                const trimmedUpi = upiId.trim();
                if (trimmedUpi && !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(trimmedUpi)) {
                  pushToast({ variant: 'warning', title: 'Invalid UPI ID format', description: 'Use format like yourshop@ybl or name@okaxis.' });
                  return;
                }
                updateBusiness({
                  name,
                  city,
                  phone: phone.trim() || undefined,
                  upiId: trimmedUpi || undefined,
                  gstNumber: gst || undefined,
                });
                pushToast({ variant: 'success', title: 'Business & UPI settings saved' });
              }}
              className="px-5 py-2 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#073C32]"
            >
              Save changes
            </button>
          </div>
        </section>

        {/* Demo Reset Helpers (hidden during live Supabase sessions) */}
        {authMode !== 'supabase' && (
          <section className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3">
            <h2 className="font-display font-bold text-base">Local Demo Workspace Controls</h2>
            <p className="text-xs text-[#64748B]">Reset your local browser preview to test fresh VV-028 invoice imports or start completely empty.</p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  resetDemoWorkspace(false);
                  pushToast({ variant: 'info', title: 'Workspace cleared to empty state' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Start empty</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDemoWorkspace(true);
                  pushToast({ variant: 'success', title: 'Reset to sample invoice VV-028' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reload VV-028 Demo</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
