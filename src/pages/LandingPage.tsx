import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Mic,
  ScanLine,
  BarChart3,
  Zap,
  ChevronDown,
  ShieldCheck,
  Check,
  ArrowRight,
  Globe,
  FileSpreadsheet,
  AlertTriangle,
  PackageCheck,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AudioWaveform } from '../components/AudioWaveform';
import { Floating3D, Reveal3D, Tilt3D } from '../components/Motion3D';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../lib/utils';
import type { SupportedLanguage } from '../i18n';

const HERO_IMG = '/src/assets/images/hero_kirana_store_1798196542527.jpg';
const INVOICE_IMG = '/src/assets/images/invoice_scan_visual_1798196544322.jpg';

const PILLARS = [
  {
    id: 'see',
    label: '01. See',
    title: 'Scan paper bills in seconds',
    description:
      'Photograph handwritten or printed wholesaler invoices in JPG, PNG, or PDF. Structured line items, quantities, and purchase prices are extracted for your review before inventory changes.',
    exampleLabel: 'Extracted from Invoice VV-028',
    exampleRows: [
      { name: 'Rice', detail: '20 units × ₹50', value: '₹1,000' },
      { name: 'Biscuits', detail: '30 packets × ₹16', value: '₹480' },
      { name: 'Cooking oil', detail: '10 units × ₹120', value: '₹1,200' },
    ],
    total: '₹2,680',
    icon: ScanLine,
  },
  {
    id: 'speak',
    label: '02. Speak',
    title: 'Record sales in your language',
    description:
      'Speak naturally in English, Telugu, or Hindi. Change quantities mid-conversation without creating duplicate bills. Nothing is written to your ledger until you confirm.',
    exampleLabel: 'Structured draft ready to confirm',
    exampleRows: [
      { name: 'Intent', detail: 'record_sale', value: 'Confirmed' },
      { name: 'Product', detail: 'Biscuits (₹20/packet)', value: '5 → 7' },
      { name: 'Gross profit', detail: '₹20 sell − ₹16 cost', value: '₹28' },
    ],
    total: '₹140',
    icon: Mic,
  },
  {
    id: 'understand',
    label: '03. Understand',
    title: 'Know your real margins & cash',
    description:
      'Keep inventory purchases separate from operating expenses like electricity or rent. Every chart and AI explanation cites exact paise-level figures from your ledger.',
    exampleLabel: 'Real-time business snapshot',
    exampleRows: [
      { name: 'Revenue', detail: 'Confirmed sales only', value: '₹140' },
      { name: 'Cost of goods sold', detail: 'Weighted avg cost', value: '₹112' },
      { name: 'Inventory value', detail: 'Remaining stock', value: '₹2,568' },
    ],
    total: '20% margin',
    icon: BarChart3,
  },
  {
    id: 'act',
    label: '04. Act',
    title: 'Draft smart supplier orders',
    description:
      'When stock drops to or below your reorder threshold, VyaparVision AI calculates the exact quantity needed to hit your target stock and prepares a supplier purchase order draft.',
    exampleLabel: 'Replenishment suggestion',
    exampleRows: [
      { name: 'Current stock', detail: 'Biscuits (threshold: 25)', value: '25' },
      { name: 'Target stock', detail: 'Desired shelf level', value: '50' },
      { name: 'Order quantity', detail: '₹16 last purchase cost', value: '25 packets' },
    ],
    total: '₹400 est.',
    icon: Zap,
  },
];

const VOICE_EXAMPLES: Record<SupportedLanguage, { langName: string; quote: string; parsed: string }> = {
  en: {
    langName: 'English',
    quote: 'I sold five biscuit packets at twenty rupees each.',
    parsed: '{ "intent": "record_sale", "product": "Biscuits", "quantity": 5, "unitPrice": 20, "currency": "INR" }',
  },
  te: {
    langName: 'తెలుగు (Telugu)',
    quote: 'ఐదు బిస్కెట్ ప్యాకెట్లు ఒక్కొక్కటి ఇరవై రూపాయలకు అమ్మాను.',
    parsed: '{ "intent": "record_sale", "product": "Biscuits", "quantity": 5, "unitPrice": 20, "currency": "INR" }',
  },
  hi: {
    langName: 'हिन्दी (Hindi)',
    quote: 'मैंने बिस्कुट के पाँच पैकेट बीस रुपये प्रति पैकेट के हिसाब से बेचे।',
    parsed: '{ "intent": "record_sale", "product": "Biscuits", "quantity": 5, "unitPrice": 20, "currency": "INR" }',
  },
};

const FAQS = [
  {
    q: 'Does VyaparVision AI modify my inventory automatically when I scan a bill or speak?',
    a: 'Never. Every invoice extraction, voice command, and purchase order draft opens in an editable confirmation screen first. Inventory and ledger balances change only after you explicitly confirm.',
  },
  {
    q: 'Which languages are supported?',
    a: 'The interface, Smart Counter voice commands, and Vyapar Assistant support English, Telugu (తెలుగు), and Hindi (हिन्दी) with full Unicode font rendering.',
  },
  {
    q: 'What happens if I accidentally enter total price instead of unit price?',
    a: 'Smart Mistake Detection checks every bill against your purchase costs and stock counts. For example, entering 5 biscuit packets for ₹20 total (below the ₹16 cost per packet) triggers a ₹60 gross loss warning and lets you correct it in one click.',
  },
  {
    q: 'How is my shop data isolated and protected?',
    a: 'VyaparVision AI is architected for Supabase PostgreSQL with Row Level Security (RLS) on every table, integer-paise money arithmetic, private storage buckets for invoices, and server-side Gemini API execution so keys never touch the browser.',
  },
  {
    q: 'Can I test the complete workflow before connecting Supabase?',
    a: 'Yes. Use "Explore Interactive Demo" to launch an isolated local demo workspace with sample invoice VV-028, Smart Counter, Mistake Detection, Smart Restocking, and reports right in your browser.',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { enterDemoWorkspace, setLanguage } = useAppStore();
  const [activePillar, setActivePillar] = useState(PILLARS[0].id);
  const [voiceLang, setVoiceLang] = useState<SupportedLanguage>('en');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const currentPillar = PILLARS.find((p) => p.id === activePillar) || PILLARS[0];

  const handleExploreDemo = () => {
    enterDemoWorkspace(true);
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F2] text-[#102D25]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#F6F7F2]/95 backdrop-blur border-b border-[#E5E7EB]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-5 h-16 flex items-center justify-between gap-3 sm:gap-5 lg:gap-6">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <span className="sm:hidden"><BrandLogo size="sm" compact /></span>
            <span className="hidden sm:inline-flex"><BrandLogo /></span>
          </Link>
          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-medium text-[#476058]">
            <a href="#features" className="hover:text-[#073C32] transition-colors whitespace-nowrap shrink-0">Features</a>
            <a href="#how-it-works" className="hover:text-[#073C32] transition-colors whitespace-nowrap shrink-0">How It Works</a>
            <a href="#capabilities" className="hover:text-[#073C32] transition-colors whitespace-nowrap shrink-0">AI Capabilities</a>
            <a href="#languages" className="hover:text-[#073C32] transition-colors whitespace-nowrap shrink-0">Languages</a>
            <a href="#faq" className="hover:text-[#073C32] transition-colors whitespace-nowrap shrink-0">FAQ</a>
          </nav>
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <Link to="/login" className="text-xs sm:text-sm font-semibold text-[#102D25] hover:text-[#059669] whitespace-nowrap shrink-0">
              Login
            </Link>
            <Link
              to="/signup"
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#073C32] text-white text-xs sm:text-sm font-semibold hover:bg-[#059669] transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-[1240px] mx-auto px-5 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <Reveal3D immediate className="lg:col-span-6">
            <div className="space-y-6">
              <h1 className="font-display font-extrabold text-[clamp(2.5rem,5vw,4rem)] leading-[1.06] tracking-tight text-[#073C32] text-balance">
                Run Your Shop.
                <br />
                <span className="text-[#059669]">Simply by Speaking.</span>
              </h1>
              <p className="text-[16px] lg:text-[17px] leading-relaxed text-[#476058] max-w-xl">
                Scan invoices, record sales, manage inventory and understand your business in your own language with an intelligent AI-powered business assistant.
              </p>
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#073C32] text-white text-sm font-semibold hover:bg-[#059669] shadow-md hover:shadow-lg transition-all whitespace-nowrap"
                >
                  <span>Get Started Free</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleExploreDemo}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[#CBD5D0] bg-white text-[#073C32] text-sm font-semibold hover:border-[#059669] shadow-sm transition-all whitespace-nowrap"
                >
                  Explore Interactive Demo
                </button>
              </div>
              <p className="text-xs text-[#64748B] pt-1">
                Built for Indian kirana stores · English, Telugu &amp; Hindi · Confirmation before every ledger write
              </p>
            </div>
          </Reveal3D>

          <div className="lg:col-span-6 space-y-4">
            <Reveal3D immediate delay={0.08}>
              <Floating3D>
                <Tilt3D maxTilt={6} className="rounded-3xl">
                  <div className="rounded-3xl overflow-hidden bg-[#ECEFE6] border border-[#DDE3D8] shadow-2xl aspect-[4/3]">
                    <img
                      src={HERO_IMG}
                      alt="Miniature 3D Indian kirana grocery store illustration with emerald-green storefront, rice sacks, vegetable baskets, and delivery scooter"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </Tilt3D>
              </Floating3D>
            </Reveal3D>

            {/* Clean voice command preview bar docked neatly below the 3D diorama */}
            <Reveal3D immediate delay={0.18}>
              <Tilt3D maxTilt={3.5} className="rounded-2xl">
                <div className="vv-hero-surface text-white rounded-2xl p-4 shadow-xl border border-[#0D5245] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-[#10B981] text-[#052C25] flex items-center justify-center shrink-0">
                      <Mic className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[#D8F69B] font-medium">Voice draft ready to confirm</p>
                      <p className="text-sm font-semibold truncate">“5 biscuit packets at ₹20 each”</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <AudioWaveform active light bars={8} />
                    <div className="text-right tabular-nums">
                      <p className="text-xs text-[#A7C4BB]">Total</p>
                      <p className="text-sm font-bold text-[#D8F69B]">₹100 · +₹20</p>
                    </div>
                  </div>
                </div>
              </Tilt3D>
            </Reveal3D>
          </div>
        </div>
      </section>

      {/* Challenges Section */}
      <section id="features" className="bg-white border-y border-[#E5E7EB]">
        <div className="max-w-[1240px] mx-auto px-5 py-16">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#059669] mb-2">Everyday reality at the counter</p>
            <h2 className="font-display font-bold text-3xl text-[#073C32] tracking-tight">
              Built around how Indian small shops actually run
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Reveal3D delay={0}>
              <Tilt3D maxTilt={4} className="h-full rounded-2xl">
                <div className="h-full p-6 rounded-2xl vv-card space-y-2.5">
                  <FileSpreadsheet className="h-6 w-6 text-[#059669]" />
                  <h3 className="font-display font-bold text-lg text-[#073C32]">Stack of paper bills</h3>
                  <p className="text-sm text-[#476058] leading-relaxed">
                    Wholesaler invoices arrive handwritten or printed. Re-typing every line item manually eats hours each evening and introduces pricing errors.
                  </p>
                </div>
              </Tilt3D>
            </Reveal3D>
            <Reveal3D delay={0.08}>
              <Tilt3D maxTilt={4} className="h-full rounded-2xl">
                <div className="h-full p-6 rounded-2xl vv-card space-y-2.5">
                  <AlertTriangle className="h-6 w-6 text-[#F59E0B]" />
                  <h3 className="font-display font-bold text-lg text-[#073C32]">Busy rush-hour billing</h3>
                  <p className="text-sm text-[#476058] leading-relaxed">
                    When five customers wait together, speaking a quick sale in Telugu, Hindi, or English beats searching tiny dropdown menus.
                  </p>
                </div>
              </Tilt3D>
            </Reveal3D>
            <Reveal3D delay={0.16}>
              <Tilt3D maxTilt={4} className="h-full rounded-2xl">
                <div className="h-full p-6 rounded-2xl vv-card space-y-2.5">
                  <PackageCheck className="h-6 w-6 text-[#059669]" />
                  <h3 className="font-display font-bold text-lg text-[#073C32]">Unseen profit leaks</h3>
                  <p className="text-sm text-[#476058] leading-relaxed">
                    Mixing inventory purchases with shop rent obscures true profit. Separate ledgers, weighted-average costs, and restock alerts make margins clear.
                  </p>
                </div>
              </Tilt3D>
            </Reveal3D>
          </div>
        </div>
      </section>

      {/* Four Interactive Product Pillars */}
      <section id="how-it-works" className="max-w-[1240px] mx-auto px-5 py-16">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-semibold text-[#059669] mb-2">Four product pillars</p>
          <h2 className="font-display font-bold text-3xl text-[#073C32] tracking-tight">
            See. Speak. Understand. Act.
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 mb-6" role="tablist" aria-label="Product pillars">
          {PILLARS.map((p) => {
            const active = p.id === activePillar;
            return (
              <button
                key={p.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActivePillar(p.id)}
                className={cn(
                  'px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[#073C32] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#476058] hover:border-[#059669]'
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="vv-perspective">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPillar.id}
              initial={{ opacity: 0, rotateX: 10, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, rotateX: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, rotateX: -8, y: -10, scale: 0.985 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch vv-card rounded-3xl p-6 lg:p-10"
            >
              <div className="lg:col-span-6 flex flex-col justify-center space-y-4">
                <currentPillar.icon className="h-8 w-8 text-[#059669]" />
                <h3 className="font-display font-bold text-2xl text-[#073C32]">{currentPillar.title}</h3>
                <p className="text-[15px] leading-relaxed text-[#476058]">{currentPillar.description}</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleExploreDemo}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#059669] hover:text-[#073C32]"
                  >
                    <span>Try it in the demo workspace</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <Tilt3D maxTilt={4} className="lg:col-span-6 rounded-2xl">
                <div className="h-full rounded-2xl vv-hero-surface text-white p-6 flex flex-col justify-between shadow-lg">
                  <div>
                    <p className="text-xs font-medium text-[#D8F69B] mb-4">{currentPillar.exampleLabel}</p>
                    <div className="divide-y divide-white/10">
                      {currentPillar.exampleRows.map((r) => (
                        <div key={r.name} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-semibold">{r.name}</p>
                            <p className="text-xs text-[#A7C4BB]">{r.detail}</p>
                          </div>
                          <p className="text-sm font-mono font-semibold tabular-nums text-[#D8F69B]">{r.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between">
                    <span className="text-xs text-[#A7C4BB]">Deterministic summary</span>
                    <span className="text-lg font-display font-bold tabular-nums">{currentPillar.total}</span>
                  </div>
                </div>
              </Tilt3D>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* Invoice Scanning Showcase */}
      <section id="capabilities" className="bg-white border-y border-[#E5E7EB]">
        <div className="max-w-[1240px] mx-auto px-5 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <Reveal3D className="lg:col-span-6">
            <Tilt3D maxTilt={6} className="rounded-3xl">
              <div className="rounded-3xl overflow-hidden border border-[#E5E7EB] shadow-xl aspect-[4/3]">
                <img
                  src={INVOICE_IMG}
                  alt="Wholesale grocery invoice beside rice pouch and biscuit packets on limestone surface"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </Tilt3D>
          </Reveal3D>
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-[#059669]">Multimodal Invoice Scanner</p>
            <h2 className="font-display font-bold text-3xl text-[#073C32] tracking-tight">
              Upload an invoice photo or PDF. Review before updating stock.
            </h2>
            <p className="text-[15px] text-[#476058] leading-relaxed">
              VyaparVision AI reads supplier name, invoice number, date, quantities, units, purchase costs, and taxes through Gemini on the server. Every line total is recalculated mathematically and checked for duplicate invoice numbers before stock is updated.
            </p>
            <ul className="space-y-2.5 text-sm text-[#102D25]">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#059669] mt-0.5 shrink-0" />
                <span>Duplicate prevention using business ID, supplier, and invoice number</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#059669] mt-0.5 shrink-0" />
                <span>Weighted average inventory cost updated automatically across purchase lots</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#059669] mt-0.5 shrink-0" />
                <span>Dedicated Customer Display mode hides purchase costs and profit margins</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Multilingual Voice Showcase */}
      <section id="languages" className="max-w-[1240px] mx-auto px-5 py-16">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-semibold text-[#059669] mb-2">Multilingual by design</p>
          <h2 className="font-display font-bold text-3xl text-[#073C32] tracking-tight">
            Speak naturally in English, Telugu, or Hindi
          </h2>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-3xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(['en', 'te', 'hi'] as SupportedLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setVoiceLang(code);
                  setLanguage(code);
                }}
                className={cn(
                  'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors',
                  voiceLang === code
                    ? 'bg-[#D1FAE5] text-[#073C32]'
                    : 'bg-[#F6F7F2] text-[#476058] hover:bg-[#E7EDE8]'
                )}
              >
                <Globe className="h-4 w-4" />
                <span>{VOICE_EXAMPLES[code].langName}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="p-6 rounded-2xl bg-[#F6F7F2] border border-[#E5E7EB] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#059669]">Spoken command</span>
                <AudioWaveform active bars={10} />
              </div>
              <p className="text-xl font-display font-semibold text-[#073C32] leading-snug">
                “{VOICE_EXAMPLES[voiceLang].quote}”
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-[#073C32] text-[#D8F69B] font-mono text-xs sm:text-[13px] leading-relaxed overflow-x-auto">
              <p className="text-[#A7C4BB] font-sans text-xs mb-2">Validated JSON draft</p>
              <pre className="whitespace-pre-wrap break-words">{VOICE_EXAMPLES[voiceLang].parsed}</pre>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Responsible AI */}
      <section className="vv-hero-surface text-white">
        <div className="max-w-[1240px] mx-auto px-5 py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <ShieldCheck className="h-9 w-9 text-[#D8F69B]" />
            <h2 className="font-display font-bold text-3xl tracking-tight">
              Responsible AI &amp; tenant isolation
            </h2>
            <p className="text-sm text-[#DCEBE6] leading-relaxed">
              Your business finances require deterministic accuracy, never guesses.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div className="p-5 rounded-2xl bg-white/8 border border-white/10 space-y-1.5">
              <h3 className="font-semibold text-[#D8F69B]">Confirmation required</h3>
              <p className="text-[#DCEBE6] text-xs leading-relaxed">
                Gemini parses intent and drafts bills, while stock deductions and purchases execute only after explicit owner confirmation.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white/8 border border-white/10 space-y-1.5">
              <h3 className="font-semibold text-[#D8F69B]">Integer-paise arithmetic</h3>
              <p className="text-[#DCEBE6] text-xs leading-relaxed">
                All currency calculations run in deterministic code using integer paise — never floating-point guesswork or LLM math.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white/8 border border-white/10 space-y-1.5">
              <h3 className="font-semibold text-[#D8F69B]">Server-side AI keys</h3>
              <p className="text-[#DCEBE6] text-xs leading-relaxed">
                Gemini API requests run exclusively on the Node.js backend. Uploaded invoices are treated as untrusted data.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white/8 border border-white/10 space-y-1.5">
              <h3 className="font-semibold text-[#D8F69B]">Row Level Security</h3>
              <p className="text-[#DCEBE6] text-xs leading-relaxed">
                Included Supabase PostgreSQL migrations enforce business-level data isolation and separate owner vs cashier permissions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-[900px] mx-auto px-5 py-16">
        <h2 className="font-display font-bold text-3xl text-[#073C32] tracking-tight text-center mb-8">
          Frequently asked questions
        </h2>
        <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] bg-white rounded-2xl px-6">
          {FAQS.map((item, idx) => {
            const open = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  aria-expanded={open}
                  className="w-full flex items-center justify-between gap-4 text-left"
                >
                  <span className="font-semibold text-[15px] text-[#073C32]">{item.q}</span>
                  <ChevronDown className={cn('h-4 w-4 text-[#64748B] shrink-0 transition-transform', open && 'rotate-180')} />
                </button>
                {open && <p className="mt-2.5 text-sm text-[#476058] leading-relaxed">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-[1240px] mx-auto px-5 pb-16">
        <div className="rounded-3xl vv-hero-surface text-white p-10 lg:p-14 text-center space-y-5 shadow-xl border border-[#0D5245]">
          <h2 className="font-display font-extrabold text-3xl lg:text-4xl tracking-tight text-balance">
            Your Shop. Your Language. Your AI Business Partner.
          </h2>
          <p className="text-sm sm:text-base text-[#DCEBE6] max-w-xl mx-auto">
            Launch your store workspace or explore the interactive demo with sample invoice VV-028 right now.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/signup"
              className="px-6 py-3 rounded-xl bg-[#D8F69B] text-[#073C32] text-sm font-bold hover:bg-[#c8ee7a] transition-colors"
            >
              Get Started Free
            </Link>
            <button
              type="button"
              onClick={handleExploreDemo}
              className="px-6 py-3 rounded-xl border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition-colors"
            >
              Explore Interactive Demo
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="max-w-[1240px] mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <BrandLogo />
          <div className="flex flex-wrap items-center gap-5">
            <a href="#features" className="hover:text-[#073C32]">Features</a>
            <a href="#how-it-works" className="hover:text-[#073C32]">How It Works</a>
            <a href="#languages" className="hover:text-[#073C32]">Languages</a>
            <Link to="/login" className="hover:text-[#073C32]">Login</Link>
            <Link to="/admin/login" className="hover:text-[#073C32]">Admin Console</Link>
          </div>
          <p>© {new Date().getFullYear()} VyaparVision AI</p>
        </div>
      </footer>
    </div>
  );
}
