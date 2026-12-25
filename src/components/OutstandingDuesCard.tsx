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
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatINRFromPaise } from '../lib/utils';
import { speakText, stopSpeaking } from '../lib/speech';
import type { SupportedLanguage } from '../i18n';

type DuesTab = 'customers' | 'suppliers';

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
  kind: DuesTab,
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
  // Supplier payable notice
  if (lang === 'hi') {
    return `नमस्ते ${personName} जी, ${shopName} की ओर से संदेश: हमारे रिकॉर्ड में ₹${amt} बकाया दिख रहा है। भुगतान की पुष्टि व समय बता दें। धन्यवाद!`;
  }
  if (lang === 'te') {
    return `నమస్తే ${personName} గారు, ${shopName} నుండి సందేశం: మా లెక్క ప్రకారం ₹${amt} చెల్లించవలసి ఉంది. దయచేసి చెల్లింపు వివరాలను నిర్ధారించండి. ధన్యవాదాలు!`;
  }
  return `Namaste ${personName} ji, update from ${shopName}: our ledger shows Rs.${amt} pending payable to your account. Please share payment details/confirmation. Thank you!`;
}

export function OutstandingDuesCard() {
  const { workspace, language, pushToast } = useAppStore();
  const [tab, setTab] = useState<DuesTab>('customers');
  const [msgLang, setMsgLang] = useState<SupportedLanguage>(language);
  const [remindedIds, setRemindedIds] = useState<Record<string, string>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const pendingCustomers = useMemo(
    () =>
      workspace.customers
        .filter((c) => c.creditBalancePaise > 0)
        .sort((a, b) => b.creditBalancePaise - a.creditBalancePaise),
    [workspace.customers]
  );

  const pendingSuppliers = useMemo(
    () =>
      workspace.suppliers
        .filter((s) => s.outstandingPaise > 0)
        .sort((a, b) => b.outstandingPaise - a.outstandingPaise),
    [workspace.suppliers]
  );

  const totalReceivablePaise = useMemo(
    () => pendingCustomers.reduce((sum, c) => sum + c.creditBalancePaise, 0),
    [pendingCustomers]
  );

  const totalPayablePaise = useMemo(
    () => pendingSuppliers.reduce((sum, s) => sum + s.outstandingPaise, 0),
    [pendingSuppliers]
  );

  const netPositionPaise = totalReceivablePaise - totalPayablePaise;

  const activeList = tab === 'customers'
    ? pendingCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        amountPaise: c.creditBalancePaise,
      }))
    : pendingSuppliers.map((s) => ({
        id: s.id,
        name: s.name,
        phone: s.phone,
        amountPaise: s.outstandingPaise,
      }));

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
      pushToast({
        variant: 'success',
        title: 'Reminder SMS copied',
        description: `Paste to send to ${name}.`,
      });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Please copy manually.' });
    }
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

  return (
    <section className="rounded-3xl vv-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="font-display font-extrabold text-lg text-[#073C32] dark:text-white flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-[#059669]" />
            <span>Outstanding Dues &amp; SMS Reminders</span>
          </h3>
          <p className="text-xs text-[#64748B]">
            Track customer udhaar &amp; supplier payables with one-click payment reminder SMS triggers
          </p>
        </div>

        {/* Language selector for reminders */}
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#D1FAE5]/55 dark:bg-[#0D3D31]/70 border border-[#A7F3D0] dark:border-[#1B5748] p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#073C32] dark:text-[#D8F69B]">
            <span>To Receive (Customers)</span>
            <ArrowDownLeft className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-[#073C32] dark:text-white tabular-nums mt-1">
            {formatINRFromPaise(totalReceivablePaise)}
          </p>
          <p className="text-[11px] text-[#476058] dark:text-[#DCEBE6]">
            {pendingCustomers.length} customer{pendingCustomers.length === 1 ? '' : 's'} pending
          </p>
        </div>

        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <span>To Pay (Suppliers)</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
          <p className="font-mono font-extrabold text-xl text-amber-900 dark:text-amber-200 tabular-nums mt-1">
            {formatINRFromPaise(totalPayablePaise)}
          </p>
          <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
            {pendingSuppliers.length} supplier{pendingSuppliers.length === 1 ? '' : 's'} due
          </p>
        </div>

        <div className="rounded-2xl bg-[#F6F7F2] dark:bg-[#0E1C18] border border-[#E5E7EB] dark:border-[#243D35] p-3.5">
          <p className="text-[11px] font-semibold text-[#64748B]">Net Dues Position</p>
          <p className={`font-mono font-extrabold text-xl tabular-nums mt-1 ${netPositionPaise >= 0 ? 'text-[#059669]' : 'text-[#EF4444]'}`}>
            {netPositionPaise >= 0 ? '+' : ''}
            {formatINRFromPaise(netPositionPaise)}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {netPositionPaise >= 0 ? 'Net receivable balance' : 'Net payable balance'}
          </p>
        </div>
      </div>

      {/* Tabs + manage link */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F6F7F2] dark:bg-[#0E1C18] p-1 border border-[#E5E7EB] dark:border-[#243D35]">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'customers' ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Customers ({pendingCustomers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'suppliers' ? 'bg-[#073C32] text-[#D8F69B]' : 'text-[#64748B]'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Suppliers ({pendingSuppliers.length})</span>
          </button>
        </div>
        <Link
          to={tab === 'customers' ? '/customers' : '/suppliers'}
          className="text-xs font-bold text-[#059669] hover:underline"
        >
          Manage {tab === 'customers' ? 'customer udhaar' : 'supplier dues'} →
        </Link>
      </div>

      {/* List */}
      {activeList.length === 0 ? (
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
        <div className="divide-y divide-[#E5E7EB] dark:divide-[#243D35] max-h-96 overflow-y-auto pr-1">
          {activeList.map((entry) => {
            const reminderMsg = buildReminderText(tab, workspace.business.name, entry.name, entry.amountPaise, msgLang);
            const smsPhone = cleanPhoneForSms(entry.phone);
            const waPhone = cleanPhoneForWa(entry.phone);
            const smsHref = smsPhone
              ? `sms:${smsPhone}?body=${encodeURIComponent(reminderMsg)}`
              : `sms:?body=${encodeURIComponent(reminderMsg)}`;
            const waHref = waPhone
              ? `https://wa.me/${waPhone}?text=${encodeURIComponent(reminderMsg)}`
              : null;
            const statusNote = remindedIds[entry.id];

            return (
              <div key={entry.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-9 w-9 rounded-full bg-[#073C32] text-[#D8F69B] font-bold text-xs flex items-center justify-center shrink-0">
                    {entry.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display font-bold text-sm truncate text-[#102D25] dark:text-white">{entry.name}</p>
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
      )}
    </section>
  );
}
