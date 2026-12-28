import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Search,
  Plus,
  Minus,
  Trash2,
  AlertTriangle,
  Monitor,
  Printer,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  ScanBarcode,
  FileDown,
  Volume2,
  VolumeX,
  QrCode,
  X,
  Wallet,
  Landmark,
  Undo2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AudioWaveform } from '../components/AudioWaveform';
import { UpiQrModal } from '../components/UpiQrModal';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { useAppStore } from '../store/useAppStore';
import { computeSaleTotals, detectSaleMistakes, generateId } from '../lib/businessEngine';
import { answerAssistantLocally, parseCommandLocally } from '../lib/localFallbackAI';
import {
  DEPOSIT_DESTINATION_LABELS,
  REGIONAL_VOICE_EXAMPLES,
  parseExpenseOrDepositLocally,
  type ParsedDepositDraft,
  type ParsedExpenseDraft,
} from '../lib/voiceShortcuts';
import { exportGSTInvoicePDF } from '../lib/pdfExport';
import { detectLanguageFromText, speakText, stopSpeaking, type SpeechLang } from '../lib/speech';
import { formatINRFromPaise, formatISTDate, formatISTTime, getTodayISTKey, rupeesToPaise } from '../lib/utils';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { CashDepositDestination, ExpenseCategory, MistakeWarning, PaymentMethod, SaleLineInput } from '../types/domain';

export function SmartCounterPage() {
  const [searchParams] = useSearchParams();
  const { workspace, language, confirmSale, addExpense, reverseExpense, addCashDeposit, reverseCashDeposit, pushToast } = useAppStore();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [command, setCommand] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [parseFeedbackLang, setParseFeedbackLang] = useState<SpeechLang>('en');
  const [assistantQueryUsed, setAssistantQueryUsed] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => () => stopSpeaking(), []);

  const [cart, setCart] = useState<SaleLineInput[]>([]);
  const [discountRupees, setDiscountRupees] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerId, setCustomerId] = useState('');
  const [customerDisplayMode, setCustomerDisplayMode] = useState(false);
  const [pendingLossWarnings, setPendingLossWarnings] = useState<MistakeWarning[] | null>(null);
  const [lastReceipt, setLastReceipt] = useState<{ receiptNumber: string; totalPaise: number } | null>(null);
  const [lastInvoiceSnapshot, setLastInvoiceSnapshot] = useState<{
    invoiceNumber: string;
    invoiceDateIso: string;
    customerName?: string;
    paymentMethod: PaymentMethod;
    discountPaise: number;
    items: { name: string; quantity: number; unitPricePaise: number }[];
  } | null>(null);
  const [draftSource, setDraftSource] = useState<'manual' | 'voice' | 'text_ai'>('manual');
  const [gstRatePct, setGstRatePct] = useState<0 | 5 | 12 | 18>(0);
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [upiQrOpen, setUpiQrOpen] = useState(false);
  const [thermalOpen, setThermalOpen] = useState(false);
  const [voiceTargetMode, setVoiceTargetMode] = useState<'sale' | 'expense' | 'deposit'>('sale');
  const [pendingShortcut, setPendingShortcut] = useState<
    | { kind: 'expense'; draft: ParsedExpenseDraft; source: 'voice' | 'text_ai' | 'manual' }
    | { kind: 'deposit'; draft: ParsedDepositDraft; source: 'voice' | 'text_ai' | 'manual' }
    | null
  >(null);

  const todayKey = getTodayISTKey();
  const todayQuickExpenses = useMemo(
    () => workspace.expenses.filter((e) => e.expenseDate.slice(0, 10) === todayKey).slice(0, 3),
    [workspace.expenses, todayKey]
  );
  const todayQuickDeposits = useMemo(
    () => (workspace.cashDeposits || []).filter((d) => d.depositDate.slice(0, 10) === todayKey).slice(0, 3),
    [workspace.cashDeposits, todayKey]
  );
  const regionalExamples = REGIONAL_VOICE_EXAMPLES[language] || REGIONAL_VOICE_EXAMPLES.en;

  const activeProducts = useMemo(() => workspace.products.filter((p) => !p.isArchived), [workspace.products]);
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(activeProducts.map((p) => p.category)))],
    [activeProducts]
  );

  const filteredProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) =>
          (category === 'All' || p.category === category) &&
          p.name.toLowerCase().includes(query.toLowerCase())
      ),
    [activeProducts, category, query]
  );

  const discountPaise = rupeesToPaise(discountRupees);
  const totals = useMemo(
    () => computeSaleTotals(activeProducts, cart, discountPaise),
    [activeProducts, cart, discountPaise]
  );
  const liveWarnings = useMemo(
    () => detectSaleMistakes(activeProducts, cart, discountPaise),
    [activeProducts, cart, discountPaise]
  );

  useEffect(() => {
    const prefill = searchParams.get('cmd');
    if (prefill) {
      setCommand(prefill);
    }
  }, [searchParams]);

  const applyParsedItemsToCart = (
    items: Array<{
      productId?: string;
      productName: string;
      quantity: number;
      unitPriceRupees?: number;
      isTotalPrice?: boolean;
      operation: 'set' | 'add' | 'remove';
    }>
  ) => {
    setCart((prev) => {
      const next = [...prev];
      for (const item of items) {
        const matched = activeProducts.find(
          (p) => (item.productId && p.id === item.productId) || p.name.toLowerCase().includes(item.productName.toLowerCase())
        );
        if (!matched) continue;

        const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
        const rawRupees = Number(item.unitPriceRupees) || matched.sellingPricePaise / 100;
        const unitPricePaise = item.isTotalPrice && qty > 0
          ? Math.round((rawRupees * 100) / qty)
          : Math.round(rawRupees * 100);

        const existingIdx = next.findIndex((c) => c.productId === matched.id);
        if (item.operation === 'remove') {
          if (existingIdx !== -1) next.splice(existingIdx, 1);
          continue;
        }
        if (existingIdx !== -1) {
          // Conversational correction updates existing draft instead of duplicating!
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: item.operation === 'add' ? next[existingIdx].quantity + qty : qty,
            unitPricePaise: item.unitPriceRupees ? unitPricePaise : next[existingIdx].unitPricePaise,
            enteredAsTotal: Boolean(item.isTotalPrice),
          };
        } else {
          next.push({
            productId: matched.id,
            productName: matched.name,
            quantity: qty || 1,
            unitPricePaise,
            enteredAsTotal: Boolean(item.isTotalPrice),
          });
        }
      }
      return next;
    });
  };

  const speakReply = (text: string, lang?: SpeechLang) => {
    const chosen = lang || detectLanguageFromText(text, language);
    speakText(text, chosen, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const triggerVoiceShortcut = (mode: 'sale' | 'expense' | 'deposit') => {
    if (recorder.isRecording && voiceTargetMode === mode) {
      recorder.toggleRecording();
      return;
    }
    setVoiceTargetMode(mode);
    setParseError(null);
    if (!recorder.isRecording) {
      recorder.toggleRecording();
    }
  };

  const applyLocalShortcutIfMatched = (
    text: string,
    source: 'voice' | 'text_ai' | 'manual',
    forced?: 'expense' | 'deposit'
  ): boolean => {
    const detectedLang = detectLanguageFromText(text, language);
    const shortcut = parseExpenseOrDepositLocally(text, detectedLang, forced);
    if (!shortcut) return false;
    setCommand(text);
    setPendingShortcut({ kind: shortcut.kind, draft: shortcut.draft, source } as any);
    setParseFeedback(shortcut.draft.explanation);
    setParseFeedbackLang(detectedLang);
    setParseError(null);
    setVoiceTargetMode('sale');
    if (source === 'voice') speakReply(shortcut.draft.explanation, detectedLang);
    return true;
  };

  const handleConfirmShortcut = () => {
    if (!pendingShortcut) return;
    if (pendingShortcut.kind === 'expense') {
      const paise = rupeesToPaise(Number(pendingShortcut.draft.amountRupees) || 0);
      if (paise <= 0 || !pendingShortcut.draft.description.trim()) {
        pushToast({ variant: 'error', title: 'Enter valid expense details', description: 'Amount must be greater than ₹0 and description is required.' });
        return;
      }
      addExpense({
        category: pendingShortcut.draft.category,
        description: pendingShortcut.draft.description.trim(),
        amountPaise: paise,
        paymentMethod: pendingShortcut.draft.paymentMethod,
        expenseDate: pendingShortcut.draft.expenseDate,
      });
      pushToast({
        variant: 'success',
        title: `Expense logged: ${formatINRFromPaise(paise)}`,
        description: `${pendingShortcut.draft.description.trim()} · ${pendingShortcut.draft.category}`,
      });
    } else {
      const paise = rupeesToPaise(Number(pendingShortcut.draft.amountRupees) || 0);
      if (paise <= 0) {
        pushToast({ variant: 'error', title: 'Enter valid deposit amount', description: 'Amount must be greater than ₹0.' });
        return;
      }
      const destLabel = DEPOSIT_DESTINATION_LABELS[pendingShortcut.draft.destination][language];
      addCashDeposit({
        destination: pendingShortcut.draft.destination,
        amountPaise: paise,
        note: pendingShortcut.draft.note.trim() || destLabel,
        source: pendingShortcut.source,
        depositDate: pendingShortcut.draft.depositDate,
      });
      pushToast({
        variant: 'success',
        title: `Cash deposit logged: ${formatINRFromPaise(paise)}`,
        description: destLabel,
      });
    }
    setPendingShortcut(null);
    setCommand('');
    setParseFeedback(null);
  };

  const runAICommand = async (payload: { text?: string; audioBase64?: string; audioMimeType?: string; source: 'voice' | 'text_ai' }) => {
    stopSpeaking();
    setIsSpeaking(false);
    setParsing(true);
    setParseError(null);
    setParseFeedback(null);
    setAssistantQueryUsed(null);

    // Instant regional voice shortcut parsing for daily expenses & cash deposits
    if (payload.text) {
      const forcedMode = voiceTargetMode === 'sale' ? undefined : voiceTargetMode;
      if (applyLocalShortcutIfMatched(payload.text, payload.source, forcedMode)) {
        setParsing(false);
        return;
      }
    }

    try {
      const res = await fetch('/api/gemini/parse-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: payload.text,
          audioBase64: payload.audioBase64,
          audioMimeType: payload.audioMimeType,
          language,
          products: activeProducts.map((p) => ({
            id: p.id,
            name: p.name,
            unit: p.unit,
            sellingPricePaise: p.sellingPricePaise,
            purchaseCostPaise: p.purchaseCostPaise,
            currentStock: p.currentStock,
          })),
          currentDraft: cart.map((c) => ({
            productId: c.productId,
            productName: c.productName,
            quantity: c.quantity,
            unitPricePaise: c.unitPricePaise,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (payload.text) {
          const fallbackLang = detectLanguageFromText(payload.text, language);
          const local = parseCommandLocally(payload.text, activeProducts, fallbackLang);
          if (local.items.length > 0) {
            applyParsedItemsToCart(local.items);
            setDraftSource(payload.source);
            setParseFeedback(local.explanation);
            setParseFeedbackLang(fallbackLang);
            setParseError(null);
            if (payload.source === 'voice') speakReply(local.explanation, fallbackLang);
            return;
          }
          if (local.intent === 'query') {
            const ans = answerAssistantLocally(workspace, payload.text, fallbackLang);
            setAssistantQueryUsed(payload.text);
            setParseFeedback(ans.reply);
            setParseFeedbackLang(fallbackLang);
            setParseError(null);
            speakReply(ans.reply, fallbackLang);
            return;
          }
        }
        setParseError(data.error || 'Could not process command.');
        return;
      }

      const transcriptText = (data.transcript || payload.text || '').trim();
      if (transcriptText) setCommand(transcriptText);
      const replyLang: SpeechLang = data.detectedLanguage || detectLanguageFromText(transcriptText, language);

      if (data.intent === 'record_expense' && data.expenseDraft) {
        const d = data.expenseDraft as { category?: ExpenseCategory; description?: string; amountRupees?: number; paymentMethod?: 'cash' | 'upi' | 'card' | 'bank' };
        const msg = data.explanation || 'Expense draft ready. Review and confirm.';
        setPendingShortcut({
          kind: 'expense',
          source: payload.source,
          draft: {
            category: d.category || 'other',
            description: d.description || transcriptText || 'Daily shop expense',
            amountRupees: Math.max(0, Number(d.amountRupees) || 0),
            paymentMethod: d.paymentMethod || 'cash',
            expenseDate: new Date().toISOString().slice(0, 10),
            explanation: msg,
          },
        });
        setParseFeedback(msg);
        setParseFeedbackLang(replyLang);
        setVoiceTargetMode('sale');
        if (payload.source === 'voice') speakReply(msg, replyLang);
      } else if (data.intent === 'record_cash_deposit' && data.depositDraft) {
        const d = data.depositDraft as { destination?: CashDepositDestination; amountRupees?: number; note?: string };
        const msg = data.explanation || 'Cash deposit draft ready. Review and confirm.';
        setPendingShortcut({
          kind: 'deposit',
          source: payload.source,
          draft: {
            destination: d.destination || 'bank',
            amountRupees: Math.max(0, Number(d.amountRupees) || 0),
            note: d.note || transcriptText || 'Cash deposit',
            depositDate: new Date().toISOString().slice(0, 10),
            explanation: msg,
          },
        });
        setParseFeedback(msg);
        setParseFeedbackLang(replyLang);
        setVoiceTargetMode('sale');
        if (payload.source === 'voice') speakReply(msg, replyLang);
      } else if (Array.isArray(data.items) && data.items.length > 0) {
        applyParsedItemsToCart(data.items);
        setDraftSource(payload.source);
        const msg = data.explanation || 'Draft updated. Please review and confirm before saving.';
        setParseFeedback(msg);
        setParseFeedbackLang(replyLang);
        setVoiceTargetMode('sale');
        if (payload.source === 'voice') speakReply(msg, replyLang);
      } else if (data.intent === 'query' && transcriptText) {
        // Automatically answer business questions directly using Vyapar Assistant with full store data!
        const aRes = await fetch('/api/gemini/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: transcriptText,
            language: replyLang,
            history: [],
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
        const aData = await aRes.json();
        if (!aRes.ok) {
          const ans = answerAssistantLocally(workspace, transcriptText, replyLang);
          setAssistantQueryUsed(transcriptText);
          setParseFeedback(ans.reply);
          setParseFeedbackLang(replyLang);
          speakReply(ans.reply, replyLang);
          return;
        }
        const answerLang: SpeechLang = aData.detectedLanguage || replyLang;
        setAssistantQueryUsed(transcriptText);
        setParseFeedback(aData.reply);
        setParseFeedbackLang(answerLang);
        speakReply(aData.reply, answerLang);
      } else {
        const msg = data.explanation || 'No matching inventory items were found in that command.';
        setParseFeedback(msg);
        setParseFeedbackLang(replyLang);
        if (payload.source === 'voice') speakReply(msg, replyLang);
      }
    } catch {
      if (payload.text) {
        const fallbackLang = detectLanguageFromText(payload.text, language);
        const local = parseCommandLocally(payload.text, activeProducts, fallbackLang);
        if (local.items.length > 0) {
          applyParsedItemsToCart(local.items);
          setDraftSource(payload.source);
          setParseFeedback(local.explanation);
          setParseFeedbackLang(fallbackLang);
          return;
        }
        if (local.intent === 'query') {
          const ans = answerAssistantLocally(workspace, payload.text, fallbackLang);
          setAssistantQueryUsed(payload.text);
          setParseFeedback(ans.reply);
          setParseFeedbackLang(fallbackLang);
          speakReply(ans.reply, fallbackLang);
          return;
        }
      }
      setParseError('Network error while contacting Gemini parser. You can add items manually.');
    } finally {
      setParsing(false);
    }
  };

  const recorder = useVoiceRecorder({
    language,
    onTranscript: (text) => setCommand(text),
    onAudioCaptured: (audioBase64, audioMimeType, transcript) => {
      if (transcript?.trim()) {
        // Use the clear browser transcript directly instead of sending raw audio that may be quiet/noisy
        runAICommand({ text: transcript.trim(), source: 'voice' });
      } else if (audioBase64) {
        runAICommand({ audioBase64, audioMimeType, source: 'voice' });
      }
    },
    onError: (msg) => pushToast({ variant: 'warning', title: 'Microphone unavailable', description: msg }),
  });

  const addManualProduct = (productId: string) => {
    const prod = activeProducts.find((p) => p.id === productId);
    if (!prod) return;
    setDraftSource('manual');
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prod.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { productId: prod.id, productName: prod.name, quantity: 1, unitPricePaise: prod.sellingPricePaise }];
    });
  };

  const updateCartItem = (productId: string, patch: Partial<SaleLineInput>) => {
    setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, ...patch } : c)));
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const handleConfirm = async (allowIntentionalLoss = false) => {
    if (cart.length === 0) return;
    if (paymentMethod === 'credit' && !customerId) {
      pushToast({ variant: 'error', title: 'Select a customer', description: 'Credit sales require selecting a customer.' });
      return;
    }

    const blocking = liveWarnings.filter((w) => w.severity === 'error');
    if (blocking.length > 0) {
      pushToast({ variant: 'error', title: 'Fix bill issue first', description: blocking[0].message });
      return;
    }

    const lossWarnings = liveWarnings.filter((w) => w.code === 'BELOW_COST_LOSS');
    if (lossWarnings.length > 0 && !allowIntentionalLoss) {
      setPendingLossWarnings(lossWarnings);
      return;
    }

    const res = await confirmSale({
      lines: cart,
      discountPaise,
      paymentMethod,
      customerId: customerId || undefined,
      source: draftSource,
      allowIntentionalLoss,
      idempotencyKey: generateId('sale-key'),
    });

    if (!res.ok) {
      pushToast({ variant: 'error', title: 'Could not confirm sale', description: res.error });
      return;
    }

    const selectedCustomer = workspace.customers.find((c) => c.id === customerId);
    setLastInvoiceSnapshot({
      invoiceNumber: res.receiptNumber,
      invoiceDateIso: new Date().toISOString(),
      customerName: selectedCustomer?.name,
      paymentMethod,
      discountPaise,
      items: cart.map((c) => ({
        name: c.productName,
        quantity: c.quantity,
        unitPricePaise: c.unitPricePaise,
      })),
    });
    setLastReceipt({ receiptNumber: res.receiptNumber, totalPaise: totals.totalPaise });
    setPendingLossWarnings(null);
    setCart([]);
    setDiscountRupees(0);
    setCommand('');
    setParseFeedback(null);
    pushToast({
      variant: 'success',
      title: `Sale ${res.receiptNumber} confirmed`,
      description: `Revenue ${formatINRFromPaise(totals.totalPaise)} · Gross profit ${formatINRFromPaise(totals.grossProfitPaise)}`,
    });
  };

  const handleBarcodeAdd = (rawCode: string) => {
    const code = rawCode.trim().toLowerCase();
    if (!code) return;
    const matched =
      activeProducts.find((p) => (p.sku || '').toLowerCase() === code) ||
      activeProducts.find((p) => p.id.toLowerCase() === code) ||
      activeProducts.find((p) => (p.sku || '').toLowerCase().includes(code)) ||
      activeProducts.find((p) => p.name.toLowerCase().includes(code));

    if (!matched) {
      pushToast({
        variant: 'warning',
        title: 'Barcode / SKU not found',
        description: `No active product matches "${rawCode.trim()}". Try clicking a quick product chip below.`,
      });
      return;
    }

    addManualProduct(matched.id);
    setBarcodeInput('');
    pushToast({
      variant: 'success',
      title: `Added ${matched.name}`,
      description: `1 × ${formatINRFromPaise(matched.sellingPricePaise)} added to bill`,
    });
  };

  const handleExportGSTInvoice = () => {
    const selectedCustomer = workspace.customers.find((c) => c.id === customerId);
    if (cart.length > 0) {
      const draftNumber = `DRAFT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(workspace.sales.length + 1).padStart(3, '0')}`;
      exportGSTInvoicePDF({
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        invoiceNumber: draftNumber,
        invoiceDateIso: new Date().toISOString(),
        customerName: selectedCustomer?.name,
        paymentMethod,
        discountPaise,
        gstRatePct,
        items: cart.map((c) => ({
          name: c.productName,
          quantity: c.quantity,
          unitPricePaise: c.unitPricePaise,
        })),
      });
      pushToast({
        variant: 'success',
        title: 'GST Invoice PDF downloaded',
        description: `${draftNumber} (${gstRatePct > 0 ? `${gstRatePct}% GST` : 'Retail Bill'})`,
      });
      return;
    }

    if (lastInvoiceSnapshot) {
      exportGSTInvoicePDF({
        businessName: workspace.business.name,
        businessCity: workspace.business.city,
        gstNumber: workspace.business.gstNumber,
        invoiceNumber: lastInvoiceSnapshot.invoiceNumber,
        invoiceDateIso: lastInvoiceSnapshot.invoiceDateIso,
        customerName: lastInvoiceSnapshot.customerName,
        paymentMethod: lastInvoiceSnapshot.paymentMethod,
        discountPaise: lastInvoiceSnapshot.discountPaise,
        gstRatePct,
        items: lastInvoiceSnapshot.items,
      });
      pushToast({
        variant: 'success',
        title: 'GST Invoice PDF downloaded',
        description: `Exported receipt ${lastInvoiceSnapshot.invoiceNumber}`,
      });
      return;
    }

    pushToast({
      variant: 'info',
      title: 'No items to export yet',
      description: 'Add items to the cart or scan a barcode to export a GST Invoice PDF.',
    });
  };

  const handleOpenThermalReceipt = () => {
    if (cart.length > 0 || lastInvoiceSnapshot) {
      setThermalOpen(true);
      return;
    }
    window.print();
  };

  const thermalReceiptProps =
    cart.length > 0
      ? {
          receiptNumber: `DRAFT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(workspace.sales.length + 1).padStart(3, '0')}`,
          dateIso: new Date().toISOString(),
          customerName: workspace.customers.find((c) => c.id === customerId)?.name,
          paymentMethod,
          discountPaise,
          gstRatePct,
          items: cart.map((c) => ({
            name: c.productName,
            quantity: c.quantity,
            unitPricePaise: c.unitPricePaise,
          })),
        }
      : {
          receiptNumber: lastInvoiceSnapshot?.invoiceNumber || 'REC-000',
          dateIso: lastInvoiceSnapshot?.invoiceDateIso || new Date().toISOString(),
          customerName: lastInvoiceSnapshot?.customerName,
          paymentMethod: lastInvoiceSnapshot?.paymentMethod || paymentMethod,
          discountPaise: lastInvoiceSnapshot?.discountPaise || 0,
          gstRatePct,
          items: lastInvoiceSnapshot?.items || [],
        };

  // Explicit interactive local draft helpers for quick demonstration of acceptance flows
  const applyDemoCorrectionFlow = (scenario: '5_biscuits' | 'correct_7' | 'mistake_20_total') => {
    const biscuits = activeProducts.find((p) => p.name.toLowerCase().includes('biscuit'));
    if (!biscuits) {
      pushToast({ variant: 'warning', title: 'Load sample invoice VV-028 first', description: 'Go to AI Scanner and click Try sample invoice.' });
      return;
    }
    setDraftSource('voice');
    if (scenario === '5_biscuits') {
      setCommand('I sold five biscuit packets at twenty rupees each.');
      applyParsedItemsToCart([{ productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPriceRupees: 20, operation: 'set' }]);
      setParseFeedback('Draft set: 5 biscuit packets at ₹20 each. Review and confirm.');
    } else if (scenario === 'correct_7') {
      setCommand('Sorry, seven packets.');
      applyParsedItemsToCart([{ productId: biscuits.id, productName: biscuits.name, quantity: 7, unitPriceRupees: 20, operation: 'set' }]);
      setParseFeedback('Updated existing draft to 7 biscuit packets (no duplicate bill created).');
    } else {
      setCommand('5 biscuit packets for ₹20 total.');
      applyParsedItemsToCart([{ productId: biscuits.id, productName: biscuits.name, quantity: 5, unitPriceRupees: 20, isTotalPrice: true, operation: 'set' }]);
      setParseFeedback('Smart Mistake Detection flagged a potential total-vs-unit price error.');
    }
  };

  // Customer-Facing Display Mode (Strictly hides purchase costs, profit margins, suppliers, analytics, internal AI!)
  if (customerDisplayMode) {
    return (
      <div className="min-h-screen bg-[#0E1322] text-white p-6 flex flex-col justify-between">
        <div className="max-w-xl mx-auto w-full space-y-6">
          <div className="flex items-center justify-between no-print">
            <button
              type="button"
              onClick={() => setCustomerDisplayMode(false)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#FBBF24] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Return to counter</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportGSTInvoice}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FBBF24] text-[#090D18] text-xs font-bold hover:bg-[#F59E0B]"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Export GST Invoice PDF</span>
              </button>
              <button
                type="button"
                onClick={handleOpenThermalReceipt}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold hover:bg-white/25"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Thermal receipt</span>
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-white text-[#0F172A] p-8 shadow-2xl space-y-6">
            <div className="text-center border-b border-dashed border-[#CBD2DF] pb-4">
              <h1 className="font-display font-extrabold text-2xl text-[#0E1322]">{workspace.business.name}</h1>
              <p className="text-xs text-[#64748B] mt-1">
                {workspace.business.city || 'Hyderabad'} · {formatISTDate(new Date().toISOString())} · {formatISTTime(new Date().toISOString())}
              </p>
            </div>

            {cart.length === 0 ? (
              <p className="text-center py-8 text-sm text-[#64748B]">
                {lastReceipt
                  ? `Thank you! Last receipt ${lastReceipt.receiptNumber} · Total ${formatINRFromPaise(lastReceipt.totalPaise)}`
                  : 'Welcome! Your items will appear here.'}
              </p>
            ) : (
              <div className="space-y-3">
                {cart.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold">{item.productName}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {item.quantity} × {formatINRFromPaise(item.unitPricePaise)}
                      </p>
                    </div>
                    <p className="font-mono font-semibold tabular-nums">
                      {formatINRFromPaise(item.quantity * item.unitPricePaise)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[#E5E7EB] pt-4 space-y-1.5 text-sm">
              {discountPaise > 0 && (
                <div className="flex justify-between text-[#64748B]">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">−{formatINRFromPaise(discountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-xl font-display font-extrabold text-[#0E1322] pt-2">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatINRFromPaise(totals.totalPaise)}</span>
              </div>
              <p className="text-xs text-[#64748B] pt-1">
                Selected method: <strong className="uppercase">{paymentMethod}</strong> (recorded at counter)
              </p>
            </div>
          </div>
        </div>
        <ThermalReceiptModal open={thermalOpen} onClose={() => setThermalOpen(false)} {...thermalReceiptProps} />
      </div>
    );
  }

  return (
    <AppShell title="Smart AI Counter">
      <div className="space-y-5">
        {/* Voice & Natural Language Command Bar */}
        <section className="rounded-3xl vv-hero-surface text-white p-5 lg:p-6 space-y-4 shadow-lg border border-[#1F2942]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg">Voice &amp; AI Billing</h2>
              <p className="text-xs text-[#CBD5E1]">Speak in English, Telugu, or Hindi — or type corrections like “Sorry, seven packets.”</p>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setBarcodeModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#FBBF24] text-[#090D18] hover:bg-[#F59E0B] text-xs font-bold transition-colors no-print whitespace-nowrap"
              >
                <ScanBarcode className="h-4 w-4 shrink-0" />
                <span className="truncate">Quick Barcode</span>
              </button>
              <button
                type="button"
                onClick={handleExportGSTInvoice}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-white/12 border border-white/20 hover:bg-white/22 text-xs font-semibold transition-colors no-print whitespace-nowrap"
              >
                <FileDown className="h-4 w-4 shrink-0" />
                <span className="truncate">GST PDF</span>
              </button>
              <button
                type="button"
                onClick={handleOpenThermalReceipt}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors no-print whitespace-nowrap"
              >
                <Printer className="h-4 w-4 shrink-0" />
                <span>Thermal</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomerDisplayMode(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors no-print whitespace-nowrap"
              >
                <Monitor className="h-4 w-4 shrink-0" />
                <span className="truncate">Customer View</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (command.trim()) runAICommand({ text: command.trim(), source: 'text_ai' });
            }}
            className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
          >
            <button
              type="button"
              onClick={recorder.toggleRecording}
              aria-label={recorder.isRecording ? 'Stop voice recording' : 'Start voice recording'}
              className={`h-11 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors shrink-0 ${
                recorder.isRecording ? 'bg-[#EF4444] text-white' : 'bg-[#FBBF24] text-[#0E1322]'
              }`}
            >
              {recorder.isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{recorder.isRecording ? 'Stop' : 'Speak'}</span>
            </button>
            {recorder.isRecording && <AudioWaveform active light bars={8} />}
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder='e.g. "I sold five biscuit packets at twenty rupees each"'
              className="flex-1 px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#FBBF24]"
            />
            <button
              type="submit"
              disabled={parsing || !command.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#FBBF24] text-[#090D18] text-sm font-bold disabled:opacity-60 whitespace-nowrap"
            >
              {parsing ? 'Parsing...' : 'Parse with Gemini'}
            </button>
          </form>

          {/* Voice-Activated Quick Shortcuts: Daily Expense & Cash Deposit */}
          <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerVoiceShortcut('expense')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    recorder.isRecording && voiceTargetMode === 'expense'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#FBBF24] text-[#090D18] hover:bg-[#F59E0B]'
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>{recorder.isRecording && voiceTargetMode === 'expense' ? 'Listening Expense...' : 'Voice Expense'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerVoiceShortcut('deposit')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    recorder.isRecording && voiceTargetMode === 'deposit'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#2553EB] text-white hover:bg-[#3B82F6]'
                  }`}
                >
                  <Landmark className="h-3.5 w-3.5" />
                  <span>{recorder.isRecording && voiceTargetMode === 'deposit' ? 'Listening Deposit...' : 'Voice Cash Deposit'}</span>
                </button>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                {voiceTargetMode === 'expense'
                  ? regionalExamples.expenseHint
                  : voiceTargetMode === 'deposit'
                    ? regionalExamples.depositHint
                    : 'Tap to log expenses or deposits in EN · हिन्दी · తెలుగు'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#94A3B8] mr-1">Quick try:</span>
              {regionalExamples.expense.slice(0, 2).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => applyLocalShortcutIfMatched(phrase, 'text_ai', 'expense')}
                  className="px-2.5 py-1 rounded-md bg-white/[0.08] hover:bg-white/[0.16] text-[#FDE68A] transition-colors whitespace-nowrap"
                >
                  {phrase}
                </button>
              ))}
              {regionalExamples.deposit.slice(0, 2).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => applyLocalShortcutIfMatched(phrase, 'text_ai', 'deposit')}
                  className="px-2.5 py-1 rounded-md bg-white/[0.08] hover:bg-white/[0.16] text-[#BFDBFE] transition-colors whitespace-nowrap"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          {/* Confirmation Draft Card for Voice Expense / Cash Deposit */}
          {pendingShortcut && (
            <div className="rounded-xl bg-white text-[#0F172A] dark:bg-[#111520] dark:text-[#F1F5F9] border border-[#E2E5EC] dark:border-[#252D42] p-4 space-y-3 shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                      pendingShortcut.kind === 'expense'
                        ? 'bg-[#FEF3C7] text-[#B45309] dark:bg-amber-950/60 dark:text-[#FBBF24]'
                        : 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-[#162038] dark:text-[#60A5FA]'
                    }`}
                  >
                    {pendingShortcut.kind === 'expense' ? <Wallet className="h-4 w-4" /> : <Landmark className="h-4 w-4" />}
                  </span>
                  <div>
                    <h3 className="font-display font-bold text-sm">
                      {pendingShortcut.kind === 'expense' ? 'Confirm Daily Expense' : 'Confirm Cash Deposit'}
                    </h3>
                    <p className="text-[11px] text-[#64748B]">Review fields before saving to your ledger</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingShortcut(null)}
                  aria-label="Dismiss shortcut draft"
                  className="p-1 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {pendingShortcut.kind === 'expense' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[#64748B] font-medium">Description</span>
                    <input
                      type="text"
                      value={pendingShortcut.draft.description}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, description: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Amount (₹)</span>
                    <input
                      type="number"
                      min={1}
                      value={pendingShortcut.draft.amountRupees || ''}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, amountRupees: Math.max(0, Number(e.target.value) || 0) },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent font-mono font-semibold tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Category</span>
                    <select
                      value={pendingShortcut.draft.category}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, category: e.target.value as ExpenseCategory },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520]"
                    >
                      <option value="electricity">Electricity</option>
                      <option value="rent">Rent</option>
                      <option value="salary">Salary</option>
                      <option value="transportation">Transport / Fuel</option>
                      <option value="packaging">Packaging</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="other">Other daily expense</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Payment method</span>
                    <select
                      value={pendingShortcut.draft.paymentMethod}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, paymentMethod: e.target.value as 'cash' | 'upi' | 'card' | 'bank' },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520]"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="bank">Bank transfer</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Date</span>
                    <input
                      type="date"
                      value={pendingShortcut.draft.expenseDate}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, expenseDate: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent"
                    />
                  </label>
                  <div className="sm:col-span-2 flex items-end justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingShortcut(null)}
                      className="px-4 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmShortcut}
                      className="px-4 py-2 rounded-lg bg-[#0E1322] text-[#FBBF24] dark:bg-[#FBBF24] dark:text-[#090D18] font-bold hover:opacity-90"
                    >
                      Save Expense
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Destination</span>
                    <select
                      value={pendingShortcut.draft.destination}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, destination: e.target.value as CashDepositDestination },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-white dark:bg-[#111520]"
                    >
                      <option value="bank">Bank account</option>
                      <option value="upi">UPI / Digital wallet</option>
                      <option value="safe">Shop safe / locker</option>
                      <option value="owner_draw">Owner withdrawal</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Amount (₹)</span>
                    <input
                      type="number"
                      min={1}
                      value={pendingShortcut.draft.amountRupees || ''}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, amountRupees: Math.max(0, Number(e.target.value) || 0) },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent font-mono font-semibold tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Note</span>
                    <input
                      type="text"
                      value={pendingShortcut.draft.note}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, note: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#64748B] font-medium">Date</span>
                    <input
                      type="date"
                      value={pendingShortcut.draft.depositDate}
                      onChange={(e) =>
                        setPendingShortcut({
                          ...pendingShortcut,
                          draft: { ...pendingShortcut.draft, depositDate: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] bg-transparent"
                    />
                  </label>
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPendingShortcut(null)}
                      className="px-4 py-2 rounded-lg border border-[#E2E5EC] dark:border-[#252D42] font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmShortcut}
                      className="px-4 py-2 rounded-lg bg-[#2553EB] text-white font-bold hover:bg-[#1D4ED8]"
                    >
                      Log Cash Deposit
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Compact Today's Logged Expenses & Deposits */}
          {(todayQuickExpenses.length > 0 || todayQuickDeposits.length > 0) && (
            <div className="rounded-lg bg-black/20 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-3">
                {todayQuickExpenses.map((exp) => (
                  <span key={exp.id} className="inline-flex items-center gap-1.5 text-[#FDE68A] tabular-nums">
                    <span className={exp.status === 'reversed' ? 'line-through opacity-60' : ''}>
                      Exp: {exp.description} ({formatINRFromPaise(exp.amountPaise)})
                    </span>
                    {exp.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => reverseExpense(exp.id)}
                        aria-label={`Reverse ${exp.description}`}
                        className="opacity-75 hover:opacity-100"
                      >
                        <Undo2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
                {todayQuickDeposits.map((dep) => (
                  <span key={dep.id} className="inline-flex items-center gap-1.5 text-[#BFDBFE] tabular-nums">
                    <span className={dep.status === 'reversed' ? 'line-through opacity-60' : ''}>
                      Dep: {DEPOSIT_DESTINATION_LABELS[dep.destination][language]} ({formatINRFromPaise(dep.amountPaise)})
                    </span>
                    {dep.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => reverseCashDeposit(dep.id)}
                        aria-label={`Reverse deposit ${dep.note}`}
                        className="opacity-75 hover:opacity-100"
                      >
                        <Undo2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3 whitespace-nowrap">
                <Link to="/expenses" className="text-[#FBBF24] hover:underline font-medium">Expenses</Link>
                <Link to="/daybook" className="text-[#93C5FD] hover:underline font-medium">Daybook</Link>
              </div>
            </div>
          )}

          {/* Transparent interactive test scenarios */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#94A3B8]">Try quick draft scenarios:</span>
            <button type="button" onClick={() => applyDemoCorrectionFlow('5_biscuits')} className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20">
              5 biscuits @ ₹20
            </button>
            <button type="button" onClick={() => applyDemoCorrectionFlow('correct_7')} className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20">
              Correction: 7 packets
            </button>
            <button type="button" onClick={() => applyDemoCorrectionFlow('mistake_20_total')} className="px-2.5 py-1 rounded-md bg-amber-500/25 text-[#FDE68A] hover:bg-amber-500/35">
              Test ₹20 total mistake
            </button>
          </div>

          {parseFeedback && (
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 text-xs text-[#F0FDF4] space-y-2.5">
              <div className="flex items-start gap-2 leading-relaxed">
                <Sparkles className="h-4 w-4 text-[#FBBF24] shrink-0 mt-0.5" />
                <p className="whitespace-pre-wrap flex-1">{parseFeedback}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking) {
                      stopSpeaking();
                      setIsSpeaking(false);
                    } else {
                      speakReply(parseFeedback, parseFeedbackLang);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FBBF24] text-[#090D18] text-[11px] font-bold hover:bg-[#F59E0B] transition-colors"
                >
                  {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{isSpeaking ? 'Stop audio' : 'Listen again'}</span>
                </button>
                {assistantQueryUsed && (
                  <Link
                    to={`/assistant?q=${encodeURIComponent(assistantQueryUsed)}`}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold transition-colors"
                  >
                    <span>Open full AI Assistant</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          )}
          {parseError && <p className="text-xs text-[#FCA5A5]">{parseError}</p>}
        </section>

        {/* Main Split Counter Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Product Grid */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search products..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                      category === cat
                        ? 'bg-[#0E1322] text-white dark:bg-[#FBBF24] dark:text-[#090D18]'
                        : 'bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="p-10 rounded-2xl border border-dashed border-[#CBD2DF] bg-white dark:bg-[#111520] text-center text-sm text-[#64748B]">
                No products match your search. Import invoice VV-028 in AI Scanner or add products in Inventory.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {filteredProducts.map((p) => {
                  const isLow = p.currentStock <= p.reorderThreshold;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addManualProduct(p.id)}
                      className="group p-4 rounded-2xl vv-card vv-card-hover text-left flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-[#64748B] truncate">{p.category}</p>
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${isLow ? 'bg-[#F59E0B]' : 'bg-[#3B82F6]'}`}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="font-display font-bold text-[15px] text-[#0E1322] dark:text-white mt-1 truncate">
                          {p.name}
                        </p>
                      </div>
                      <div className="flex items-end justify-between gap-2 pt-2 border-t border-[#F0F3F0] dark:border-[#1E2536]">
                        <span className="font-mono font-extrabold text-[15px] text-[#2553EB] tabular-nums">
                          {formatINRFromPaise(p.sellingPricePaise)}
                        </span>
                        <span className={`text-[11px] tabular-nums ${isLow ? 'text-[#D97706] font-bold' : 'text-[#64748B]'}`}>
                          {p.currentStock} left
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Cart & Confirmation */}
          <div className="lg:col-span-5 rounded-3xl vv-card p-4 sm:p-5 lg:p-6 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CBD2DF] dark:border-[#252D42]">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#0E1322] dark:text-white">Bill Preview</h3>
                <p className="text-[11px] text-[#64748B]">Confirm to deduct stock &amp; save receipt</p>
              </div>
              {cart.length > 0 && (
                <button type="button" onClick={() => setCart([])} className="text-xs font-semibold text-[#EF4444] hover:underline">
                  Clear cart
                </button>
              )}
            </div>

            {liveWarnings.length > 0 && (
              <div className="space-y-2">
                {liveWarnings.map((w, i) => (
                  <div
                    key={i}
                    className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                      w.severity === 'error'
                        ? 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/30 dark:text-red-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-100'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <p>{w.message}</p>
                      {w.code === 'BELOW_COST_LOSS' && w.suggestedUnitPricePaise && w.productId && (
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(w.productId!, {
                              unitPricePaise: w.suggestedUnitPricePaise,
                              enteredAsTotal: false,
                            })
                          }
                          className="font-bold underline"
                        >
                          Correct to {formatINRFromPaise(w.suggestedUnitPricePaise)} each
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#64748B] border border-dashed border-[#E5E7EB] dark:border-[#252D42] rounded-xl">
                {lastReceipt ? (
                  <div className="space-y-1">
                    <CheckCircle2 className="h-6 w-6 text-[#2553EB] mx-auto" />
                    <p className="font-semibold text-[#0E1322] dark:text-white">Last sale confirmed: {lastReceipt.receiptNumber}</p>
                    <p>{formatINRFromPaise(lastReceipt.totalPaise)}</p>
                  </div>
                ) : (
                  'Add products from the grid or speak a command to begin.'
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#252D42]">
                {cart.map((item) => {
                  const prod = activeProducts.find((p) => p.id === item.productId);
                  return (
                    <div key={item.productId} className="py-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{item.productName}</span>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.productId)}
                          aria-label={`Remove ${item.productName}`}
                          className="text-[#64748B] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="inline-flex items-center border border-[#E5E7EB] dark:border-[#252D42] rounded-lg">
                          <button
                            type="button"
                            onClick={() => updateCartItem(item.productId, { quantity: Math.max(1, item.quantity - 1) })}
                            aria-label="Decrease quantity"
                            className="p-1.5 hover:bg-[#F5F6F8] dark:hover:bg-white/10"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => updateCartItem(item.productId, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-12 text-center text-xs font-mono font-semibold bg-transparent focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartItem(item.productId, { quantity: item.quantity + 1 })}
                            aria-label="Increase quantity"
                            className="p-1.5 hover:bg-[#F5F6F8] dark:hover:bg-white/10"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <label className="flex items-center gap-1 text-xs text-[#64748B]">
                          <span>₹</span>
                          <input
                            type="number"
                            min={0}
                            value={item.unitPricePaise / 100}
                            onChange={(e) =>
                              updateCartItem(item.productId, {
                                unitPricePaise: rupeesToPaise(Number(e.target.value) || 0),
                                enteredAsTotal: false,
                              })
                            }
                            aria-label={`${item.productName} unit price`}
                            className="w-16 px-2 py-1 rounded-md border border-[#E5E7EB] dark:border-[#252D42] bg-transparent font-mono text-xs text-[#0F172A] dark:text-white tabular-nums"
                          />
                        </label>

                        <span className="font-mono font-semibold text-sm tabular-nums min-w-[64px] text-right">
                          {formatINRFromPaise(item.quantity * item.unitPricePaise)}
                        </span>
                      </div>
                      {prod && (
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          Unit cost: {formatINRFromPaise(prod.purchaseCostPaise)} · Line profit:{' '}
                          <span className={item.unitPricePaise >= prod.purchaseCostPaise ? 'text-[#2553EB]' : 'text-[#EF4444]'}>
                            {formatINRFromPaise((item.unitPricePaise - prod.purchaseCostPaise) * item.quantity)}
                          </span>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Payment & Discount */}
            <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#252D42] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="discount-input" className="text-[#64748B]">Discount (₹)</label>
                <input
                  id="discount-input"
                  type="number"
                  min={0}
                  value={discountRupees}
                  onChange={(e) => setDiscountRupees(Math.max(0, Number(e.target.value) || 0))}
                  className="w-24 px-2 py-1 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-transparent text-right font-mono tabular-nums"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(['cash', 'upi', 'card', 'credit'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-1.5 rounded-lg text-xs font-semibold uppercase ${
                      paymentMethod === m
                        ? 'bg-[#0E1322] text-white dark:bg-[#FBBF24] dark:text-[#090D18]'
                        : 'bg-[#F5F6F8] dark:bg-white/5 text-[#64748B]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {paymentMethod === 'credit' && (
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#252D42] bg-white dark:bg-[#111520] text-xs"
                >
                  <option value="">Select customer for udhaar...</option>
                  {workspace.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Pending: {formatINRFromPaise(c.creditBalancePaise)})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#64748B]">GST Rate (for PDF Invoice)</span>
                <div className="inline-flex items-center gap-1">
                  {([0, 5, 12, 18] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setGstRatePct(rate)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                        gstRatePct === rate
                          ? 'bg-[#0E1322] text-[#FBBF24]'
                          : 'bg-[#F5F6F8] dark:bg-white/5 text-[#64748B] hover:text-[#0E1322]'
                      }`}
                    >
                      {rate === 0 ? 'None' : `${rate}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 text-xs pt-1">
                <div className="flex justify-between text-[#64748B]">
                  <span>Estimated COGS</span>
                  <span className="font-mono tabular-nums">{formatINRFromPaise(totals.cogsPaise)}</span>
                </div>
                <div className="flex justify-between text-[#2553EB] font-semibold">
                  <span>Estimated Gross Profit</span>
                  <span className="font-mono tabular-nums">{formatINRFromPaise(totals.grossProfitPaise)}</span>
                </div>
                {gstRatePct > 0 && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>GST ({gstRatePct}% · CGST+SGST for PDF)</span>
                    <span className="font-mono tabular-nums">
                      {formatINRFromPaise(Math.round((totals.totalPaise * gstRatePct) / 100))}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center text-lg font-display font-extrabold text-[#0E1322] dark:text-white pt-1.5">
                  <span>Total Payable</span>
                  <span className="tabular-nums">
                    {formatINRFromPaise(
                      gstRatePct > 0
                        ? totals.totalPaise + Math.round((totals.totalPaise * gstRatePct) / 100)
                        : totals.totalPaise
                    )}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => handleConfirm(false)}
                className="w-full py-3 rounded-xl bg-[#2553EB] text-white text-sm font-bold hover:bg-[#0E1322] disabled:opacity-50 transition-colors"
              >
                Confirm Sale
              </button>

              <div className="grid grid-cols-3 gap-2 no-print">
                <button
                  type="button"
                  onClick={() => setUpiQrOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#2553EB]/40 bg-[#DBEAFE]/60 dark:bg-[#162038] text-xs font-bold text-[#0E1322] dark:text-[#FBBF24] hover:border-[#2553EB] transition-colors"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>UPI QR</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportGSTInvoice}
                  className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#0E1322]/20 dark:border-[#252D42] bg-[#F5F6F8] dark:bg-white/5 text-xs font-semibold text-[#0E1322] dark:text-white hover:border-[#2553EB] transition-colors"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#2553EB]" />
                  <span>GST PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenThermalReceipt}
                  className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#0E1322]/20 dark:border-[#252D42] bg-[#F5F6F8] dark:bg-white/5 text-xs font-semibold text-[#0E1322] dark:text-white hover:border-[#2553EB] transition-colors"
                >
                  <Printer className="h-3.5 w-3.5 text-[#2553EB]" />
                  <span>Thermal</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smart Mistake Detection Confirmation Dialog */}
      {pendingLossWarnings && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111520] border border-amber-300 dark:border-amber-700 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-[#F59E0B] shrink-0" />
              <div>
                <h4 className="font-display font-bold text-lg">Smart Mistake Detection</h4>
                <p className="text-sm text-[#475569] dark:text-[#CBD5E1] mt-1">{pendingLossWarnings[0].message}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              {pendingLossWarnings[0].suggestedUnitPricePaise && pendingLossWarnings[0].productId && (
                <button
                  type="button"
                  onClick={() => {
                    updateCartItem(pendingLossWarnings[0].productId!, {
                      unitPricePaise: pendingLossWarnings[0].suggestedUnitPricePaise,
                      enteredAsTotal: false,
                    });
                    setPendingLossWarnings(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#2553EB] text-white text-xs font-bold"
                >
                  Correct to {formatINRFromPaise(pendingLossWarnings[0].suggestedUnitPricePaise)} each
                </button>
              )}
              <button
                type="button"
                onClick={() => setPendingLossWarnings(null)}
                className="w-full py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] text-xs font-semibold"
              >
                Edit transaction
              </button>
              <button
                type="button"
                onClick={() => handleConfirm(true)}
                className="w-full py-2.5 rounded-xl bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100 text-xs font-semibold"
              >
                Confirm intentional loss
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingLossWarnings(null);
                  setCart([]);
                }}
                className="w-full py-2 text-xs text-[#EF4444] font-semibold"
              >
                Cancel sale
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Sale Barcode Modal */}
      {barcodeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 no-print">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="barcode-modal-title"
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-10 w-10 rounded-xl bg-[#FBBF24] text-[#090D18] flex items-center justify-center shrink-0">
                  <ScanBarcode className="h-5 w-5" />
                </span>
                <div>
                  <h4 id="barcode-modal-title" className="font-display font-extrabold text-lg text-[#0E1322] dark:text-white">
                    Add Quick Sale Barcode
                  </h4>
                  <p className="text-xs text-[#64748B]">Scan a USB barcode, type a SKU/product name, or tap a chip below.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBarcodeModalOpen(false)}
                aria-label="Close barcode scanner"
                className="p-1.5 rounded-lg hover:bg-[#F5F6F8] dark:hover:bg-white/10"
              >
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleBarcodeAdd(barcodeInput);
              }}
              className="flex gap-2"
            >
              <input
                autoFocus
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode or enter SKU / name (e.g. Biscuits)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CBD2DF] dark:border-[#252D42] bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[#2553EB]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#0E1322] text-[#FBBF24] text-xs font-bold hover:bg-[#2553EB] hover:text-white transition-colors"
              >
                Add Item
              </button>
            </form>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Quick-Tap Active Products ({activeProducts.length})
              </p>
              {activeProducts.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center border border-dashed rounded-xl">
                  No products yet. Import invoice VV-028 in AI Scanner or add products in Inventory.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-52 overflow-y-auto pr-1">
                  {activeProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleBarcodeAdd(p.sku || p.id)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] bg-[#F5F6F8] dark:bg-white/5 hover:border-[#2553EB] text-left transition-colors"
                    >
                      <span className="font-semibold text-xs text-[#0E1322] dark:text-white">{p.name}</span>
                      <span className="font-mono text-[11px] text-[#2553EB] font-bold">
                        {formatINRFromPaise(p.sellingPricePaise)}
                      </span>
                      {p.sku && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-[#0D111A] text-[#64748B]">
                          {p.sku}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5E7EB] dark:border-[#252D42]">
              <button
                type="button"
                onClick={() => setBarcodeModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#2553EB] text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      <UpiQrModal
        open={upiQrOpen}
        onClose={() => setUpiQrOpen(false)}
        title={cart.length > 0 ? 'Scan to Pay Bill' : lastReceipt ? `Bill ${lastReceipt.receiptNumber}` : 'Shop UPI QR'}
        subtitle={workspace.business.name}
        amountPaise={
          cart.length > 0
            ? gstRatePct > 0
              ? totals.totalPaise + Math.round((totals.totalPaise * gstRatePct) / 100)
              : totals.totalPaise
            : lastReceipt?.totalPaise || 0
        }
        note={lastReceipt && cart.length === 0 ? `Bill ${lastReceipt.receiptNumber}` : `Bill at ${workspace.business.name}`}
      />
      <ThermalReceiptModal open={thermalOpen} onClose={() => setThermalOpen(false)} {...thermalReceiptProps} />
    </AppShell>
  );
}
