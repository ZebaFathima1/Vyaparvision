import { useCallback, useRef, useState } from 'react';
import type { SupportedLanguage } from '../i18n';

interface UseVoiceRecorderOptions {
  language: SupportedLanguage;
  onTranscript?: (text: string) => void;
  onAudioCaptured?: (base64: string, mimeType: string, transcript?: string) => void;
  onError?: (message: string) => void;
}

const SPEECH_LANG: Record<SupportedLanguage, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

export function useVoiceRecorder({
  language,
  onTranscript,
  onAudioCaptured,
  onError,
}: UseVoiceRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef<string>('');

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  const startRecording = useCallback(async () => {
    setPermissionDenied(false);
    transcriptRef.current = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError?.('Microphone capture is not supported in this browser. Type your command below instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const emit = (audioBase64: string) => {
          setTimeout(() => {
            const capturedTranscript = transcriptRef.current.trim();
            if (onAudioCaptured && (audioBase64 || capturedTranscript)) {
              onAudioCaptured(audioBase64, mimeType, capturedTranscript || undefined);
            }
          }, 200);
        };
        if (blob.size > 0 && onAudioCaptured) {
          const reader = new FileReader();
          reader.onloadend = () => {
            emit(typeof reader.result === 'string' ? reader.result : '');
          };
          reader.readAsDataURL(blob);
        } else if (onAudioCaptured) {
          emit('');
        }
      };

      recorder.start();
      setIsRecording(true);

      // Optional live Web Speech transcript alongside raw audio capture
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec && onTranscript) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = SPEECH_LANG[language] || 'en-IN';
          recognition.interimResults = false;
          recognition.maxAlternatives = 1;
          recognition.onresult = (event: any) => {
            const transcript = event.results?.[0]?.[0]?.transcript;
            if (transcript) {
              transcriptRef.current = transcript;
              onTranscript(transcript);
            }
          };
          recognition.onerror = () => {
            // Audio blob will still be sent to Gemini for transcription
          };
          recognition.start();
          recognitionRef.current = recognition;
        } catch {
          // ignore speech rec errors
        }
      }
    } catch (err: any) {
      setIsRecording(false);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setPermissionDenied(true);
        onError?.('Microphone permission was denied. Enable mic access in browser settings or type your command.');
      } else {
        onError?.('Unable to access microphone. You can type your command directly.');
      }
    }
  }, [language, onAudioCaptured, onError, onTranscript]);

  const toggleRecording = useCallback(() => {
    if (isRecording) stopRecording();
    else startRecording();
  }, [isRecording, startRecording, stopRecording]);

  return { isRecording, permissionDenied, startRecording, stopRecording, toggleRecording };
}
