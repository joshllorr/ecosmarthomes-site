/**
 * /api/voice-tts.js
 * Vercel Serverless Function: Natural Irish Studio Voice TTS
 * Uses Google's Extended Voice Library (GET /v1beta/voices) + gemini-3.8-flash-lite-tts
 *
 * GET  /api/voice-tts?listVoices=1  -> inspect resolved Irish voices
 * POST /api/voice-tts { text, persona } -> audio/wav binary
 */

import {
  getIrishVoiceCatalog,
  resolvePersonaVoice,
  getFallbackPersonaVoice,
  normalizePersonaKey
} from './_irish-voices.js';

const GEMINI_BETA_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const MAX_TEXT_CHARS = 900;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30;

const rateLimitBuckets = new Map();

function resolveAllowedOrigin(origin) {
  const defaultOrigin = 'https://www.ecosmarthomes.ie';
  if (!origin || typeof origin !== 'string') return defaultOrigin;
  if (origin === 'https://www.ecosmarthomes.ie' || origin === 'https://ecosmarthomes.ie') {
    return origin;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.vercel.app')) {
      return origin;
    }
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return origin;
    }
  } catch {
    return defaultOrigin;
  }
  return defaultOrigin;
}

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return String(forwarded[0]).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitBuckets.get(ip) || []).filter((ts) => ts > windowStart);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitBuckets.set(ip, timestamps);
  if (rateLimitBuckets.size > 500) {
    for (const [key, list] of rateLimitBuckets.entries()) {
      const pruned = list.filter((ts) => ts > windowStart);
      if (pruned.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, pruned);
    }
  }
  return true;
}

function cleanSpeechText(raw) {
  return String(raw || '')
    .replace(/[*#_`~]+/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

function extractLastAudio(interaction) {
  const steps = interaction?.steps || [];
  let found = null;
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content) {
        if (item?.type === 'audio' && item.data) {
          found = item;
        }
      }
    }
  }
  return found;
}

async function synthesizeSpeech(apiKey, text, voiceId, style) {
  return fetch(`${GEMINI_BETA_BASE}/interactions`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: TTS_MODEL,
      store: false,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style
                }
              ]
            }
          ]
        }
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: voiceId }]
      }
    })
  });
}

export default async function handler(req, res) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Expose-Headers', 'X-Voice-Used, X-Voice-Name, X-Voice-Accent');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      configured: false,
      error: 'Gemini API key is not configured on the server.'
    });
  }

  // Diagnostic voice inspection: GET /api/voice-tts?listVoices=1
  if (req.method === 'GET') {
    if (req.query?.listVoices === '1' || req.query?.listVoices === 'true') {
      try {
        const catalog = await getIrishVoiceCatalog(apiKey);
        const [homeowner, agent, installer] = await Promise.all([
          resolvePersonaVoice(apiKey, 'homeowner', { allowCustomOverride: true }),
          resolvePersonaVoice(apiKey, 'agent', { allowCustomOverride: true }),
          resolvePersonaVoice(apiKey, 'installer', { allowCustomOverride: true })
        ]);
        return res.status(200).json({
          success: true,
          model: TTS_MODEL,
          irishCount: catalog.length,
          selected: { homeowner, agent, installer },
          catalogSample: catalog.slice(0, 12)
        });
      } catch (err) {
        console.error('[voice-tts] listVoices error:', err?.message || err);
        return res.status(502).json({ success: false, error: 'Could not list voices.' });
      }
    }
    return res.status(405).json({ success: false, error: 'Use POST for TTS or GET ?listVoices=1.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed.' });
  }

  if (!checkRateLimit(getClientIp(req))) {
    return res.status(429).json({
      success: false,
      error: 'Too many audio synthesis requests. Please try again shortly.'
    });
  }

  const cleanedText = cleanSpeechText(req.body?.text);
  if (!cleanedText) {
    return res.status(400).json({ success: false, error: 'No text provided for synthesis.' });
  }

  const personaKey = normalizePersonaKey(req.body?.persona || req.body?.role);

  try {
    let voice = await resolvePersonaVoice(apiKey, personaKey, { allowCustomOverride: true });
    let ttsRes = await synthesizeSpeech(apiKey, cleanedText, voice.id, voice.style);

    // Self-healing fallback if the chosen voice ID is rejected
    if (ttsRes.status === 400) {
      const errBody = await ttsRes.text().catch(() => '');
      if (/voice|speech_config/i.test(errBody)) {
        const fbVoice = getFallbackPersonaVoice(personaKey);
        if (fbVoice.id !== voice.id) {
          console.warn('[voice-tts] Retrying with fallback voice:', fbVoice.id, 'after error on', voice.id);
          voice = fbVoice;
          ttsRes = await synthesizeSpeech(apiKey, cleanedText, voice.id, voice.style);
        }
      } else {
        console.error('[voice-tts] Gemini TTS 400:', errBody.slice(0, 300));
        return res.status(502).json({ success: false, error: 'Could not synthesize audio.' });
      }
    }

    if (!ttsRes.ok) {
      const errText = await ttsRes.text().catch(() => '');
      console.error('[voice-tts] Gemini TTS error:', ttsRes.status, errText.slice(0, 300));
      return res.status(502).json({ success: false, error: 'Could not synthesize audio.' });
    }

    const interaction = await ttsRes.json();
    const audioItem = extractLastAudio(interaction);
    if (!audioItem?.data) {
      console.error('[voice-tts] No audio content returned in interaction steps');
      return res.status(502).json({ success: false, error: 'No audio returned by TTS model.' });
    }

    const audioBuffer = Buffer.from(audioItem.data, 'base64');
    res.setHeader('Content-Type', audioItem.mime_type || 'audio/wav');
    res.setHeader('Content-Length', audioBuffer.length);
    res.setHeader('X-Voice-Used', String(voice.id));
    res.setHeader('X-Voice-Name', String(voice.displayName || voice.id));
    res.setHeader('X-Voice-Accent', String(voice.accent || ''));
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).send(audioBuffer);
  } catch (err) {
    console.error('[voice-tts] Unexpected error:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Internal server error synthesizing audio.' });
  }
}
