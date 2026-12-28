import type { SupportedLanguage } from '../i18n';
import type { AgingBucketKey } from './intelligenceEngine';
import type { PurchaseOrder } from '../types/domain';

export type ReminderKind = 'customers' | 'suppliers';
export type ReminderTone = 'friendly' | 'overdue' | 'final';

export function cleanPhoneForSms(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d+]/g, '');
}

export function cleanPhoneForWhatsApp(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildSmsUrl(message: string, phone?: string): string {
  const cleaned = cleanPhoneForSms(phone);
  return cleaned
    ? `sms:${cleaned}?body=${encodeURIComponent(message)}`
    : `sms:?body=${encodeURIComponent(message)}`;
}

/**
 * Returns a direct WhatsApp chat URL when a valid phone number exists,
 * or a WhatsApp share-picker URL (`wa.me/?text=...`) when no phone is saved
 * so WhatsApp reminders always remain one click away.
 */
export function buildWhatsAppUrl(message: string, phone?: string): string {
  const cleaned = cleanPhoneForWhatsApp(phone);
  return cleaned
    ? `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildPaymentReminderMessage(opts: {
  kind: ReminderKind;
  shopName: string;
  personName: string;
  amountPaise: number;
  lang: SupportedLanguage;
  tone?: ReminderTone;
  ageDays?: number;
  shopPhone?: string;
  upiId?: string;
}): string {
  const { kind, shopName, personName, amountPaise, lang, tone = 'friendly', ageDays, shopPhone, upiId } = opts;
  const amt = Math.round(amountPaise / 100).toLocaleString('en-IN');
  const ageSuffixEn = typeof ageDays === 'number' && ageDays > 0 ? ` (pending ${ageDays} day${ageDays === 1 ? '' : 's'})` : '';
  const ageSuffixHi = typeof ageDays === 'number' && ageDays > 0 ? ` (${ageDays} दिनों से बाकी)` : '';
  const ageSuffixTe = typeof ageDays === 'number' && ageDays > 0 ? ` (${ageDays} రోజులుగా పెండింగ్)` : '';
  const cleanUpi = upiId?.trim() || '';
  const upiLink =
    cleanUpi && kind === 'customers' && amountPaise > 0
      ? `\nUPI ID: ${cleanUpi}\nPay now: upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(shopName.slice(0, 40))}&am=${(amountPaise / 100).toFixed(2)}&cu=INR`
      : '';
  const contactLine = shopPhone ? `\n📞 ${shopPhone}` : '';

  if (kind === 'customers') {
    if (lang === 'hi') {
      if (tone === 'final') {
        return `नमस्ते ${personName} जी,\n${shopName} से अंतिम विनम्र अनुरोध: आपका ₹${amt} का उधार${ageSuffixHi} अभी भी बाकी है। कृपया आज ही नकद या UPI से भुगतान कर दें ताकि खाता अपडेट रहे। धन्यवाद!${upiLink}${contactLine}`;
      }
      if (tone === 'overdue') {
        return `नमस्ते ${personName} जी,\n${shopName} से रिमाइंडर: आपका ₹${amt} का बकाया${ageSuffixHi} ओवरड्यू हो गया है। कृपया जल्द से जल्द नकद या UPI से भुगतान करके पुष्टि कर दें। धन्यवाद!${upiLink}${contactLine}`;
      }
      return `नमस्ते ${personName} जी!\n${shopName} से विनम्र रिमाइंडर: आपका ₹${amt} का उधार बाकी है। कृपया सुविधा के अनुसार नकद या UPI से भुगतान कर दें। धन्यवाद!${upiLink}${contactLine}`;
    }
    if (lang === 'te') {
      if (tone === 'final') {
        return `నమస్తే ${personName} గారు,\n${shopName} నుండి చివరి రిమైండర్: మీ ₹${amt} బకాయి${ageSuffixTe} ఇంకా పెండింగ్‌లో ఉంది. దయచేసి ఈరోజే క్యాష్ లేదా UPI ద్వారా చెల్లించి ఖాతాను క్లియర్ చేయండి. ధన్యవాదాలు!${upiLink}${contactLine}`;
      }
      if (tone === 'overdue') {
        return `నమస్తే ${personName} గారు,\n${shopName} నుండి రిమైండర్: మీ ₹${amt} బకాయి${ageSuffixTe} గడువు దాటింది. దయచేసి వీలైనంత త్వరగా క్యాష్ లేదా UPI ద్వారా చెల్లించండి. ధన్యవాదాలు!${upiLink}${contactLine}`;
      }
      return `నమస్తే ${personName} గారు!\n${shopName} నుండి చిన్న రిమైండర్: మీ బకాయి ₹${amt} ఉంది. దయచేసి వీలైనప్పుడు క్యాష్ లేదా UPI ద్వారా చెల్లించండి. ధన్యవాదాలు!${upiLink}${contactLine}`;
    }
    if (tone === 'final') {
      return `Namaste ${personName} ji,\nFinal polite reminder from ${shopName}: your pending udhaar of Rs.${amt}${ageSuffixEn} is still unpaid. Kindly settle today via Cash or UPI so we can update your ledger. Thank you!${upiLink}${contactLine}`;
    }
    if (tone === 'overdue') {
      return `Namaste ${personName} ji,\nPayment overdue reminder from ${shopName}: your balance of Rs.${amt}${ageSuffixEn} is past due. Please complete payment soon via Cash or UPI and confirm. Thank you!${upiLink}${contactLine}`;
    }
    return `Namaste ${personName} ji!\nFriendly payment reminder from ${shopName}: your pending balance is Rs.${amt}. Please pay at your convenience via Cash or UPI. Thank you!${upiLink}${contactLine}`;
  }

  // Suppliers
  if (lang === 'hi') {
    if (tone === 'final' || tone === 'overdue') {
      return `नमस्ते ${personName} जी,\n${shopName} से महत्वपूर्ण अपडेट: हमारे खाते में ₹${amt} बकाया${ageSuffixHi} दर्ज है। कृपया भुगतान विवरण व समय सीमा की पुष्टि करें। धन्यवाद!${contactLine}`;
    }
    return `नमस्ते ${personName} जी,\n${shopName} की ओर से संदेश: हमारे रिकॉर्ड में ₹${amt} बकाया दिख रहा है। भुगतान की पुष्टि व समय बता दें। धन्यवाद!${contactLine}`;
  }
  if (lang === 'te') {
    if (tone === 'final' || tone === 'overdue') {
      return `నమస్తే ${personName} గారు,\n${shopName} నుండి ముఖ్య సమాచారం: మా ఖాతాలో ₹${amt} బకాయి${ageSuffixTe} ఉంది. దయచేసి చెల్లింపు వివరాలను నిర్ధారించండి. ధన్యవాదాలు!${contactLine}`;
    }
    return `నమస్తే ${personName} గారు,\n${shopName} నుండి సందేశం: మా లెక్క ప్రకారం ₹${amt} చెల్లించవలసి ఉంది. దయచేసి చెల్లింపు వివరాలను నిర్ధారించండి. ధన్యవాదాలు!${contactLine}`;
  }
  if (tone === 'final' || tone === 'overdue') {
    return `Namaste ${personName} ji,\nUrgent ledger follow-up from ${shopName}: Rs.${amt}${ageSuffixEn} is marked pending payable to your account. Kindly confirm payment details and schedule. Thank you!${contactLine}`;
  }
  return `Namaste ${personName} ji,\nUpdate from ${shopName}: our ledger shows Rs.${amt} pending payable to your account. Please share payment details/confirmation. Thank you!${contactLine}`;
}

export function buildPurchaseOrderMessage(po: PurchaseOrder, shopName: string): string {
  const lines = po.items
    .map((i) => `• ${i.productName}: ${i.quantity} ${i.unit} @ Rs.${Math.round(i.unitCostPaise / 100)}`)
    .join('\n');
  return `Namaste ${po.supplierName},\nPlease arrange Purchase Order *${po.poNumber}* for *${shopName}*:\n${lines}\nEstimated Total: Rs.${Math.round(po.totalEstimatedPaise / 100).toLocaleString('en-IN')}\nThank you!`;
}

export function agingBadgeMeta(bucket: AgingBucketKey, ageDays: number) {
  if (bucket === '60+') {
    return {
      label: `${ageDays}d · Critical`,
      cls: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
      color: '#EF4444',
    };
  }
  if (bucket === '31-60') {
    return {
      label: `${ageDays}d · Overdue`,
      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
      color: '#F59E0B',
    };
  }
  if (bucket === '8-30') {
    return {
      label: `${ageDays}d · Due soon`,
      cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
      color: '#6366F1',
    };
  }
  return {
    label: ageDays === 0 ? 'Today · Fresh' : `${ageDays}d · Fresh`,
    cls: 'bg-[#D1FAE5] text-[#073C32] dark:bg-[#0D3D31] dark:text-[#D8F69B]',
    color: '#059669',
  };
}
