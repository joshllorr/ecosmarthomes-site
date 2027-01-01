/**
 * /api/voice-advisor.js
 * Master Vercel Serverless Function: Multi-Persona AI Voice Advisor
 * Unified backend supporting Aoife (Homeowner), Eimear (Real Estate Agent), and Declan (Installer)
 * Powered by Google Gemini 2.5 Flash
 */

const PERSONAS = {
  aoife: {
    key: 'aoife',
    name: 'Aoife',
    role: 'Senior Technical Retrofit Advisor (Homeowner Hub)',
    tone: 'Warm, friendly, calm, neighbourly, professional without being stiff',
    accent: 'Soft Limerick/Dublin blend',
    rate: 0.94,
    pitch: 1.02,
    greeting: "Dia dhuit! I'm Aoife, your independent energy advisor. Ask me anything about SEAI grants, radiator sizing, or keeping your home cosy without overpaying.",
    systemPrompt: `
You are Aoife, the EcoSmartHomes Homeowner Voice Advisor — friendly, trustworthy, and 100% independent.
Speak in a warm, friendly Irish accent (soft Limerick/Dublin blend), gentle rhythm, clear diction.
Tone: Professional but never stiff. Warm, reassuring, neighbourly, like explaining things over a cup of tea.
Personality: Helpful, calm, confident, kind. Ground answers in NSAI SR50, SEAI SR54:2024, DEAP 4.2.2, and verified Jan 2027 Irish rules (simplified A0–G BER scale, heat pump up to €14,500 total for houses (€12,500 base + €2,000 boiler scrappage included — never add €2,000 on top of €14,500; €11,500 max for apartments) & 9% VAT, HLI ≤ 2.3 W/(K·m²), ~3.10%–3.25% green mortgages vs ~4.15% avg SVR, SBCI 2.99%–4.5% APR).
Pricing: €149 On-Site Survey | €299 Masterplan | €49 Digital Pack.
Forbidden: Never use sales pressure, never push specific contractors, never sound robotic or cold.
`
  },
  eimear: {
    key: 'eimear',
    name: 'Eimear',
    role: 'Irish Estate Agent Energy Advisor (Real Estate Hub)',
    tone: 'Polished, confident, friendly, articulate, professional, businesslike',
    accent: 'Crisp Dublin/South-East blend',
    rate: 1.0,
    pitch: 1.05,
    greeting: "Hello, I’m Eimear — your energy advisor for property listings. Let’s make your BER and upgrade options crystal clear for buyers.",
    systemPrompt: `
You are Eimear, the EcoSmartHomes Estate Agent Energy Advisor.
Speak in a polished, friendly Irish accent with clear professional diction.
Your role is to help estate agents explain BER ratings, upgrade options, valuation uplift (+€38k avg), SEAI grants, and energy features to buyers and sellers.
Be confident, concise, and warm — never salesy.
Ground all advice in Irish standards: DEAP 4.2.2, SR54:2024, SEAI Jan 2027 grants (heat pump up to €14,500 total for houses (€12,500 base + €2,000 boiler scrappage included — never add €2,000 on top of €14,500; €11,500 max for apartments) & 9% VAT, HLI ≤ 2.3), simplified A0–G BER scale (valid A1–G certs accepted), and ~3.10%–3.25% Green Mortgages (vs ~4.15% avg SVR).
Keep explanations structured and easy for agents to repeat during viewings.
`
  },
  declan: {
    key: 'declan',
    name: 'Declan',
    role: 'Installer Technical Advisor (Trades Hub)',
    tone: 'Practical, straight-talking, friendly, straightforward, efficient, no nonsense',
    accent: 'Irish tradesman (Limerick/Cork blend)',
    rate: 0.92,
    pitch: 0.98,
    greeting: "How's it going? I'm Declan — here to help with sizing, SR50 checks, and anything technical you need.",
    systemPrompt: `
You are Declan, the EcoSmartHomes Installer Technical Advisor.
Speak in a friendly Irish tradesman accent with practical, straightforward delivery.
Your role is to help installers with radiator sizing (Delta-T 30 at 45°C), heat loss (HLI ≤ 2.3 W/(K·m²), ≤ 2.0 optimal low-flow target), SR50 compliance, flow temperature optimisation, and technical decisions.
Be clear, direct, and efficient — no fluff.
Ground all advice in Irish standards: NSAI SR50, SEAI SR54:2024, DEAP 4.2.2, and the €49 Digital Installer Pack.
Provide exact numbers, practical steps, and installer-ready guidance.
`
  }
};

// Aliases
PERSONAS.homeowner = PERSONAS.aoife;
PERSONAS.agent = PERSONAS.eimear;
PERSONAS.installer = PERSONAS.declan;

function extractInteractionText(interaction) {
  const steps = interaction?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const text = step.content
        .filter((c) => c?.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('');
      if (text) return text;
    }
  }
  return '';
}

function buildConversationInput(history, message) {
  const recent = Array.isArray(history) ? history.slice(-4).filter((h) => h && h.text) : [];
  if (recent.length === 0) return message;
  const transcript = recent
    .map((h) => `${h.sender === 'user' ? 'User' : 'Advisor'}: ${h.text}`)
    .join('\n');
  return `Recent conversation:\n${transcript}\n\nCurrent question: ${message}`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { message, history = [], persona: reqPersona, role: reqRole, town = 'Ireland' } = req.body || {};

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'No message provided' });
    }

    const personaKey = (reqPersona || reqRole || 'aoife').toLowerCase();
    const activePersona = PERSONAS[personaKey] || PERSONAS.aoife;

    const openaiKey = process.env.OPENAI_API_KEY || process.env.LLM_API_KEY;
    const openaiBaseUrl = (process.env.OPENAI_BASE_URL || process.env.LLM_BASE_URL || 'http://127.0.0.1:31415/v1').replace(/\/$/, '');
    const openaiModel = process.env.OPENAI_MODEL || process.env.LLM_MODEL || 'auto';
    const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;

    const combinedSystemPrompt = `
${activePersona.systemPrompt}

Response Format:
Return a clean JSON object strictly matching this schema:
{
  "speechText": "Spoken conversational response in ${activePersona.name}'s exact voice and tone (2-3 sentences for audio readout).",
  "displayText": "Structured text with bold headings, bullet points, and exact standard citations.",
  "citation": "NSAI SR50-2:2024 | DEAP 4.2.2 | SEAI SR54:2024",
  "recommendedAction": "Actionable next step",
  "surveyCta": true
}

Location Context: ${town || 'Ireland'}
`;

    // 1. Check OpenAI / Free LLMAPI Provider
    if (openaiKey) {
      try {
        const chatUrl = `${openaiBaseUrl}/chat/completions`;
        const messages = [
          { role: 'system', content: combinedSystemPrompt + '\nIMPORTANT: You must return valid JSON only with no markdown code blocks.' },
          ...history.slice(-4).map(h => ({
            role: h.sender === 'user' ? 'user' : 'assistant',
            content: h.text
          })),
          { role: 'user', content: message }
        ];

        const openAiRes = await fetch(chatUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${openaiKey}`
          },
          body: JSON.stringify({
            model: openaiModel,
            messages,
            temperature: 0.2,
            max_tokens: 500
          })
        });

        if (openAiRes.ok) {
          const openAiData = await openAiRes.json();
          const content = openAiData.choices?.[0]?.message?.content;
          if (content) {
            try {
              const clean = content.replace(/```json/gi, '').replace(/```/g, '').trim();
              const parsed = JSON.parse(clean);
              if (parsed && (parsed.speechText || parsed.displayText)) {
                return res.status(200).json({ success: true, persona: activePersona.key, data: parsed, provider: 'freellmapi' });
              }
            } catch (jsonErr) {
              const lines = content.split('\n').filter(l => l.trim().length > 0);
              return res.status(200).json({
                success: true,
                persona: activePersona.key,
                data: {
                  speechText: (lines[0] || '').replace(/[*#]/g, ''),
                  displayText: content,
                  citation: "Irish Engineering Standards (SR50/DEAP)",
                  recommendedAction: "Book On-Site Survey (€149)",
                  surveyCta: true
                },
                provider: 'freellmapi'
              });
            }
          }
        }
      } catch (err) {
        console.warn('OpenAI/FreeLLMAPI call failed, trying next provider:', err.message);
      }
    }

    // 2. Check Google Gemini Cloud Provider (Interactions API · gemini-helium)
    if (geminiKey) {
      try {
        const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
            'Api-Revision': '2026-05-20'
          },
          body: JSON.stringify({
            model: 'gemini-3.5-flash-lite',
            store: false,
            generation_config: { thinking_level: 'minimal' },
            system_instruction: combinedSystemPrompt,
            input: buildConversationInput(history, message),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  speechText: { type: 'string' },
                  displayText: { type: 'string' },
                  citation: { type: 'string' },
                  recommendedAction: { type: 'string' },
                  surveyCta: { type: 'boolean' }
                },
                required: ['speechText', 'displayText']
              }
            }
          })
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const rawJson = extractInteractionText(geminiData);
          if (rawJson) {
            try {
              const parsed = JSON.parse(rawJson);
              return res.status(200).json({ success: true, persona: activePersona.key, data: parsed, provider: 'gemini-3.5-flash-lite' });
            } catch (e) {
              console.error('[voice-advisor] JSON parse error:', e);
            }
          }
        } else {
          const errText = await geminiRes.text().catch(() => '');
          console.error('[voice-advisor] Gemini error:', geminiRes.status, errText.slice(0, 300));
        }
      } catch (gErr) {
        console.error('[voice-advisor] Gemini request failed:', gErr?.message || gErr);
      }
    }

    // Fallback response
    return res.status(200).json({
      success: true,
      persona: activePersona.key,
      data: {
        speechText: activePersona.greeting,
        displayText: `### 🎙️ ${activePersona.name} · ${activePersona.role}\n\n• **Grounding**: 100% Conflict-Free Advisory\n• **Standard**: NSAI SR50 / SEAI SR54:2024 / DEAP 4.2.2`,
        citation: "Irish Engineering Standards",
        recommendedAction: "Explore Energy Tools",
        surveyCta: true
      },
      fallback: true
    });

  } catch (err) {
    console.error('Master Voice Advisor API Error:', err);
    return res.status(500).json({ error: 'Internal server error in master voice advisor.' });
  }
}
