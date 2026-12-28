import { useEffect, useMemo, useState } from 'react';
import { Radio, Play, Square, Sparkles, RefreshCw, AlertTriangle, TrendingUp, Wallet } from 'lucide-react';
import { AudioWaveform } from './AudioWaveform';
import { useAppStore } from '../store/useAppStore';
import { buildLocalMorningBriefing } from '../lib/intelligenceEngine';
import { speakNaturalAsync, stopSpeaking } from '../lib/speech';
import type { SupportedLanguage } from '../i18n';

const LANG_OPTIONS: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'te', label: 'తెలుగు' },
];

export function MorningBriefingCard() {
  const { workspace, language, pushToast } = useAppStore();
  const [briefLang, setBriefLang] = useState<SupportedLanguage>(language);
  const [playing, setPlaying] = useState(false);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiScript, setAiScript] = useState<Record<string, string>>({});

  useEffect(() => {
    setBriefLang(language);
  }, [language]);

  useEffect(() => () => stopSpeaking(), []);

  const localBrief = useMemo(
    () => buildLocalMorningBriefing(workspace, briefLang),
    [workspace, briefLang]
  );

  const activeScript = aiScript[briefLang] || localBrief.script;

  const handleTogglePlay = async () => {
    if (playing || loadingVoice) {
      stopSpeaking();
      setLoadingVoice(false);
      setPlaying(false);
      return;
    }
    const style =
      briefLang === 'hi'
        ? 'Warm, energetic Indian morning radio host speaking clear Hindi'
        : briefLang === 'te'
          ? 'Warm, energetic Indian morning radio host speaking clear Telugu'
          : 'Warm, energetic Indian morning radio host speaking clear English';

    await speakNaturalAsync(activeScript, briefLang, {
      preferCloud: true,
      style,
      onLoading: (busy) => setLoadingVoice(busy),
      onStart: () => setPlaying(true),
      onEnd: () => {
        setLoadingVoice(false);
        setPlaying(false);
      },
      onError: (reason) => {
        setLoadingVoice(false);
        setPlaying(false);
        pushToast({
          variant: 'warning',
          title: 'Voice playback unavailable',
          description: reason || 'Could not generate voice audio right now. Please try again.',
        });
      },
    });
  };

  const handleRefreshAI = async () => {
    if (loadingAI) return;
    stopSpeaking();
    setPlaying(false);
    setLoadingAI(true);
    try {
      const res = await fetch('/api/gemini/morning-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: workspace.business.name,
          language: briefLang,
          stats: localBrief.stats,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.script) {
        pushToast({
          variant: 'warning',
          title: 'Using instant briefing',
          description: data.error || 'AI radio writer is busy — playing your live local briefing instead.',
        });
        return;
      }
      setAiScript((prev) => ({ ...prev, [briefLang]: data.script }));
      await speakNaturalAsync(data.script, briefLang, {
        preferCloud: true,
        onLoading: (busy) => setLoadingVoice(busy),
        onStart: () => setPlaying(true),
        onEnd: () => {
          setLoadingVoice(false);
          setPlaying(false);
        },
        onError: () => {
          setLoadingVoice(false);
          setPlaying(false);
        },
      });
    } catch {
      pushToast({
        variant: 'warning',
        title: 'Offline briefing ready',
        description: 'Could not reach Gemini — your instant local briefing is ready to play.',
      });
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <section className="rounded-3xl vv-hero-surface text-white p-5 sm:p-6 shadow-lg overflow-hidden relative">
      <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#D8F69B]/10 blur-2xl pointer-events-none" />
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-5">
        {/* Left radio control */}
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-[#D8F69B] text-[#073C32] flex items-center justify-center shrink-0">
                <Radio className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-base sm:text-lg leading-tight">
                  Morning Shop Briefing
                </h2>
                <p className="text-[11.5px] text-[#DCEBE6]">
                  30-second radio update · Spoken directly from your live ledger
                </p>
              </div>
            </div>

            <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5 border border-white/15">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setLoadingVoice(false);
                    setPlaying(false);
                    setBriefLang(opt.code);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    briefLang === opt.code
                      ? 'bg-[#D8F69B] text-[#073C32]'
                      : 'text-[#DCEBE6] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-[#EAF5F1] leading-relaxed bg-black/15 border border-white/10 rounded-2xl px-4 py-3">
            {activeScript}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D8F69B] text-[#073C32] text-sm font-bold hover:bg-[#c9ee7e] transition-colors"
            >
              {loadingVoice ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : playing ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>
                {loadingVoice
                  ? briefLang === 'hi'
                    ? 'आवाज़ तैयार हो रही है...'
                    : briefLang === 'te'
                      ? 'వాయిస్ సిద్ధమవుతోంది...'
                      : 'Preparing voice...'
                  : playing
                    ? 'Stop Briefing'
                    : 'Play Morning Briefing'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRefreshAI}
              disabled={loadingAI}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              {loadingAI ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#D8F69B]" />}
              <span>{aiScript[briefLang] ? 'Rewrite with AI' : 'Fresh AI Host Script'}</span>
            </button>

            {playing && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10">
                <AudioWaveform active bars={8} />
                <span className="text-[11px] font-semibold text-[#D8F69B]">On Air</span>
              </div>
            )}
          </div>
        </div>

        {/* Right live headline chips */}
        <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5 lg:w-56 shrink-0">
          <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-[#DCEBE6]">
              <TrendingUp className="h-3.5 w-3.5 text-[#D8F69B]" />
              <span>Gross Profit</span>
            </div>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums mt-0.5">
              ₹{localBrief.stats.profitRupees.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-[#DCEBE6]">
              <Wallet className="h-3.5 w-3.5 text-[#D8F69B]" />
              <span>Udhar Due</span>
            </div>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums mt-0.5">
              ₹{localBrief.stats.pendingCreditRupees.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-[#DCEBE6]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#FDE68A]" />
              <span>Leaks Found</span>
            </div>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums mt-0.5">
              {localBrief.stats.leakCount}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
