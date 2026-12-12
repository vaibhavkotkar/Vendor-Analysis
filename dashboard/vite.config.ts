import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, '.whisper-cache');

let transcriberPromise: Promise<(audio: Float32Array) => Promise<{ text: string }>> | null = null;
let modelState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let modelError = '';

async function getTranscriber() {
  if (!transcriberPromise) {
    modelState = 'loading';
    transcriberPromise = (async () => {
      try {
        const { pipeline, env } = await import('@huggingface/transformers');
        env.cacheDir = CACHE_DIR;
        const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
          dtype: 'q8',
        });
        modelState = 'ready';
        return asr as unknown as (audio: Float32Array) => Promise<{ text: string }>;
      } catch (err) {
        modelState = 'error';
        modelError = err instanceof Error ? err.message : String(err);
        transcriberPromise = null;
        throw err;
      }
    })();
  }
  return transcriberPromise;
}

function localSpeechPlugin(): Plugin {
  return {
    name: 'local-speech-plugin',
    configureServer(server) {
      server.middlewares.use('/api/stt/status', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ state: modelState, error: modelError }));
      });

      server.middlewares.use('/api/stt', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        req.on('end', async () => {
          try {
            const buf = Buffer.concat(chunks);
            if (buf.byteLength < 1600) {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ text: '' }));
              return;
            }
            const aligned = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
            const audio16k = new Float32Array(aligned);
            const asr = await getTranscriber();
            const result = await asr(audio16k);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ text: (result?.text || '').trim() }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'Whisper transcription failed',
              }),
            );
          }
        });
      });

      // Neural Indian English TTS Endpoint (/api/tts)
      server.middlewares.use('/api/tts', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        req.on('end', async () => {
          let ttsInstance: { close: () => void } | null = null;
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              text?: string;
              voice?: string;
              rate?: number;
            };
            const text = (body.text || '').trim();
            if (!text) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Empty text' }));
              return;
            }
            const voice =
              body.voice === 'en-IN-PrabhatNeural' ? 'en-IN-PrabhatNeural' : 'en-IN-NeerjaNeural';
            const rateNum = typeof body.rate === 'number' ? body.rate : 1.0;
            const ratePct = Math.round((rateNum - 1) * 100);
            const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

            const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
            const tts = new MsEdgeTTS();
            ttsInstance = tts;
            await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
            const { audioStream } = tts.toStream(text, { rate: rateStr });

            const mp3Chunks: Buffer[] = [];
            await new Promise<void>((resolve, reject) => {
              audioStream.on('data', (d: Buffer) => mp3Chunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)));
              audioStream.on('end', () => resolve());
              audioStream.on('error', (err: Error) => reject(err));
            });

            tts.close();
            const mp3 = Buffer.concat(mp3Chunks);
            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Content-Length', String(mp3.byteLength));
            res.end(mp3);
          } catch (err) {
            try {
              ttsInstance?.close();
            } catch {
              // ignore
            }
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'Indian TTS synthesis failed',
              }),
            );
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), localSpeechPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'recharts-vendor': ['recharts'],
          'lucide-vendor': ['lucide-react'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
});
