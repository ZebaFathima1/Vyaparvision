import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquareText,
  MessageCircle,
  Copy,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownLeft,
  Volume2,
  VolumeX,
  Phone,
  Users,
  Truck,
  Clock,
  Send,
  FileDown,
  Download,
  X,
  ChevronRight,
  BarChart3,
  QrCode,
  History,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { computeDuesAgingReport, type AgingBucketKey } from '../lib/intelligenceEngine';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate } from '../lib/utils';
import { speakText, stopSpeaking } from '../lib/speech';
import {
  agingBadgeMeta,
  buildPaymentReminderMessage,
  buildSmsUrl,
  buildWhatsAppUrl,
  cleanPhoneForWhatsApp,
  type ReminderTone,
} from '../lib/reminders';
import {
  clearReminderHistory,
  formatReminderTimeAgo,
  getLatestReminderMap,
  loadReminderHistory,
  logReminderSent,
  type ReminderChannel,
  type ReminderHistoryEntry,
} from '../lib/reminderHistory';
import { UpiQrModal } from './UpiQrModal';
import type { SupportedLanguage } from '../i18n';

type DuesTab = 'customers' | 'suppliers' | 'aging';
type AgingChartMode = 'grouped' | 'stacked' | 'pie';
type QueueChannel = 'whatsapp' | 'sms';

const BUCKET_COLORS: Record<AgingBucketKey, string> = {
  '0-7': '#2553EB',
  '8-30': '#6366F1',
  '31-60': '#F59E0B',
  '60+': '#EF4444',
};

export function OutstandingDuesCard() {
  const { workspace, language, pushToast } = useAppStore();
  const [tab, setTab] = useState<DuesTab>('customers');
  const [msgLang, setMsgLang] = useState<SupportedLanguage>(language);
  const [tone, setTone] = useState<ReminderTone>('friendly');
  const [chartMode, setChartMode] = useState<AgingChartMode>('grouped');
  const [history, setHistory] = useState<ReminderHistoryEntry[]>(() =>
    loadReminderHistory(workspace.business.id)
  );
  const [showHistory, setShowHistory] = useState(false);
  const [qrTarget, setQrTarget] = useState<{ id: string; name: string; amountPaise: number } | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bucketFilter, setBucketFilter] = useState<'all' | AgingBucketKey>('all');
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueChannel, setQueueChannel] = useState<QueueChannel>('whatsapp');
  const [queueIndex, setQueueIndex] = useState(0);

  const latestByParty = useMemo(() => getLatestReminderMap(history), [history]);

  const agingReport = useMemo(() => computeDuesAgingReport(workspace), [workspace]);

  const customerEntries = useMemo(
    () =>
      agingReport.entries
        .filter((e) => e.kind === 'customers')
        .sort((a, b) => b.amountPaise - a.amountPaise),
    [agingReport]
  );

  const supplierEntries = useMemo(
    () =>
      agingReport.entries
        .filter((e) => e.kind === 'suppliers')
        .sort((a, b) => b.amountPaise - a.amountPaise),
    [agingReport]
  );

  const activeList = tab === 'customers' ? customerEntries : supplierEntries;
  const activeKind: 'customers' | 'suppliers' = tab === 'suppliers' ? 'suppliers' : 'customers';
  const netPositionPaise = agingReport.totalReceivablePaise - agingReport.totalPayablePaise;
  const totalDuesPaise = agingReport.totalReceivablePaise + agingReport.totalPayablePaise;

  const selectedEntries = useMemo(
    () => agingReport.entries.filter((e) => selectedIds.includes(e.id)),
    [agingReport.entries, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllVisible = () => {
    const visibleIds = activeList.map((e) => e.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const selectOverdue30 = () => {
    const overdueIds = agingReport.entries
      .filter((e) => (tab === 'aging' ? true : e.kind === activeKind) && e.ageDays > 30)
      .map((e) => e.id);
    if (overdueIds.length === 0) {
      pushToast({
        variant: 'info',
        title: 'No 30+ day overdue dues',
        description: 'Everything in this view is under 30 days old.',
      });
      return;
    }
    setSelectedIds(overdueIds);
    pushToast({ variant: 'success', title: `Selected ${overdueIds.length} overdue account(s)` });
  };

  const getReminderMsg = (e: (typeof agingReport.entries)[number]) =>
    buildPaymentReminderMessage({
      kind: e.kind,
      shopName: workspace.business.name,
      personName: e.name,
      amountPaise: e.amountPaise,
      lang: msgLang,
      tone,
      ageDays: e.ageDays,
      shopPhone: workspace.business.phone,
      upiId: workspace.business.upiId,
    });

  const recordReminder = (
    party: { id: string; name: string; kind: 'customers' | 'suppliers'; amountPaise: number },
    channel: ReminderChannel
  ) => {
    const next = logReminderSent(workspace.business.id, {
      partyId: party.id,
      partyName: party.name,
      kind: party.kind,
      channel,
      amountPaise: party.amountPaise,
    });
    setHistory(next);
  };

  const markReminded = (
    e: { id: string; name: string; kind: 'customers' | 'suppliers'; amountPaise: number },
    channel: 'SMS' | 'WhatsApp'
  ) => {
    recordReminder(e, channel);
    pushToast({
      variant: 'success',
      title: `${channel} reminder logged`,
      description: `Opened ${channel} payment reminder for ${e.name}.`,
    });
  };

  const handleCopy = async (
    e: { id: string; name: string; kind: 'customers' | 'suppliers'; amountPaise: number },
    text: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      recordReminder(e, 'Copied');
      pushToast({ variant: 'success', title: 'Reminder copied', description: `Paste to send to ${e.name}.` });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Please copy manually.' });
    }
  };

  const handleCopyAllBulk = async () => {
    if (selectedEntries.length === 0) return;
    const bundle = selectedEntries
      .map((e) => {
        const msg = getReminderMsg(e);
        return `${e.name} (${e.phone || 'no phone'}) — ${formatINRFromPaise(e.amountPaise)} [${e.ageDays}d]\n${msg}`;
      })
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(bundle);
      pushToast({
        variant: 'success',
        title: `Copied ${selectedEntries.length} reminders`,
        description: 'Ready to paste into WhatsApp Broadcast or any SMS tool.',
      });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Unable to access clipboard.' });
    }
  };

  const exportRemindersCsv = (rowsToExport = selectedEntries.length > 0 ? selectedEntries : agingReport.entries) => {
    if (rowsToExport.length === 0) return;
    const header = 'type,name,phone,amount_rupees,age_days,bucket,tone,message,whatsapp_link';
    const csvRows = rowsToExport.map((e) => {
      const msg = getReminderMsg(e);
      return [
        e.kind === 'customers' ? 'Customer Receivable' : 'Supplier Payable',
        e.name,
        e.phone || '',
        Math.round(e.amountPaise / 100),
        e.ageDays,
        e.bucket,
        tone,
        msg,
        buildWhatsAppUrl(msg, e.phone),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const blob = new Blob([[header, ...csvRows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyaparvision-dues-reminders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ variant: 'success', title: 'Reminders CSV exported', description: `${rowsToExport.length} row(s) downloaded.` });
  };

  const exportAgingPdf = () => {
    exportTablePDF({
      filename: `vyaparvision-dues-aging-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Outstanding Dues Aging Report',
      businessName: workspace.business.name,
      businessCity: workspace.business.city,
      gstNumber: workspace.business.gstNumber,
      summary: [
        { label: 'Total Receivable', value: formatPdfMoney(agingReport.totalReceivablePaise) },
        { label: 'Total Payable', value: formatPdfMoney(agingReport.totalPayablePaise) },
        { label: '30+ Days Overdue', value: formatPdfMoney(agingReport.overdue30PlusPaise) },
        { label: 'Avg Age', value: `${agingReport.avgAgeDays} days` },
      ],
      headers: ['Type', 'Party Name', 'Phone', 'Since', 'Age', 'Bucket', 'Amount'],
      rightAlignCols: [4, 6],
      rows: agingReport.entries.map((e) => [
        e.kind === 'customers' ? 'Customer' : 'Supplier',
        e.name,
        e.phone || '—',
        formatISTDate(e.referenceDateIso, { day: 'numeric', month: 'short', year: '2-digit' }),
        `${e.ageDays}d`,
        e.bucket,
        formatPdfMoney(e.amountPaise),
      ]),
    });
    pushToast({ variant: 'success', title: 'Dues Aging PDF downloaded' });
  };

  const handleSpeak = (id: string, text: string) => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const ok = speakText(text, msgLang, {
      onStart: () => setSpeakingId(id),
      onEnd: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    });
    if (!ok) setSpeakingId(null);
  };

  const agingChartData = agingReport.buckets.map((b) => ({
    name: b.label,
    key: b.key,
    Customers: Math.round(b.customersPaise / 100),
    Suppliers: Math.round(b.suppliersPaise / 100),
    Total: Math.round(b.totalPaise / 100),
  }));

  const agingPieData = agingReport.buckets
    .filter((b) => b.totalPaise > 0)
    .map((b) => ({
      name: b.label,
      key: b.key,
      value: Math.round(b.totalPaise / 100),
    }));

  const visibleAgingEntries =
    bucketFilter === 'all'
      ? agingReport.entries
      : agingReport.entries.filter((e) => e.bucket === bucketFilter);

  const openBulkQueue = (channel: QueueChannel) => {
    setQueueChannel(channel);
    setQueueIndex(0);
    setQueueOpen(true);
  };

  const currentQueueEntry = selectedEntries[queueIndex] || null;
  const currentQueueMsg = currentQueueEntry ? getReminderMsg(currentQueueEntry) : '';
  const queueSmsHref = currentQueueEntry ? buildSmsUrl(currentQueueMsg, currentQueueEntry.phone) : '#';
  const queueWaHref = currentQueueEntry ? buildWhatsAppUrl(currentQueueMsg, currentQueueEntry.phone) : '#';
  const queueHasDirectPhone = currentQueueEntry ? Boolean(cleanPhoneForWhatsApp(currentQueueEntry.phone)) : false;

  return (
    <section className="rounded-3xl vv-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="font-display font-extrabold text-lg text-[#0E1322] dark:text-white flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-[#2553EB]" />
            <span>Outstanding Dues, Aging Chart &amp; WhatsApp Reminders</span>
          </h3>
          <p className="text-xs text-[#64748B]">
            Visualize aging buckets and send one-click or bulk WhatsApp &amp; SMS reminders in EN, Hindi, or Telugu
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tone Selector */}
          <div className="inline-flex items-center rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
            {([
              { id: 'friendly', label: 'Friendly' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'final', label: 'Final' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTone(item.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  tone === item.id ? 'bg-[#2553EB] text-white' : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Language Selector */}
          <div className="inline-flex items-center rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
            {(['en', 'hi', 'te'] as const).map((lc) => (
              <button
                key={lc}
                type="button"
                onClick={() => setMsgLang(lc)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  msgLang === lc ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {lc === 'en' ? 'EN' : lc === 'hi' ? 'हिन्दी' : 'తెలుగు'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#DBEAFE]/55 dark:bg-[#162038]/70 border border-[#BFDBFE] dark:border-[#2C3C63] p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#0E1322] dark:text-[#FBBF24]">
            <span>To Receive</span>
            <ArrowDownLeft className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-[#0E1322] dark:text-white tabular-nums mt-1">
            {formatINRFromPaise(agingReport.totalReceivablePaise)}
          </p>
          <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
            {customerEntries.length} customer{customerEntries.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <span>To Pay</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-amber-900 dark:text-amber-200 tabular-nums mt-1">
            {formatINRFromPaise(agingReport.totalPayablePaise)}
          </p>
          <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
            {supplierEntries.length} supplier{supplierEntries.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl bg-red-50/75 dark:bg-red-950/25 border border-red-200 dark:border-red-900 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-red-700 dark:text-red-300">
            <span>30+ Days Overdue</span>
            <Clock className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-red-700 dark:text-red-200 tabular-nums mt-1">
            {formatINRFromPaise(agingReport.overdue30PlusPaise)}
          </p>
          <p className="text-[11px] text-red-700/80 dark:text-red-300/80">
            {agingReport.overdue30PlusCount} account{agingReport.overdue30PlusCount === 1 ? '' : 's'} · Avg {agingReport.avgAgeDays}d
          </p>
        </div>

        <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E5E7EB] dark:border-[#252D42] p-3.5">
          <p className="text-[11px] font-semibold text-[#64748B]">Net Position</p>
          <p className={`font-mono font-extrabold text-xl tabular-nums mt-1 ${netPositionPaise >= 0 ? 'text-[#2553EB]' : 'text-[#EF4444]'}`}>
            {netPositionPaise >= 0 ? '+' : ''}
            {formatINRFromPaise(netPositionPaise)}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {netPositionPaise >= 0 ? 'Net receivable' : 'Net payable'}
          </p>
        </div>
      </div>

      {/* Always-visible Compact Aging Distribution Strip */}
      {totalDuesPaise > 0 && (
        <button
          type="button"
          onClick={() => setTab('aging')}
          className="w-full text-left rounded-2xl bg-[#F5F6F8]/80 dark:bg-[#0D111A]/80 border border-[#E5E7EB] dark:border-[#252D42] hover:border-[#2553EB] p-3.5 space-y-2.5 transition-colors"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#0E1322] dark:text-white inline-flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-[#2553EB]" />
              <span>Aging Report Breakdown</span>
            </span>
            <span className="text-[#2553EB] font-semibold">Open full chart →</span>
          </div>

          <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#E5E7EB] dark:bg-[#252D42]">
            {agingReport.buckets.map((b) => {
              const pct = (b.totalPaise / totalDuesPaise) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={b.key}
                  style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: BUCKET_COLORS[b.key] }}
                  title={`${b.label}: ${formatINRFromPaise(b.totalPaise)} (${Math.round(pct)}%)`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
            {agingReport.buckets.map((b) => {
              const pct = totalDuesPaise > 0 ? Math.round((b.totalPaise / totalDuesPaise) * 100) : 0;
              return (
                <span key={b.key} className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#CBD5E1]">
                  <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: BUCKET_COLORS[b.key] }} />
                  <span className="font-semibold">{b.label}:</span>
                  <span className="font-mono tabular-nums">{formatINRFromPaise(b.totalPaise)}</span>
                  <span className="text-[#64748B]">({pct}%)</span>
                </span>
              );
            })}
          </div>
        </button>
      )}

      {/* Tabs + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap rounded-xl bg-[#F5F6F8] dark:bg-[#0D111A] p-1 border border-[#E5E7EB] dark:border-[#252D42]">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'customers' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Customers ({customerEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'suppliers' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Suppliers ({supplierEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('aging')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'aging' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Aging Report Chart</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {agingReport.entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={selectOverdue30}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100"
              >
                Select 30+ Overdue
              </button>
              <button
                type="button"
                onClick={exportAgingPdf}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] text-[11px] font-semibold hover:border-[#2553EB]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
                <span>Aging PDF</span>
              </button>
            </>
          )}
          <Link
            to={tab === 'suppliers' ? '/suppliers' : '/customers'}
            className="text-xs font-bold text-[#2553EB] hover:underline"
          >
            Manage {tab === 'suppliers' ? 'suppliers' : 'customers'} →
          </Link>
        </div>
      </div>

      {/* Bulk Payment Reminders Bar */}
      {selectedEntries.length > 0 && (
        <div className="rounded-2xl bg-[#0E1322] text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2 py-0.5 rounded-md bg-[#FBBF24] text-[#0E1322] font-bold tabular-nums">
              {selectedEntries.length} selected
            </span>
            <span className="text-[#CBD5E1]">
              Total: {formatINRFromPaise(selectedEntries.reduce((a, e) => a + e.amountPaise, 0))}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openBulkQueue('whatsapp')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-[#090D18] text-xs font-bold hover:bg-[#1ebe5d]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp Queue</span>
            </button>
            <button
              type="button"
              onClick={() => openBulkQueue('sms')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FBBF24] text-[#0E1322] text-xs font-bold hover:bg-[#F59E0B]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>SMS Queue</span>
            </button>
            <button
              type="button"
              onClick={handleCopyAllBulk}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy All</span>
            </button>
            <button
              type="button"
              onClick={() => exportRemindersCsv(selectedEntries)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-[#CBD5E1] hover:text-white px-1.5"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      {tab === 'aging' ? (
        <div className="space-y-4">
          {agingReport.entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#252D42] p-6 text-center space-y-1">
              <CheckCircle2 className="h-6 w-6 text-[#2553EB] mx-auto" />
              <p className="text-sm font-semibold text-[#0E1322] dark:text-white">No outstanding dues to age right now.</p>
            </div>
          ) : (
            <>
              {/* 4 Aging Buckets */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {agingReport.buckets.map((b) => {
                  const active = bucketFilter === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setBucketFilter(active ? 'all' : b.key)}
                      className={`text-left rounded-2xl border p-3.5 transition-all ${
                        active
                          ? 'bg-[#0E1322] text-white border-[#0E1322]'
                          : 'bg-[#F5F6F8] dark:bg-[#0D111A] border-[#E5E7EB] dark:border-[#252D42] hover:border-[#2553EB]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-[11px] font-bold ${active ? 'text-[#FBBF24]' : 'text-[#64748B]'}`}>{b.label}</p>
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: BUCKET_COLORS[b.key] }} />
                      </div>
                      <p className="font-mono font-extrabold text-lg tabular-nums mt-0.5">{formatINRFromPaise(b.totalPaise)}</p>
                      <p className={`text-[10.5px] ${active ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                        {b.customersCount} cust · {b.suppliersCount} supp
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Chart Mode Switcher + Chart */}
              <div className="rounded-2xl bg-[#F5F6F8]/60 dark:bg-[#0D111A]/60 border border-[#E5E7EB] dark:border-[#252D42] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0E1322] dark:text-white">Dues Aging Distribution (₹)</p>
                  <div className="inline-flex rounded-lg bg-white dark:bg-[#111520] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
                    {([
                      { id: 'grouped', label: 'Grouped' },
                      { id: 'stacked', label: 'Stacked' },
                      { id: 'pie', label: 'Bucket Share' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChartMode(m.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          chartMode === m.id ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartMode === 'pie' ? (
                      <PieChart>
                        <Pie
                          data={agingPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={86}
                          paddingAngle={3}
                          isAnimationActive={false}
                        >
                          {agingPieData.map((entry) => (
                            <Cell key={entry.key} fill={BUCKET_COLORS[entry.key]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    ) : (
                      <BarChart data={agingChartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="Customers"
                          stackId={chartMode === 'stacked' ? 'dues' : undefined}
                          fill="#2553EB"
                          radius={chartMode === 'stacked' ? [0, 0, 0, 0] : [5, 5, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="Suppliers"
                          stackId={chartMode === 'stacked' ? 'dues' : undefined}
                          fill="#F59E0B"
                          radius={[5, 5, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Aging Table */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#64748B]">
                  {bucketFilter === 'all' ? 'All pending accounts' : `Filtered bucket: ${bucketFilter} days`} ({visibleAgingEntries.length})
                </span>
                <button
                  type="button"
                  onClick={() => exportRemindersCsv(visibleAgingEntries)}
                  className="inline-flex items-center gap-1 font-semibold text-[#2553EB] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-xs">
                  <thead>
                    <tr className="text-left text-[#64748B] border-b border-[#E5E7EB] dark:border-[#252D42]">
                      <th className="py-2 pr-2 w-8" />
                      <th className="py-2 pr-3">Party</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Since</th>
                      <th className="py-2 pr-3">Aging</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 text-right">Remind</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]/60 dark:divide-[#252D42]">
                    {visibleAgingEntries.map((e) => {
                      const badge = agingBadgeMeta(e.bucket, e.ageDays);
                      const msg = getReminderMsg(e);
                      const waUrl = buildWhatsAppUrl(msg, e.phone);
                      const smsUrl = buildSmsUrl(msg, e.phone);
                      return (
                        <tr key={`${e.kind}-${e.id}`}>
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(e.id)}
                              onChange={() => toggleSelect(e.id)}
                              aria-label={`Select ${e.name}`}
                              className="accent-[#2553EB]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">{e.name}</td>
                          <td className="py-2.5 pr-3 text-[#64748B] capitalize">{e.kind === 'customers' ? 'Customer' : 'Supplier'}</td>
                          <td className="py-2.5 pr-3 text-[#64748B]">{formatISTDate(e.referenceDateIso, { day: 'numeric', month: 'short' })}</td>
                          <td className="py-2.5 pr-3">
                            <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${badge.cls}`}>{badge.label}</span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums">{formatINRFromPaise(e.amountPaise)}</td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markReminded(e, 'WhatsApp')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#25D366] text-[#090D18] text-[10.5px] font-bold hover:bg-[#1ebe5d]"
                              >
                                <MessageCircle className="h-3 w-3" />
                                <span>WhatsApp</span>
                              </a>
                              <a
                                href={smsUrl}
                                onClick={() => markReminded(e, 'SMS')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0E1322] text-white text-[10.5px] font-bold hover:bg-[#2553EB]"
                              >
                                <MessageSquareText className="h-3 w-3 text-[#FBBF24]" />
                                <span>SMS</span>
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#252D42] p-6 text-center space-y-1">
          <CheckCircle2 className="h-6 w-6 text-[#2553EB] mx-auto" />
          <p className="text-sm font-semibold text-[#0E1322] dark:text-white">
            All clear! No pending {tab === 'customers' ? 'customer udhaar' : 'supplier dues'}.
          </p>
          <p className="text-xs text-[#64748B]">
            Add an outstanding balance on the {tab === 'customers' ? 'Customers' : 'Suppliers'} page to track it here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1 text-xs text-[#64748B]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold">
              <input
                type="checkbox"
                checked={activeList.length > 0 && activeList.every((e) => selectedIds.includes(e.id))}
                onChange={selectAllVisible}
                className="accent-[#2553EB]"
              />
              <span>Select all {tab} ({activeList.length})</span>
            </label>
            <button
              type="button"
              onClick={() => exportRemindersCsv(activeList)}
              className="inline-flex items-center gap-1 font-semibold text-[#2553EB] hover:underline"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>

          <div className="divide-y divide-[#E5E7EB] dark:divide-[#252D42] max-h-96 overflow-y-auto pr-1">
            {activeList.map((entry) => {
              const reminderMsg = buildPaymentReminderMessage({
                kind: activeKind,
                shopName: workspace.business.name,
                personName: entry.name,
                amountPaise: entry.amountPaise,
                lang: msgLang,
                tone,
                ageDays: entry.ageDays,
                shopPhone: workspace.business.phone,
                upiId: workspace.business.upiId,
              });
              const smsHref = buildSmsUrl(reminderMsg, entry.phone);
              const waHref = buildWhatsAppUrl(reminderMsg, entry.phone);
              const hasDirectWa = Boolean(cleanPhoneForWhatsApp(entry.phone));
              const latestLog = latestByParty[entry.id];
              const statusNote = latestLog ? `${latestLog.channel} · ${formatReminderTimeAgo(latestLog.sentAt)}` : null;
              const badge = agingBadgeMeta(entry.bucket, entry.ageDays);

              return (
                <div key={entry.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(entry.id)}
                      onChange={() => toggleSelect(entry.id)}
                      aria-label={`Select ${entry.name} for bulk reminder`}
                      className="accent-[#2553EB] h-4 w-4 shrink-0"
                    />
                    <span className="h-9 w-9 rounded-full bg-[#0E1322] text-[#FBBF24] font-bold text-xs flex items-center justify-center shrink-0">
                      {entry.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-display font-bold text-sm truncate text-[#0F172A] dark:text-white">{entry.name}</p>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>
                        {statusNote && (
                          <span className="px-1.5 py-0.5 rounded bg-[#DBEAFE] text-[#0E1322] text-[10px] font-bold">
                            {statusNote}
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-[#64748B] flex items-center gap-1">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span>{entry.phone || 'No phone saved'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`font-mono font-extrabold text-sm tabular-nums mr-1 ${
                        tab === 'customers' ? 'text-[#0E1322] dark:text-[#FBBF24]' : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {formatINRFromPaise(entry.amountPaise)}
                    </span>

                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markReminded(entry, 'WhatsApp')}
                      title={hasDirectWa ? `Send WhatsApp message to ${entry.phone}` : 'No phone saved — pick contact in WhatsApp'}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-[#090D18] text-xs font-bold hover:bg-[#1ebe5d] transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    <a
                      href={smsHref}
                      onClick={() => markReminded(entry, 'SMS')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB] transition-colors"
                    >
                      <MessageSquareText className="h-3.5 w-3.5 text-[#FBBF24]" />
                      <span>SMS</span>
                    </a>

                    {tab === 'customers' && (
                      <button
                        type="button"
                        onClick={() => {
                          recordReminder(entry, 'QR');
                          setQrTarget({ id: entry.id, name: entry.name, amountPaise: entry.amountPaise });
                        }}
                        title={`Show UPI QR for ${entry.name}`}
                        aria-label={`Show UPI QR for ${entry.name}`}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] text-[#0E1322] dark:text-[#FBBF24] hover:border-[#2553EB]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopy(entry, reminderMsg)}
                      aria-label={`Copy reminder for ${entry.name}`}
                      className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] text-[#64748B] hover:text-[#2553EB] hover:border-[#2553EB]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSpeak(entry.id, reminderMsg)}
                      aria-label={`Read reminder for ${entry.name}`}
                      className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] text-[#64748B] hover:text-[#2553EB] hover:border-[#2553EB]"
                    >
                      {speakingId === entry.id ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Guided Bulk WhatsApp / SMS Queue Modal */}
      {queueOpen && currentQueueEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#2553EB] uppercase tracking-wider">
                  Bulk {queueChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} Queue · {queueIndex + 1} of {selectedEntries.length}
                </p>
                <h4 className="font-display font-extrabold text-xl text-[#0E1322] dark:text-white mt-0.5">
                  {currentQueueEntry.name}
                </h4>
                <p className="text-xs text-[#64748B]">
                  {currentQueueEntry.phone || 'No phone saved (picker will open)'} · {formatINRFromPaise(currentQueueEntry.amountPaise)} · {currentQueueEntry.ageDays}d old
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                aria-label="Close reminder queue"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#252D42] overflow-hidden">
              <div
                className="h-full transition-all"
                style={{
                  width: `${((queueIndex + 1) / selectedEntries.length) * 100}%`,
                  backgroundColor: queueChannel === 'whatsapp' ? '#25D366' : '#2553EB',
                }}
              />
            </div>

            {/* Channel & Tone controls inside modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="inline-flex rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
                <button
                  type="button"
                  onClick={() => setQueueChannel('whatsapp')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    queueChannel === 'whatsapp' ? 'bg-[#25D366] text-[#090D18]' : 'text-[#64748B]'
                  }`}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setQueueChannel('sms')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    queueChannel === 'sms' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
                  }`}
                >
                  SMS
                </button>
              </div>
              <div className="inline-flex rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
                {(['friendly', 'overdue', 'final'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`px-2 py-1 rounded-md font-semibold capitalize ${
                      tone === t ? 'bg-[#2553EB] text-white' : 'text-[#64748B]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <p className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E5E7EB] dark:border-[#252D42] p-4 text-sm whitespace-pre-line leading-relaxed">
              {currentQueueMsg}
            </p>

            <div className="flex flex-wrap gap-2">
              {queueChannel === 'whatsapp' ? (
                <>
                  <a
                    href={queueWaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReminded(currentQueueEntry, 'WhatsApp')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] text-[#090D18] text-xs font-bold hover:bg-[#1ebe5d]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{queueHasDirectPhone ? 'Open WhatsApp' : 'Pick Contact in WhatsApp'}</span>
                  </a>
                  <a
                    href={queueSmsHref}
                    onClick={() => markReminded(currentQueueEntry, 'SMS')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB]"
                  >
                    <MessageSquareText className="h-4 w-4 text-[#FBBF24]" />
                    <span>Open SMS</span>
                  </a>
                </>
              ) : (
                <>
                  <a
                    href={queueSmsHref}
                    onClick={() => markReminded(currentQueueEntry, 'SMS')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB]"
                  >
                    <MessageSquareText className="h-4 w-4 text-[#FBBF24]" />
                    <span>Open SMS</span>
                  </a>
                  <a
                    href={queueWaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReminded(currentQueueEntry, 'WhatsApp')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] text-[#090D18] text-xs font-bold hover:bg-[#1ebe5d]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Open WhatsApp</span>
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => handleCopy(currentQueueEntry, currentQueueMsg)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] text-xs font-semibold"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB] dark:border-[#252D42]">
              <button
                type="button"
                disabled={queueIndex === 0}
                onClick={() => setQueueIndex((i) => Math.max(0, i - 1))}
                className="text-xs font-semibold text-[#64748B] disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  if (queueIndex + 1 < selectedEntries.length) {
                    setQueueIndex((i) => i + 1);
                  } else {
                    setQueueOpen(false);
                    pushToast({
                      variant: 'success',
                      title: 'Queue finished',
                      description: `Reviewed all ${selectedEntries.length} reminder(s).`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#FBBF24] text-[#0E1322] text-xs font-bold hover:bg-[#F59E0B]"
              >
                <span>{queueIndex + 1 < selectedEntries.length ? 'Next Contact' : 'Done'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Reminder History Footer */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#252D42] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0E1322] dark:text-[#FBBF24] hover:underline"
            >
              <History className="h-3.5 w-3.5" />
              <span>{showHistory ? 'Hide' : 'View'} saved reminder history ({history.length})</span>
            </button>
            {showHistory && (
              <button
                type="button"
                onClick={() => {
                  clearReminderHistory(workspace.business.id);
                  setHistory([]);
                  pushToast({ variant: 'info', title: 'Reminder history cleared' });
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#EF4444]"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear log</span>
              </button>
            )}
          </div>
          {showHistory && (
            <div className="max-h-48 overflow-y-auto divide-y divide-[#E5E7EB]/60 dark:divide-[#252D42] rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-[#F5F6F8]/60 dark:bg-[#0D111A]/60 px-3">
              {history.slice(0, 20).map((h) => (
                <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-[11.5px]">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#0E1322] dark:text-white">{h.partyName}</span>
                    <span className="text-[#64748B]"> · {h.channel} · {formatINRFromPaise(h.amountPaise)}</span>
                  </div>
                  <span className="text-[#64748B] shrink-0">{formatReminderTimeAgo(h.sentAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <UpiQrModal
        open={Boolean(qrTarget)}
        onClose={() => setQrTarget(null)}
        title={qrTarget ? `Collect from ${qrTarget.name}` : 'UPI Payment'}
        subtitle="Customer pending udhaar"
        amountPaise={qrTarget?.amountPaise || 0}
        note={qrTarget ? `Udhaar payment - ${qrTarget.name}` : undefined}
      />
    </section>
  );
}
