import { useEffect, useState } from 'react';
import { X, Store, Users, Package, Receipt, FileDown, ShieldAlert, ShieldCheck, Megaphone } from 'lucide-react';
import { authedFetch } from '../lib/supabaseSync';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate, formatISTTime } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';

interface StoreDetailResponse {
  business: {
    id: string;
    name: string;
    city: string | null;
    phone: string | null;
    gst_number: string | null;
    status: string;
    created_at: string;
  };
  metrics: {
    revenuePaise: number;
    grossProfitPaise: number;
    expensesPaise: number;
    invValuePaise: number;
    receivablePaise: number;
    payablePaise: number;
    skuCount: number;
    lowStockCount: number;
    billsCount: number;
  };
  members: Array<{ id: string; name: string; email: string; role: string; active: boolean }>;
  topProducts: Array<{ name: string; stock: number; unit: string; valuePaise: number; sellPaise: number }>;
  recentBills: Array<{ id: string; receiptNumber: string; totalPaise: number; paymentMethod: string; createdAt: string }>;
}

interface AdminStoreDrawerProps {
  businessId: string | null;
  businessNameHint?: string;
  isLiveAdmin: boolean;
  onClose: () => void;
  onStatusChanged: () => void;
  onMessageStore: (businessId: string) => void;
}

export function AdminStoreDrawer({
  businessId,
  businessNameHint,
  isLiveAdmin,
  onClose,
  onStatusChanged,
  onMessageStore,
}: AdminStoreDrawerProps) {
  const { pushToast } = useAppStore();
  const [detail, setDetail] = useState<StoreDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [showStatusForm, setShowStatusForm] = useState(false);

  useEffect(() => {
    if (!businessId || !isLiveAdmin) {
      setDetail(null);
      setShowStatusForm(false);
      setReason('');
      return;
    }
    let active = true;
    setLoading(true);
    setShowStatusForm(false);
    setReason('');
    authedFetch(`/api/admin/business/${businessId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active) setDetail(json);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [businessId, isLiveAdmin]);

  if (!businessId) return null;

  const isSuspended = detail?.business.status === 'suspended';

  const handleToggleStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || reason.trim().length < 3) return;
    const nextStatus = isSuspended ? 'active' : 'suspended';
    setUpdating(true);
    try {
      const res = await authedFetch('/api/admin/entity-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'business',
          targetId: detail.business.id,
          status: nextStatus,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ variant: 'error', title: 'Update failed', description: data.error });
        return;
      }
      setDetail({ ...detail, business: { ...detail.business, status: nextStatus } });
      setShowStatusForm(false);
      setReason('');
      onStatusChanged();
      pushToast({
        variant: 'success',
        title: `Store ${nextStatus === 'active' ? 'reactivated' : 'suspended'}`,
        description: `${detail.business.name} updated and recorded in Audit Logs.`,
      });
    } catch {
      pushToast({ variant: 'error', title: 'Network error updating store status' });
    } finally {
      setUpdating(false);
    }
  };

  const handleExportPdf = () => {
    if (!detail) return;
    exportTablePDF({
      filename: `store-audit-${detail.business.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
      title: `Store Executive Report · ${detail.business.name}`,
      businessName: 'VyaparVision AI Platform Admin',
      summary: [
        { label: 'Revenue', value: formatPdfMoney(detail.metrics.revenuePaise) },
        { label: 'Gross Profit', value: formatPdfMoney(detail.metrics.grossProfitPaise) },
        { label: 'Udhaar Due', value: formatPdfMoney(detail.metrics.receivablePaise) },
        { label: 'Stock Value', value: formatPdfMoney(detail.metrics.invValuePaise) },
      ],
      headers: ['Product', 'Stock', 'Unit', 'Sell Price', 'Stock Value'],
      rightAlignCols: [1, 3, 4],
      rows: detail.topProducts.map((p) => [
        p.name,
        p.stock,
        p.unit,
        formatPdfMoney(p.sellPaise),
        formatPdfMoney(p.valuePaise),
      ]),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-xl bg-white dark:bg-[#0E1C18] border-l border-[#E4E9E4] dark:border-[#243D35] shadow-2xl h-full overflow-y-auto p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E9E4] dark:border-[#243D35] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-[#073C32] text-[#D8F69B] flex items-center justify-center shrink-0">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-lg text-[#073C32] dark:text-white truncate">
                {detail?.business.name || businessNameHint || 'Store Drill-Down'}
              </h3>
              <p className="text-xs text-[#64748B] truncate">
                {detail
                  ? `${detail.business.city || 'India'} · Joined ${formatISTDate(detail.business.created_at)}${detail.business.gst_number ? ` · GST ${detail.business.gst_number}` : ''}`
                  : 'Live Supabase tenant snapshot'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close store drawer"
            className="p-2 rounded-xl hover:bg-[#F6F7F2] dark:hover:bg-white/10 text-[#64748B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <p className="py-12 text-center text-xs text-[#64748B]">Loading live store records...</p>
        )}

        {!loading && !detail && (
          <div className="p-6 rounded-2xl bg-[#F6F7F2] dark:bg-[#13241F] text-center space-y-2">
            <p className="text-sm font-semibold text-[#073C32] dark:text-white">Live drill-down requires verified Admin session</p>
            <p className="text-xs text-[#64748B]">Sign in as a verified platform_admin to inspect real store P&amp;L, staff, and recent bills.</p>
          </div>
        )}

        {!loading && detail && (
          <>
            {/* Status & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                  isSuspended
                    ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    : 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]'
                }`}
              >
                {isSuspended ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                <span>{isSuspended ? 'Suspended' : 'Active Tenant'}</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onMessageStore(detail.business.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
                >
                  <Megaphone className="h-3.5 w-3.5 text-[#059669]" />
                  <span>Message</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E9E4] dark:border-[#243D35] text-xs font-semibold hover:border-[#059669]"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#059669]" />
                  <span>PDF Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStatusForm((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                    isSuspended
                      ? 'bg-[#059669] text-white'
                      : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                  }`}
                >
                  {isSuspended ? 'Reactivate' : 'Suspend Store'}
                </button>
              </div>
            </div>

            {showStatusForm && (
              <form onSubmit={handleToggleStatus} className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5">
                <p className="text-xs font-bold text-[#073C32] dark:text-amber-200">
                  {isSuspended ? 'Reason to reactivate this store:' : 'Mandatory audit reason to suspend this store:'}
                </p>
                <input
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Policy review completed / suspicious billing activity"
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0E1C18] text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowStatusForm(false)} className="px-3 py-1.5 rounded-lg text-xs text-[#64748B]">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updating}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-60 ${
                      isSuspended ? 'bg-[#059669]' : 'bg-red-600'
                    }`}
                  >
                    {updating ? 'Saving...' : 'Confirm & Log'}
                  </button>
                </div>
              </form>
            )}

            {/* Financial KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: 'Total Revenue', val: formatINRFromPaise(detail.metrics.revenuePaise) },
                { label: 'Gross Profit', val: formatINRFromPaise(detail.metrics.grossProfitPaise) },
                { label: 'Expenses', val: formatINRFromPaise(detail.metrics.expensesPaise) },
                { label: 'Stock Value', val: formatINRFromPaise(detail.metrics.invValuePaise) },
                { label: 'Udhaar Receivable', val: formatINRFromPaise(detail.metrics.receivablePaise) },
                { label: 'Supplier Payable', val: formatINRFromPaise(detail.metrics.payablePaise) },
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-xl bg-[#F6F7F2] dark:bg-[#13241F] border border-[#E4E9E4] dark:border-[#243D35]">
                  <p className="text-[10.5px] text-[#64748B] font-semibold">{m.label}</p>
                  <p className="font-mono font-extrabold text-sm text-[#073C32] dark:text-white mt-0.5 tabular-nums">{m.val}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-[#64748B]">
              <span>Active SKUs: <strong className="text-[#073C32] dark:text-white">{detail.metrics.skuCount}</strong></span>
              <span>Low Stock: <strong className={detail.metrics.lowStockCount > 0 ? 'text-amber-600' : 'text-[#059669]'}>{detail.metrics.lowStockCount}</strong></span>
              <span>Confirmed Bills: <strong className="text-[#073C32] dark:text-white">{detail.metrics.billsCount}</strong></span>
            </div>

            {/* Staff / Members */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#059669]" />
                <span>Team Members ({detail.members.length})</span>
              </h4>
              <div className="rounded-xl border border-[#E4E9E4] dark:border-[#243D35] divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
                {detail.members.length === 0 ? (
                  <p className="p-3 text-xs text-[#64748B]">No members recorded.</p>
                ) : (
                  detail.members.map((m) => (
                    <div key={m.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#073C32] dark:text-white truncate">{m.name}</p>
                        <p className="text-[#64748B] truncate">{m.email}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-[#D1FAE5]/70 dark:bg-[#0D3D31] text-[#073C32] dark:text-[#D8F69B] font-bold uppercase text-[10px]">
                        {m.role}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Top Stock Items */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] inline-flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-[#059669]" />
                <span>Top Stocked Items</span>
              </h4>
              <div className="rounded-xl border border-[#E4E9E4] dark:border-[#243D35] divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
                {detail.topProducts.length === 0 ? (
                  <p className="p-3 text-xs text-[#64748B]">No active products yet.</p>
                ) : (
                  detail.topProducts.map((p, i) => (
                    <div key={`${p.name}-${i}`} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium truncate">{p.name}</span>
                      <span className="font-mono text-[#64748B] whitespace-nowrap">
                        {p.stock} {p.unit} · <strong className="text-[#073C32] dark:text-white">{formatINRFromPaise(p.valuePaise)}</strong>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Bills */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] inline-flex items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5 text-[#059669]" />
                <span>Recent Bills</span>
              </h4>
              <div className="rounded-xl border border-[#E4E9E4] dark:border-[#243D35] divide-y divide-[#E4E9E4] dark:divide-[#243D35]">
                {detail.recentBills.length === 0 ? (
                  <p className="p-3 text-xs text-[#64748B]">No confirmed sales yet.</p>
                ) : (
                  detail.recentBills.map((b) => (
                    <div key={b.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-mono font-semibold text-[#073C32] dark:text-white">{b.receiptNumber}</p>
                        <p className="text-[10.5px] text-[#64748B]">
                          {formatISTDate(b.createdAt)} · {formatISTTime(b.createdAt)} · {b.paymentMethod.toUpperCase()}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums">{formatINRFromPaise(b.totalPaise)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
