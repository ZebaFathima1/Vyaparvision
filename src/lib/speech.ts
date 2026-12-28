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

function cleanTextForSpeech(raw: string, lang: SpeechLang): string {
  const rupeeWord = lang === 'hi' ? 'रुपये ' : lang === 'te' ? 'రూపాయలు ' : 'rupees ';
  return raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#*_`~>]+/g, '')
    .replace(/₹\s*/g, rupeeWord)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

// Active cloud TTS audio playback & small in-memory replay cache
let activeAudio: HTMLAudioElement | null = null;
let activeAbort: AbortController | null = null;
let playbackToken = 0;
const ttsAudioCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 16;

function cacheAudioDataUrl(key: string, dataUrl: string) {
  if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = ttsAudioCache.keys().next().value;
    if (oldest) ttsAudioCache.delete(oldest);
  }
  ttsAudioCache.set(key, dataUrl);
}

export function stopSpeaking(): void {
  playbackToken += 1;
  if (activeAbort) {
    try {
      activeAbort.abort();
    } catch {
      // ignore
    }
    activeAbort = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio.src = '';
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function hasBrowserVoiceForLang(lang: SpeechLang): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return false;
  const locale = toBcp47(lang).toLowerCase();
  return voices.some(
    (v) => v.lang.toLowerCase() === locale || v.lang.toLowerCase().startsWith(lang)
  );
}

function speakWithBrowser(
  cleaned: string,
  lang: SpeechLang,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (!isSpeechSynthesisSupported()) {
    callbacks?.onError?.();
    return false;
  }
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
      const fallbackEn = lang === 'en' ? voices.find((v) => v.lang.toLowerCase().startsWith('en')) : undefined;
      const chosen = exact || prefix || fallbackEn;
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

async function playCloudTts(
  cleaned: string,
  lang: SpeechLang,
  token: number,
  callbacks?: {
    style?: string;
    onLoading?: (loading: boolean) => void;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason?: string) => void;
  }
): Promise<boolean> {
  const cacheKey = `${lang}|${cleaned}`;
  let dataUrl = ttsAudioCache.get(cacheKey);

  if (!dataUrl) {
    callbacks?.onLoading?.(true);
    const controller = new AbortController();
    activeAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleaned,
          language: lang,
          style: callbacks?.style,
        }),
      });
      if (token !== playbackToken) return false;
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.audioBase64) {
        callbacks?.onLoading?.(false);
        return false;
      }
      dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      cacheAudioDataUrl(cacheKey, dataUrl);
    } catch {
      callbacks?.onLoading?.(false);
      return false;
    } finally {
      window.clearTimeout(timeoutId);
      if (activeAbort === controller) activeAbort = null;
      callbacks?.onLoading?.(false);
    }
  }

  if (token !== playbackToken) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const audio = new Audio(dataUrl);
      activeAudio = audio;
      let started = false;
      audio.onplay = () => {
        if (token !== playbackToken) {
          audio.pause();
          return;
        }
        started = true;
        callbacks?.onStart?.();
      };
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        if (token === playbackToken) callbacks?.onEnd?.();
        resolve(true);
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        resolve(false);
      };
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {
          if (activeAudio === audio) activeAudio = null;
          if (!started) resolve(false);
        });
      }
    } catch {
      resolve(false);
    }
  });
}

/**
 * Play natural voice in English, Hindi, or Telugu using server-side Gemini TTS
 * (works on EVERY browser even without OS Hindi/Telugu voices installed),
 * with automatic instant replay caching and browser speechSynthesis fallback.
 */
export async function speakNaturalAsync(
  text: string,
  preferredLang?: SpeechLang,
  callbacks?: {
    preferCloud?: boolean;
    style?: string;
    onLoading?: (loading: boolean) => void;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason?: string) => void;
  }
): Promise<boolean> {
  stopSpeaking();
  const token = playbackToken;

  const lang = detectLanguageFromText(text, preferredLang || 'en');
  const cleaned = cleanTextForSpeech(text, lang);
  if (!cleaned) {
    callbacks?.onEnd?.();
    return false;
  }

  const useCloudFirst =
    callbacks?.preferCloud !== false || lang === 'hi' || lang === 'te' || !hasBrowserVoiceForLang(lang);

  if (useCloudFirst) {
    const ok = await playCloudTts(cleaned, lang, token, callbacks);
    if (token !== playbackToken) return false;
    if (ok) return true;
  }

  if (hasBrowserVoiceForLang(lang)) {
    return speakWithBrowser(cleaned, lang, callbacks);
  }

  if (!useCloudFirst) {
    const ok = await playCloudTts(cleaned, lang, token, callbacks);
    if (token !== playbackToken) return false;
    if (ok) return true;
  }

  callbacks?.onError?.(
    lang === 'hi'
      ? 'Could not play Hindi voice right now. Please try again in a moment.'
      : lang === 'te'
        ? 'Could not play Telugu voice right now. Please try again in a moment.'
        : 'Voice playback is unavailable right now.'
  );
  return false;
}

/**
 * Drop-in speech helper for Assistant & Smart Counter "Listen" buttons.
 * Uses Gemini TTS automatically for Hindi & Telugu (or when browser lacks the voice)
 * so spoken playback works reliably across every browser.
 */
export function speakText(
  text: string,
  preferredLang?: SpeechLang,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  const lang = detectLanguageFromText(text, preferredLang || 'en');
  const cleaned = cleanTextForSpeech(text, lang);
  if (!cleaned) {
    callbacks?.onEnd?.();
    return false;
  }

  if (lang === 'hi' || lang === 'te' || !hasBrowserVoiceForLang(lang)) {
    void speakNaturalAsync(text, lang, {
      preferCloud: true,
      onStart: callbacks?.onStart,
      onEnd: callbacks?.onEnd,
      onError: () => callbacks?.onError?.(),
    });
    return true;
  }

  return speakWithBrowser(cleaned, lang, callbacks);
}
