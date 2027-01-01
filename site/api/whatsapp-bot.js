/**
 * /api/whatsapp-bot.js
 * Vercel Serverless Function: Multimodal WhatsApp Inbound AI Bot
 * Powered by Gemini Helium (Interactions API) for Audio, Vision & Text Comprehension
 */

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

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Handle both JSON and URL-encoded Twilio Webhooks
  let bodyText = req.body?.Body || req.body?.message || '';
  const mediaUrl = req.body?.MediaUrl0 || req.body?.mediaUrl || null;
  const mediaType = req.body?.MediaContentType0 || req.body?.mediaType || '';
  const fromPhone = req.body?.From || req.body?.from || 'Unknown User';

  const isTwiML = req.headers['content-type']?.includes('application/x-www-form-urlencoded') || req.query?.format === 'twiml';

  try {
    const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;

    const SEAI_GROUNDING_DATABASE = `
[OFFICIAL SEAI TECHNICAL STANDARDS & CITATIONS (Jan 2027)]:
1. Open Fireplaces & Chimney Flues:
   - Citation: SEAI Technical Guidance SR54:2024 Section 4.2 & DEAP 4.2.2 Rule 3.4
   - Rule: Open flues cause massive uncontrolled ventilation and draft losses. To qualify for a heat pump grant (official Better Energy Homes HLI <= 2.3 W/K/m², <= 2.0 optimal low-flow target), open fireplaces must be permanently sealed or fitted with room-sealed / balanced-flue appliances with dedicated external air intake.
2. Heat Loss Indicator (HLI) 2.3 Threshold:
   - Citation: SEAI Domestic Technical Guidance SR50-2 Clause 3.4
   - Rule: Standard Better Energy Homes heat pump grant approval mandates dwelling HLI <= 2.3 W/K/m² (<= 2.0 optimal low-flow target) to ensure Seasonal Performance Factor (SPF) >= 3.0.
3. Low-Temperature Radiators (Delta T 30):
   - Citation: NSAI SR50-1:2021 Code of Practice for Domestic Wet Central Heating Systems
   - Rule: Heat pumps run at 45°C flow / 35°C return. Existing radiators must be audited; undersized single-panel units must be upgraded to high-output double-panel convector (Type 22) radiators.
4. External Wall Insulation (The Wrap):
   - Citation: SEAI Code of Practice & NSAI Agrément I.S. EN 13163 / SR54 Clause 5.3
   - Rule: Finished U-Value <= 0.18 W/m²K with certified NSAI Agrément insulation.
5. Attic Insulation:
   - Citation: SEAI Domestic Technical Guidance SR54 Clause 6.1
   - Rule: 300mm mineral wool (U <= 0.16 W/m²K) with a 50mm continuous eaves ventilation gap.
6. Jan 2027 Grants & VAT:
   - Heat Pump (pre-2021): up to €14,500 houses (€12,500 + €2,000 boiler scrappage) / €11,500 apts, 9% VAT supply-and-install | Wall Wrap (pre-2011): €3,000–€8,000 | Attic (pre-2011): €1,100–€2,000 std (up to €2,500 enhanced) | Solar PV (pre-2025): €1,800 + €600 battery (0% VAT bundled; 23% standalone battery; up to €9,000 welfare/RAS) + ~17.16c–19.50c/kWh Clean Export.
`;

    let aiPrompt = `You are Joe H., founder of EcoSmartHomes Ireland — a certified, 100% independent home energy engineer.
You are replying directly to an Irish homeowner on WhatsApp.
Your tone is neighbourly, friendly, authoritative, and practical (Irish phrasing).

Core Instruction:
Ground your answers in official Irish engineering standards (SR54:2024, SR50-1, SR50-2, DEAP 4.2.2, Jan 2027 SEAI rates).
When answering technical questions, cite the exact standard (e.g. "Under SEAI Guidance SR54 Section 4.2...").

${SEAI_GROUNDING_DATABASE}

Task:
Provide a concise, helpful diagnostic answer (max 3-4 bullet points) addressing the homeowner's voice note, photo, or question.
Always include a clear recommendation and invitation to view their Roadmap or book the €149 Independent On-Site Survey at https://www.ecosmarthomes.ie/checkout/ or https://www.ecosmarthomes.ie/roadmap/`;

    let replyText = "";
    let provider = null;

    if (geminiKey) {
      try {
        let inputPayload = `Homeowner WhatsApp Message: "${bodyText || 'Hi Joe, how much SEAI grants can I get for my 1990s house?'}"`;

        // If media is attached (Image or Audio)
        if (mediaUrl) {
          try {
            const mediaRes = await fetch(mediaUrl);
            const arrayBuffer = await mediaRes.arrayBuffer();
            const base64Data = Buffer.from(arrayBuffer).toString('base64');
            const isAudio = String(mediaType || '').toLowerCase().startsWith('audio/');

            inputPayload = [
              {
                type: isAudio ? 'audio' : 'image',
                mime_type: mediaType || 'image/jpeg',
                data: base64Data
              },
              {
                type: 'text',
                text: bodyText || 'Analyze this image/audio from the homeowner:'
              }
            ];
          } catch (mErr) {
            console.warn('[whatsapp-bot] Could not fetch media url:', mErr?.message || mErr);
            inputPayload = `Homeowner sent a ${mediaType || 'photo/voice note'} with text: "${bodyText}". Please provide your expert assessment citing relevant SEAI standards.`;
          }
        }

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
            system_instruction: aiPrompt,
            generation_config: { thinking_level: 'minimal' },
            input: inputPayload
          })
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const extracted = extractInteractionText(geminiData);
          if (extracted) {
            replyText = extracted;
            provider = 'gemini-3.5-flash-lite';
          }
        } else {
          const errText = await geminiRes.text().catch(() => '');
          console.error('[whatsapp-bot] Gemini error:', geminiRes.status, errText.slice(0, 300));
        }
      } catch (gErr) {
        console.warn('[whatsapp-bot] Gemini API call failed, using fallback:', gErr?.message || gErr);
      }
    }

    const usedFallback = !replyText;
    if (!replyText) {
      const msgLower = (bodyText || '').toLowerCase();
      if (msgLower.includes('fireplace') || msgLower.includes('chimney') || msgLower.includes('open fire')) {
        replyText = `Hi there! 👋 Great question regarding open fireplaces.

Under *SEAI Technical Guidance SR54:2024 Section 4.2 & DEAP 4.2.2 Rule 3.4*:
• *The Rule*: Open flues create massive uncontrolled ventilation heat loss. To qualify for the *up to €14,500 Heat Pump Grant* (incl. €2,000 boiler scrappage), your home's Heat Loss Indicator (HLI) must be ≤ 2.3 W/K/m² (≤ 2.0 optimal low-flow target).
• *Compliance*: Open fireplaces must be permanently sealed at the throat or fitted with a room-sealed stove with dedicated external combustion air.
• *Next Step*: During our *€149 On-Site Survey*, I check your chimney pathways and measure exact room heat loss to guarantee grant sign-off.

👉 *Book your Independent Survey*: https://www.ecosmarthomes.ie/checkout/`;
      } else {
        replyText = `Hi there! 👋 Thanks for reaching out to EcoSmartHomes.

Under *SEAI Jan 2027 Rates & NSAI SR50/SR54 Standards*:
• *Heat Pump Grant*: Up to *€14,500* houses (€12,500 + €2,000 boiler scrappage, 9% VAT S&I, HLI ≤ 2.3 W/K/m²)
• *External Wall Wrap*: *€3,000–€8,000* (NSAI Agrément certified, U-Value ≤ 0.18 W/m²K)
• *Attic Insulation*: *€1,100–€2,000* std (up to *€2,500* enhanced FTB/welfare/HAP/RAS)
• *Solar PV*: *€1,800* + *€600* battery (pre-2025 homes, 0% VAT bundled) + ~17.16c–19.50c/kWh Clean Export Guarantee

👉 *View your certified Roadmap PDF*: https://www.ecosmarthomes.ie/roadmap/
👉 *Book your €149 On-Site Survey*: https://www.ecosmarthomes.ie/checkout/`;
      }
    }

    if (isTwiML) {
      res.setHeader('Content-Type', 'text/xml');
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(replyText)}</Message>
</Response>`;
      return res.status(200).send(twiml);
    }

    return res.status(200).json({
      success: true,
      sender: fromPhone,
      reply: replyText,
      provider,
      fallback: usedFallback
    });

  } catch (err) {
    console.error('WhatsApp bot handler error:', err);
    return res.status(500).json({ error: 'Failed to process WhatsApp message: ' + (err.message || err) });
  }
}
