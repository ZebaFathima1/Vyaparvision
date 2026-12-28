import { useState } from 'react';
import { FileDown, RotateCcw, Plus, Trash2, Printer } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate, formatISTTime, rupeesToPaise } from '../lib/utils';
import type { ExpenseCategory } from '../types/domain';

export function DaybookPage() {
  const { workspace, reverseSale, reverseCashDeposit, pushToast } = useAppStore();
  const [tab, setTab] = useState<'sales' | 'purchases' | 'movements' | 'deposits'>('sales');
  const [search, setSearch] = useState('');
  const cashDeposits = workspace.cashDeposits || [];

  const filteredSales = workspace.sales.filter(
    (s) => s.receiptNumber.toLowerCase().includes(search.toLowerCase()) || (s.customerName || '').toLowerCase().includes(search.toLowerCase())
  );
  const filteredDeposits = cashDeposits.filter(
    (d) =>
      d.note.toLowerCase().includes(search.toLowerCase()) ||
      d.destination.toLowerCase().includes(search.toLowerCase())
  );

  const exportActiveTab = () => {
    if (tab === 'sales') {
      const totalRev = filteredSales.filter((s) => s.status === 'confirmed').reduce((a, s) => a + s.totalPaise, 0);
      const totalGP = filteredSales.filter((s) => s.status === 'confirmed').reduce((a, s) => a + s.grossProfitPaise, 0);
      exportTablePDF({
        filename: 'vyaparvision-daybook-sales.pdf',
        title: 'Daybook — Sales Ledger',
        subtitle: search ? `Filtered by: "${search}"` : 'All recorded sales transactions',
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        summary: [
          { label: 'Confirmed Revenue', value: formatPdfMoney(totalRev) },
          { label: 'Gross Profit', value: formatPdfMoney(totalGP) },
          { label: 'Receipts', value: String(filteredSales.length) },
        ],
        headers: ['Receipt', 'Date', 'Items', 'Payment', 'Revenue', 'COGS', 'Gross Profit', 'Status'],
        rightAlignCols: [4, 5, 6],
        orientation: 'landscape',
        rows: filteredSales.map((s) => [
          s.receiptNumber,
          `${formatISTDate(s.createdAt)} ${formatISTTime(s.createdAt)}`,
          s.items.map((i) => `${i.productName} x${i.quantity}`).join(', '),
          s.paymentMethod.toUpperCase(),
          formatPdfMoney(s.totalPaise),
          formatPdfMoney(s.cogsPaise),
          formatPdfMoney(s.grossProfitPaise),
          s.status,
        ]),
      });
    } else if (tab === 'purchases') {
      const totalPurch = workspace.invoices.reduce((a, i) => a + i.grandTotalPaise, 0);
      exportTablePDF({
        filename: 'vyaparvision-daybook-purchases.pdf',
        title: 'Daybook — Purchase Invoices',
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        summary: [
          { label: 'Total Purchases', value: formatPdfMoney(totalPurch) },
          { label: 'Invoices', value: String(workspace.invoices.length) },
        ],
        headers: ['Invoice #', 'Supplier', 'Date', 'Source', 'Total'],
        rightAlignCols: [4],
        rows: workspace.invoices.map((inv) => [
          inv.invoiceNumber,
          inv.supplierName,
          formatISTDate(inv.invoiceDate),
          inv.source.replace('_', ' '),
          formatPdfMoney(inv.grandTotalPaise),
        ]),
      });
    } else if (tab === 'deposits') {
      const totalDep = filteredDeposits.filter((d) => d.status === 'confirmed').reduce((a, d) => a + d.amountPaise, 0);
      exportTablePDF({
        filename: 'vyaparvision-daybook-deposits.pdf',
        title: 'Daybook — Cash Deposits & Withdrawals',
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        summary: [
          { label: 'Total Confirmed Deposits', value: formatPdfMoney(totalDep) },
          { label: 'Entries', value: String(filteredDeposits.length) },
        ],
        headers: ['Date', 'Destination', 'Note', 'Source', 'Amount', 'Status'],
        rightAlignCols: [4],
        rows: filteredDeposits.map((d) => [
          formatISTDate(d.depositDate),
          d.destination.replace('_', ' '),
          d.note,
          d.source,
          formatPdfMoney(d.amountPaise),
          d.status,
        ]),
      });
    } else {
      exportTablePDF({
        filename: 'vyaparvision-daybook-movements.pdf',
        title: 'Daybook — Stock Movement Log',
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        summary: [{ label: 'Total Movements', value: String(workspace.movements.length) }],
        headers: ['Product', 'Type', 'Change', 'Balance After', 'Note'],
        rightAlignCols: [2, 3],
        rows: workspace.movements.map((m) => [
          m.productName,
          m.movementType.replace('_', ' '),
          m.quantityDelta >= 0 ? `+${m.quantityDelta}` : String(m.quantityDelta),
          m.stockAfter,
          m.note,
        ]),
      });
    }
    pushToast({ variant: 'success', title: `Daybook (${tab}) PDF downloaded` });
  };

  return (
    <AppShell title="Daybook & Transaction History">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]">
            {(['sales', 'purchases', 'movements', 'deposits'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize ${
                  tab === t ? 'bg-[#0E1322] text-white dark:bg-[#FBBF24] dark:text-[#090D18]' : 'text-[#64748B]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt..."
              className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
            />
            <button type="button" onClick={exportActiveTab} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB] no-print">
              <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Export PDF</span>
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB] no-print">
              <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl vv-card overflow-x-auto">
          {tab === 'sales' && (
            <table className="w-full min-w-[680px] text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-3">Date &amp; Time</th>
                  <th className="py-3 px-3">Items</th>
                  <th className="py-3 px-3">Payment</th>
                  <th className="py-3 px-3 text-right">Revenue</th>
                  <th className="py-3 px-3 text-right">Gross Profit</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#64748B]">No sales recorded yet.</td>
                  </tr>
                ) : (
                  filteredSales.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F5F6F8]/70 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold">{s.receiptNumber}</td>
                      <td className="py-3 px-3 text-[#64748B] whitespace-nowrap">
                        {formatISTDate(s.createdAt)} · {formatISTTime(s.createdAt)}
                      </td>
                      <td className="py-3 px-3">{s.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}</td>
                      <td className="py-3 px-3 uppercase font-medium">{s.paymentMethod}</td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">{formatINRFromPaise(s.totalPaise)}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#2553EB]">{formatINRFromPaise(s.grossProfitPaise)}</td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold capitalize ${
                          s.status === 'confirmed' ? 'bg-[#DBEAFE]/80 text-[#0E1322] dark:bg-[#162038] dark:text-[#FBBF24]' : 'bg-red-100 text-red-700'
                        }`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right no-print">
                        {s.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await reverseSale(s.id, 'Customer return');
                              if (r.ok) pushToast({ variant: 'info', title: `Sale ${s.receiptNumber} reversed & stock restored` });
                            }}
                            className="inline-flex items-center gap-1 text-[#EF4444] hover:underline font-semibold"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reverse</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'purchases' && (
            <table className="w-full min-w-[540px] text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-3">Supplier</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {workspace.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="py-3 px-3">{inv.supplierName}</td>
                    <td className="py-3 px-3 text-[#64748B]">{formatISTDate(inv.invoiceDate)}</td>
                    <td className="py-3 px-3 capitalize">{inv.source.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">{formatINRFromPaise(inv.grandTotalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'movements' && (
            <table className="w-full min-w-[540px] text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Change</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-4">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {workspace.movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 font-semibold">{m.productName}</td>
                    <td className="py-3 px-3 capitalize">{m.movementType.replace('_', ' ')}</td>
                    <td className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${m.quantityDelta >= 0 ? 'text-[#2553EB]' : 'text-[#EF4444]'}`}>
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{m.stockAfter}</td>
                    <td className="py-3 px-4 text-[#64748B]">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'deposits' && (
            <table className="w-full min-w-[560px] text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252D42] text-left text-[#64748B]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Destination</th>
                  <th className="py-3 px-3">Note</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {filteredDeposits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B]">
                      No cash deposits logged yet. Use Voice Cash Deposit inside Smart Counter to record one.
                    </td>
                  </tr>
                ) : (
                  filteredDeposits.map((dep) => (
                    <tr key={dep.id} className="hover:bg-[#F5F6F8]/70 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-[#64748B]">{formatISTDate(dep.depositDate)}</td>
                      <td className="py-3 px-3 font-semibold capitalize">{dep.destination.replace('_', ' ')}</td>
                      <td className="py-3 px-3">{dep.note}</td>
                      <td className="py-3 px-3 capitalize text-[#64748B]">{dep.source.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">{formatINRFromPaise(dep.amountPaise)}</td>
                      <td className="py-3 px-3">
                        <span className={dep.status === 'confirmed' ? 'text-[#2553EB] font-semibold capitalize' : 'text-[#DC2626] font-semibold capitalize'}>
                          {dep.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right no-print">
                        {dep.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => {
                              reverseCashDeposit(dep.id);
                              pushToast({ variant: 'info', title: 'Cash deposit reversed' });
                            }}
                            className="inline-flex items-center gap-1 text-[#DC2626] hover:underline font-semibold"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reverse</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}

const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: 'rent', label: 'Rent' },
  { id: 'electricity', label: 'Electricity' },
  { id: 'salary', label: 'Employee salary' },
  { id: 'transportation', label: 'Transportation' },
  { id: 'packaging', label: 'Packaging' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'other', label: 'Other expenses' },
];

export function ExpensesPage() {
  const { workspace, addExpense, reverseExpense, pushToast } = useAppStore();
  const [category, setCategory] = useState<ExpenseCategory>('electricity');
  const [description, setDescription] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank'>('upi');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));

  const totalConfirmed = workspace.expenses
    .filter((e) => e.status === 'confirmed')
    .reduce((acc, e) => acc + e.amountPaise, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(Number(amountRupees));
    if (paise <= 0 || !description.trim()) return;
    addExpense({ category, description: description.trim(), amountPaise: paise, paymentMethod, expenseDate });
    setDescription('');
    setAmountRupees('');
    pushToast({ variant: 'success', title: 'Operating expense recorded' });
  };

  return (
    <AppShell title="Operating Expenses">
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleAdd} className="lg:col-span-5 p-5 rounded-2xl vv-card space-y-3">
            <h2 className="font-display font-bold text-base">Record Operating Expense</h2>
            <p className="text-xs text-[#64748B]">Kept strictly separate from inventory purchases to prevent double-counting.</p>
            <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs">
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (e.g., April electricity bill)" className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min={1} value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} placeholder="Amount (₹)" className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs font-mono" />
              <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-xs" />
            </div>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs">
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="bank">Bank transfer</option>
            </select>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0E1322] text-white text-xs font-semibold hover:bg-[#2553EB] inline-flex items-center justify-center gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Add Expense</span>
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="font-display font-bold text-base">Expense Ledger</h2>
                <p className="font-mono font-bold text-base tabular-nums text-[#0E1322] dark:text-white">
                  {formatINRFromPaise(totalConfirmed)}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => {
                    exportTablePDF({
                      filename: 'vyaparvision-expenses.pdf',
                      title: 'Operating Expenses Ledger',
                      businessName: workspace.business.name,
                      businessCity: workspace.business.city,
                      gstNumber: workspace.business.gstNumber,
                      summary: [
                        { label: 'Total Confirmed Expenses', value: formatPdfMoney(totalConfirmed) },
                        { label: 'Entries', value: String(workspace.expenses.length) },
                      ],
                      headers: ['Date', 'Category', 'Description', 'Method', 'Amount', 'Status'],
                      rightAlignCols: [4],
                      rows: workspace.expenses.map((exp) => [
                        formatISTDate(exp.expenseDate),
                        exp.category,
                        exp.description,
                        exp.paymentMethod.toUpperCase(),
                        formatPdfMoney(exp.amountPaise),
                        exp.status,
                      ]),
                    });
                    pushToast({ variant: 'success', title: 'Expenses PDF downloaded' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs font-semibold hover:border-[#2553EB]"
                >
                  <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
                  <span>Print</span>
                </button>
              </div>
            </div>
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#252D42] text-xs">
              {workspace.expenses.length === 0 ? (
                <p className="py-8 text-center text-[#64748B]">No expenses recorded yet.</p>
              ) : (
                workspace.expenses.map((exp) => (
                  <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {exp.description}{' '}
                        {exp.status === 'reversed' && <span className="text-[#EF4444]">(Reversed)</span>}
                      </p>
                      <p className="text-[#64748B] capitalize">
                        {exp.category} · {exp.paymentMethod} · {formatISTDate(exp.expenseDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-nums">{formatINRFromPaise(exp.amountPaise)}</span>
                      {exp.status === 'confirmed' && (
                        <button type="button" onClick={() => reverseExpense(exp.id)} aria-label="Reverse expense" className="text-[#EF4444] hover:opacity-75">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
