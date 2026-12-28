import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  CheckCircle2,
  Copy,
  PackageCheck,
  Printer,
  FileDown,
  Users,
  Truck,
  Crown,
  MessageSquareText,
  MessageCircle,
  QrCode,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { AppShell } from '../components/AppShell';
import { UpiQrModal } from '../components/UpiQrModal';
import { useAppStore } from '../store/useAppStore';
import { computeRestockingRecommendations } from '../lib/businessEngine';
import { computeDuesAgingReport } from '../lib/intelligenceEngine';
import {
  agingBadgeMeta,
  buildPaymentReminderMessage,
  buildPurchaseOrderMessage,
  buildSmsUrl,
  buildWhatsAppUrl,
} from '../lib/reminders';
import {
  formatReminderTimeAgo,
  getLatestReminderMap,
  loadReminderHistory,
  logReminderSent,
  type ReminderHistoryEntry,
} from '../lib/reminderHistory';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate, rupeesToPaise } from '../lib/utils';
import type { PaymentMethod } from '../types/domain';

const AGING_COLORS = ['#059669', '#6366F1', '#F59E0B', '#EF4444'];

export function CustomersPage() {
  const { workspace, language, upsertCustomer, settleCredit, pushToast } = useAppStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [openingCredit, setOpeningCredit] = useState('');
  const [settleId, setSettleId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('upi');
  const [editCreditId, setEditCreditId] = useState<string | null>(null);
  const [editCreditAmount, setEditCreditAmount] = useState('');
  const [history, setHistory] = useState<ReminderHistoryEntry[]>(() => loadReminderHistory(workspace.business.id));
  const [qrTarget, setQrTarget] = useState<{ id: string; name: string; amountPaise: number } | null>(null);

  const latestByParty = useMemo(() => getLatestReminderMap(history), [history]);
  const agingReport = useMemo(() => computeDuesAgingReport(workspace), [workspace]);
  const customerAgingMap = useMemo(
    () => new Map(agingReport.entries.filter((e) => e.kind === 'customers').map((e) => [e.id, e])),
    [agingReport.entries]
  );
  const customerAgingChart = useMemo(
    () => agingReport.buckets.map((b) => ({ name: b.label, amount: Math.round(b.customersPaise / 100) })),
    [agingReport.buckets]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const creditRupees = Math.max(0, Number(openingCredit) || 0);
    upsertCustomer({
      name: name.trim(),
      phone: phone.trim() || undefined,
      creditBalancePaise: rupeesToPaise(creditRupees),
    });
    setName('');
    setPhone('');
    setOpeningCredit('');
    pushToast({ variant: 'success', title: 'Customer added' });
  };

  const handleUpdateCredit = (
    customer: (typeof workspace.customers)[number],
    mode: 'add' | 'set'
  ) => {
    const raw = Number(editCreditAmount);
    if (!Number.isFinite(raw) || raw < 0) {
      pushToast({ variant: 'warning', title: 'Enter a valid amount (₹)' });
      return;
    }
    const deltaPaise = rupeesToPaise(raw);
    const nextPaise = mode === 'add' ? customer.creditBalancePaise + deltaPaise : deltaPaise;
    upsertCustomer({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      creditBalancePaise: Math.max(0, nextPaise),
    });
    setEditCreditId(null);
    setEditCreditAmount('');
    pushToast({
      variant: 'success',
      title: mode === 'add' ? 'Udhaar added' : 'Outstanding credit updated',
      description: `${customer.name} now owes ${formatINRFromPaise(Math.max(0, nextPaise))}.`,
    });
  };

  const handleSettle = async (customerId: string) => {
    const res = await settleCredit(customerId, rupeesToPaise(Number(settleAmount)), settleMethod, 'Confirmed settlement');
    if (!res.ok) {
      pushToast({ variant: 'error', title: 'Settlement failed', description: res.error });
      return;
    }
    setSettleId(null);
    setSettleAmount('');
    pushToast({ variant: 'success', title: 'Credit balance updated' });
  };

  return (
    <AppShell title="Customers & Credit Ledger">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <p className="text-xs text-[#64748B]">
            Total outstanding udhaar:{' '}
            <strong className="font-mono text-[#073C32] dark:text-white">
              {formatINRFromPaise(workspace.customers.reduce((a, c) => a + c.creditBalancePaise, 0))}
            </strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/customer-memory"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#073C32] text-[#D8F69B] text-xs font-bold hover:bg-[#059669] hover:text-white transition-colors"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>VIP Memory Cards</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                const totalUdhaar = workspace.customers.reduce((a, c) => a + c.creditBalancePaise, 0);
                exportTablePDF({
                  filename: 'vyaparvision-customers-credit.pdf',
                  title: 'Customers & Credit (Udhaar) Ledger',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Total Customers', value: String(workspace.customers.length) },
                    { label: 'Total Outstanding Udhaar', value: formatPdfMoney(totalUdhaar) },
                  ],
                  headers: ['Customer Name', 'Phone', 'Outstanding Credit', 'Status'],
                  rightAlignCols: [2],
                  rows: workspace.customers.map((c) => [
                    c.name,
                    c.phone || '—',
                    formatPdfMoney(c.creditBalancePaise),
                    c.creditBalancePaise > 0 ? 'Pending' : 'Settled',
                  ]),
                });
                pushToast({ variant: 'success', title: 'Customers PDF downloaded' });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAdd} className="flex flex-wrap gap-2.5 p-4 rounded-2xl vv-card no-print">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="flex-1 min-w-[140px] px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs" />
          <input
            type="number"
            min={0}
            step="0.01"
            value={openingCredit}
            onChange={(e) => setOpeningCredit(e.target.value)}
            placeholder="Outstanding udhaar (₹)"
            aria-label="Outstanding credit amount in rupees"
            className="w-48 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs font-mono"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669]">
            <Plus className="h-4 w-4" />
            <span>Add Customer</span>
          </button>
        </form>

        {agingReport.totalReceivablePaise > 0 && (
          <section className="rounded-2xl vv-card p-4 sm:p-5 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-sm text-[#073C32] dark:text-white">Customer Udhaar Aging Report Chart</h2>
                <p className="text-[11px] text-[#64748B]">Receivables grouped by days pending (₹)</p>
              </div>
              <span className="text-xs font-mono font-bold text-[#059669]">
                Total: {formatINRFromPaise(agingReport.totalReceivablePaise)}
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={customerAgingChart}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                  <Bar dataKey="amount" name="Udhaar" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                    {customerAgingChart.map((_, idx) => (
                      <Cell key={idx} fill={AGING_COLORS[idx % AGING_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspace.customers.length === 0 ? (
            <div className="md:col-span-2 p-10 text-center text-xs text-[#64748B] border border-dashed rounded-2xl">
              <Users className="h-7 w-7 mx-auto mb-2 text-[#059669]" />
              No customers yet. Add regular buyers to track udhaar balances.
            </div>
          ) : (
            workspace.customers.map((c) => {
              const aging = customerAgingMap.get(c.id);
              const badge = aging ? agingBadgeMeta(aging.bucket, aging.ageDays) : null;
              const latestLog = latestByParty[c.id];
              const reminderMsg = buildPaymentReminderMessage({
                kind: 'customers',
                shopName: workspace.business.name,
                personName: c.name,
                amountPaise: c.creditBalancePaise,
                lang: language,
                ageDays: aging?.ageDays,
                shopPhone: workspace.business.phone,
                upiId: workspace.business.upiId,
              });
              return (
              <div key={c.id} className="p-5 rounded-2xl vv-card vv-card-hover space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-10 w-10 rounded-full bg-[#073C32] text-[#D8F69B] font-bold text-xs flex items-center justify-center shrink-0">
                      {c.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display font-bold text-base truncate">{c.name}</h3>
                        {badge && <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>}
                        {latestLog && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D1FAE5] text-[#073C32] text-[10px] font-bold">
                            {latestLog.channel} · {formatReminderTimeAgo(latestLog.sentAt)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B]">{c.phone || 'No phone recorded'}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-[#64748B]">Outstanding credit</p>
                    <p className={`font-mono font-bold text-lg tabular-nums ${c.creditBalancePaise > 0 ? 'text-[#F59E0B]' : 'text-[#059669]'}`}>
                      {formatINRFromPaise(c.creditBalancePaise)}
                    </p>
                  </div>
                </div>

                {editCreditId === c.id ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#243D35] no-print">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={editCreditAmount}
                      onChange={(e) => setEditCreditAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateCredit(c, 'add')}
                      className="px-3 py-1.5 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669]"
                    >
                      + Add udhaar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateCredit(c, 'set')}
                      className="px-3 py-1.5 rounded-lg border border-[#073C32] dark:border-[#D8F69B] text-[#073C32] dark:text-[#D8F69B] text-xs font-semibold hover:bg-[#073C32]/10"
                    >
                      Set exact
                    </button>
                    <button type="button" onClick={() => setEditCreditId(null)} className="text-xs text-[#64748B]">
                      Cancel
                    </button>
                  </div>
                ) : settleId === c.id ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#243D35] no-print">
                    <input
                      type="number"
                      min={1}
                      max={c.creditBalancePaise / 100}
                      value={settleAmount}
                      onChange={(e) => setSettleAmount(e.target.value)}
                      placeholder={`Max ₹${c.creditBalancePaise / 100}`}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-transparent text-xs font-mono"
                    />
                    <select value={settleMethod} onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)} className="px-2 py-1.5 rounded-lg border border-[#E5E7EB] bg-white dark:bg-[#13241F] text-xs">
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                    </select>
                    <button type="button" onClick={() => handleSettle(c.id)} className="px-3 py-1.5 rounded-lg bg-[#059669] text-white text-xs font-semibold">
                      Confirm payment
                    </button>
                    <button type="button" onClick={() => setSettleId(null)} className="text-xs text-[#64748B]">Cancel</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-4 pt-1 no-print">
                    <button
                      type="button"
                      onClick={() => {
                        setSettleId(null);
                        setEditCreditId(c.id);
                        setEditCreditAmount(c.creditBalancePaise > 0 ? String(c.creditBalancePaise / 100) : '');
                      }}
                      className="text-xs font-semibold text-[#073C32] dark:text-[#D8F69B] hover:underline"
                    >
                      + Add / edit udhaar
                    </button>
                    {c.creditBalancePaise > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditCreditId(null);
                            setSettleId(c.id);
                            setSettleAmount(String(c.creditBalancePaise / 100));
                          }}
                          className="text-xs font-semibold text-[#059669] hover:underline"
                        >
                          Settle credit balance
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHistory(
                              logReminderSent(workspace.business.id, {
                                partyId: c.id,
                                partyName: c.name,
                                kind: 'customers',
                                channel: 'QR',
                                amountPaise: c.creditBalancePaise,
                              })
                            );
                            setQrTarget({ id: c.id, name: c.name, amountPaise: c.creditBalancePaise });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#073C32]/25 dark:border-[#D8F69B]/40 text-[#073C32] dark:text-[#D8F69B] text-[11px] font-bold hover:border-[#059669]"
                        >
                          <QrCode className="h-3 w-3" />
                          <span>UPI QR</span>
                        </button>
                        <a
                          href={buildWhatsAppUrl(reminderMsg, c.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            setHistory(
                              logReminderSent(workspace.business.id, {
                                partyId: c.id,
                                partyName: c.name,
                                kind: 'customers',
                                channel: 'WhatsApp',
                                amountPaise: c.creditBalancePaise,
                              })
                            );
                            pushToast({
                              variant: 'success',
                              title: 'WhatsApp reminder logged',
                              description: `Opened WhatsApp payment reminder for ${c.name}.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366] text-[#052C25] text-[11px] font-bold hover:bg-[#1ebe5d]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                        <a
                          href={buildSmsUrl(reminderMsg, c.phone)}
                          onClick={() => {
                            setHistory(
                              logReminderSent(workspace.business.id, {
                                partyId: c.id,
                                partyName: c.name,
                                kind: 'customers',
                                channel: 'SMS',
                                amountPaise: c.creditBalancePaise,
                              })
                            );
                            pushToast({
                              variant: 'success',
                              title: 'SMS reminder logged',
                              description: `Opened payment reminder SMS for ${c.name}.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#073C32] text-white text-[11px] font-bold hover:bg-[#059669]"
                        >
                          <MessageSquareText className="h-3 w-3 text-[#D8F69B]" />
                          <span>SMS</span>
                        </a>
                      </>
                    )}
                  </div>
                )}
              </div>
              );
            })
          )}
        </div>
      </div>
      <UpiQrModal
        open={Boolean(qrTarget)}
        onClose={() => setQrTarget(null)}
        title={qrTarget ? `Collect from ${qrTarget.name}` : 'UPI Payment'}
        subtitle="Customer pending udhaar"
        amountPaise={qrTarget?.amountPaise || 0}
        note={qrTarget ? `Udhaar payment - ${qrTarget.name}` : undefined}
      />
    </AppShell>
  );
}

export function SuppliersPage() {
  const { workspace, language, upsertSupplier, pushToast } = useAppStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gst, setGst] = useState('');
  const [openingDue, setOpeningDue] = useState('');
  const [editDueId, setEditDueId] = useState<string | null>(null);
  const [editDueAmount, setEditDueAmount] = useState('');

  const agingReport = useMemo(() => computeDuesAgingReport(workspace), [workspace]);
  const supplierAgingMap = useMemo(
    () => new Map(agingReport.entries.filter((e) => e.kind === 'suppliers').map((e) => [e.id, e])),
    [agingReport.entries]
  );
  const supplierAgingChart = useMemo(
    () => agingReport.buckets.map((b) => ({ name: b.label, amount: Math.round(b.suppliersPaise / 100) })),
    [agingReport.buckets]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    upsertSupplier({
      name: name.trim(),
      phone: phone.trim() || undefined,
      gstNumber: gst.trim() || undefined,
      outstandingPaise: rupeesToPaise(Math.max(0, Number(openingDue) || 0)),
    });
    setName('');
    setPhone('');
    setGst('');
    setOpeningDue('');
    pushToast({ variant: 'success', title: 'Supplier added' });
  };

  const handleUpdateDue = (s: (typeof workspace.suppliers)[number], mode: 'add' | 'set') => {
    const raw = Number(editDueAmount);
    if (!Number.isFinite(raw) || raw < 0) {
      pushToast({ variant: 'warning', title: 'Enter a valid amount (₹)' });
      return;
    }
    const delta = rupeesToPaise(raw);
    const nextPaise = mode === 'add' ? s.outstandingPaise + delta : delta;
    upsertSupplier({
      id: s.id,
      name: s.name,
      phone: s.phone,
      email: s.email,
      address: s.address,
      gstNumber: s.gstNumber,
      outstandingPaise: Math.max(0, nextPaise),
    });
    setEditDueId(null);
    setEditDueAmount('');
    pushToast({
      variant: 'success',
      title: 'Supplier balance updated',
      description: `${s.name} payable is now ${formatINRFromPaise(Math.max(0, nextPaise))}.`,
    });
  };

  return (
    <AppShell title="Suppliers">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <p className="text-xs text-[#64748B]">
            Active suppliers: <strong className="font-mono text-[#073C32] dark:text-white">{workspace.suppliers.length}</strong>
            {' · '}Total payable:{' '}
            <strong className="font-mono text-amber-700 dark:text-amber-300">
              {formatINRFromPaise(workspace.suppliers.reduce((a, s) => a + s.outstandingPaise, 0))}
            </strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportTablePDF({
                  filename: 'vyaparvision-suppliers.pdf',
                  title: 'Supplier Directory',
                  businessName: workspace.business.name,
                  businessCity: workspace.business.city,
                  gstNumber: workspace.business.gstNumber,
                  summary: [
                    { label: 'Total Suppliers', value: String(workspace.suppliers.length) },
                    { label: 'Confirmed Invoices', value: String(workspace.invoices.length) },
                  ],
                  headers: ['Supplier Name', 'Phone', 'Email', 'GSTIN', 'Invoices'],
                  rightAlignCols: [4],
                  rows: workspace.suppliers.map((s) => [
                    s.name,
                    s.phone || '—',
                    s.email || '—',
                    s.gstNumber || '—',
                    workspace.invoices.filter((i) => i.supplierName.toLowerCase() === s.name.toLowerCase()).length,
                  ]),
                });
                pushToast({ variant: 'success', title: 'Suppliers PDF downloaded' });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#059669]" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
            >
              <Printer className="h-3.5 w-3.5 text-[#059669]" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAdd} className="flex flex-wrap gap-2.5 p-4 rounded-2xl vv-card no-print">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Supplier name" className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="flex-1 min-w-[120px] sm:flex-none sm:w-36 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs" />
          <input value={gst} onChange={(e) => setGst(e.target.value)} placeholder="GST (optional)" className="flex-1 min-w-[140px] sm:flex-none sm:w-36 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs font-mono" />
          <input
            type="number"
            min={0}
            step="0.01"
            value={openingDue}
            onChange={(e) => setOpeningDue(e.target.value)}
            placeholder="Payable due (₹)"
            aria-label="Supplier outstanding payable in rupees"
            className="w-36 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs font-mono"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669]">
            <Plus className="h-4 w-4" />
            <span>Add Supplier</span>
          </button>
        </form>

        {agingReport.totalPayablePaise > 0 && (
          <section className="rounded-2xl vv-card p-4 sm:p-5 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-sm text-[#073C32] dark:text-white">Supplier Payables Aging Report Chart</h2>
                <p className="text-[11px] text-[#64748B]">Outstanding payables grouped by days pending (₹)</p>
              </div>
              <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300">
                Total: {formatINRFromPaise(agingReport.totalPayablePaise)}
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={supplierAgingChart}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                  <Bar dataKey="amount" name="Payable" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                    {supplierAgingChart.map((_, idx) => (
                      <Cell key={idx} fill={AGING_COLORS[idx % AGING_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspace.suppliers.length === 0 ? (
            <div className="md:col-span-2 p-10 text-center text-xs text-[#64748B] border border-dashed rounded-2xl">
              <Truck className="h-7 w-7 mx-auto mb-2 text-[#059669]" />
              No suppliers added yet.
            </div>
          ) : (
            workspace.suppliers.map((s) => {
              const invCount = workspace.invoices.filter((i) => i.supplierName.toLowerCase() === s.name.toLowerCase()).length;
              const aging = supplierAgingMap.get(s.id);
              const badge = aging ? agingBadgeMeta(aging.bucket, aging.ageDays) : null;
              const reminderMsg = buildPaymentReminderMessage({
                kind: 'suppliers',
                shopName: workspace.business.name,
                personName: s.name,
                amountPaise: s.outstandingPaise,
                lang: language,
                ageDays: aging?.ageDays,
                shopPhone: workspace.business.phone,
              });
              return (
                <div key={s.id} className="p-5 rounded-2xl vv-card vv-card-hover space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-10 w-10 rounded-xl bg-[#D1FAE5] dark:bg-[#0D3D31] text-[#073C32] dark:text-[#D8F69B] flex items-center justify-center shrink-0">
                        <Truck className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-display font-bold text-base truncate">{s.name}</h3>
                          {badge && <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>}
                        </div>
                        <p className="text-xs text-[#64748B] truncate">{s.phone || 'No phone'} · {s.email || 'No email'}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-[#64748B]">Payable due</p>
                      <p className={`font-mono font-bold text-lg tabular-nums ${s.outstandingPaise > 0 ? 'text-[#F59E0B]' : 'text-[#059669]'}`}>
                        {formatINRFromPaise(s.outstandingPaise)}
                      </p>
                    </div>
                  </div>
                  {s.gstNumber && <p className="text-xs font-mono text-[#64748B]">GST: {s.gstNumber}</p>}
                  <div className="pt-2 border-t border-[#E4E9E4] dark:border-[#243D35] space-y-2">
                    <p className="text-xs">
                      Confirmed invoices: <strong>{invCount}</strong>
                    </p>
                    {editDueId === s.id ? (
                      <div className="flex flex-wrap items-center gap-2 no-print">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={editDueAmount}
                          onChange={(e) => setEditDueAmount(e.target.value)}
                          placeholder="Amount (₹)"
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-xs font-mono"
                        />
                        <button type="button" onClick={() => handleUpdateDue(s, 'add')} className="px-3 py-1.5 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669]">
                          + Add due
                        </button>
                        <button type="button" onClick={() => handleUpdateDue(s, 'set')} className="px-3 py-1.5 rounded-lg border border-[#073C32] dark:border-[#D8F69B] text-[#073C32] dark:text-[#D8F69B] text-xs font-semibold">
                          Set exact
                        </button>
                        <button type="button" onClick={() => setEditDueId(null)} className="text-xs text-[#64748B]">Cancel</button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3 no-print">
                        <button
                          type="button"
                          onClick={() => {
                            setEditDueId(s.id);
                            setEditDueAmount(s.outstandingPaise > 0 ? String(s.outstandingPaise / 100) : '');
                          }}
                          className="text-xs font-semibold text-[#073C32] dark:text-[#D8F69B] hover:underline"
                        >
                          + Add / edit due
                        </button>
                        {s.outstandingPaise > 0 && (
                          <>
                            <a
                              href={buildWhatsAppUrl(reminderMsg, s.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                pushToast({
                                  variant: 'success',
                                  title: 'WhatsApp reminder ready',
                                  description: `Opened WhatsApp payable follow-up for ${s.name}.`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366] text-[#052C25] text-[11px] font-bold hover:bg-[#1ebe5d]"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={buildSmsUrl(reminderMsg, s.phone)}
                              onClick={() =>
                                pushToast({
                                  variant: 'success',
                                  title: 'SMS reminder ready',
                                  description: `Opened payable SMS draft for ${s.name}.`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#073C32] text-white text-[11px] font-bold hover:bg-[#059669]"
                            >
                              <MessageSquareText className="h-3 w-3 text-[#D8F69B]" />
                              <span>SMS</span>
                            </a>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function OrdersPage() {
  const { workspace, createPO, markPOReceived, pushToast } = useAppStore();
  const recommendations = useMemo(() => computeRestockingRecommendations(workspace.products), [workspace.products]);

  const handleGenerateDraft = (rec: (typeof recommendations)[number]) => {
    createPO({
      supplierName: rec.supplierName,
      items: [
        {
          productId: rec.productId,
          productName: rec.productName,
          quantity: rec.recommendedQty,
          unit: rec.unit,
          unitCostPaise: rec.unitCostPaise,
        },
      ],
      notes: rec.explanation,
    });
    pushToast({
      variant: 'success',
      title: `Draft PO created for ${rec.productName}`,
      description: 'Inventory will increase only after you confirm receipt.',
    });
  };

  const copySupplierMessage = (poId: string) => {
    const po = workspace.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    const lines = po.items.map((i) => `- ${i.productName}: ${i.quantity} ${i.unit} @ ₹${i.unitCostPaise / 100}`).join('\n');
    const msg = `Namaste ${po.supplierName},\nPlease arrange purchase order ${po.poNumber} for ${workspace.business.name}:\n${lines}\nEstimated Total: ₹${po.totalEstimatedPaise / 100}`;
    navigator.clipboard?.writeText(msg);
    pushToast({ variant: 'info', title: 'Supplier message copied to clipboard' });
  };

  return (
    <AppShell title="Smart Purchase Orders">
      <div className="space-y-6">
        {/* AI Restocking Agent Recommendations */}
        <section className="space-y-3">
          <div>
            <h2 className="font-display font-bold text-lg">Smart Restocking Recommendations</h2>
            <p className="text-xs text-[#64748B]">
              Formula: if current stock ≤ reorder threshold, order max(0, target stock − current stock).
            </p>
          </div>
          {recommendations.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] text-sm text-[#64748B]">
              All products are currently above their reorder threshold. Sell items or lower stock to see automatic suggestions.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recommendations.map((rec) => (
                <div key={rec.productId} className="p-5 rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-base">{rec.productName}</h3>
                      <p className="text-xs text-[#64748B]">Supplier: {rec.supplierName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#64748B]">Estimated cost</p>
                      <p className="font-mono font-bold text-lg text-[#059669] tabular-nums">
                        {formatINRFromPaise(rec.estimatedCostPaise)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#476058] dark:text-[#9CB3AA] leading-relaxed">{rec.explanation}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB] dark:border-[#243D35]">
                    <span className="text-xs font-mono font-semibold tabular-nums">
                      Order {rec.recommendedQty} {rec.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleGenerateDraft(rec)}
                      className="px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs font-semibold hover:bg-[#059669]"
                    >
                      Generate PO Draft
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Purchase Order Ledger */}
        <section className="rounded-2xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base">Purchase Orders</h2>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => {
                  const totalPO = workspace.purchaseOrders.reduce((a, p) => a + p.totalEstimatedPaise, 0);
                  exportTablePDF({
                    filename: 'vyaparvision-purchase-orders.pdf',
                    title: 'Purchase Orders Summary',
                    businessName: workspace.business.name,
                    businessCity: workspace.business.city,
                    gstNumber: workspace.business.gstNumber,
                    summary: [
                      { label: 'Total Purchase Orders', value: String(workspace.purchaseOrders.length) },
                      { label: 'Estimated Total Value', value: formatPdfMoney(totalPO) },
                    ],
                    headers: ['PO #', 'Supplier', 'Date', 'Items', 'Status', 'Estimated Total'],
                    rightAlignCols: [5],
                    rows: workspace.purchaseOrders.map((po) => [
                      po.poNumber,
                      po.supplierName,
                      formatISTDate(po.createdAt),
                      po.items.map((i) => `${i.productName}: ${i.quantity} ${i.unit}`).join(', '),
                      po.status,
                      formatPdfMoney(po.totalEstimatedPaise),
                    ]),
                  });
                  pushToast({ variant: 'success', title: 'Purchase Orders PDF downloaded' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#059669]" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-xs font-semibold hover:border-[#059669]"
              >
                <Printer className="h-3.5 w-3.5 text-[#059669]" />
                <span>Print</span>
              </button>
            </div>
          </div>
          {workspace.purchaseOrders.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4">No purchase order drafts yet. Creating a draft does not increase inventory until you mark it received.</p>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#243D35]">
              {workspace.purchaseOrders.map((po) => (
                <div key={po.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">{po.poNumber}</span>
                      <span className="text-xs text-[#64748B]">· {po.supplierName}</span>
                      <span className={`text-xs font-semibold capitalize ${po.status === 'received' ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                        · {po.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {po.items.map((i) => `${i.productName}: ${i.quantity} ${i.unit}`).join(', ')} · {formatISTDate(po.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-sm tabular-nums mr-2">{formatINRFromPaise(po.totalEstimatedPaise)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        exportTablePDF({
                          filename: `${po.poNumber}.pdf`,
                          title: `Purchase Order — ${po.poNumber}`,
                          subtitle: `Supplier: ${po.supplierName} | Date: ${formatISTDate(po.createdAt)} | Status: ${po.status.toUpperCase()}`,
                          businessName: workspace.business.name,
                          businessCity: workspace.business.city,
                          gstNumber: workspace.business.gstNumber,
                          summary: [
                            { label: 'Line Items', value: String(po.items.length) },
                            { label: 'Estimated Total', value: formatPdfMoney(po.totalEstimatedPaise) },
                          ],
                          headers: ['Product', 'Quantity', 'Unit', 'Unit Cost', 'Estimated Amount'],
                          rightAlignCols: [1, 3, 4],
                          rows: po.items.map((i) => [
                            i.productName,
                            i.quantity,
                            i.unit,
                            formatPdfMoney(i.unitCostPaise),
                            formatPdfMoney(i.quantity * i.unitCostPaise),
                          ]),
                        });
                        pushToast({ variant: 'success', title: `${po.poNumber} PDF downloaded` });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669] no-print"
                    >
                      <FileDown className="h-3.5 w-3.5 text-[#059669]" />
                      <span>PDF</span>
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        buildPurchaseOrderMessage(po, workspace.business.name),
                        workspace.suppliers.find((s) => s.name.toLowerCase() === po.supplierName.toLowerCase())?.phone
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        pushToast({
                          variant: 'success',
                          title: 'WhatsApp PO ready',
                          description: `Opened ${po.poNumber} draft for ${po.supplierName}.`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#25D366] text-[#052C25] text-xs font-bold hover:bg-[#1ebe5d] no-print"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp PO</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => copySupplierMessage(po.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold no-print"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy msg</span>
                    </button>
                    {po.status !== 'received' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await markPOReceived(po.id);
                          if (res.ok && !res.alreadyReceived) {
                            pushToast({ variant: 'success', title: `${po.poNumber} received`, description: 'Inventory updated with weighted-average cost.' });
                          } else if (!res.ok) {
                            pushToast({ variant: 'error', title: 'Could not receive PO', description: res.error });
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#073C32]"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        <span>Mark Received</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Received</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
