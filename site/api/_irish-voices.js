/**
 * /api/_irish-voices.js
 * Shared helper: Discover and cache warm, friendly Irish voices from
 * Google's Extended Voice Library (GET /v1beta/voices), with curated fallbacks.
 */

const GEMINI_BETA_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour per warm Lambda

let cachedCatalog = null;
let cachedAt = 0;

const FALLBACK_VOICES = {
  homeowner: {
    id: 'Sulafat',
    displayName: 'Sulafat',
    gender: 'female',
    accent: 'Studio Fallback',
    description: 'Warm, friendly fallback voice',
    style: 'warm, friendly, and conversational',
    fallback: true
  },
  agent: {
    id: 'Achird',
    displayName: 'Achird',
    gender: 'female',
    accent: 'Studio Fallback',
    description: 'Friendly, clear fallback voice',
    style: 'warm, clear, and professional',
    fallback: true
  },
  installer: {
    id: 'Umbriel',
    displayName: 'Umbriel',
    gender: 'male',
    accent: 'Studio Fallback',
    description: 'Easy-going, practical fallback voice',
    style: 'friendly, practical, and relaxed',
    fallback: true
  }
};

const PERSONA_SCORING = {
  homeowner: {
    targetGender: 'female',
    style: 'warm, friendly, calm, and conversational',
    keywords: ['warm', 'friendly', 'conversational', 'gentle', 'calm', 'kind', 'welcoming', 'natural', 'soft', 'reassuring']
  },
  agent: {
    targetGender: 'female',
    style: 'warm, clear, confident, and professional',
    keywords: ['clear', 'confident', 'professional', 'warm', 'friendly', 'bright', 'articulate', 'polished', 'natural']
  },
  installer: {
    targetGender: 'male',
    style: 'friendly, practical, grounded, and conversational',
    keywords: ['warm', 'friendly', 'casual', 'conversational', 'easy', 'grounded', 'practical', 'informative', 'natural']
  }
};

export function normalizePersonaKey(raw) {
  const clean = String(raw || 'homeowner').trim().toLowerCase();
  if (clean === 'aoife' || clean === 'homeowner') return 'homeowner';
  if (clean === 'eimear' || clean === 'agent' || clean === 'estate-agent') return 'agent';
  if (clean === 'declan' || clean === 'installer' || clean === 'contractor') return 'installer';
  return 'homeowner';
}

async function fetchVoicesQuery(apiKey, params) {
  const url = new URL(`${GEMINI_BETA_BASE}/voices`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'x-goog-api-key': apiKey }
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.warn('[irish-voices] GET /v1beta/voices warning:', res.status, params, errText.slice(0, 200));
    return [];
  }
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.voices) ? data.voices : [];
}

function normalizeVoiceEntry(v) {
  return {
    id: v?.id || v?.name || '',
    displayName: v?.display_name || v?.displayName || v?.id || '',
    gender: String(v?.gender || '').toLowerCase(),
    accent: v?.accent || '',
    languageCode: v?.language_code || v?.languageCode || '',
    regionCode: v?.region_code || v?.regionCode || '',
    pitch: v?.pitch || '',
    persona: Array.isArray(v?.persona) ? v.persona.join(', ') : String(v?.persona || ''),
    description: v?.description || '',
    type: v?.type || 'prebuilt'
  };
}

export async function getIrishVoiceCatalog(apiKey) {
  const now = Date.now();
  if (cachedCatalog && now - cachedAt < CACHE_TTL_MS) {
    return cachedCatalog;
  }

  let raw = await fetchVoicesQuery(apiKey, { type: 'prebuilt', accent: 'Irish', page_size: 50 });
  if (raw.length === 0) {
    raw = await fetchVoicesQuery(apiKey, { type: 'prebuilt', region_code: 'IE', page_size: 50 });
  }
  if (raw.length === 0) {
    raw = await fetchVoicesQuery(apiKey, { type: 'prebuilt', search: 'Irish', page_size: 50 });
  }

  const normalized = raw
    .map(normalizeVoiceEntry)
    .filter((v) => Boolean(v.id));

  cachedCatalog = normalized;
  cachedAt = now;
  return normalized;
}

function scoreVoice(voice, profile) {
  let score = 0;
  if (voice.gender === profile.targetGender) score += 20;
  else if (!voice.gender) score += 2;
  else score -= 10;

  const haystack = `${voice.accent} ${voice.description} ${voice.persona} ${voice.displayName}`.toLowerCase();
  if (haystack.includes('irish') || voice.regionCode.toUpperCase() === 'IE' || voice.languageCode.toLowerCase() === 'en-ie') {
    score += 15;
  }
  for (const kw of profile.keywords) {
    if (haystack.includes(kw)) score += 3;
  }
  return score;
}

function pickBestIrishVoices(catalog) {
  if (!Array.isArray(catalog) || catalog.length === 0) {
    return { ...FALLBACK_VOICES };
  }

  const homeownerProfile = PERSONA_SCORING.homeowner;
  const agentProfile = PERSONA_SCORING.agent;
  const installerProfile = PERSONA_SCORING.installer;

  const rankedHomeowner = [...catalog].sort((a, b) => scoreVoice(b, homeownerProfile) - scoreVoice(a, homeownerProfile));
  const chosenHomeowner = rankedHomeowner[0];

  const rankedAgent = [...catalog].sort((a, b) => scoreVoice(b, agentProfile) - scoreVoice(a, agentProfile));
  const chosenAgent = rankedAgent.find((v) => v.id !== chosenHomeowner?.id && v.gender === 'female')
    || rankedAgent.find((v) => v.id !== chosenHomeowner?.id)
    || chosenHomeowner;

  const rankedInstaller = [...catalog].sort((a, b) => scoreVoice(b, installerProfile) - scoreVoice(a, installerProfile));
  const chosenInstaller = rankedInstaller.find((v) => v.gender === 'male')
    || rankedInstaller.find((v) => v.id !== chosenHomeowner?.id && v.id !== chosenAgent?.id)
    || rankedInstaller[0];

  return {
    homeowner: chosenHomeowner
      ? { ...chosenHomeowner, style: homeownerProfile.style, fallback: false }
      : FALLBACK_VOICES.homeowner,
    agent: chosenAgent
      ? { ...chosenAgent, style: agentProfile.style, fallback: false }
      : FALLBACK_VOICES.agent,
    installer: chosenInstaller
      ? { ...chosenInstaller, style: installerProfile.style, fallback: false }
      : FALLBACK_VOICES.installer
  };
}

export function getFallbackPersonaVoice(personaKey) {
  const key = normalizePersonaKey(personaKey);
  return FALLBACK_VOICES[key] || FALLBACK_VOICES.homeowner;
}

export async function resolvePersonaVoice(apiKey, personaKey, { allowCustomOverride = true } = {}) {
  const key = normalizePersonaKey(personaKey);
  const profile = PERSONA_SCORING[key] || PERSONA_SCORING.homeowner;

  if (allowCustomOverride) {
    const envOverride =
      key === 'homeowner' ? process.env.VOICE_ID_AOIFE
      : key === 'agent' ? process.env.VOICE_ID_EIMEAR
      : process.env.VOICE_ID_DECLAN;
    if (envOverride && String(envOverride).trim()) {
      const cleanId = String(envOverride).trim();
      return {
        id: cleanId,
        displayName: cleanId,
        accent: 'Custom Studio Voice',
        style: profile.style,
        fallback: false,
        custom: true
      };
    }
  }

  try {
    const catalog = await getIrishVoiceCatalog(apiKey);
    const picks = pickBestIrishVoices(catalog);
    return picks[key] || FALLBACK_VOICES[key];
  } catch (err) {
    console.warn('[irish-voices] Falling back to curated prebuilt voice:', err?.message || err);
    return FALLBACK_VOICES[key];
  }
}
