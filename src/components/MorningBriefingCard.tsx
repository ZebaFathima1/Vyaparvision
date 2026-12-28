import { useEffect, useMemo, useState } from 'react';
import { Radio, Play, Square, Sparkles, RefreshCw } from 'lucide-react';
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
    <section className="rounded-xl vv-card overflow-hidden border border-[#E2E5EC] dark:border-[#222A3D]">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left radio player deck */}
        <div className="lg:col-span-9 p-5 sm:p-6 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-[#0E1322] dark:bg-[#FBBF24] text-[#FBBF24] dark:text-[#090D18] flex items-center justify-center shrink-0">
                <Radio className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-[17px] text-[#0E1322] dark:text-white leading-tight">
                  Morning Shop Briefing
                </h2>
                <p className="text-xs text-[#64748B]">
                  30-second audio update · Read directly from your live ledger
                </p>
              </div>
            </div>

            <div className="inline-flex items-center rounded-lg bg-[#F5F6F8] dark:bg-[#090B10] p-0.5 border border-[#E2E5EC] dark:border-[#222A3D]">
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
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    briefLang === opt.code
                      ? 'bg-[#0E1322] text-white dark:bg-[#FBBF24] dark:text-[#090D18]'
                      : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-relaxed bg-[#F8FAFC] dark:bg-[#0D111A] border border-[#E2E5EC] dark:border-[#1E2536] rounded-lg px-4 py-3">
            {activeScript}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2553EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] hover:border-[#2553EB] text-xs font-semibold text-[#0E1322] dark:text-[#F1F5F9] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {loadingAI ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#D97706] dark:text-[#FBBF24]" />}
              <span>{aiScript[briefLang] ? 'Rewrite with AI' : 'Fresh AI Host Script'}</span>
            </button>

            {playing && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#DBEAFE] dark:bg-[#162038]">
                <AudioWaveform active bars={8} />
                <span className="text-[11px] font-semibold text-[#1E40AF] dark:text-[#93C5FD]">On Air</span>
              </div>
            )}
          </div>
        </div>

        {/* Right summary column separated by hairline */}
        <div className="lg:col-span-3 bg-[#0E1322] text-white border-t lg:border-t-0 lg:border-l border-[#1F2942] grid grid-cols-3 lg:grid-cols-1 divide-x lg:divide-x-0 lg:divide-y divide-white/10">
          <div className="p-4 flex flex-col justify-center">
            <span className="text-[11px] text-[#94A3B8]">Gross profit</span>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums text-[#FBBF24] mt-0.5">
              ₹{localBrief.stats.profitRupees.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-4 flex flex-col justify-center">
            <span className="text-[11px] text-[#94A3B8]">Udhaar due</span>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums text-white mt-0.5">
              ₹{localBrief.stats.pendingCreditRupees.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-4 flex flex-col justify-center">
            <span className="text-[11px] text-[#94A3B8]">Leaks found</span>
            <p className="font-display font-extrabold text-base sm:text-lg tabular-nums text-[#60A5FA] mt-0.5">
              {localBrief.stats.leakCount}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
