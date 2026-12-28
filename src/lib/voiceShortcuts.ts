import type { CashDepositDestination, ExpenseCategory } from '../types/domain';
import type { SupportedLanguage } from '../i18n';

export interface ParsedExpenseDraft {
  category: ExpenseCategory;
  description: string;
  amountRupees: number;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank';
  expenseDate: string;
  explanation: string;
}

export interface ParsedDepositDraft {
  destination: CashDepositDestination;
  amountRupees: number;
  note: string;
  depositDate: string;
  explanation: string;
}

export type QuickVoiceShortcutResult =
  | { kind: 'expense'; draft: ParsedExpenseDraft }
  | { kind: 'deposit'; draft: ParsedDepositDraft };

const BASE_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, che: 6, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  bees: 20, tees: 30, chalis: 40, pachaas: 50, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  okati: 1, rendu: 2, moodu: 3, naalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8, tommidi: 9, padi: 10,
  iravai: 20, muppai: 30, nalabhai: 40, yaabhai: 50,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
  'ఒక': 1, 'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
  'ఇరవై': 20, 'ముప్పై': 30, 'నలభై': 40, 'యాభై': 50,
};

const SPOKEN_MULTIPLIERS: Array<{ pattern: RegExp; value: number }> = [
  { pattern: /\b(dedh\s*hazaar|dedh\s*hazar|डेढ़\s*ह[ज़ज]ार)\b/i, value: 1500 },
  { pattern: /\b(dhai\s*hazaar|dhai\s*hazar|ढाई\s*ह[ज़ज]ार)\b/i, value: 2500 },
  { pattern: /\b(dedh\s*sau|डेढ़\s*सौ)\b/i, value: 150 },
  { pattern: /\b(dhai\s*sau|ढाई\s*सौ)\b/i, value: 250 },
  { pattern: /(పది\s*వేలు|padi\s*velu|ten\s*thousand|das\s*haza[ar]+|दस\s*ह[ज़ज]ार)/i, value: 10000 },
  { pattern: /(ఐదు\s*వేలు|aidu\s*velu|five\s*thousand|pa?anch\s*haza[ar]+|पा[ँं]च\s*ह[ज़ज]ार)/i, value: 5000 },
  { pattern: /(మూడు\s*వేలు|moodu\s*velu|three\s*thousand|teen\s*haza[ar]+|तीन\s*ह[ज़ज]ार)/i, value: 3000 },
  { pattern: /(రెండు\s*వేలు|rendu\s*velu|two\s*thousand|do\s*haza[ar]+|दो\s*ह[ज़ज]ार)/i, value: 2000 },
  { pattern: /(ఒక\s*వెయ్యి|వెయ్యి|veyyi|one\s*thousand|thousand|ek\s*haza[ar]+|haza[ar]+|ह[ज़ज]ार)/i, value: 1000 },
  { pattern: /(ఐదు\s*వందలు|aidu\s*vandalu|five\s*hundred|pa?anch\s*sau|पा[ँं]च\s*सौ)/i, value: 500 },
  { pattern: /(రెండు\s*వందలు|rendu\s*vandalu|two\s*hundred|do\s*sau|दो\s*सौ)/i, value: 200 },
  { pattern: /(మూడు\s*వందలు|moodu\s*vandalu|three\s*hundred|teen\s*sau|तीन\s*सौ)/i, value: 300 },
  { pattern: /(వంద|vanda|hundred|ek\s*sau|सौ)/i, value: 100 },
];

export function extractSpokenAmountRupees(rawText: string): number {
  const normalized = rawText.replace(/,/g, '').replace(/[₹]/g, ' ₹ ');
  const digitMatch = normalized.match(/(\d+(?:\.\d{1,2})?)/);
  if (digitMatch) {
    const val = Number(digitMatch[1]);
    // Support shorthand like "5k" or "2 hazaar"
    const after = normalized.slice((digitMatch.index || 0) + digitMatch[0].length).trim().toLowerCase();
    if (/^(k|thousand|haza[ar]+|ह[ज़ज]ार|వేలు|వెయ్యి)\b/i.test(after)) {
      return Math.round(val * 1000);
    }
    if (/^(hundred|sau|सौ|వందలు|వంద)\b/i.test(after)) {
      return Math.round(val * 100);
    }
    return Math.max(0, Math.round(val));
  }

  for (const m of SPOKEN_MULTIPLIERS) {
    if (m.pattern.test(rawText)) return m.value;
  }

  const tokens = rawText.toLowerCase().replace(/[,.;!?]/g, ' ').split(/\s+/);
  for (const tok of tokens) {
    if (BASE_NUMBERS[tok] !== undefined) return BASE_NUMBERS[tok];
  }
  return 0;
}

const DEPOSIT_PATTERN =
  /(\b(deposit|deposited|bank\s*deposit|cash\s*deposit|put\s+in\s+bank|transfer(?:red)?\s+to\s+bank|to\s+bank|into\s+bank|safe|locker|galla|tijori|owner\s*draw|withdrawal|withdraw|jama|bank\s*mein|bank\s*me|bank\s*lo|galla\s*nundi|deposit\s*chesanu|jama\s*chesanu)\b|(जमा|बैंक\s*में|बैंक\s*जमा|गल्ले\s*से|गल्ला|तिजोरी|कैश\s*जमा|नकद\s*जमा|డిపాజిట్|జమ|బ్యాంక్[‌]?లో|బ్యాంకులో|గల్లా|సేఫ్))/i;

const EXPENSE_PATTERN =
  /(\b(expense|spent|spend|paid|pay|chai|tea|coffee|snack|tiffin|breakfast|lunch|electricity|current\s*bill|eb\s*bill|power\s*bill|rent|salary|wage|staff|auto|rickshaw|transport|petrol|diesel|fuel|delivery|bag|bags|packing|packaging|repair|maintenance|cleaning|water|kharcha|kharch|kharchu|bijli|kiraya|tankhwa|bhada|safai|kattanu|ichanu|adde|jeetham)\b|(खर्च|खर्चा|चाय|नाश्ता|बिजली|किराया|तनख्वाह|वेतन|ऑटो|पेट्रोल|डीज़ल|भाड़ा|सफाई|पैकिंग|मरम्मत|दिए|दिया|ఖర్చు|టీ|టిఫిన్|కరెంట్|అద్దె|జీతం|ఆటో|పెట్రోల్|డీజిల్|డెలివరీ|ప్యాకింగ్|రిపేర్|కట్టాను|ఇచ్చాను|శుభ్రత))/i;

function detectExpenseCategory(text: string): ExpenseCategory {
  if (/(electric|current\s*bill|power|eb\s*bill|bijli|बिजली|కరెంట్)/i.test(text)) return 'electricity';
  if (/(rent|kiraya|किराया|adde|అద్దె)/i.test(text)) return 'rent';
  if (/(salary|wage|staff|tankhwa|vetan|तनख्वाह|वेतन|jeetham|జీతం)/i.test(text)) return 'salary';
  if (/(auto|rickshaw|transport|petrol|diesel|fuel|delivery|bhada|ऑटो|पेट्रोल|डीज़ल|भाड़ा|ఆటో|పెట్రోల్|డీజిల్|డెలివరీ)/i.test(text)) {
    return 'transportation';
  }
  if (/(pack|bag|carry\s*bag|box|carton|tape|पैकिंग|ప్యాకింగ్|బ్యాగ్)/i.test(text)) return 'packaging';
  if (/(repair|fix|maintenance|plumb|service|clean|safai|मरम्मत|सफाई|రిపేర్|శుభ్రత)/i.test(text)) return 'maintenance';
  return 'other';
}

function detectExpensePaymentMethod(text: string): 'cash' | 'upi' | 'card' | 'bank' {
  if (/(upi|gpay|phonepe|paytm|qr|online|యూపీఐ|यूपीआई)/i.test(text)) return 'upi';
  if (/(card|swipe|debit|credit\s*card|कार्ड|కార్డు)/i.test(text)) return 'card';
  if (/(bank\s*transfer|neft|imps|rtgs|account|बैंक|బ్యాంక్)/i.test(text)) return 'bank';
  return 'cash';
}

function detectDepositDestination(text: string): CashDepositDestination {
  if (/(safe|locker|tijori|vault|तिजोरी|సేఫ్|లాకర్)/i.test(text)) return 'safe';
  if (/(owner|personal|home|draw|withdraw|घर|ఇంటికి|సొంత|मालिक)/i.test(text)) return 'owner_draw';
  if (/(upi|wallet|phonepe|paytm|gpay|यूपीआई|యూపీఐ)/i.test(text)) return 'upi';
  return 'bank';
}

function buildCleanDescription(text: string, fallback: string): string {
  const cleaned = text
    .replace(/[₹]/g, ' ')
    .replace(/\b(rs\.?|rupees?|inr|only|paid|spent|expense|deposit|deposited|cash|record|log|add)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 3) return cleaned.slice(0, 72);
  return fallback;
}

const EXPENSE_LABELS: Record<ExpenseCategory, { en: string; hi: string; te: string }> = {
  electricity: { en: 'Electricity bill', hi: 'बिजली का बिल', te: 'కరెంట్ బిల్లు' },
  rent: { en: 'Shop rent', hi: 'दुकान का किराया', te: 'దుకాణం అద్దె' },
  salary: { en: 'Staff salary', hi: 'स्टाफ वेतन', te: 'సిబ్బంది జీతం' },
  transportation: { en: 'Transport / Fuel', hi: 'ट्रांसपोर्ट / पेट्रोल', te: 'రవాణా / పెట్రోల్' },
  packaging: { en: 'Packaging bags', hi: 'पैकिंग बैग', te: 'ప్యాకింగ్ బ్యాగులు' },
  maintenance: { en: 'Maintenance / Cleaning', hi: 'मरम्मत / सफाई', te: 'మరమ్మత్తు / శుభ్రత' },
  other: { en: 'Daily shop expense', hi: 'दैनिक दुकान खर्च', te: 'రోజువారీ దుకాణ ఖర్చు' },
};

export const DEPOSIT_DESTINATION_LABELS: Record<CashDepositDestination, { en: string; hi: string; te: string }> = {
  bank: { en: 'Bank account', hi: 'बैंक खाता', te: 'బ్యాంక్ ఖాతా' },
  upi: { en: 'UPI / Digital wallet', hi: 'UPI / वॉलेट', te: 'UPI / డిజిటల్ వాలెట్' },
  safe: { en: 'Shop safe / locker', hi: 'तिजोरी / सेफ', te: 'దుకాణం సేఫ్ / లాకర్' },
  owner_draw: { en: 'Owner withdrawal', hi: 'मालिक निकासी', te: 'యజమాని విత్‌డ్రా' },
};

export function parseExpenseOrDepositLocally(
  rawText: string,
  lang: SupportedLanguage,
  forcedMode?: 'expense' | 'deposit'
): QuickVoiceShortcutResult | null {
  const text = rawText.trim();
  if (!text) return null;

  const isDeposit = forcedMode === 'deposit' || (!forcedMode && DEPOSIT_PATTERN.test(text));
  const isExpense = forcedMode === 'expense' || (!forcedMode && EXPENSE_PATTERN.test(text));

  if (!isDeposit && !isExpense) return null;

  const amountRupees = extractSpokenAmountRupees(text);
  const today = new Date().toISOString().slice(0, 10);

  if (isDeposit) {
    const destination = detectDepositDestination(text);
    const destLabel = DEPOSIT_DESTINATION_LABELS[destination];
    const note = buildCleanDescription(text, destLabel.en);
    const explanation =
      lang === 'hi'
        ? `कैश डिपॉज़िट ड्राफ्ट तैयार है: ₹${amountRupees.toLocaleString('en-IN')} (${destLabel.hi})। कृपया जाँच कर सेव करें।`
        : lang === 'te'
          ? `క్యాష్ డిపాజిట్ డ్రాఫ్ట్ సిద్ధంగా ఉంది: ₹${amountRupees.toLocaleString('en-IN')} (${destLabel.te}). దయచేసి నిర్ధారించి సేవ్ చేయండి.`
          : `Cash deposit draft ready: ₹${amountRupees.toLocaleString('en-IN')} to ${destLabel.en}. Review and confirm to log.`;
    return {
      kind: 'deposit',
      draft: {
        destination,
        amountRupees,
        note,
        depositDate: today,
        explanation,
      },
    };
  }

  const category = detectExpenseCategory(text);
  const paymentMethod = detectExpensePaymentMethod(text);
  const catLabel = EXPENSE_LABELS[category];
  const description = buildCleanDescription(text, catLabel.en);
  const explanation =
    lang === 'hi'
      ? `खर्च ड्राफ्ट तैयार है: ₹${amountRupees.toLocaleString('en-IN')} — ${catLabel.hi} (${paymentMethod.toUpperCase()})। कृपया पुष्टि करें।`
      : lang === 'te'
        ? `ఖర్చు డ్రాఫ్ట్ సిద్ధంగా ఉంది: ₹${amountRupees.toLocaleString('en-IN')} — ${catLabel.te} (${paymentMethod.toUpperCase()}). దయచేసి నిర్ధారించండి.`
        : `Expense draft ready: ₹${amountRupees.toLocaleString('en-IN')} for ${catLabel.en} (${paymentMethod.toUpperCase()}). Review and confirm to save.`;

  return {
    kind: 'expense',
    draft: {
      category,
      description,
      amountRupees,
      paymentMethod,
      expenseDate: today,
      explanation,
    },
  };
}

export const REGIONAL_VOICE_EXAMPLES: Record<
  SupportedLanguage,
  { expense: string[]; deposit: string[]; expenseHint: string; depositHint: string }
> = {
  en: {
    expense: ['Chai & snacks ₹40 cash', 'Electricity bill ₹1200 UPI', 'Auto delivery ₹150'],
    deposit: ['Bank deposit ₹5000', 'Put ₹2000 in shop safe', 'Owner draw ₹1000'],
    expenseHint: 'Say e.g. "Chai ₹40 cash" or "Electricity bill ₹1200"',
    depositHint: 'Say e.g. "Bank deposit ₹5000" or "Put ₹2000 in safe"',
  },
  hi: {
    expense: ['चाय और नाश्ता ₹40 नकद', 'बिजली बिल ₹1200 UPI', 'ऑटो भाड़ा ₹150'],
    deposit: ['बैंक में ₹5000 जमा', 'तिजोरी में ₹2000 जमा', 'घर के लिए ₹1000 निकाले'],
    expenseHint: 'बोलें: "चाय ₹40" या "बिजली बिल ₹1200 UPI"',
    depositHint: 'बोलें: "बैंक में ₹5000 जमा" या "तिजोरी में ₹2000"',
  },
  te: {
    expense: ['టీ మరియు టిఫిన్ ₹40 క్యాష్', 'కరెంట్ బిల్ ₹1200 UPI', 'ఆటో ఖర్చు ₹150'],
    deposit: ['బ్యాంక్‌లో ₹5000 జమ', 'సేఫ్‌లో ₹2000 డిపాజిట్', 'ఇంటి కోసం ₹1000'],
    expenseHint: 'చెప్పండి: "టీ ₹40" లేదా "కరెంట్ బిల్ ₹1200"',
    depositHint: 'చెప్పండి: "బ్యాంక్‌లో ₹5000 జమ" లేదా "సేఫ్‌లో ₹2000"',
  },
};
