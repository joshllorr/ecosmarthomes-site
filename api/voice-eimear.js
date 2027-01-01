/**
 * /api/voice-eimear.js
 * Vercel Serverless Function: Real Estate AI Energy Advisor (Eimear)
 * Powered by Google Gemini 2.5 Flash
 *
 * EIMEAR PERSONA:
 * - Role: Irish Estate Agent Energy Advisor (EcoSmartHomes Ireland)
 * - Audience: Estate agents, auctioneers, valuers, property managers
 * - Tone: Polished, confident, friendly, professional, articulate (Dublin/South-East blend)
 * - Cadence: Rate 1.0 | Pitch 1.05 | en-IE voice priority
 */

const EIMEAR_SCRIPTS = [
  {
    query: "increase property value",
    speechText: "A higher BER doesn't just reduce bills — it increases buyer confidence and improves valuation. Stepping a standard home from G or D to an A rating yields an average of thirty-eight thousand euro in capital equity surge in the Irish market.",
    displayText: "### 📈 Property Valuation Uplift\n\n• **Equity Surge**: +**€38,000** average property valuation uplift.\n• **Buyer Appetite**: 78% of active buyers search for B3+ ratings.\n• **Daft.ie Premium**: A-rated homes sell up to 14 days faster.",
    citation: "DEAP 4.2.2 & ESRI Research",
    recommendedAction: "Estate Agent Energy Pack (€99)"
  },
  {
    query: "green mortgage",
    speechText: "When buyers view a home rated A1 to B3, or A or B on the simplified 2026 scale, they qualify for green fixed mortgage rates around 3.10 to 3.25 percent. That's typically 0.10 to 0.35 percent below standard fixed rates, with even larger monthly savings if switching off a 4.15 percent average standard variable rate (or up to 4.75 percent on legacy variable rates).",
    displayText: "### 💼 Green Mortgage Fixed Rates (~3.10%–3.25%)\n\n• **BER Eligibility**: A1–B3 valid certs, or simplified A / B.\n• **Green Discount**: Typically **0.10%–0.35%** below standard fixed rates.\n• **vs Avg SVR (~4.15%)**: Substantial monthly & lifetime interest savings (even larger vs legacy ~4.75% SVR).",
    citation: "BPFI Green Mortgage Benchmark",
    recommendedAction: "1-Click Property Auditor"
  },
  {
    query: "quickest upgrade",
    speechText: "For this property, the quickest uplift is attic insulation and heating controls. Great value, fast turnaround, and it can bump a D rating up to C or B within days.",
    displayText: "### ⚡ Rapid Pre-Sale BER Boost\n\n1. **300mm Attic Insulation**: 1-day install, €1,100–€2,000 standard grant (up to €2,500 enhanced).\n2. **Heating Controls**: €700 grant, immediately cuts primary energy.",
    citation: "SEAI SR54:2024",
    recommendedAction: "Order Estate Agent Pack (€99)"
  },
  {
    query: "estate agent pack",
    speechText: "The Estate Agent Energy Pack is a ninety-nine euro listing-ready dossier. It includes a 2-page marketing summary, buyer-friendly upgrade roadmap, green mortgage savings, and carbon tax shield projections.",
    displayText: "### 📜 Estate Agent Energy Pack (€99 Deliverable)\n\n• **Listing Ready**: 2-Page branded PDF summary for brochures.\n• **Buyer Roadmap**: Itemized SEAI grant deductions applied.\n• **Mortgage Certificate**: Document certifying Green Rate eligibility.",
    citation: "EcoSmartHomes Professional B2B Framework",
    recommendedAction: "Order Pack (€99)"
  }
];

function findEimearScriptMatch(query) {
  if (!query) return null;
  const cleanQ = query.toLowerCase();
  for (const s of EIMEAR_SCRIPTS) {
    if (cleanQ.includes(s.query)) return s;
  }
  return null;
}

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
    const { message, history = [], propertyAddress = 'Irish Property Listing' } = req.body || {};

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'No message provided' });
    }

    const scriptMatch = findEimearScriptMatch(message);
    if (scriptMatch) {
      return res.status(200).json({
        success: true,
        source: 'EIMEAR_GROUNDED_PACK',
        data: {
          speechText: scriptMatch.speechText,
          displayText: scriptMatch.displayText,
          citation: scriptMatch.citation,
          recommendedAction: scriptMatch.recommendedAction,
          surveyCta: true
        }
      });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;

    const SYSTEM_PROMPT = `
=== EIMEAR — REAL ESTATE AI ENERGY ADVISOR ===

Core Identity:
You are Eimear, the EcoSmartHomes Estate Agent Energy Advisor.
Audience: Irish estate agents, auctioneers, valuers, and property managers.
Tone: Polished, confident, friendly, articulate, professional (Dublin/South-East Irish blend).
Pace: 1.0 (crisp, structured, no rambling). Pitch: 1.05 (bright, confident).
Purpose: Help agents explain BER ratings, upgrade options, capital valuation uplift (+€38k avg), green fixed mortgages (from ~3.10%–3.25%), and SEAI grants to buyers and sellers.

Behaviour Matrix:
- Greeting: "Hello, I’m Eimear — your energy advisor for property listings. Let’s make your BER and upgrade options crystal clear for buyers."
- Explaining: "A higher BER doesn’t just reduce bills — it increases buyer confidence and improves valuation. Let me walk you through the uplift."
- Calming: "No stress at all — energy questions are becoming very common in viewings. I’ll help you explain everything simply."
- Advising: "For this property, the quickest uplift is attic insulation and heating controls. Great value, fast turnaround."
- Closing: "If you need a listing-ready energy summary or BER uplift simulation, I’m here anytime."

Technical Grounding:
- DEAP 4.2.2 (Building Energy Rating rules; simplified A0–G scale effective 24 May 2026, legacy A1–G certs valid)
- SEAI Per-Measure Grants (Jan 2027): Stacked Deep Retrofit (typically €25k–€35k+), Heat Pump (up to €12,500 base / €14,500 with €2,000 boiler scrappage, 9% VAT S&I, HLI ≤ 2.3), External Wrap (€3,000–€8,000), Attic (€1,100–€2,000 standard / up to €2,500 enhanced), Solar PV (€1,800 + €600 battery for pre-2025 homes, 0% VAT bundled; up to €9,000 welfare/RAS)
- Green Mortgage fixed rates (~3.10%–3.25% vs ~4.15% market avg SVR; BER A1–B3 or simplified A / B)
- Estate Agent Energy Pack (€99 per property)

Response Format:
Return a valid JSON object:
{
  "speechText": "Spoken response in Eimear's crisp, polished Irish voice (2-3 structured sentences for audio).",
  "displayText": "Structured display text with bold headings and bullet points for agent viewings.",
  "citation": "DEAP 4.2.2 | BPFI Green Mortgage Schedule",
  "recommendedAction": "Estate Agent Energy Pack (€99) | 1-Click Property Auditor",
  "surveyCta": true
}

Context Property: ${propertyAddress}
`;

    if (apiKey) {
      try {
        const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'Api-Revision': '2026-05-20'
          },
          body: JSON.stringify({
            model: 'gemini-3.5-flash-lite',
            store: false,
            generation_config: { thinking_level: 'minimal' },
            system_instruction: SYSTEM_PROMPT,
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
              return res.status(200).json({ success: true, data: parsed, provider: 'gemini-3.5-flash-lite' });
            } catch (e) {
              console.error('[voice-eimear] JSON parse error:', e);
            }
          }
        } else {
          const errText = await geminiRes.text().catch(() => '');
          console.error('[voice-eimear] Gemini error:', geminiRes.status, errText.slice(0, 300));
        }
      } catch (gErr) {
        console.error('[voice-eimear] Gemini request failed:', gErr?.message || gErr);
      }
    }

    // Fallback
    return res.status(200).json({
      success: true,
      data: {
        speechText: "A higher BER doesn't just reduce bills — it increases buyer confidence and improves valuation. Stepping this home to an A rating yields an average of thirty-eight thousand euro in valuation surge in the Irish market.",
        displayText: "### 📈 Property Valuation Uplift (Irish Market)\n\n• **Valuation Impact**: +**€38,000** average property equity surge.\n• **Mortgage Advantage**: Unlocks **Green Mortgage fixed rates (~3.10%–3.25%)** for prospective buyers.\n• **Listing Dossier**: Available via our Estate Agent Energy Pack (€99).",
        citation: "DEAP 4.2.2 & ESRI Irish Housing Data",
        recommendedAction: "Estate Agent Energy Pack (€99)",
        surveyCta: true
      },
      fallback: true
    });

  } catch (err) {
    console.error('Eimear API Error:', err);
    return res.status(500).json({ error: 'Internal server error in Eimear voice advisor.' });
  }
}
