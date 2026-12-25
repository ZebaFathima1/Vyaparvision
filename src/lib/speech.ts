export type SpeechLang = 'en' | 'te' | 'hi';

export function detectLanguageFromText(text: string, fallback: SpeechLang = 'en'): SpeechLang {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  // Common romanized Hindi cues
  if (/\b(kitna|kitne|mera|meri|mujhe|batao|bataiye|kaise|kya|abhi|hua|hui|becha|kharida|paisa|paise|nuksan|faida|munafa|sabji|chawal|tel)\b/i.test(text)) {
    return 'hi';
  }
  // Common romanized Telugu cues
  if (/\b(entha|enni|naaku|cheppandi|ela|emi|ippudu|ammanu|konnanu|labham|nashtam|karchu|sarakulu)\b/i.test(text)) {
    return 'te';
  }
  return fallback;
}

function toBcp47(lang: SpeechLang): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'te') return 'te-IN';
  return 'en-IN';
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#*_`~>]+/g, '')
    .replace(/₹\s*/g, 'rupees ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(
  text: string,
  preferredLang?: SpeechLang,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (!isSpeechSynthesisSupported()) {
    callbacks?.onError?.();
    return false;
  }

  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) {
    callbacks?.onEnd?.();
    return false;
  }

  const lang = detectLanguageFromText(text, preferredLang || 'en');
  const locale = toBcp47(lang);

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = locale;
    utterance.rate = 0.98;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const exact = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
      const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
      const fallbackEnIn = lang === 'en' ? voices.find((v) => v.lang.toLowerCase().startsWith('en')) : undefined;
      const chosen = exact || prefix || fallbackEnIn;
      if (chosen) utterance.voice = chosen;
    }

    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    callbacks?.onError?.();
    return false;
  }
}
