// Dual-engine Speech Synthesis:
// 1) Primary: Neural Indian English TTS via /api/tts (en-IN-NeerjaNeural / en-IN-PrabhatNeural)
// 2) Fallback: Reliable chunked Browser Web Speech Synthesis (prioritizing en-IN voices)

export const HAS_LOCAL_SPEECH_BACKEND =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.endsWith('.lhr.life') ||
    window.location.hostname.startsWith('10.') ||
    window.location.hostname.startsWith('192.168.'));

export const INDIAN_NEURAL_VOICES = [
  { id: 'neural:en-IN-NeerjaNeural', label: '🇮🇳 Neerja — Indian English (Female Neural)', voiceName: 'en-IN-NeerjaNeural' },
  { id: 'neural:en-IN-PrabhatNeural', label: '🇮🇳 Prabhat — Indian English (Male Neural)', voiceName: 'en-IN-PrabhatNeural' },
] as const;

let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortCtrl: AbortController | null = null;
let playbackCancelled = false;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;

export function playTone(type: 'start' | 'done' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'start') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.12);
    } else if (type === 'done') {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    } else {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    }

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.19);
    setTimeout(() => ctx.close().catch(() => {}), 260);
  } catch {
    // Ignore audio context restrictions
  }
}

export function isIndianVoice(v: SpeechSynthesisVoice): boolean {
  const lang = v.lang.toLowerCase().replace('_', '-');
  if (lang.startsWith('en-in') || lang === 'hi-in') return true;
  return /india|heera|ravi|neerja|prabhat|rishi|veena|aditi|kajal|ananya|kavya/i.test(v.name);
}

export function getBestLocalVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    let score = 0;
    if (lang.startsWith('en-in') || (isIndianVoice(v) && lang.startsWith('en'))) score += 1000;
    else if (isIndianVoice(v)) score += 600;
    else if (lang.startsWith('en-gb')) score += 350;
    else if (lang.startsWith('en')) score += 250;
    if (/natural|neural|neerja|prabhat/i.test(v.name)) score += 80;
    if (v.localService) score += 50;
    return score;
  };

  return [...all].sort((a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name));
}

export function pickPreferredIndianVoice(voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const list = voices && voices.length > 0 ? voices : getBestLocalVoices();
  if (list.length === 0) return null;
  return (
    list.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en-in')) ||
    list.find((v) => isIndianVoice(v)) ||
    list.find((v) => v.localService && v.lang.startsWith('en')) ||
    list[0]
  );
}

export function stopAllSpeech() {
  playbackCancelled = true;
  if (safetyTimer) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (activeAbortCtrl) {
    activeAbortCtrl.abort();
    activeAbortCtrl = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  activeUtteranceRef = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function splitIntoChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawParts = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let buf = '';
  for (const part of rawParts) {
    if ((buf + ' ' + part).trim().length <= 165) {
      buf = (buf + ' ' + part).trim();
    } else {
      if (buf) chunks.push(buf);
      buf = part;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

export interface SpeakOptions {
  rate?: number;
  voiceURI?: string;
  preferIndianAccent?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}

function speakViaBrowserFallback(text: string, opts: SpeakOptions) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    opts.onError?.('Text-to-speech is not supported in this browser.');
    opts.onEnd?.();
    return;
  }

  const chunks = splitIntoChunks(text);
  if (chunks.length === 0) {
    opts.onEnd?.();
    return;
  }

  const rate = opts.rate ?? 1.02;
  const preferIndian = opts.preferIndianAccent !== false;
  const availableVoices = getBestLocalVoices();
  const chosenVoice =
    availableVoices.find((v) => v.voiceURI === opts.voiceURI) ||
    (preferIndian ? pickPreferredIndianVoice(availableVoices) : null) ||
    availableVoices.find((v) => v.localService && v.lang.startsWith('en')) ||
    availableVoices.find((v) => v.lang.startsWith('en')) ||
    null;

  let index = 0;
  let started = false;

  const speakNext = (forceDefaultVoice = false) => {
    if (playbackCancelled) return;
    if (index >= chunks.length) {
      if (safetyTimer) clearTimeout(safetyTimer);
      activeUtteranceRef = null;
      opts.onEnd?.();
      return;
    }

    const chunk = chunks[index];
    const utter = new SpeechSynthesisUtterance(chunk);
    utter.rate = rate;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    utter.lang = !forceDefaultVoice && chosenVoice ? chosenVoice.lang : preferIndian ? 'en-IN' : 'en-US';
    if (!forceDefaultVoice && chosenVoice) {
      utter.voice = chosenVoice;
    }

    activeUtteranceRef = utter;

    if (safetyTimer) clearTimeout(safetyTimer);
    const estMs = Math.max(4500, (chunk.length / 10) * (1000 / rate) + 2500);
    safetyTimer = setTimeout(() => {
      if (!playbackCancelled && activeUtteranceRef === utter) {
        index++;
        speakNext(forceDefaultVoice);
      }
    }, estMs);

    utter.onstart = () => {
      if (!started) {
        started = true;
        opts.onStart?.();
      }
    };

    utter.onend = () => {
      if (safetyTimer) clearTimeout(safetyTimer);
      if (playbackCancelled) return;
      index++;
      speakNext(forceDefaultVoice);
    };

    utter.onerror = (ev) => {
      if (safetyTimer) clearTimeout(safetyTimer);
      if (playbackCancelled) return;
      if (!forceDefaultVoice && chosenVoice) {
        speakNext(true);
        return;
      }
      if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
        opts.onError?.(`Audio playback error (${ev.error}).`);
      }
      activeUtteranceRef = null;
      opts.onEnd?.();
    };

    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utter);
    } catch {
      opts.onError?.('Could not initialize browser speech output.');
      opts.onEnd?.();
    }
  };

  setTimeout(() => {
    if (!playbackCancelled) speakNext(false);
  }, 60);
}

export async function speakTextReliably(text: string, opts: SpeakOptions = {}) {
  stopAllSpeech();
  playbackCancelled = false;

  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    opts.onEnd?.();
    return;
  }

  const isExplicitBrowserVoice =
    opts.voiceURI && !opts.voiceURI.startsWith('neural:');

  // Use Indian English Neural TTS (/api/tts) when local speech backend is available; otherwise instant browser fallback
  if (HAS_LOCAL_SPEECH_BACKEND && !isExplicitBrowserVoice && opts.preferIndianAccent !== false) {
    const neuralVoice =
      opts.voiceURI === 'neural:en-IN-PrabhatNeural'
        ? 'en-IN-PrabhatNeural'
        : 'en-IN-NeerjaNeural';

    const ctrl = new AbortController();
    activeAbortCtrl = ctrl;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleaned,
          voice: neuralVoice,
          rate: opts.rate ?? 1.0,
        }),
        signal: ctrl.signal,
      });

      if (playbackCancelled) return;

      if (res.ok) {
        const blob = await res.blob();
        if (playbackCancelled) return;
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudioEl = audio;

        audio.onplay = () => opts.onStart?.();
        audio.onended = () => {
          if (activeAudioUrl) {
            URL.revokeObjectURL(activeAudioUrl);
            activeAudioUrl = null;
          }
          activeAudioEl = null;
          if (!playbackCancelled) opts.onEnd?.();
        };
        audio.onerror = () => {
          if (!playbackCancelled) {
            speakViaBrowserFallback(cleaned, opts);
          }
        };

        await audio.play();
        return;
      }
    } catch {
      if (playbackCancelled) return;
      // Fall back silently to browser SpeechSynthesis
    }
  }

  speakViaBrowserFallback(cleaned, opts);
}
