import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Send, Mic, MicOff, Sparkles, PlusCircle, ArrowRight, Volume2, VolumeX } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { AudioWaveform } from '../components/AudioWaveform';
import { answerAssistantLocally } from '../lib/localFallbackAI';
import { detectLanguageFromText, speakText, stopSpeaking, type SpeechLang } from '../lib/speech';

const SUGGESTED_PROMPTS = [
  'How much profit did I make today?',
  'आज मेरी कितनी बिक्री और मुनाफ़ा हुआ?',
  'Which products should I order tomorrow?',
  'Which customers have pending payments?',
  'What are my expenses this month?',
  'ఈరోజు ఎంత లాభం వచ్చింది?',
  'Prepare a purchase order for biscuits.',
];

function renderCleanText(raw: string) {
  const cleaned = raw.replace(/^#{1,4}\s+/gm, '').replace(/^\*\s+/gm, '• ');
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={idx} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function AssistantPage() {
  const [searchParams] = useSearchParams();
  const { workspace, language, addAIMessage, clearAIConversation, pushToast } = useAppStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceReplyOn, setVoiceReplyOn] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [workspace.aiMessages.length, loading]);

  const playVoice = (text: string, lang: SpeechLang, msgId: string) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    const ok = speakText(text, lang, {
      onStart: () => setSpeakingMsgId(msgId),
      onEnd: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
    if (!ok) setSpeakingMsgId(null);
  };

  const sendMessage = async (opts?: { text?: string; audioBase64?: string; audioMimeType?: string }) => {
    const hasAudio = Boolean(opts?.audioBase64);
    const msg = (opts?.text ?? input).trim();
    if ((!msg && !hasAudio) || loading || inFlightRef.current) return;
    inFlightRef.current = true;
    setNotice(null);
    if (!hasAudio) setInput('');
    const detectedLang = msg ? detectLanguageFromText(msg, language) : language;
    if (!hasAudio) {
      addAIMessage({ role: 'user', content: msg, language: detectedLang });
    }
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 14_000);
    try {
      const res = await fetch('/api/gemini/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: msg || undefined,
          audioBase64: opts?.audioBase64,
          audioMimeType: opts?.audioMimeType,
          language: detectedLang,
          history: workspace.aiMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          context: {
            businessName: workspace.business.name,
            products: workspace.products,
            sales: workspace.sales,
            expenses: workspace.expenses,
            customers: workspace.customers,
            suppliers: workspace.suppliers,
            purchaseOrders: workspace.purchaseOrders,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (msg) {
          const fallback = answerAssistantLocally(workspace, msg, detectedLang);
          addAIMessage({
            role: 'assistant',
            content: fallback.reply,
            language: detectedLang,
            toolUsed: fallback.toolsUsed,
            chartData: fallback.chartData,
            actionCard: fallback.actionCard,
          });
          setNotice(
            data.code === 'MISSING_KEY'
              ? 'Answered instantly from your live shop records.'
              : 'Live AI is busy right now — answered instantly from your live shop records.'
          );
          if (voiceReplyOn) playVoice(fallback.reply, detectedLang, 'latest');
          return;
        }
        setNotice(data.error || 'Unable to process voice note right now. Please type your question.');
        return;
      }
      const replyLang: SpeechLang =
        data.detectedLanguage === 'hi' || data.detectedLanguage === 'te' || data.detectedLanguage === 'en'
          ? data.detectedLanguage
          : detectLanguageFromText(data.reply || '', detectedLang);
      if (hasAudio && data.transcript) {
        addAIMessage({ role: 'user', content: data.transcript, language: replyLang });
      }
      addAIMessage({
        role: 'assistant',
        content: data.reply,
        language: replyLang,
        toolUsed: data.toolsUsed,
        chartData: data.chartData,
        actionCard: data.actionCard,
      });
      if (voiceReplyOn && data.reply) {
        playVoice(data.reply, replyLang, 'latest');
      }
    } catch (err) {
      if (msg) {
        const fallback = answerAssistantLocally(workspace, msg, detectedLang);
        addAIMessage({
          role: 'assistant',
          content: fallback.reply,
          language: detectedLang,
          toolUsed: fallback.toolsUsed,
          chartData: fallback.chartData,
          actionCard: fallback.actionCard,
        });
        const timedOut = err instanceof DOMException && err.name === 'AbortError';
        setNotice(
          timedOut
            ? 'Live AI took too long — answered instantly from your live shop records.'
            : 'Offline mode — answered instantly from your live shop records.'
        );
        if (voiceReplyOn) playVoice(fallback.reply, detectedLang, 'latest');
      } else {
        setNotice('Voice request timed out or network failed. Please type your question.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  const recorder = useVoiceRecorder({
    language,
    onTranscript: (text) => setInput(text),
    onAudioCaptured: (audioBase64, audioMimeType, transcript) => {
      if (transcript?.trim()) {
        void sendMessage({ text: transcript.trim() });
      } else if (audioBase64) {
        void sendMessage({ audioBase64, audioMimeType });
      }
    },
    onError: (msg) => pushToast({ variant: 'warning', title: 'Voice input', description: msg }),
  });

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setInput(q);
  }, [searchParams]);

  return (
    <AppShell title="Vyapar Assistant">
      <div className="flex flex-col h-[calc(100vh-11rem)] min-h-[520px] max-w-4xl mx-auto rounded-3xl vv-card overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E9E4] dark:border-[#243D35] flex items-center justify-between vv-hero-surface text-white">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-white/15 text-[#D8F69B] flex items-center justify-center ring-1 ring-white/20">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm">Vyapar Assistant</h2>
              <p className="text-[11px] text-[#DCEBE6]">Grounded in live shop data · Instant smart fallback · Read-only</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !voiceReplyOn;
                setVoiceReplyOn(next);
                if (!next) {
                  stopSpeaking();
                  setSpeakingMsgId(null);
                }
              }}
              aria-label={voiceReplyOn ? 'Turn off spoken replies' : 'Turn on spoken replies'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                voiceReplyOn ? 'bg-[#D8F69B] text-[#073C32]' : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {voiceReplyOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{voiceReplyOn ? 'Voice On' : 'Voice Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setSpeakingMsgId(null);
                clearAIConversation();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#D8F69B] transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>New chat</span>
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {workspace.aiMessages.length === 0 ? (
            <div className="py-8 text-center space-y-5">
              <h3 className="font-display font-bold text-xl text-[#073C32] dark:text-white">
                Ask anything about {workspace.business.name}
              </h3>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                Every number comes directly from your confirmed sales, inventory, and expense records. Try asking in English, Telugu, or Hindi.
              </p>
              <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage({ text: p })}
                    className="px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] bg-[#F6F7F2] dark:bg-[#0E1C18] text-xs font-medium hover:border-[#059669] disabled:opacity-50 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            workspace.aiMessages.map((msg, idx) => {
              const isLatest = idx === workspace.aiMessages.length - 1;
              const isThisSpeaking = speakingMsgId === msg.id || (speakingMsgId === 'latest' && isLatest);
              return (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-[#073C32] text-white'
                      : 'bg-[#F6F7F2] dark:bg-[#0E1C18] text-[#102D25] dark:text-[#EDF4F1] border border-[#E5E7EB] dark:border-[#243D35]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{renderCleanText(msg.content)}</p>
                  {msg.role === 'assistant' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {msg.toolUsed && msg.toolUsed.length > 0 ? (
                        <p className="text-[11px] text-[#64748B]">Tools queried: {msg.toolUsed.join(', ')}</p>
                      ) : <span />}
                      <button
                        type="button"
                        onClick={() => {
                          if (isThisSpeaking) {
                            stopSpeaking();
                            setSpeakingMsgId(null);
                          } else {
                            playVoice(msg.content, msg.language ?? language, msg.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#073C32]/10 dark:bg-white/10 hover:bg-[#073C32]/20 dark:hover:bg-white/20 text-[11px] font-semibold text-[#073C32] dark:text-[#D8F69B] transition-colors"
                      >
                        {isThisSpeaking ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                        <span>{isThisSpeaking ? 'Stop' : 'Listen'}</span>
                      </button>
                    </div>
                  )}
                  {msg.chartData && msg.chartData.length > 0 && (
                    <div className="h-44 w-full min-w-[260px] pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={msg.chartData}>
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                          <Bar dataKey="value" fill="#059669" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  {msg.actionCard && (
                    <div className="rounded-xl bg-white dark:bg-[#13241F] border border-[#059669]/40 p-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold">{msg.actionCard.title}</p>
                        <p className="text-[11px] text-[#64748B]">{msg.actionCard.description}</p>
                      </div>
                      <Link
                        to={msg.actionCard.route}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#059669] text-white text-xs font-semibold whitespace-nowrap"
                      >
                        <span>{msg.actionCard.buttonLabel}</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
              );
            })
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-[#F6F7F2] dark:bg-[#0E1C18] text-xs text-[#64748B] flex items-center gap-2 border border-[#E5E7EB] dark:border-[#243D35]">
                <span className="h-2 w-2 rounded-full bg-[#059669] animate-pulse" />
                <span>Checking your business records...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-3.5 border-t border-[#E5E7EB] dark:border-[#243D35] space-y-2">
          {notice && <p className="text-[11px] font-medium text-[#059669] dark:text-[#A7F3D0] px-1">{notice}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={recorder.toggleRecording}
              aria-label="Voice input"
              className={`p-2.5 rounded-xl shrink-0 ${recorder.isRecording ? 'bg-[#EF4444] text-white' : 'bg-[#F6F7F2] dark:bg-white/10 text-[#073C32] dark:text-white'}`}
            >
              {recorder.isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            {recorder.isRecording && <AudioWaveform active bars={6} />}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English, Telugu, or Hindi..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[#059669]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-[#073C32] text-white text-sm font-semibold hover:bg-[#059669] disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
