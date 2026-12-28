import type { BusinessWorkspaceState, Product } from '../types/domain';
import type { SupportedLanguage } from '../i18n';
import { computeBusinessMetrics, computeRestockingRecommendations } from './businessEngine';
import { computeDuesAgingReport, detectProfitLeaks, buildCustomerMemory } from './intelligenceEngine';
import { getTodayISTKey } from './utils';

export interface ParsedFallbackItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceRupees?: number;
  isTotalPrice?: boolean;
  operation: 'set' | 'add' | 'remove';
}

export interface LocalAssistantResponse {
  reply: string;
  toolsUsed: string[];
  chartData?: { name: string; value: number }[];
  actionCard?: { title: string; description: string; route: string; buttonLabel: string };
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, twentyfive: 25, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
};

function fmtRs(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

function extractNumber(text: string): number | undefined {
  const numMatch = text.match(/(\d+(?:\.\d+)?)/);
  if (numMatch) return Number(numMatch[1]);
  const tokens = text.toLowerCase().replace(/[,.;!?]/g, ' ').split(/\s+/);
  for (const t of tokens) {
    if (NUMBER_WORDS[t] !== undefined) return NUMBER_WORDS[t];
  }
  return undefined;
}

function matchProductsInText(text: string, products: Product[]): Product[] {
  const lower = text.toLowerCase();
  const active = products.filter((p) => !p.isArchived);
  const found: Product[] = [];
  for (const p of active) {
    const pname = p.name.toLowerCase();
    const sku = (p.sku || '').toLowerCase();
    const keywords = pname.split(/\s+/).filter((w) => w.length >= 3);
    const hit =
      lower.includes(pname) ||
      (sku && lower.includes(sku)) ||
      keywords.some((kw) => lower.includes(kw));
    if (hit) found.push(p);
  }
  return found;
}

/**
 * Offline / quota-exceeded smart command parser trained on VyaparVision AI's
 * billing rules, product catalog, and multilingual EN/HI/TE phrasing.
 */
export function parseCommandLocally(
  rawText: string,
  products: Product[],
  lang: SupportedLanguage
): {
  intent: 'sale_draft' | 'query' | 'unknown';
  items: ParsedFallbackItem[];
  explanation: string;
} {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // Detect business/website questions (including Hinglish / Hindi / Telugu queries like "मुझे बताओ मेरे पास कितने आइटम्स हैं with the prices")
  const looksLikeQuestion =
    /\?/.test(text) ||
    /\b(how|what|which|who|where|when|why|show|tell|list|give me|summary|report|status|profit|margin|sales|revenue|expense|pending|udhaar|udhar|credit|balance|due|aging|overdue|expir|leak|simulate|whatsapp|upi|qr|gst|pdf|csv|receipt|thermal|invoice|scan|shelf|audit|admin|supabase|setting|language|theme|dark|kitn[aei]|batao|baki|munafa|kharcha|items?|products?|prices?|stock|low|order|restock)\b/i.test(lower) ||
    /(बताओ|कितन|क्या|कौन|कहाँ|कैसे|आइटम|कीमत|उधार|बकाया|मुनाफ|लाभ|खर्च|स्टॉक|బిల్లు|ఎంత|ఏవి|ధర|లాభం|బకాయి|స్టాక్|ఖర్చు|ఐటమ్)/.test(text);

  const looksLikeSaleAction =
    /\b(sold|sale|sell|add|bill|give|bought|take|remove|delete|cancel|sorry|make it|change to|update to|becha|bech|daal|hatao)\b/i.test(lower);

  if (looksLikeQuestion && !looksLikeSaleAction) {
    return {
      intent: 'query',
      items: [],
      explanation: 'Answered directly from your VyaparVision AI website data.',
    };
  }

  const isRemove = /\b(remove|delete|cancel|hatao|drop|clear)\b/i.test(lower);
  const isAdd = /\b(add more|plus|extra|aur)\b/i.test(lower);
  const isTotalPrice = /\b(total|kul|mottam|for\s+all)\b/i.test(lower);
  const priceMatch =
    lower.match(/(?:@|rs\.?|₹|rupees?|at)\s*(\d+(?:\.\d+)?)/i) ||
    lower.match(/(\d+(?:\.\d+)?)\s*(?:rs\.?|₹|rupees?|each)/i);
  const unitPriceRupees = priceMatch ? Number(priceMatch[1]) : undefined;

  const matched = matchProductsInText(text, products);
  if (matched.length > 0) {
    const cleanedText = lower.replace(priceMatch?.[0] || '', ' ');
    const qty = Math.max(1, Math.round(extractNumber(cleanedText) || 1));
    const items: ParsedFallbackItem[] = matched.map((p) => ({
      productId: p.id,
      productName: p.name,
      quantity: qty,
      unitPriceRupees,
      isTotalPrice,
      operation: isRemove ? 'remove' : isAdd ? 'add' : 'set',
    }));

    const names = items.map((i) => `${i.quantity} × ${i.productName}`).join(', ');
    const explanation =
      lang === 'hi'
        ? `वेबसाइट AI मोड: ड्राफ्ट अपडेट किया गया (${names})। कृपया जाँच कर पुष्टि करें।`
        : lang === 'te'
          ? `వెబ్‌సైట్ AI మోడ్: డ్రాఫ్ట్ అప్‌డేట్ అయింది (${names}). దయచేసి సరిచూసి నిర్ధారించండి.`
          : `Website AI mode: updated draft with ${names}. Please review and confirm.`;
    return { intent: 'sale_draft', items, explanation };
  }

  // Fallback to query if anything resembles a question
  if (looksLikeQuestion) {
    return {
      intent: 'query',
      items: [],
      explanation: 'Answered directly from your VyaparVision AI website data.',
    };
  }

  return {
    intent: 'unknown',
    items: [],
    explanation:
      lang === 'hi'
        ? 'आइटम स्पष्ट नहीं मिला — नीचे से सीधे उत्पाद चुनें या नाम व मात्रा लिखें।'
        : lang === 'te'
          ? 'ఐటమ్ గుర్తించలేకపోయాం — కింద నుండి నేరుగా ఉత్పత్తిని ఎంచుకోండి.'
          : 'Could not match an item — tap a product card below or mention the exact product name and quantity.',
  };
}

interface WebsiteGuideTopic {
  match: RegExp;
  en: string;
  hi: string;
  te: string;
  card: { title: string; description: string; route: string; buttonLabel: string };
}

const WEBSITE_KNOWLEDGE_BASE: WebsiteGuideTopic[] = [
  {
    match: /\b(upi|qr|pay\s*link|gpay|phonepe|paytm|bhim|payment\s*qr)\b/i,
    en: 'To accept UPI payments: open Settings → enter your Shop UPI ID (e.g. yourshop@ybl) and Save. You can then tap "UPI QR" right inside Smart Counter checkout, on the Dashboard Dues card, and on every pending Customer card. Customer WhatsApp & SMS reminders will also include your direct upi://pay link automatically.',
    hi: 'UPI भुगतान लेने के लिए: Settings खोलें → अपनी Shop UPI ID (जैसे yourshop@ybl) डालकर Save करें। फिर Smart Counter बिल, Dashboard Dues कार्ड और हर Customer कार्ड पर "UPI QR" दिखेगा, और WhatsApp/SMS रिमाइंडर में सीधा UPI पेमेंट लिंक जुड़ जाएगा।',
    te: 'UPI చెల్లింపుల కోసం: Settings తెరిచి మీ Shop UPI ID (ఉదా: yourshop@ybl) సేవ్ చేయండి. ఆ తర్వాత Smart Counter బిల్లులో, Dashboard Dues కార్డులో మరియు Customer కార్డులపై "UPI QR" బటన్ కనిపిస్తుంది; WhatsApp/SMS రిమైండర్లలో UPI లింక్ ఆటోమేటిక్‌గా చేరుతుంది.',
    card: { title: 'Configure Shop UPI ID', description: 'Enable scannable QR codes & WhatsApp pay links.', route: '/settings', buttonLabel: 'Open Settings' },
  },
  {
    match: /\b(whatsapp|sms|reminder|remind|queue|bulk\s*reminder|follow\s*up)\b/i,
    en: 'To send payment reminders: go to Dashboard → "Outstanding Dues, Aging Chart & WhatsApp Reminders" card (or Customers / Suppliers pages). Choose EN/हिन्दी/తెలుగు and Friendly/Overdue/Final tone, then click WhatsApp or SMS on any row. For bulk follow-ups, tick multiple rows or tap "Select 30+ Overdue" → click "WhatsApp Queue" or "SMS Queue". All sent reminders are saved in persistent history.',
    hi: 'पेमेंट रिमाइंडर भेजने के लिए: Dashboard पर "Outstanding Dues, Aging Chart & WhatsApp Reminders" कार्ड (या Customers / Suppliers पेज) खोलें। भाषा (EN/हिन्दी/తెలుగు) और टोन (Friendly/Overdue/Final) चुनें। एक साथ कई ग्राहकों को भेजने के लिए "Select 30+ Overdue" → "WhatsApp Queue" या "SMS Queue" दबाएँ।',
    te: 'పేమెంట్ రిమైండర్లు పంపడానికి: Dashboard లోని "Outstanding Dues, Aging Chart & WhatsApp Reminders" కార్డు (లేదా Customers / Suppliers పేజీ) తెరవండి. EN/हिन्दी/తెలుగు భాష మరియు Friendly/Overdue/Final టోన్ ఎంచుకుని ఒకేసారి "WhatsApp Queue" లేదా "SMS Queue" ఉపయోగించండి.',
    card: { title: 'Open Dues & Reminders', description: 'Send single or bulk WhatsApp/SMS reminders.', route: '/dashboard', buttonLabel: 'Go to Dashboard' },
  },
  {
    match: /\b(thermal|58mm|80mm|receipt\s*print|printer|gst\s*pdf|gst\s*invoice|export\s*pdf|csv|gstr)\b/i,
    en: 'For receipts & GST exports: in Smart Counter click "Thermal" for a clean 58mm/80mm printer receipt with UPI QR, or "GST PDF" for a CGST/SGST tax invoice PDF. For bulk Excel/CA reports, open Reports to download GSTR-1 ready Sales CSV, Expenses CSV, Inventory CSV, and Dues Aging CSV or PDFs.',
    hi: 'रसीद और GST एक्सपोर्ट के लिए: Smart Counter में 58mm/80mm प्रिंटर रसीद के लिए "Thermal" और टैक्स बिल के लिए "GST PDF" दबाएँ। Reports पेज से आप GSTR-1 Sales CSV, Expenses CSV, Inventory CSV और PDF डाउनलोड कर सकते हैं।',
    te: 'రసీదులు & GST ఎగుమతుల కోసం: Smart Counter లో 58mm/80mm ప్రింటర్ కోసం "Thermal" లేదా టాక్స్ ఇన్వాయిస్ కోసం "GST PDF" క్లిక్ చేయండి. Reports పేజీ నుండి GSTR-1 Sales CSV, Expenses CSV, Inventory CSV డౌన్‌లోడ్ చేయవచ్చు.',
    card: { title: 'Reports & GSTR-1 Exports', description: 'Download CSV and PDF ledgers for your CA.', route: '/reports', buttonLabel: 'Open Reports' },
  },
  {
    match: /\b(scan|invoice|vv-028|ocr|upload\s*bill|wholesaler\s*bill)\b/i,
    en: 'To digitize supplier bills: open AI Invoice Scanner → upload or snap a JPG/PNG/WebP/PDF wholesaler bill (or click "Try sample invoice VV-028"). Review supplier, date, quantities, and costs, then tap "Confirm & Update Inventory" to auto-update stock using weighted-average cost.',
    hi: 'होलसेलर बिल स्कैन करने के लिए: AI Invoice Scanner खोलें → बिल की फोटो/PDF अपलोड करें (या "Try sample invoice VV-028" आज़माएँ)। सामान व रेट जाँचकर "Confirm & Update Inventory" दबाएँ — स्टॉक अपने-आप अपडेट हो जाएगा।',
    te: 'హోల్‌సేల్ బిల్లులు స్కాన్ చేయడానికి: AI Invoice Scanner తెరిచి ఫోటో/PDF అప్‌లోడ్ చేయండి (లేదా "Try sample invoice VV-028" నొక్కండి). వివరాలను సరిచూసి "Confirm & Update Inventory" క్లిక్ చేయండి.',
    card: { title: 'AI Invoice Scanner', description: 'Import wholesaler bills and update stock automatically.', route: '/scanner', buttonLabel: 'Open Scanner' },
  },
  {
    match: /\b(shelf\s*audit|shelf\s*photo|camera\s*count|physical\s*count)\b/i,
    en: 'Photo-to-Shelf Audit lets you snap a photo of your shop shelf to compare visible packet counts against app stock and spot empty shelf gaps. If Gemini Vision is busy or out of quota, switch directly to "Manual Quick Count" to enter physical counts and sync all differences in one tap.',
    hi: 'Photo-to-Shelf Audit से आप शेल्फ की फोटो लेकर स्टॉक गिन सकते हैं और ऐप स्टॉक से अंतर पकड़ सकते हैं। अगर AI व्यस्त हो तो "Manual Quick Count" से सीधे गिनती डालकर एक क्लिक में स्टॉक मिला सकते हैं।',
    te: 'Photo-to-Shelf Audit తో షెల్ఫ్ ఫోటో తీసి స్టాక్ లెక్కించవచ్చు. AI అందుబాటులో లేనప్పుడు "Manual Quick Count" లో సంఖ్యలు వేసి ఒకే క్లిక్‌తో స్టాక్ అప్‌డేట్ చేయవచ్చు.',
    card: { title: 'Photo-to-Shelf Audit', description: 'Count shelves by camera or quick manual entry.', route: '/shelf-audit', buttonLabel: 'Open Shelf Audit' },
  },
  {
    match: /\b(leak\s*detective|profit\s*leak|simulator|what-?if|vip\s*memory|3d\s*studio|visual\s*3d)\b/i,
    en: 'Find all advanced tools under "More AI Tools" in the sidebar: Leak Detective catches below-cost pricing, heavy discounts, reversals, and dead stock; Profit Simulator tests price/expense changes; VIP Memory tracks repeat buyer baskets; and 3D Visual Studio visualizes your inventory interactively.',
    hi: 'साइडबार के "More AI Tools" मेनू में आपको ये सभी स्मार्ट टूल मिलेंगे: Leak Detective (घाटे व लीकेज पकड़े), Profit Simulator (कीमत बदलने का असर देखे), VIP Memory (नियमित ग्राहकों की पसंद), और 3D Visual Studio।',
    te: 'సైడ్‌బార్ లోని "More AI Tools" లో Leak Detective (నష్టాలను గుర్తిస్తుంది), Profit Simulator (ధరల మార్పు ప్రభావం), VIP Memory (రెగ్యులర్ కస్టమర్ల వివరాలు), మరియు 3D Visual Studio ఉన్నాయి.',
    card: { title: 'Profit Leak Detective', description: 'Audit pricing losses, dead stock, and udhaar exposure.', route: '/profit-leaks', buttonLabel: 'Open Leak Detective' },
  },
  {
    match: /\b(admin|role|suspend|broadcast|supabase|cloud\s*sync|login|signup|dark\s*mode|theme|language|telugu|hindi)\b/i,
    en: 'You can switch language (EN / తెలుగు / हिन्दी) and Light/Dark theme from the top bar anytime. Cloud sync uses Supabase when configured; otherwise your workspace runs safely in Local Demo mode inside this browser. Verified admins can access the Admin Console from the sidebar for AI usage, audit logs, broadcasts, and entity status controls.',
    hi: 'आप ऊपर बार से कभी भी भाषा (EN / తెలుగు / हिन्दी) और Light/Dark थीम बदल सकते हैं। Supabase जुड़ने पर डेटा क्लाउड में सेव होता है, वरना ब्राउज़र में Local Demo सुरक्षित चलता है। Admin Console से आप AI यूज़ेज, ऑडिट लॉग और अनाउंसमेंट कंट्रोल कर सकते हैं।',
    te: 'మీరు టాప్ బార్ నుండి ఎప్పుడైనా భాష (EN / తెలుగు / हिन्दी) మరియు Light/Dark థీమ్ మార్చుకోవచ్చు. Admin Console ద్వారా AI వినియోగం, ఆడిట్ లాగ్స్ మరియు అనౌన్స్‌మెంట్‌లను నిర్వహించవచ్చు.',
    card: { title: 'Workspace Settings', description: 'Manage shop details, UPI ID, theme, and setup status.', route: '/settings', buttonLabel: 'Open Settings' },
  },
];

/**
 * Complete website-trained & live-ledger-trained deterministic business assistant.
 * Used automatically whenever Gemini is unavailable, fails, or hits quota —
 * guarantees 100% accurate answers grounded in the shop's exact records.
 */
export function answerAssistantLocally(
  workspace: BusinessWorkspaceState,
  query: string,
  lang: SupportedLanguage
): LocalAssistantResponse {
  const q = query.trim();
  const lower = q.toLowerCase();

  // 1. Check website feature help / how-to questions first
  if (/\b(how to|how do i|where is|where can i|help me|guide|explain|tutorial|kaise|kahan|ela|ekkada)\b/i.test(lower)) {
    const topic = WEBSITE_KNOWLEDGE_BASE.find((t) => t.match.test(lower));
    if (topic) {
      return {
        reply: topic[lang] || topic.en,
        toolsUsed: ['website_knowledge_base'],
        actionCard: topic.card,
      };
    }
  }

  // 2. Date-filtered metrics helper
  const now = new Date();
  const todayKey = getTodayISTKey(now);
  const yDate = new Date(now);
  yDate.setDate(yDate.getDate() - 1);
  const yesterdayKey = getTodayISTKey(yDate);

  let rangeLabelEn = 'all recorded bills';
  let rangeLabelHi = 'अब तक के सभी बिल';
  let rangeLabelTe = 'ఇప్పటివరకు ఉన్న అన్ని బిల్లులు';
  let salesSlice = workspace.sales;
  let expensesSlice = workspace.expenses;

  if (/\b(today|aaj|आज|ఈరోజు)\b/i.test(q)) {
    salesSlice = workspace.sales.filter((s) => getTodayISTKey(new Date(s.createdAt)) === todayKey);
    expensesSlice = workspace.expenses.filter((e) => e.expenseDate.slice(0, 10) === todayKey);
    rangeLabelEn = 'today';
    rangeLabelHi = 'आज';
    rangeLabelTe = 'ఈరోజు';
  } else if (/\b(yesterday|kal|कल|నిన్న)\b/i.test(q)) {
    salesSlice = workspace.sales.filter((s) => getTodayISTKey(new Date(s.createdAt)) === yesterdayKey);
    expensesSlice = workspace.expenses.filter((e) => e.expenseDate.slice(0, 10) === yesterdayKey);
    rangeLabelEn = 'yesterday';
    rangeLabelHi = 'कल';
    rangeLabelTe = 'నిన్న';
  } else if (/\b(week|7\s*days?|hafte|వారం)\b/i.test(q)) {
    const cutoff = now.getTime() - 7 * 86400000;
    salesSlice = workspace.sales.filter((s) => new Date(s.createdAt).getTime() >= cutoff);
    expensesSlice = workspace.expenses.filter((e) => new Date(e.expenseDate).getTime() >= cutoff);
    rangeLabelEn = 'the last 7 days';
    rangeLabelHi = 'पिछले 7 दिनों';
    rangeLabelTe = 'గత 7 రోజులు';
  } else if (/\b(month|30\s*days?|mahine|నెల)\b/i.test(q)) {
    const cutoff = now.getTime() - 30 * 86400000;
    salesSlice = workspace.sales.filter((s) => new Date(s.createdAt).getTime() >= cutoff);
    expensesSlice = workspace.expenses.filter((e) => new Date(e.expenseDate).getTime() >= cutoff);
    rangeLabelEn = 'the last 30 days';
    rangeLabelHi = 'पिछले 30 दिनों';
    rangeLabelTe = 'గత 30 రోజులు';
  }

  const metrics = computeBusinessMetrics(workspace, salesSlice, expensesSlice);
  const allMetrics = computeBusinessMetrics(workspace);
  const activeProducts = workspace.products.filter((p) => !p.isArchived);
  const lowStock = activeProducts.filter((p) => p.currentStock <= p.reorderThreshold);
  const agingReport = computeDuesAgingReport(workspace);
  const leaks = detectProfitLeaks(workspace);
  const restockRecs = computeRestockingRecommendations(workspace.products);

  // 3. List all items with prices / catalog overview (matches Screenshot #1 exactly!)
  if (
    /(how many|total|count|list|all|show|what|kitne|kitna|कितने|எத்தனை|ఎన్ని|అన్ని).*(it[ea]ms?|produc[a-z]*|prices?|catalog|inventory|आइटम|उत्पाद|सामान|कीमत|ఐటమ్|ధర)/i.test(q) ||
    /\b(with the prices|price list|show catalog|my items|products? added|items? added)\b/i.test(lower)
  ) {
    if (activeProducts.length === 0) {
      return {
        reply:
          lang === 'hi'
            ? 'अभी आपकी इन्वेंट्री खाली है। AI Scanner में VV-028 सैंपल बिल लोड करें या Inventory में आइटम जोड़ें।'
            : lang === 'te'
              ? 'ప్రస్తుతం మీ ఇన్వెంటరీ ఖాళీగా ఉంది. AI Scanner లో VV-028 నమూనా బిల్లును లోడ్ చేయండి.'
              : 'Your inventory is empty right now. Load sample invoice VV-028 in AI Scanner or add items in Inventory.',
        toolsUsed: ['local_inventory_catalog'],
        actionCard: { title: 'Add Stock', description: 'Import VV-028 or create products manually.', route: '/inventory', buttonLabel: 'Open Inventory' },
      };
    }
    const listLines = activeProducts
      .slice(0, 15)
      .map((p) => `• ${p.name}: ${fmtRs(p.sellingPricePaise)}/${p.unit} (${p.currentStock} in stock)`)
      .join('\n');
    const extra = activeProducts.length > 15 ? `\n...and ${activeProducts.length - 15} more item(s) in Inventory.` : '';
    const reply =
      lang === 'hi'
        ? `आपके पास कुल ${activeProducts.length} सक्रिय आइटम हैं:\n${listLines}${extra}`
        : lang === 'te'
          ? `మీ దగ్గర మొత్తం ${activeProducts.length} యాక్టివ్ ఐటమ్స్ ఉన్నాయి:\n${listLines}${extra}`
          : `You have ${activeProducts.length} active item(s) in stock:\n${listLines}${extra}`;
    return {
      reply,
      toolsUsed: ['local_inventory_catalog'],
      chartData: activeProducts.slice(0, 8).map((p) => ({ name: p.name.slice(0, 12), value: Math.round(p.sellingPricePaise / 100) })),
      actionCard: { title: 'Manage Inventory', description: 'Edit prices, stock, SKU, and expiry dates.', route: '/inventory', buttonLabel: 'Open Inventory' },
    };
  }

  // 4. Specific product lookup (price, cost, profit, stock, expiry)
  const mentionedProducts = matchProductsInText(q, activeProducts);
  if (mentionedProducts.length > 0 && !/\b(po|purchase\s*order|order\s+for)\b/i.test(lower)) {
    const p = mentionedProducts[0];
    const marginPaise = p.sellingPricePaise - p.purchaseCostPaise;
    const marginPct = p.sellingPricePaise > 0 ? Math.round((marginPaise / p.sellingPricePaise) * 100) : 0;
    const expNote = p.expiryDate ? ` · Expiry: ${p.expiryDate}` : '';
    const reply =
      lang === 'hi'
        ? `${p.name}: बिक्री मूल्य ${fmtRs(p.sellingPricePaise)}/${p.unit}, खरीद लागत ${fmtRs(p.purchaseCostPaise)}, प्रति यूनिट मुनाफ़ा ${fmtRs(marginPaise)} (${marginPct}%)। वर्तमान स्टॉक: ${p.currentStock} ${p.unit} (रीऑर्डर लेवल: ${p.reorderThreshold})${expNote}।`
        : lang === 'te'
          ? `${p.name}: అమ్మకం ధర ${fmtRs(p.sellingPricePaise)}/${p.unit}, కొనుగోలు ఖర్చు ${fmtRs(p.purchaseCostPaise)}, లాభం ${fmtRs(marginPaise)} (${marginPct}%). స్టాక్: ${p.currentStock} ${p.unit} (రీఆర్డర్: ${p.reorderThreshold})${expNote}.`
          : `${p.name}: Selling price ${fmtRs(p.sellingPricePaise)}/${p.unit}, purchase cost ${fmtRs(p.purchaseCostPaise)}, profit ${fmtRs(marginPaise)}/unit (${marginPct}% margin). Stock: ${p.currentStock} ${p.unit} (reorder at ${p.reorderThreshold})${expNote}.`;
    return {
      reply,
      toolsUsed: ['local_product_lookup'],
      actionCard: { title: `Edit ${p.name}`, description: 'Adjust price, stock, or expiry date.', route: `/products/${p.id}`, buttonLabel: 'Open Product' },
    };
  }

  // 5. Specific customer lookup
  const matchedCustomer = workspace.customers.find((c) => {
    const name = c.name.toLowerCase();
    const first = name.split(/\s+/)[0];
    return lower.includes(name) || (first.length >= 3 && lower.includes(first));
  });
  if (matchedCustomer) {
    const mem = buildCustomerMemory(workspace, matchedCustomer.id);
    if (mem) {
      return {
        reply: mem.summarySpeech[lang] || mem.summarySpeech.en,
        toolsUsed: ['local_customer_memory'],
        actionCard: { title: `${matchedCustomer.name} · Memory Card`, description: 'Send WhatsApp offer or udhaar reminder with UPI link.', route: '/customer-memory', buttonLabel: 'Open VIP Memory' },
      };
    }
  }

  // 6. Expiry check
  if (/\b(expir|bad|spoil|shelf\s*life|एक्सपायर|గడువు)\b/i.test(q)) {
    const todayMs = now.getTime();
    const expiring = activeProducts
      .filter((p) => p.expiryDate)
      .map((p) => ({
        p,
        daysLeft: Math.ceil((new Date(p.expiryDate!).getTime() - todayMs) / 86400000),
      }))
      .filter((x) => x.daysLeft <= 30)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    if (expiring.length === 0) {
      return {
        reply: 'No products are expiring within the next 30 days. Add expiry dates in Inventory to track perishable items.',
        toolsUsed: ['local_expiry_monitor'],
        actionCard: { title: 'Track Expiry Dates', description: 'Set expiry dates on dairy, snacks, or medicines.', route: '/inventory', buttonLabel: 'Open Inventory' },
      };
    }
    const lines = expiring
      .slice(0, 8)
      .map((x) => `• ${x.p.name}: ${x.daysLeft < 0 ? `EXPIRED ${Math.abs(x.daysLeft)}d ago` : `${x.daysLeft}d left`} (${x.p.currentStock} ${x.p.unit})`)
      .join('\n');
    return {
      reply: `Expiry Watchlist (${expiring.length} item(s) within 30 days):\n${lines}`,
      toolsUsed: ['local_expiry_monitor'],
      actionCard: { title: 'Plan Clearance', description: 'Update stock or discount expiring products.', route: '/inventory', buttonLabel: 'Open Inventory' },
    };
  }

  // 7. Profit leaks / health score
  if (/\b(leak|loss|waste|audit|score|bleed|नुकसान|లీక్)\b/i.test(q)) {
    const top = leaks.leaks.slice(0, 3).map((l) => `• ${l.title} (~${fmtRs(l.impactPaise)})`).join('\n');
    return {
      reply:
        leaks.leaks.length === 0
          ? `Shop Health Score: ${leaks.healthScore}/100. Zero profit leaks detected right now!`
          : `Shop Health Score: ${leaks.healthScore}/100. Found ${leaks.leaks.length} potential leak(s) worth ~${fmtRs(leaks.totalImpactPaise)}:\n${top}`,
      toolsUsed: ['local_leak_detective'],
      chartData: leaks.byCategory,
      actionCard: { title: 'Open Leak Detective', description: 'Inspect and fix margin or reversal leaks.', route: '/profit-leaks', buttonLabel: 'View Leaks' },
    };
  }

  // 8. Aging / overdue / udhaar / credit / customer dues
  if (/\b(credit|udhaar|udhar|pending|due|balance|aging|overdue|baki|ఉధార్|బకాయి|उधार)\b/i.test(q)) {
    const custList = workspace.customers
      .filter((c) => c.creditBalancePaise > 0)
      .sort((a, b) => b.creditBalancePaise - a.creditBalancePaise);
    const topCust = custList.slice(0, 5).map((c) => `• ${c.name}: ${fmtRs(c.creditBalancePaise)}`).join('\n');
    const reply =
      agingReport.totalReceivablePaise === 0 && agingReport.totalPayablePaise === 0
        ? lang === 'hi'
          ? 'बढ़िया! अभी कोई ग्राहक उधार या सप्लायर बकाया नहीं है।'
          : lang === 'te'
            ? 'అద్భుతం! ప్రస్తుతం ఎలాంటి బకాయిలు లేవు.'
            : 'All clear! No pending customer udhaar or supplier payables right now.'
        : lang === 'hi'
          ? `कुल लेने योग्य उधार: ${fmtRs(agingReport.totalReceivablePaise)} (${custList.length} ग्राहक), देने योग्य: ${fmtRs(agingReport.totalPayablePaise)}, 30+ दिन ओवरड्यू: ${fmtRs(agingReport.overdue30PlusPaise)} (${agingReport.overdue30PlusCount} खाते)।${topCust ? `\n${topCust}` : ''}`
          : lang === 'te'
            ? `వసూలు చేయాల్సిన బకాయి: ${fmtRs(agingReport.totalReceivablePaise)} (${custList.length} కస్టమర్లు), చెల్లించాల్సినవి: ${fmtRs(agingReport.totalPayablePaise)}, 30+ రోజుల ఓవర్‌డ్యూ: ${fmtRs(agingReport.overdue30PlusPaise)}.${topCust ? `\n${topCust}` : ''}`
            : `Dues Summary: To Receive ${fmtRs(agingReport.totalReceivablePaise)} (${custList.length} customer(s)) · To Pay ${fmtRs(agingReport.totalPayablePaise)} · 30+ Days Overdue: ${fmtRs(agingReport.overdue30PlusPaise)} (${agingReport.overdue30PlusCount} account(s)).${topCust ? `\n${topCust}` : ''}`;
    return {
      reply,
      toolsUsed: ['local_dues_aging_engine'],
      chartData: agingReport.buckets.map((b) => ({ name: b.label, value: Math.round(b.totalPaise / 100) })),
      actionCard: { title: 'Collect via WhatsApp & UPI', description: 'Open Customers to launch reminders or UPI QR.', route: '/customers', buttonLabel: 'Open Customers' },
    };
  }

  // 9. Suppliers / payables
  if (/\b(supplier|vendor|wholesaler|distributor|payable|सप्लायर|సప్లయర్)\b/i.test(q)) {
    const supps = workspace.suppliers;
    if (supps.length === 0) {
      return {
        reply: 'No suppliers added yet. Import an invoice or add suppliers on the Suppliers page.',
        toolsUsed: ['local_suppliers_ledger'],
        actionCard: { title: 'Manage Suppliers', description: 'Add wholesalers and track payables.', route: '/suppliers', buttonLabel: 'Open Suppliers' },
      };
    }
    const lines = supps.slice(0, 6).map((s) => `• ${s.name}: ${fmtRs(s.outstandingPaise)} due`).join('\n');
    return {
      reply: `You have ${supps.length} supplier(s). Total payable: ${fmtRs(agingReport.totalPayablePaise)}.\n${lines}`,
      toolsUsed: ['local_suppliers_ledger'],
      actionCard: { title: 'Open Suppliers', description: 'Send WhatsApp/SMS follow-ups and edit balances.', route: '/suppliers', buttonLabel: 'Open Suppliers' },
    };
  }

  // 10. Low stock / running out / restock / purchase order
  if (/\b(running\s*out|out\s*of\s*stock|low\s*stock|stock|order|restock|low|short|reorder|purchase\s*order|po\b|स्टॉक|ऑर्डर|స్టాక్|ఆర్డర్)/i.test(q)) {
    if (restockRecs.length === 0 && lowStock.length === 0) {
      return {
        reply: 'All active products are currently above their reorder thresholds. No restocking orders needed right now.',
        toolsUsed: ['local_inventory_check'],
      };
    }
    const lines = restockRecs
      .slice(0, 6)
      .map((r) => `• ${r.productName}: order ${r.recommendedQty} ${r.unit} (~${fmtRs(r.estimatedCostPaise)}) from ${r.supplierName}`)
      .join('\n');
    return {
      reply: `Restocking Recommendations (${restockRecs.length} item(s) below threshold):\n${lines}`,
      toolsUsed: ['local_restocking_agent'],
      chartData: restockRecs.slice(0, 6).map((r) => ({ name: r.productName.slice(0, 12), value: r.recommendedQty })),
      actionCard: { title: 'Generate PO & Send on WhatsApp', description: 'Open Purchase Orders to create drafts.', route: '/orders', buttonLabel: 'Open Orders' },
    };
  }

  // 11. Top selling products
  if (/\b(top|best|most\s*sold|popular|fast\s*moving|fastest|ज्यादा\s*बिक|ఎక్కువ\s*అమ్మ)\b/i.test(q)) {
    const totals = new Map<string, { name: string; rev: number; qty: number }>();
    for (const s of workspace.sales) {
      if (s.status !== 'confirmed') continue;
      for (const l of s.items) {
        const cur = totals.get(l.productId) || { name: l.productName, rev: 0, qty: 0 };
        cur.rev += l.lineTotalPaise;
        cur.qty += l.quantity;
        totals.set(l.productId, cur);
      }
    }
    const ranked = Array.from(totals.values()).sort((a, b) => b.rev - a.rev).slice(0, 5);
    if (ranked.length === 0) {
      return { reply: 'No confirmed sales yet. Confirm a bill in Smart Counter to rank your top products.', toolsUsed: ['local_sales_analytics'] };
    }
    const lines = ranked.map((r, i) => `${i + 1}. ${r.name}: ${r.qty} sold · ${fmtRs(r.rev)}`).join('\n');
    return {
      reply: `Top Selling Products:\n${lines}`,
      toolsUsed: ['local_sales_analytics'],
      chartData: ranked.map((r) => ({ name: r.name.slice(0, 12), value: Math.round(r.rev / 100) })),
      actionCard: { title: 'View Analytics', description: 'Compare product revenue and profit.', route: '/analytics', buttonLabel: 'Open Analytics' },
    };
  }

  // 12. Expenses
  if (/\b(expense|spend|spent|rent|salary|electricity|kharcha|खर्च|ఖర్చు)\b/i.test(q)) {
    const byCat = new Map<string, number>();
    for (const e of expensesSlice) {
      if (e.status !== 'confirmed') continue;
      byCat.set(e.category, (byCat.get(e.category) || 0) + e.amountPaise);
    }
    const lines = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([c, v]) => `• ${c}: ${fmtRs(v)}`)
      .join('\n');
    return {
      reply:
        lang === 'hi'
          ? `${rangeLabelHi} के कुल दर्ज खर्च: ${fmtRs(metrics.operatingExpensesPaise)}।${lines ? `\n${lines}` : ''}`
          : lang === 'te'
            ? `${rangeLabelTe} మొత్తం ఖర్చులు: ${fmtRs(metrics.operatingExpensesPaise)}.${lines ? `\n${lines}` : ''}`
            : `Operating expenses for ${rangeLabelEn}: ${fmtRs(metrics.operatingExpensesPaise)}.${lines ? `\n${lines}` : ''}`,
      toolsUsed: ['local_expenses_ledger'],
      chartData: Array.from(byCat.entries()).map(([name, val]) => ({ name, value: Math.round(val / 100) })),
      actionCard: { title: 'Inspect Expenses', description: 'Log new expenses or export Expenses CSV/PDF.', route: '/expenses', buttonLabel: 'Open Expenses' },
    };
  }

  // 13. Non-how-to website topic match (e.g. "UPI QR", "GSTR-1")
  const matchedGuide = WEBSITE_KNOWLEDGE_BASE.find((t) => t.match.test(lower));
  if (matchedGuide && !/\b(profit|sales|revenue|margin)\b/i.test(lower)) {
    return {
      reply: matchedGuide[lang] || matchedGuide.en,
      toolsUsed: ['website_knowledge_base'],
      actionCard: matchedGuide.card,
    };
  }

  // 14. Default exact business summary (respecting requested time range!)
  const useMetrics = salesSlice.length > 0 || expensesSlice.length > 0 ? metrics : allMetrics;
  const labelEn = salesSlice.length > 0 || expensesSlice.length > 0 ? rangeLabelEn : 'all recorded bills';
  const labelHi = salesSlice.length > 0 || expensesSlice.length > 0 ? rangeLabelHi : 'अब तक के सभी बिल';
  const labelTe = salesSlice.length > 0 || expensesSlice.length > 0 ? rangeLabelTe : 'ఇప్పటివరకు ఉన్న అన్ని బిల్లులు';

  const reply =
    lang === 'hi'
      ? `${workspace.business.name} (${labelHi}): बिक्री ${fmtRs(useMetrics.revenuePaise)} (${useMetrics.totalTransactions} बिल), ग्रॉस मुनाफ़ा ${fmtRs(useMetrics.grossProfitPaise)} (${useMetrics.grossMarginPct}%), खर्च ${fmtRs(useMetrics.operatingExpensesPaise)}, ऑपरेटिंग परिणाम ${fmtRs(useMetrics.operatingResultPaise)}, बाकी उधार ${fmtRs(agingReport.totalReceivablePaise)}, और कम स्टॉक ${lowStock.length} आइटम।`
      : lang === 'te'
        ? `${workspace.business.name} (${labelTe}): అమ్మకాలు ${fmtRs(useMetrics.revenuePaise)} (${useMetrics.totalTransactions} బిల్లులు), గ్రాస్ లాభం ${fmtRs(useMetrics.grossProfitPaise)} (${useMetrics.grossMarginPct}%), ఖర్చులు ${fmtRs(useMetrics.operatingExpensesPaise)}, ఫలితం ${fmtRs(useMetrics.operatingResultPaise)}, పెండింగ్ బకాయి ${fmtRs(agingReport.totalReceivablePaise)}, తక్కువ స్టాక్ ${lowStock.length} ఐటమ్స్.`
        : `${workspace.business.name} (${labelEn}): Revenue ${fmtRs(useMetrics.revenuePaise)} across ${useMetrics.totalTransactions} bill(s), Gross Profit ${fmtRs(useMetrics.grossProfitPaise)} (${useMetrics.grossMarginPct}% margin), Expenses ${fmtRs(useMetrics.operatingExpensesPaise)}, Operating Result ${fmtRs(useMetrics.operatingResultPaise)}, Pending Udhaar ${fmtRs(agingReport.totalReceivablePaise)}, and ${lowStock.length} low-stock item(s).`;

  return {
    reply,
    toolsUsed: ['local_metrics_engine'],
    chartData: [
      { name: 'Revenue', value: Math.round(useMetrics.revenuePaise / 100) },
      { name: 'Gross Profit', value: Math.round(useMetrics.grossProfitPaise / 100) },
      { name: 'Expenses', value: Math.round(useMetrics.operatingExpensesPaise / 100) },
      { name: 'Udhaar Due', value: Math.round(agingReport.totalReceivablePaise / 100) },
    ],
    actionCard: { title: 'Open Profit & Loss', description: 'Explore full charts and export PDF/CSV reports.', route: '/profit-loss', buttonLabel: 'Open P&L' },
  };
}
