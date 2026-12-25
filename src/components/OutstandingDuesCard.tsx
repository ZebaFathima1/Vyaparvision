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
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { computeDuesAgingReport, type AgingBucketKey } from '../lib/intelligenceEngine';
import { exportTablePDF, formatPdfMoney } from '../lib/pdfExport';
import { formatINRFromPaise, formatISTDate } from '../lib/utils';
import { speakText, stopSpeaking } from '../lib/speech';
import type { SupportedLanguage } from '../i18n';

type DuesTab = 'customers' | 'suppliers' | 'aging';

function cleanPhoneForSms(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d+]/g, '');
}

function cleanPhoneForWa(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function buildReminderText(
  kind: 'customers' | 'suppliers',
  shopName: string,
  personName: string,
  amountPaise: number,
  lang: SupportedLanguage
): string {
  const amt = Math.round(amountPaise / 100).toLocaleString('en-IN');
  if (kind === 'customers') {
    if (lang === 'hi') {
      return `नमस्ते ${personName} जी! ${shopName} से विनम्र रिमाइंडर: आपका ₹${amt} का उधार बाकी है। कृपया सुविधा के अनुसार नकद या UPI से भुगतान कर दें। धन्यवाद!`;
    }
    if (lang === 'te') {
      return `నమస్తే ${personName} గారు! ${shopName} నుండి చిన్న రిమైండర్: మీ బకాయి ₹${amt} ఉంది. దయచేసి వీలైనప్పుడు క్యాష్ లేదా UPI ద్వారా చెల్లించండి. ధన్యవాదాలు!`;
    }
    return `Namaste ${personName} ji! Friendly payment reminder from ${shopName}: your pending balance is Rs.${amt}. Please pay at your convenience via Cash or UPI. Thank you!`;
  }
  if (lang === 'hi') {
    return `नमस्ते ${personName} जी, ${shopName} की ओर से संदेश: हमारे रिकॉर्ड में ₹${amt} बकाया दिख रहा है। भुगतान की पुष्टि व समय बता दें। धन्यवाद!`;
  }
  if (lang === 'te') {
    return `నమస్తే ${personName} గారు, ${shopName} నుండి సందేశం: మా లెక్క ప్రకారం ₹${amt} చెల్లించవలసి ఉంది. దయచేసి చెల్లింపు వివరాలను నిర్ధారించండి. ధన్యవాదాలు!`;
  }
  return `Namaste ${personName} ji, update from ${shopName}: our ledger shows Rs.${amt} pending payable to your account. Please share payment details/confirmation. Thank you!`;
}

function agingBadgeMeta(bucket: AgingBucketKey, ageDays: number) {
  if (bucket === '60+') {
    return { label: `${ageDays}d · Critical`, cls: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' };
  }
  if (bucket === '31-60') {
    return { label: `${ageDays}d · Overdue`, cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' };
  }
  if (bucket === '8-30') {
    return { label: `${ageDays}d · Due soon`, cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300' };
  }
  return { label: ageDays === 0 ? 'Today · Fresh' : `${ageDays}d · Fresh`, cls: 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]' };
}

export function OutstandingDuesCard() {
  const { workspace, language, pushToast } = useAppStore();
  const [tab, setTab] = useState<DuesTab>('customers');
  const [msgLang, setMsgLang] = useState<SupportedLanguage>(language);
  const [remindedIds, setRemindedIds] = useState<Record<string, string>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bucketFilter, setBucketFilter] = useState<'all' | AgingBucketKey>('all');
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);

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
      pushToast({ variant: 'info', title: 'No 30+ day overdue dues', description: 'Everything in this view is under 30 days old.' });
      return;
    }
    setSelectedIds(overdueIds);
    pushToast({ variant: 'success', title: `Selected ${overdueIds.length} overdue account(s)` });
  };

  const markReminded = (id: string, name: string, channel: 'SMS' | 'WhatsApp') => {
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setRemindedIds((prev) => ({ ...prev, [id]: `${channel} · ${time}` }));
    pushToast({
      variant: 'success',
      title: `${channel} reminder ready`,
      description: `Opened ${channel} payment reminder for ${name}.`,
    });
  };

  const handleCopy = async (id: string, name: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setRemindedIds((prev) => ({ ...prev, [id]: 'Copied' }));
      pushToast({ variant: 'success', title: 'Reminder SMS copied', description: `Paste to send to ${name}.` });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Please copy manually.' });
    }
  };

  const handleCopyAllBulk = async () => {
    if (selectedEntries.length === 0) return;
    const bundle = selectedEntries
      .map((e) => {
        const msg = buildReminderText(e.kind, workspace.business.name, e.name, e.amountPaise, msgLang);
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
    const header = 'type,name,phone,amount_rupees,age_days,bucket,sms_message';
    const csvRows = rowsToExport.map((e) => {
      const msg = buildReminderText(e.kind, workspace.business.name, e.name, e.amountPaise, msgLang);
      return [
        e.kind === 'customers' ? 'Customer Receivable' : 'Supplier Payable',
        e.name,
        e.phone || '',
        Math.round(e.amountPaise / 100),
        e.ageDays,
        e.bucket,
        msg,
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
    Customers: Math.round(b.customersPaise / 100),
    Suppliers: Math.round(b.suppliersPaise / 100),
  }));

  const visibleAgingEntries =
    bucketFilter === 'all'
      ? agingReport.entries
      : agingReport.entries.filter((e) => e.bucket === bucketFilter);

  const currentQueueEntry = selectedEntries[queueIndex] || null;
  const currentQueueMsg = currentQueueEntry
    ? buildReminderText(currentQueueEntry.kind, workspace.business.name, currentQueueEntry.name, currentQueueEntry.amountPaise, msgLang)
    : '';
  const queueSmsHref = currentQueueEntry
    ? cleanPhoneForSms(currentQueueEntry.phone)
      ? `sms:${cleanPhoneForSms(currentQueueEntry.phone)}?body=${encodeURIComponent(currentQueueMsg)}`
      : `sms:?body=${encodeURIComponent(currentQueueMsg)}`
    : '#';
  const queueWaHref = currentQueueEntry && cleanPhoneForWa(currentQueueEntry.phone)
    ? `https://wa.me/${cleanPhoneForWa(currentQueueEntry.phone)}?text=${encodeURIComponent(currentQueueMsg)}`
    : null;

  return (
    <section className="rounded-3xl vv-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="font-display font-extrabold text-lg text-[#073C32] dark:text-white flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-[#059669]" />
            <span>Outstanding Dues, Aging &amp; Bulk Reminders</span>
          </h3>
          <p className="text-xs text-[#64748B]">
            Track aging buckets, monitor customer udhaar &amp; supplier payables, and trigger single or bulk SMS reminders
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-[#F6F7F2] dark:bg-[#0E1C18] p-0.5 border border-[#E5E7EB] dark:border-[#243D35]">
          {(['en', 'hi', 'te'] as const).map((lc) => (
            <button
              key={lc}
              type="button"
              onClick={() => setMsgLang(lc)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                msgLang === lc ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B] hover:text-[#102D25] dark:hover:text-white'
              }`}
            >
              {lc === 'en' ? 'EN' : lc === 'hi' ? 'हिन्दी' : 'తెలుగు'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#D1FAE5]/55 dark:bg-[#0D3D31]/70 border border-[#A7F3D0] dark:border-[#1B5748] p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#073C32] dark:text-[#D8F69B]">
            <span>To Receive</span>
            <ArrowDownLeft className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-[#073C32] dark:text-white tabular-nums mt-1">
            {formatINRFromPaise(agingReport.totalReceivablePaise)}
          </p>
          <p className="text-[11px] text-[#476058] dark:text-[#DCEBE6]">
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

        <div className="rounded-2xl bg-[#F6F7F2] dark:bg-[#0E1C18] border border-[#E5E7EB] dark:border-[#243D35] p-3.5">
          <p className="text-[11px] font-semibold text-[#64748B]">Net Position</p>
          <p className={`font-mono font-extrabold text-xl tabular-nums mt-1 ${netPositionPaise >= 0 ? 'text-[#059669]' : 'text-[#EF4444]'}`}>
            {netPositionPaise >= 0 ? '+' : ''}
            {formatINRFromPaise(netPositionPaise)}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {netPositionPaise >= 0 ? 'Net receivable' : 'Net payable'}
          </p>
        </div>
      </div>

      {/* Tabs + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap rounded-xl bg-[#F6F7F2] dark:bg-[#0E1C18] p-1 border border-[#E5E7EB] dark:border-[#243D35]">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'customers' ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Customers ({customerEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'suppliers' ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B]'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Suppliers ({supplierEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('aging')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'aging' ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Aging Report</span>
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-[11px] font-semibold hover:border-[#059669]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#059669]" />
                <span>Aging PDF</span>
              </button>
            </>
          )}
          <Link
            to={tab === 'suppliers' ? '/suppliers' : '/customers'}
            className="text-xs font-bold text-[#059669] hover:underline"
          >
            Manage {tab === 'suppliers' ? 'suppliers' : 'customers'} →
          </Link>
        </div>
      </div>

      {/* Bulk Payment Reminders Bar */}
      {selectedEntries.length > 0 && (
        <div className="rounded-2xl bg-[#073C32] text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2 py-0.5 rounded-md bg-[#D8F69B] text-[#073C32] font-bold tabular-nums">
              {selectedEntries.length} selected
            </span>
            <span className="text-[#DCEBE6]">
              Total: {formatINRFromPaise(selectedEntries.reduce((a, e) => a + e.amountPaise, 0))}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setQueueIndex(0);
                setQueueOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D8F69B] text-[#073C32] text-xs font-bold hover:bg-[#c8ee7a]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Launch SMS Queue</span>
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
              className="text-xs text-[#DCEBE6] hover:text-white px-1.5"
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
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#243D35] p-6 text-center space-y-1">
              <CheckCircle2 className="h-6 w-6 text-[#059669] mx-auto" />
              <p className="text-sm font-semibold text-[#073C32] dark:text-white">No outstanding dues to age right now.</p>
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
                          ? 'bg-[#073C32] text-white border-[#073C32]'
                          : 'bg-[#F6F7F2] dark:bg-[#0E1C18] border-[#E5E7EB] dark:border-[#243D35] hover:border-[#059669]'
                      }`}
                    >
                      <p className={`text-[11px] font-bold ${active ? 'text-[#D8F69B]' : 'text-[#64748B]'}`}>{b.label}</p>
                      <p className="font-mono font-extrabold text-lg tabular-nums mt-0.5">{formatINRFromPaise(b.totalPaise)}</p>
                      <p className={`text-[10.5px] ${active ? 'text-[#DCEBE6]' : 'text-[#64748B]'}`}>
                        {b.customersCount} cust · {b.suppliersCount} supp
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Aging Bar Chart */}
              <div className="h-56 w-full rounded-2xl bg-[#F6F7F2]/60 dark:bg-[#0E1C18]/60 border border-[#E5E7EB] dark:border-[#243D35] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={agingChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Customers" fill="#059669" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Suppliers" fill="#F59E0B" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Aging Table */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#64748B]">
                  {bucketFilter === 'all' ? 'All pending accounts' : `Filtered bucket: ${bucketFilter} days`} ({visibleAgingEntries.length})
                </span>
                <button
                  type="button"
                  onClick={() => exportRemindersCsv(visibleAgingEntries)}
                  className="inline-flex items-center gap-1 font-semibold text-[#059669] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-xs">
                  <thead>
                    <tr className="text-left text-[#64748B] border-b border-[#E5E7EB] dark:border-[#243D35]">
                      <th className="py-2 pr-2 w-8" />
                      <th className="py-2 pr-3">Party</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Since</th>
                      <th className="py-2 pr-3">Aging</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]/60 dark:divide-[#243D35]">
                    {visibleAgingEntries.map((e) => {
                      const badge = agingBadgeMeta(e.bucket, e.ageDays);
                      return (
                        <tr key={`${e.kind}-${e.id}`}>
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(e.id)}
                              onChange={() => toggleSelect(e.id)}
                              aria-label={`Select ${e.name}`}
                              className="accent-[#059669]"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">{e.name}</td>
                          <td className="py-2.5 pr-3 text-[#64748B] capitalize">{e.kind === 'customers' ? 'Customer' : 'Supplier'}</td>
                          <td className="py-2.5 pr-3 text-[#64748B]">{formatISTDate(e.referenceDateIso, { day: 'numeric', month: 'short' })}</td>
                          <td className="py-2.5 pr-3">
                            <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${badge.cls}`}>{badge.label}</span>
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold tabular-nums">{formatINRFromPaise(e.amountPaise)}</td>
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
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] dark:border-[#243D35] p-6 text-center space-y-1">
          <CheckCircle2 className="h-6 w-6 text-[#059669] mx-auto" />
          <p className="text-sm font-semibold text-[#073C32] dark:text-white">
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
                className="accent-[#059669]"
              />
              <span>Select all {tab} ({activeList.length})</span>
            </label>
            <button
              type="button"
              onClick={() => exportRemindersCsv(activeList)}
              className="inline-flex items-center gap-1 font-semibold text-[#059669] hover:underline"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>

          <div className="divide-y divide-[#E5E7EB] dark:divide-[#243D35] max-h-96 overflow-y-auto pr-1">
            {activeList.map((entry) => {
              const reminderMsg = buildReminderText(activeKind, workspace.business.name, entry.name, entry.amountPaise, msgLang);
              const smsPhone = cleanPhoneForSms(entry.phone);
              const waPhone = cleanPhoneForWa(entry.phone);
              const smsHref = smsPhone
                ? `sms:${smsPhone}?body=${encodeURIComponent(reminderMsg)}`
                : `sms:?body=${encodeURIComponent(reminderMsg)}`;
              const waHref = waPhone
                ? `https://wa.me/${waPhone}?text=${encodeURIComponent(reminderMsg)}`
                : null;
              const statusNote = remindedIds[entry.id];
              const badge = agingBadgeMeta(entry.bucket, entry.ageDays);

              return (
                <div key={entry.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(entry.id)}
                      onChange={() => toggleSelect(entry.id)}
                      aria-label={`Select ${entry.name} for bulk reminder`}
                      className="accent-[#059669] h-4 w-4 shrink-0"
                    />
                    <span className="h-9 w-9 rounded-full bg-[#073C32] text-[#D8F69B] font-bold text-xs flex items-center justify-center shrink-0">
                      {entry.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-display font-bold text-sm truncate text-[#102D25] dark:text-white">{entry.name}</p>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>
                        {statusNote && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D1FAE5] text-[#073C32] text-[10px] font-bold">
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
                        tab === 'customers' ? 'text-[#073C32] dark:text-[#D8F69B]' : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {formatINRFromPaise(entry.amountPaise)}
                    </span>

                    <a
                      href={smsHref}
                      onClick={() => markReminded(entry.id, entry.name, 'SMS')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#073C32] text-white text-xs font-bold hover:bg-[#059669] transition-colors"
                    >
                      <MessageSquareText className="h-3.5 w-3.5 text-[#D8F69B]" />
                      <span>Send SMS</span>
                    </a>

                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markReminded(entry.id, entry.name, 'WhatsApp')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] transition-colors"
                        aria-label={`Send WhatsApp reminder to ${entry.name}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">WhatsApp</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopy(entry.id, entry.name, reminderMsg)}
                      aria-label={`Copy SMS reminder for ${entry.name}`}
                      className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-[#64748B] hover:text-[#059669] hover:border-[#059669]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSpeak(entry.id, reminderMsg)}
                      aria-label={`Read reminder for ${entry.name}`}
                      className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] text-[#64748B] hover:text-[#059669] hover:border-[#059669]"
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

      {/* Guided Bulk SMS Queue Modal */}
      {queueOpen && currentQueueEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#059669] uppercase tracking-wider">
                  Bulk Reminder Queue · {queueIndex + 1} of {selectedEntries.length}
                </p>
                <h4 className="font-display font-extrabold text-xl text-[#073C32] dark:text-white mt-0.5">
                  {currentQueueEntry.name}
                </h4>
                <p className="text-xs text-[#64748B]">
                  {currentQueueEntry.phone || 'No phone saved'} · {formatINRFromPaise(currentQueueEntry.amountPaise)} · {currentQueueEntry.ageDays}d old
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                aria-label="Close reminder queue"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F6F7F2] dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] dark:bg-[#243D35] overflow-hidden">
              <div
                className="h-full bg-[#059669] transition-all"
                style={{ width: `${((queueIndex + 1) / selectedEntries.length) * 100}%` }}
              />
            </div>

            <p className="rounded-2xl bg-[#F6F7F2] dark:bg-[#0E1C18] border border-[#E5E7EB] dark:border-[#243D35] p-4 text-sm leading-relaxed">
              {currentQueueMsg}
            </p>

            <div className="flex flex-wrap gap-2">
              <a
                href={queueSmsHref}
                onClick={() => markReminded(currentQueueEntry.id, currentQueueEntry.name, 'SMS')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#073C32] text-white text-xs font-bold hover:bg-[#059669]"
              >
                <MessageSquareText className="h-4 w-4 text-[#D8F69B]" />
                <span>Open SMS</span>
              </a>
              {queueWaHref && (
                <a
                  href={queueWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => markReminded(currentQueueEntry.id, currentQueueEntry.name, 'WhatsApp')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] text-white text-xs font-bold hover:bg-[#047857]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Open WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => handleCopy(currentQueueEntry.id, currentQueueEntry.name, currentQueueMsg)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] text-xs font-semibold"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB] dark:border-[#243D35]">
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
                    pushToast({ variant: 'success', title: 'Queue finished', description: `Reviewed all ${selectedEntries.length} reminder(s).` });
                  }
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#D8F69B] text-[#073C32] text-xs font-bold hover:bg-[#c8ee7a]"
              >
                <span>{queueIndex + 1 < selectedEntries.length ? 'Next Contact' : 'Done'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
