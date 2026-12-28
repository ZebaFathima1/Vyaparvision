import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Search,
  Crown,
  ShoppingCart,
  Volume2,
  VolumeX,
  Copy,
  MessageCircle,
  Sparkles,
  Wallet,
  Calendar,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AudioWaveform } from '../components/AudioWaveform';
import { useAppStore } from '../store/useAppStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { buildCustomerMemory, findCustomerByQuery } from '../lib/intelligenceEngine';
import { detectLanguageFromText, speakText, stopSpeaking } from '../lib/speech';
import { formatINRFromPaise, formatISTDate } from '../lib/utils';
import type { SupportedLanguage } from '../i18n';

export function CustomerMemoryPage() {
  const navigate = useNavigate();
  const { workspace, language, pushToast } = useAppStore();

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(workspace.customers[0]?.id || '');
  const [msgMode, setMsgMode] = useState<'offer' | 'udhar'>('offer');
  const [msgLang, setMsgLang] = useState<SupportedLanguage>(language);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setMsgLang(language);
  }, [language]);

  useEffect(() => {
    if (!selectedId && workspace.customers[0]?.id) {
      setSelectedId(workspace.customers[0].id);
    }
  }, [selectedId, workspace.customers]);

  useEffect(() => () => stopSpeaking(), []);

  const allProfiles = useMemo(
    () =>
      workspace.customers
        .map((c) => buildCustomerMemory(workspace, c.id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .sort((a, b) => b.totalSpentPaise - a.totalSpentPaise || b.customer.creditBalancePaise - a.customer.creditBalancePaise),
    [workspace]
  );

  const activeProfile = useMemo(
    () => allProfiles.find((p) => p.customer.id === selectedId) || allProfiles[0] || null,
    [allProfiles, selectedId]
  );

  const speak = (text: string, lang: SupportedLanguage) => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(text, lang, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!ok) setSpeaking(false);
  };

  const runVoiceLookup = (text: string) => {
    setQuery(text);
    const matched = findCustomerByQuery(workspace.customers, text);
    const lang = detectLanguageFromText(text, language);
    if (!matched) {
      pushToast({
        variant: 'warning',
        title: 'Customer not matched',
        description: `Could not find a customer named in "${text}". Pick a customer card below.`,
      });
      return;
    }
    setSelectedId(matched.id);
    setMsgLang(lang);
    const profile = buildCustomerMemory(workspace, matched.id);
    if (profile) {
      speakText(profile.summarySpeech[lang], lang, {
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    }
  };

  const recorder = useVoiceRecorder({
    language,
    onTranscript: (text) => setQuery(text),
    onAudioCaptured: (_b64, _mime, transcript) => {
      if (transcript?.trim()) {
        runVoiceLookup(transcript.trim());
      }
    },
    onError: (msg) => pushToast({ variant: 'warning', title: 'Voice lookup', description: msg }),
  });

  const activeMessage = activeProfile ? activeProfile.messages[msgMode][msgLang] : '';
  const waHref = activeProfile?.customer.phone
    ? `https://wa.me/${activeProfile.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(activeMessage)}`
    : null;

  const handleCopy = async () => {
    if (!activeMessage) return;
    try {
      await navigator.clipboard.writeText(activeMessage);
      pushToast({ variant: 'success', title: 'Copied', description: 'Message ready to paste into WhatsApp or SMS.' });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Select the message text manually to copy.' });
    }
  };

  return (
    <AppShell title="Smart Customer Memory">
      <div className="space-y-6">
        {/* Hero voice search */}
        <section className="rounded-3xl vv-hero-surface text-white p-6 space-y-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-[#FBBF24] inline-flex items-center gap-1.5">
              <Crown className="h-4 w-4" />
              <span>VIP Memory Cards · Ask by Voice</span>
            </p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              "What does Ravi usually buy?"
            </h2>
            <p className="text-sm text-[#CBD5E1]">
              Ask in English, Hindi, or Telugu to recall any regular customer's usual basket, pending udhar, and send a personal WhatsApp offer in one tap.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) runVoiceLookup(query.trim());
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5"
          >
            <button
              type="button"
              onClick={recorder.toggleRecording}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm shrink-0 ${
                recorder.isRecording ? 'bg-[#EF4444] text-white' : 'bg-[#FBBF24] text-[#0E1322]'
              }`}
            >
              {recorder.isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{recorder.isRecording ? 'Stop' : 'Ask'}</span>
            </button>
            {recorder.isRecording && <AudioWaveform active bars={6} />}
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-[#CBD5E1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='Try: "What does Ravi usually buy?" or "रवि क्या खरीदता है?"'
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white/12 border border-white/20 text-sm text-white placeholder:text-[#CBD5E1]/70 focus:outline-none focus:ring-2 focus:ring-[#FBBF24]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#FBBF24] text-[#090D18] text-sm font-bold hover:bg-[#34D399]"
            >
              Recall
            </button>
          </form>
        </section>

        {allProfiles.length === 0 ? (
          <div className="vv-card rounded-3xl p-10 text-center space-y-2">
            <h3 className="font-display font-bold text-lg text-[#0E1322] dark:text-white">No customers added yet</h3>
            <p className="text-xs text-[#64748B]">Add your first customer on the Customers page to start building VIP Memory Cards.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Customer selector list */}
            <div className="lg:col-span-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] px-1">
                Customers ({allProfiles.length})
              </p>
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {allProfiles.map((p) => {
                  const isActive = activeProfile?.customer.id === p.customer.id;
                  return (
                    <button
                      key={p.customer.id}
                      type="button"
                      onClick={() => {
                        stopSpeaking();
                        setSpeaking(false);
                        setSelectedId(p.customer.id);
                      }}
                      className={`w-full text-left rounded-2xl border p-3.5 transition-all ${
                        isActive
                          ? 'bg-[#0E1322] text-white border-[#0E1322] shadow-md'
                          : 'vv-card border-[#E5E7EB] dark:border-[#252D42] hover:border-[#2553EB]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm truncate">{p.customer.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            p.tier === 'VIP'
                              ? 'bg-[#FBBF24] text-[#0E1322]'
                              : isActive
                                ? 'bg-white/15 text-white'
                                : 'bg-[#0E1322]/10 text-[#0E1322] dark:text-[#FBBF24]'
                          }`}
                        >
                          {p.tier}
                        </span>
                      </div>
                      <div className={`mt-1.5 flex items-center justify-between text-xs tabular-nums ${isActive ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                        <span>{p.orderCount} order(s) · {formatINRFromPaise(p.totalSpentPaise)}</span>
                        {p.customer.creditBalancePaise > 0 && (
                          <span className={isActive ? 'text-[#FDE68A] font-semibold' : 'text-[#EF4444] font-semibold'}>
                            Due {formatINRFromPaise(p.customer.creditBalancePaise)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active VIP Memory Card */}
            {activeProfile && (
              <div className="lg:col-span-8 space-y-5">
                <div className="vv-card rounded-3xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display font-extrabold text-2xl text-[#0E1322] dark:text-white">
                          {activeProfile.customer.name}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#FBBF24] text-[#0E1322] text-xs font-bold">
                          {activeProfile.tier} Card
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {activeProfile.customer.phone || 'No phone saved'}
                        {activeProfile.customer.address ? ` · ${activeProfile.customer.address}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speak(activeProfile.summarySpeech[msgLang], msgLang)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E1322]/10 dark:bg-white/10 text-xs font-bold text-[#0E1322] dark:text-[#FBBF24]"
                    >
                      {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      <span>{speaking ? 'Stop' : 'Read Summary'}</span>
                    </button>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] p-3">
                      <p className="text-[11px] text-[#64748B]">Lifetime Spend</p>
                      <p className="font-display font-extrabold text-lg tabular-nums mt-0.5">
                        {formatINRFromPaise(activeProfile.totalSpentPaise)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] p-3">
                      <p className="text-[11px] text-[#64748B]">Average Bill</p>
                      <p className="font-display font-extrabold text-lg tabular-nums mt-0.5">
                        {formatINRFromPaise(activeProfile.avgBillPaise)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] p-3">
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <Wallet className="h-3 w-3" /> Pending Udhar
                      </p>
                      <p className={`font-display font-extrabold text-lg tabular-nums mt-0.5 ${activeProfile.customer.creditBalancePaise > 0 ? 'text-[#EF4444]' : 'text-[#2553EB]'}`}>
                        {formatINRFromPaise(activeProfile.customer.creditBalancePaise)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] p-3">
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> Last Visit
                      </p>
                      <p className="font-display font-bold text-sm mt-1">
                        {activeProfile.lastVisitIso
                          ? formatISTDate(activeProfile.lastVisitIso, { day: 'numeric', month: 'short' })
                          : 'No bills yet'}
                      </p>
                    </div>
                  </div>

                  {/* Usual items */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display font-bold text-sm text-[#0E1322] dark:text-white">
                        Usually Buys (Memory)
                      </h4>
                      {activeProfile.repeatBasketCommand && (
                        <button
                          type="button"
                          onClick={() => navigate(`/counter?cmd=${encodeURIComponent(activeProfile.repeatBasketCommand)}`)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E1322] text-white text-xs font-bold hover:bg-[#2553EB]"
                        >
                          <ShoppingCart className="h-3.5 w-3.5 text-[#FBBF24]" />
                          <span>Send Repeat Basket to Counter</span>
                        </button>
                      )}
                    </div>

                    {activeProfile.topItems.length === 0 ? (
                      <p className="text-xs text-[#64748B] rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] p-4">
                        Once you record bills with {activeProfile.customer.name}, their favorite items and repeat quantities will appear automatically here.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeProfile.topItems.map((item) => (
                          <div
                            key={item.productId}
                            className="rounded-xl border border-[#E5E7EB] dark:border-[#252D42] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{item.productName}</p>
                              <p className="text-[11px] text-[#64748B]">
                                Usually {item.typicalQty} · Total bought: {item.totalQty}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-[#2553EB] tabular-nums whitespace-nowrap">
                              {formatINRFromPaise(item.unitPricePaise)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Personalized multilingual message composer */}
                <div className="vv-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display font-bold text-base text-[#0E1322] dark:text-white flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-[#2553EB]" /> Personalized Message Draft
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
                        <button
                          type="button"
                          onClick={() => setMsgMode('offer')}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold ${msgMode === 'offer' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'}`}
                        >
                          VIP Offer
                        </button>
                        <button
                          type="button"
                          onClick={() => setMsgMode('udhar')}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold ${msgMode === 'udhar' ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'}`}
                        >
                          Udhar Reminder
                        </button>
                      </div>
                      <div className="inline-flex rounded-lg bg-[#F5F6F8] dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
                        {(['en', 'hi', 'te'] as const).map((lc) => (
                          <button
                            key={lc}
                            type="button"
                            onClick={() => setMsgLang(lc)}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold ${msgLang === lc ? 'bg-[#2553EB] text-white' : 'text-[#64748B]'}`}
                          >
                            {lc === 'en' ? 'EN' : lc === 'hi' ? 'हिन्दी' : 'తెలుగు'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <p className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E5E7EB] dark:border-[#252D42] p-4 text-sm leading-relaxed">
                    {activeMessage}
                  </p>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => speak(activeMessage, msgLang)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E1322]/10 dark:bg-white/10 text-xs font-bold text-[#0E1322] dark:text-[#FBBF24]"
                    >
                      {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] text-xs font-bold hover:bg-[#F5F6F8] dark:hover:bg-white/10"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Text
                    </button>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2553EB] text-white text-xs font-bold hover:bg-[#047857]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Send on WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
