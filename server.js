import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Dedicated v1beta audio client for Gemini 3.8 TTS
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ALLOWED_VOICES = new Map([
  ['Kore', 'Warm, calm, professional female HR interviewer'],
  ['Zephyr', 'Bright, clear, welcoming female interviewer'],
  ['Puck', 'Friendly, conversational voice'],
  ['Charon', 'Calm, steady, deep voice'],
  ['Fenrir', 'Confident, clear, authoritative voice'],
]);

// Lightweight in-memory WAV cache so repeated questions and words play instantly
const TTS_CACHE = new Map();
const TTS_CACHE_MAX = 180;

function cacheSet(key, buf) {
  if (TTS_CACHE.has(key)) TTS_CACHE.delete(key);
  TTS_CACHE.set(key, buf);
  if (TTS_CACHE.size > TTS_CACHE_MAX) {
    const oldest = TTS_CACHE.keys().next().value;
    TTS_CACHE.delete(oldest);
  }
}

app.use(express.json({ limit: '16kb' }));

// Do not expose server or project config files over HTTP
const BLOCKED_FILES = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/README.md',
  '/tracker/make_icons.py',
]);
app.use((req, res, next) => {
  if (BLOCKED_FILES.has(req.path)) return res.status(404).end();
  next();
});

// Status route for natural English TTS engine
app.get('/api/tts/status', (_req, res) => {
  res.json({
    available: Boolean(audioAi),
    model: 'gemini-3.8-flash-lite-tts',
    defaultVoice: 'Kore',
    voices: Array.from(ALLOWED_VOICES.entries()).map(([id, label]) => ({ id, label })),
  });
});

// Natural human English TTS proxy route (returns complete 24kHz mono 16-bit WAV)
app.post('/api/tts', async (req, res) => {
  try {
    if (!audioAi) {
      return res.status(503).json({ error: 'Natural voice engine is not configured.' });
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!text) {
      return res.status(400).json({ error: 'Text is required.' });
    }
    if (text.length > 800) {
      return res.status(400).json({ error: 'Text must be 800 characters or fewer.' });
    }

    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

    const rateNum = Number(req.body?.rate);
    const rate = Number.isFinite(rateNum) ? Math.min(1.25, Math.max(0.65, rateNum)) : 0.95;

    const style =
      rate <= 0.85
        ? 'Speak slowly, very clearly, warmly, and patiently like a real human HR interviewer speaking to an English learner. Natural breathing and gentle intonation.'
        : 'Speak naturally, warmly, clearly, and politely like a real Sri Lankan HR interviewer conducting a friendly face-to-face job interview in clear international English.';

    const cacheKey = `${voice}|${rate <= 0.85 ? 'slow' : 'normal'}|${text}`;
    const cached = TTS_CACHE.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-TTS-Cache', 'HIT');
      return res.send(cached);
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'No audio returned by voice engine.' });
    }

    const wavBuffer = Buffer.from(audio.data, 'base64');
    cacheSet(cacheKey, wavBuffer);

    res.setHeader('Content-Type', audio.mime_type || 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-TTS-Cache', 'MISS');
    return res.send(wavBuffer);
  } catch (err) {
    const status = Number(err?.status || err?.statusCode) || 500;
    const message =
      err instanceof Error ? err.message : 'Unable to generate natural speech right now.';
    console.error('[TTS error]', status, message);
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// Serve the static application, generated interviewer portraits, and /tracker sub-app
app.use(
  express.static(__dirname, {
    index: 'index.html',
    extensions: ['html'],
    redirect: true,
    dotfiles: 'ignore',
  })
);

// Explicit route for root SPA entry
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Explicit route for tracker sub-app
app.get('/tracker/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'tracker', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT} (Natural TTS: ${Boolean(audioAi)})`);
});
