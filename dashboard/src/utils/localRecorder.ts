// Pure browser 16kHz mono PCM microphone recorder with real-time level meter & auto-silence detection

export interface LocalMicSession {
  stop: () => Promise<Float32Array>;
  cancel: () => void;
}

export async function startLocalMicRecording(options: {
  onLevel?: (pct: number) => void;
  onAutoSilence?: (audio: Float32Array) => void;
  silenceThreshold?: number;
  silenceDurationMs?: number;
  maxDurationMs?: number;
}): Promise<LocalMicSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access requires a modern browser (Chrome or Edge) on localhost.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  const chunks: Float32Array[] = [];
  let stopped = false;
  let heardSpeech = false;
  let lastSoundTime = Date.now();
  const startedAt = Date.now();

  const silenceThreshold = options.silenceThreshold ?? 0.014;
  const silenceDurationMs = options.silenceDurationMs ?? 1700;
  const maxDurationMs = options.maxDurationMs ?? 14000;

  const cleanup = () => {
    try {
      processor.disconnect();
      source.disconnect();
    } catch {
      // ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  const downsampleTo16k = (input: Float32Array, fromRate: number): Float32Array => {
    if (fromRate === 16000) return input;
    const ratio = fromRate / 16000;
    const newLen = Math.round(input.length / ratio);
    const result = new Float32Array(newLen);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
        accum += input[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  };

  const collectBuffer = (): Float32Array => {
    const totalLen = chunks.reduce((s, c) => s + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return downsampleTo16k(merged, ctx.sampleRate);
  };

  processor.onaudioprocess = (ev) => {
    if (stopped) return;
    const inputData = ev.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(inputData));

    let sumSq = 0;
    for (let i = 0; i < inputData.length; i++) {
      sumSq += inputData[i] * inputData[i];
    }
    const rms = Math.sqrt(sumSq / inputData.length);
    const levelPct = Math.min(100, Math.round((rms / 0.12) * 100));
    options.onLevel?.(levelPct);

    const now = Date.now();
    if (rms > silenceThreshold) {
      heardSpeech = true;
      lastSoundTime = now;
    }

    if (
      (heardSpeech && now - lastSoundTime > silenceDurationMs) ||
      now - startedAt > maxDurationMs
    ) {
      stopped = true;
      const audio16k = collectBuffer();
      cleanup();
      options.onAutoSilence?.(audio16k);
    }
  };

  source.connect(processor);
  processor.connect(ctx.destination);

  return {
    stop: async () => {
      if (stopped) return new Float32Array(0);
      stopped = true;
      const audio16k = collectBuffer();
      cleanup();
      return audio16k;
    },
    cancel: () => {
      if (stopped) return;
      stopped = true;
      cleanup();
    },
  };
}

export async function transcribeWithLocalWhisper(audio16k: Float32Array): Promise<string> {
  const res = await fetch('/api/stt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: audio16k.buffer as ArrayBuffer,
  });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Local Whisper mic server is active on localhost/tunnel mode. On static GitHub Pages, type your question or click any spoken preset!');
  }
  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok || data.error) {
    throw new Error(data.error || `Local transcription failed (${res.status})`);
  }
  return (data.text || '').trim();
}
