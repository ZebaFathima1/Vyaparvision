import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Send, Mic, MicOff, Sparkles, PlusCircle, ArrowRight } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAppStore } from '../store/useAppStore';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { AudioWaveform } from '../components/AudioWaveform';

const SUGGESTED_PROMPTS = [
  'How much profit did I make today?',
  'Which products should I order tomorrow?',
  'Which customers have pending payments?',
  'What are my expenses this month?',
  'ఈరోజు ఎంత లాభం వచ్చింది?',
  'Prepare a purchase order for biscuits.',
];

export function AssistantPage() {
  const [searchParams] = useSearchParams();
  const { workspace, language, addAIMessage, clearAIConversation, pushToast } = useAppStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorder = useVoiceRecorder({
    language,
    onTranscript: (text) => setInput(text),
    onError: (msg) => pushToast({ variant: 'warning', title: 'Voice input', description: msg }),
  });

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setInput(q);
  }, [searchParams]);

  const sendMessage = async (textToSend?: string) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || loading) return;
    setError(null);
    setInput('');
    addAIMessage({ role: 'user', content: msg, language });
    setLoading(true);
    try {
      const res = await fetch('/api/gemini/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          language,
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
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to reach Vyapar Assistant.');
        addAIMessage({
          role: 'assistant',
          content: data.error || 'Gemini API is currently unavailable. Please configure GEMINI_API_KEY in Settings > Secrets.',
          language,
        });
        return;
      }
      addAIMessage({
        role: 'assistant',
        content: data.reply,
        language,
        toolUsed: data.toolsUsed,
        chartData: data.chartData,
        actionCard: data.actionCard,
      });
    } catch {
      setError('Network error while contacting Vyapar Assistant.');
    } finally {
      setLoading(false);
    }
  };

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
              <p className="text-[11px] text-[#DCEBE6]">Grounded Gemini function calling · Read-only until you confirm</p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearAIConversation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#D8F69B] transition-colors"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>New chat</span>
          </button>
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
                    onClick={() => sendMessage(p)}
                    className="px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#243D35] bg-[#F6F7F2] dark:bg-[#0E1C18] text-xs font-medium hover:border-[#059669] transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            workspace.aiMessages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-[#073C32] text-white'
                      : 'bg-[#F6F7F2] dark:bg-[#0E1C18] text-[#102D25] dark:text-[#EDF4F1] border border-[#E5E7EB] dark:border-[#243D35]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.toolUsed && msg.toolUsed.length > 0 && (
                    <p className="text-[11px] text-[#64748B]">Tools queried: {msg.toolUsed.join(', ')}</p>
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
            ))
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-[#F6F7F2] dark:bg-[#0E1C18] text-xs text-[#64748B]">
                Querying business records and preparing answer...
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="p-3.5 border-t border-[#E5E7EB] dark:border-[#243D35] space-y-2">
          {error && <p className="text-xs text-[#EF4444] px-1">{error}</p>}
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
