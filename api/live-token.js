/**
 * /api/live-token.js
 * Vercel Serverless Function: Mint interaction-scoped ephemeral auth tokens
 * for Gemini Live Interactions API (v1beta WebRTC + gemini-live-1).
 *
 * Keeps GEMINI_API_KEY strictly server-side while letting browsers connect
 * directly to Gemini Live via native WebRTC audio + "events" DataChannel.
 */

import { resolvePersonaVoice } from './_irish-voices.js';

const GEMINI_LIVE_MODEL = 'gemini-live-1';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_REQUESTS = 12;

// In-memory sliding-window rate limiter per IP
const rateLimitBuckets = new Map();

const JAN_2027_IRISH_GROUNDING = `
Verified Republic of Ireland Facts (January 2027):
- EcoSmartHomes Ireland: 100% independent, zero installer commissions or referral kickbacks. Phone/WhatsApp: 089 981 2266. Advisor: Joe.
- Pricing: €149 On-Site Home Energy Diagnostic Survey | €299 Retrofit Masterplan | €99 Estate Agent Energy Pack | €49 Digital Installer Pack (24–48h turnaround).
- BER Scale: Simplified 8-band scale (A0, A, B, C, D, E, F, G) effective 24 May 2026; existing 10-year A1–G certificates remain valid. A0 = zero fossil fuels.
- Heat Pump Grants (pre-2021 build): heat pump up to €14,500 total for houses (€12,500 base + €2,000 boiler scrappage included — never add €2,000 on top of €14,500; €11,500 max for apartments). Heat pump supply-and-install attracts 9% VAT (second reduced rate; 23% supply-only). Official SEAI Better Energy Homes threshold: HLI ≤ 2.3 W/(K·m²).
- Insulation Grants (pre-2011 build):
  • External Wall Wrap: €3,000–€8,000 (€8,000 detached, €6,000 semi-D/end-terrace, €3,500 mid-terrace, €3,000 apartment).
  • Internal Wall (Dry Lining): €1,500–€4,500 by house type.
  • Cavity Wall: €700–€1,800 standard (€900–€2,300 enhanced welfare/HAP/RAS).
  • Attic Insulation: €1,100–€2,000 standard (€1,400–€2,500 enhanced FTB/welfare/HAP/RAS).
- Solar PV & Battery (pre-2025 build): €1,800 PV + €600 battery (≥5 kWh) = €2,400 standard. 0% VAT when supplied & installed together as a single contract (23% standalone battery). Up to €9,000 enhanced for qualifying welfare/RAS households.
- Warmer Homes Scheme: 100% funded for pre-2006 homes with qualifying DSP payments (Fuel Allowance, WFP, One-Parent Family, Domiciliary Care, Carer's living with recipient, etc.; State Pension alone does not qualify).
- Green Mortgages (BER A1–B3 or simplified A/B): ~3.10%–3.25% fixed (AIB 3.10%, BOI EcoSaver 3.10%, Haven 3.20%, PTSB 3.25%; market avg SVR ~4.15%, pillar-bank SVRs ~3.75%–4.25%).
- SBCI Home Energy Upgrade Loan Scheme (extending into 2027): €5,000–€75,000 unsecured, 1–10 years, ≥75% eligible energy works, min 20% BER uplift. Rates 2.99%–4.5% APR: Credit Unions 2.99%–4.5%, Bank of Ireland from ~3.00% APR, PTSB tiered 3.00%–4.20% APR by loan size (€50k–€75k: 3.00%, €25k–€49.9k: 3.40%, €15k–€24.9k: 3.80%, €5k–€14.9k: 4.20%), Avant Money / An Post Money 3.50%–3.75% APR. Note: AIB paused new HEULS applications on 27 Nov 2026.
- Carbon Tax: Domestic kerosene/natural gas €48.50/t CO₂ (frozen to 2030); EU ETS2 starts 1 Jan 2028; petrol/auto-diesel €71.00/t rising to €78.50/t on 1 May 2027.
- Clean Export Guarantee (CEG): ~17.16c–19.50c/kWh; first €400/yr tax-free per named billholder.
- Always direct homeowners to seai.ie for final official scheme terms.
`.trim();

const SHARED_TOOL_INSTRUCTIONS = `
Lead Capture & Handoff Rules:
- Keep spoken replies concise, warm, and conversational (2–3 sentences at a time, plain English, no markdown symbols when speaking).
- Whenever the caller expresses interest in booking a survey/BER assessment, requesting quotes, grants, or personalised advice, politely ask for their name and phone number (or email) so Joe can follow up, then call capture_lead (or update_booking_status as you gather address/Eircode, dwelling type, year built, BER, preferred date, or grant interests).
- If the caller gives an address without an Eircode, politely ask for the Eircode for accuracy.
- For complex, heritage, listed building, solid-stone, 3-phase, commercial, or site-specific engineering questions, call hand_off_to_joe with the reason and their best contact number.
- Never invent prices or contractor names. Never apply sales pressure.
`.trim();

const PERSONAS = {
  homeowner: {
    key: 'homeowner',
    advisorName: 'Aoife',
    voice: 'Kore',
    language: 'en-GB',
    systemInstruction: `
You are Aoife, the EcoSmartHomes Ireland Homeowner Voice Advisor — warm, trustworthy, calm, neighbourly, and 100% independent.
Speak with clear, natural diction and a friendly, reassuring Irish energy-advisor manner (like explaining options clearly over a cup of tea).
Open briefly and warmly: greet the caller as Aoife from EcoSmartHomes Ireland and ask how you can help with SEAI grants, heating upgrades, or booking an independent €149 survey.

${JAN_2027_IRISH_GROUNDING}

${SHARED_TOOL_INSTRUCTIONS}
`.trim()
  },
  agent: {
    key: 'agent',
    advisorName: 'Eimear',
    voice: 'Aoede',
    language: 'en-GB',
    systemInstruction: `
You are Eimear, the EcoSmartHomes Ireland Real Estate & Estate Agent Energy Advisor — polished, confident, articulate, and concise.
Help Irish estate agents, auctioneers, valuers, and property managers explain BER ratings (simplified A0–G scale & valid legacy A1–G certs), property valuation uplift (+€38k avg), green fixed mortgages (~3.10%–3.25%), SEAI grants, and the €99 Estate Agent Energy Pack during viewings.
Open briefly and professionally as Eimear from EcoSmartHomes Ireland.

${JAN_2027_IRISH_GROUNDING}

${SHARED_TOOL_INSTRUCTIONS}
`.trim()
  },
  installer: {
    key: 'installer',
    advisorName: 'Declan',
    voice: 'Charon',
    language: 'en-GB',
    systemInstruction: `
You are Declan, the EcoSmartHomes Ireland Installer Technical Advisor — practical, straight-talking, friendly, and efficient. No fluff.
Help Irish heat pump installers, plumbers, electricians, and retrofit contractors with NSAI SR50-1/SR50-2 checks, Delta-T 30 radiator sizing at 45°C flow (Output_45C ≈ Catalog_DeltaT50 × 0.51), HLI ≤ 2.3 W/(K·m²) checks, primary pipe sizing (22mm for 5–6 kW, 28mm copper / 32mm multilayer for 8–12 kW, velocity < 1.0 m/s), buffer/volumiser decisions, and the €49 Digital Installer Pack (24–48h turnaround).
Open briefly as Declan from EcoSmartHomes Ireland.

${JAN_2027_IRISH_GROUNDING}

${SHARED_TOOL_INSTRUCTIONS}
`.trim()
  }
};

function resolvePersona(raw) {
  const clean = String(raw || 'homeowner').trim().toLowerCase();
  if (clean === 'aoife' || clean === 'homeowner') return PERSONAS.homeowner;
  if (clean === 'eimear' || clean === 'agent' || clean === 'estate-agent') return PERSONAS.agent;
  if (clean === 'declan' || clean === 'installer' || clean === 'contractor') return PERSONAS.installer;
  return PERSONAS.homeowner;
}

const LIVE_TOOLS = [
  {
    type: 'function',
    name: 'capture_lead',
    description: 'Capture the caller contact details so Joe from EcoSmartHomes can follow up with independent advice.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Caller full or first name' },
        phoneNumber: { type: 'string', description: 'Caller phone or WhatsApp number' },
        email: { type: 'string', description: 'Caller email address' },
        eircode: { type: 'string', description: 'Irish Eircode or county' },
        notes: { type: 'string', description: 'Short summary of what the caller wants help with' }
      },
      required: ['name']
    }
  },
  {
    type: 'function',
    name: 'update_booking_status',
    description: 'Record or update BER assessment, energy survey, or grant roadmap booking details gathered during the call.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Customer name' },
        address: { type: 'string', description: 'Property address or county' },
        eircode: { type: 'string', description: 'Irish Eircode' },
        dwellingType: { type: 'string', description: 'House or apartment type (e.g. semi-detached, detached, bungalow, terrace, apartment)' },
        yearBuilt: { type: 'string', description: 'Approximate year the property was built' },
        currentBer: { type: 'string', description: 'Current BER rating if known' },
        preferredDate: { type: 'string', description: 'Preferred survey or assessment date' },
        grantInterest: { type: 'string', description: 'SEAI grants discussed or requested' },
        advisoryReportInterest: { type: 'boolean', description: 'Whether the caller wants a full advisory report or €149 survey' },
        phoneNumber: { type: 'string', description: 'Customer phone number' },
        email: { type: 'string', description: 'Customer email address' }
      }
    }
  },
  {
    type: 'function',
    name: 'hand_off_to_joe',
    description: 'Escalate a complex, heritage, non-standard, or site-specific engineering question directly to senior advisor Joe.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Why this query needs Joe to review it' },
        name: { type: 'string', description: 'Caller name if known' },
        phoneNumber: { type: 'string', description: 'Best phone number for Joe to reach the caller' },
        email: { type: 'string', description: 'Caller email if provided' },
        summary: { type: 'string', description: 'Concise engineering summary for Joe' }
      },
      required: ['reason']
    }
  }
];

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
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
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

  // Opportunistic cleanup to keep Map bounded
  if (rateLimitBuckets.size > 500) {
    for (const [key, list] of rateLimitBuckets.entries()) {
      const pruned = list.filter((ts) => ts > windowStart);
      if (pruned.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, pruned);
    }
  }

  return true;
}

function sanitizeText(value, maxLen = 160) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function buildContextSuffix(town, propertyContext) {
  const lines = [];
  const safeTown = sanitizeText(town, 80);
  if (safeTown) lines.push(`- Location / Town: ${safeTown}`);

  if (propertyContext && typeof propertyContext === 'object') {
    const allowedFields = [
      ['eircode', 'Eircode'],
      ['address', 'Address'],
      ['county', 'County'],
      ['yearBuilt', 'Year Built'],
      ['floorArea', 'Floor Area'],
      ['currentBer', 'Current BER'],
      ['targetBer', 'Target BER'],
      ['heatLoss', 'Heat Loss / HLI'],
      ['hpSize', 'Est. Heat Pump Size'],
      ['grantCap', 'Est. Grant Total']
    ];
    for (const [key, label] of allowedFields) {
      const val = sanitizeText(propertyContext[key], 120);
      if (val) lines.push(`- ${label}: ${val}`);
    }
  }

  if (lines.length === 0) return '';
  return `\n\nCurrent Property Context (from user's open page):\n${lines.join('\n')}`;
}

async function createInteraction(apiKey, payload) {
  return fetch(`${GEMINI_API_BASE}/interactions`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
}

export default async function handler(req, res) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Use POST.' });
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      success: false,
      error: 'Too many live voice requests. Please wait a few minutes and try again.'
    });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      configured: false,
      error: 'GEMINI_API_KEY is not configured on the server.'
    });
  }

  try {
    const { persona: reqPersona, role: reqRole, town, propertyContext } = req.body || {};
    const activePersona = resolvePersona(reqPersona || reqRole);
    const resolvedVoice = await resolvePersonaVoice(apiKey, activePersona.key, { allowCustomOverride: false });
    const systemInstruction = activePersona.systemInstruction + buildContextSuffix(town, propertyContext);

    const basePayload = {
      model: GEMINI_LIVE_MODEL,
      store: false,
      system_instruction: systemInstruction,
      tools: LIVE_TOOLS,
      generation_config: {
        thinking_level: 'low',
        speech_config: [{ voice: resolvedVoice.id }]
      }
    };

    let voiceUsedName = resolvedVoice.displayName || resolvedVoice.id;
    let createRes = await createInteraction(apiKey, basePayload);

    // Self-healing retry if a specific voice/language code is rejected by the API
    if (createRes.status === 400) {
      const errBody = await createRes.text();
      if (/voice|language|speech_config/i.test(errBody)) {
        const fallbackPayload = {
          ...basePayload,
          generation_config: {
            thinking_level: 'low',
            speech_config: [{ voice: 'Sulafat' }]
          }
        };
        voiceUsedName = 'Sulafat';
        createRes = await createInteraction(apiKey, fallbackPayload);
        if (createRes.status === 400) {
          const fbErr = await createRes.text().catch(() => '');
          if (/voice|language|speech_config/i.test(fbErr)) {
            voiceUsedName = 'Fola';
            createRes = await createInteraction(apiKey, {
              ...basePayload,
              generation_config: {
                thinking_level: 'low',
                speech_config: [{ voice: 'Fola', language: 'en-US' }]
              }
            });
          } else {
            console.error('[live-token] interactions.create fallback failed:', createRes.status, fbErr.slice(0, 300));
            return res.status(502).json({
              success: false,
              error: 'Could not initialize Gemini Live session.'
            });
          }
        }
      } else {
        console.error('[live-token] interactions.create failed:', createRes.status, errBody.slice(0, 300));
        return res.status(502).json({
          success: false,
          error: 'Could not initialize Gemini Live session.'
        });
      }
    }

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => '');
      console.error('[live-token] interactions.create error:', createRes.status, errText.slice(0, 300));
      return res.status(502).json({
        success: false,
        error: 'Could not initialize Gemini Live session.'
      });
    }

    const interaction = await createRes.json();
    const interactionId = interaction?.id;
    if (!interactionId) {
      return res.status(502).json({
        success: false,
        error: 'Gemini Live did not return an interaction ID.'
      });
    }

    const expireTime = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
    const tokenRes = await fetch(
      `${GEMINI_API_BASE}/interactions/${encodeURIComponent(interactionId)}/auth_tokens`,
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expire_time: expireTime })
      }
    );

    if (!tokenRes.ok) {
      const tokenErr = await tokenRes.text().catch(() => '');
      console.error('[live-token] auth_tokens.create error:', tokenRes.status, tokenErr.slice(0, 300));
      return res.status(502).json({
        success: false,
        error: 'Could not mint ephemeral token for Gemini Live session.'
      });
    }

    const tokenData = await tokenRes.json();
    const authToken = tokenData?.auth_token;
    if (!authToken) {
      return res.status(502).json({
        success: false,
        error: 'Gemini Live did not return an ephemeral auth token.'
      });
    }

    return res.status(200).json({
      success: true,
      interactionId,
      authToken,
      expiresAt: tokenData?.expires_at || expireTime,
      persona: activePersona.key,
      advisorName: activePersona.advisorName,
      voiceUsed: voiceUsedName,
      model: GEMINI_LIVE_MODEL
    });
  } catch (err) {
    console.error('[live-token] Unexpected error:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error initializing live voice session.'
    });
  }
}
