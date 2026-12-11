// Dual-engine Speech Synthesis:
// 1) Primary (when local server active): Neural Indian English TTS via /api/tts (en-IN-NeerjaNeural / en-IN-PrabhatNeural)
// 2) Fallback / GitHub Web App: Reliable chunked Browser Web Speech Synthesis (en-IN English voices ONLY, never hi-IN)
// + English number-to-words preprocessor so numbers are ALWAYS spoken in English.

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

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function intToEnglish(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return `minus ${intToEnglish(Math.abs(n))}`;
  const num = Math.floor(n);
  if (num < 20) return ONES[num];
  if (num < 100) {
    const t = TENS[Math.floor(num / 10)];
    const r = num % 10;
    return r ? `${t} ${ONES[r]}` : t;
  }
  if (num < 1000) {
    const h = ONES[Math.floor(num / 100)];
    const r = num % 100;
    return r ? `${h} hundred ${intToEnglish(r)}` : `${h} hundred`;
  }
  if (num < 1_000_000) {
    const th = intToEnglish(Math.floor(num / 1000));
    const r = num % 1000;
    return r ? `${th} thousand ${intToEnglish(r)}` : `${th} thousand`;
  }
  const mil = intToEnglish(Math.floor(num / 1_000_000));
  const r = num % 1_000_000;
  return r ? `${mil} million ${intToEnglish(r)}` : `${mil} million`;
}

function numericStringToEnglish(raw: string): string {
  const clean = raw.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return raw;
  const neg = clean.startsWith('-');
  const unsigned = neg ? clean.slice(1) : clean;
  const [intPart, decPart] = unsigned.split('.');
  const intNum = Number(intPart);

  // Read 4-digit years naturally in English (2024 -> "twenty twenty four")
  let intWords: string;
  if (!decPart && intPart.length === 4 && intNum >= 2020 && intNum <= 2035) {
    intWords = `${intToEnglish(Number(intPart.slice(0, 2)))} ${intToEnglish(Number(intPart.slice(2)))}`;
  } else {
    intWords = intToEnglish(intNum);
  }

  let out = neg ? `minus ${intWords}` : intWords;
  if (decPart !== undefined) {
    const digits = decPart
      .split('')
      .map((d) => ONES[Number(d)] ?? d)
      .join(' ');
    out += ` point ${digits}`;
  }
  return out;
}

export function normalizeSpeechToEnglish(text: string): string {
  let s = text;
  // Clean symbols and abbreviations
  s = s.replace(/₹\s*/g, '');
  s = s.replace(/\bCr\b/gi, 'crore rupees');
  s = s.replace(/(\d+(?:,\d+)*(?:\.\d+)?)\s*%/g, '$1 percent');
  s = s.replace(/[–—]/g, ' to ');
  s = s.replace(/\b(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\b/g, '$1 to $2');
  s = s.replace(/\bTier-([1-4])\b/gi, 'Tier $1');
  s = s.replace(/\bFR-0?(\d+)\b/gi, 'F R $1');
  s = s.replace(/\bPRJ-0*(\d+)\b/gi, 'Project $1');
  s = s.replace(/\bVND-0*(\d+)\b/gi, 'Vendor $1');
  s = s.replace(/\bITM-0*(\d+)\b/gi, 'Item $1');
  s = s.replace(/(\d+)\s*\/\s*(\d+)/g, '$1 out of $2');
  s = s.replace(/\b(\d+)d\b/gi, '$1 days');
  s = s.replace(/\bOTIF\b/g, 'on-time in-full');
  s = s.replace(/\bPPV\b/g, 'purchase price variance');
  s = s.replace(/\bMSME\b/g, 'M S M E');
  s = s.replace(/\bEHS\b/g, 'E H S');
  s = s.replace(/\bDPO\b/g, 'days payable outstanding');
  s = s.replace(/\bPOs\b/g, 'purchase orders');
  s = s.replace(/\bPO\b/g, 'purchase order');

  // Convert all numbers (with commas/decimals) into explicit English words
  s = s.replace(/(?<![A-Za-z])-?\d[\d,]*(?:\.\d+)?(?![A-Za-z])/g, (match) =>
    numericStringToEnglish(match),
  );
  return s.replace(/\s+/g, ' ').trim();
}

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
  // Strictly English-India (en-IN); never select Hindi (hi-IN)
  if (lang.startsWith('en-in')) return true;
  if (!lang.startsWith('en')) return false;
  return /india|heera|ravi|neerja|prabhat|rishi|veena|aditi|kajal|ananya|kavya/i.test(v.name);
}

export function getBestLocalVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  // Filter to English voices only so Hindi voices never hijack English narration
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    let score = 0;
    if (lang.startsWith('en-in') || isIndianVoice(v)) score += 1000;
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
    list.find((v) => v.localService && v.lang.toLowerCase().startsWith('en')) ||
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
    availableVoices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en')) ||
    availableVoices[0] ||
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
    utter.lang = !forceDefaultVoice && chosenVoice ? chosenVoice.lang : 'en-IN';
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

  // Convert all numbers, percentages, currencies, and IDs into explicit English words
  const englishSpokenText = normalizeSpeechToEnglish(text);
  if (!englishSpokenText) {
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
          text: englishSpokenText,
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
            speakViaBrowserFallback(englishSpokenText, opts);
          }
        };

        await audio.play();
        return;
      }
    } catch {
      if (playbackCancelled) return;
    }
  }

  speakViaBrowserFallback(englishSpokenText, opts);
}
