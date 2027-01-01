/**
 * /api/contact.js
 * Vercel Serverless Function: Inbound Lead Ingestion, Email Notification & Autonomous Email Drafter
 * Powered by Google Gemini Flash (with deterministic Irish Retrofit Rule Fallback)
 * Implements 15-min spam deduplication, intent routing, Resend email alerts, and Make/HubSpot/Zapier relay.
 */

// 15-Minute In-Memory Deduplication Cache
const recentSubmissions = new Map();

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizePhoneForWhatsApp(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('0')) digits = '353' + digits.slice(1);
  return digits;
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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const {
      name,
      fullName,
      email,
      phone,
      topic,
      message,
      dwellingType,
      currentBer,
      targetUpgrades,
      county,
      town,
      source = 'Website Contact Form'
    } = req.body || {};

    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPhone = (phone || '').trim();
    const leadName = (fullName || name || 'Homeowner').trim();

    if (!cleanEmail && !cleanPhone) {
      return res.status(400).json({ error: 'Valid email or phone number is required.' });
    }

    // --- 1. Spam & Duplicate Suppression Filter (15-Minute Window) ---
    const now = Date.now();
    const timestamp = new Date(now).toISOString();
    const dedupKey = `${cleanEmail}_${cleanPhone}`;
    if (recentSubmissions.has(dedupKey)) {
      const lastTime = recentSubmissions.get(dedupKey);
      if (now - lastTime < 15 * 60 * 1000) {
        return res.status(200).json({
          success: true,
          status: 'DUPLICATE_SUPPRESSED',
          message: 'Thank you! Your request was already received and Joe is reviewing it.'
        });
      }
    }
    recentSubmissions.set(dedupKey, now);

    // --- 2. Intent Classification & Rule Routing ---
    const rawText = `${topic || ''} ${message || ''}`;
    const normalizedText = rawText.toLowerCase();

    let inquiryType = 'GENERAL_QUESTION';
    let requiresHumanReview = false;
    let confidenceScore = 0.95;
    let escalationReason = null;

    // Check GDPR / Unsubscribe with word boundary regex (prevent false positive on 'One Stop Shop')
    const isUnsubscribe =
      /\b(unsubscribe|gdpr|opt-out|remove me|forget me)\b/i.test(rawText) ||
      (/\bstop\b/i.test(rawText) && !/one\s*stop\s*shop/i.test(rawText));

    if (isUnsubscribe) {
      inquiryType = 'ESCALATE';
      requiresHumanReview = false;
      confidenceScore = 1.0;
      escalationReason = 'GDPR Unsubscribe Request';
    } else if (/\b(scam|rip-off|ripping off|overcharge|overcharged|complain|dispute)\b/i.test(rawText)) {
      inquiryType = 'ESCALATE';
      requiresHumanReview = true;
      confidenceScore = 0.4;
      escalationReason = 'Negative sentiment detected: Routed directly to mobile escalation';
    } else if (/\b(join network|registered installer|contractor network|installer network|claim leads|partner tier|b2b partner|trade account|estate agent)\b/i.test(rawText)) {
      inquiryType = 'CONTRACTOR_B2B';
    } else if (normalizedText.includes('€149') || normalizedText.includes('€49') || normalizedText.includes('survey') || normalizedText.includes('hli') || normalizedText.includes('heat pump') || normalizedText.includes('callback')) {
      inquiryType = 'HOMEOWNER_SURVEY';
    } else if (normalizedText.includes('grant') || normalizedText.includes('quote') || normalizedText.includes('solar') || normalizedText.includes('wrap') || normalizedText.includes('warmer homes')) {
      inquiryType = 'PRICE_GAUGE';
    }

    // Flag complex or high-risk architectural edge cases
    if (/\b(heritage|stone cottage|solid stone|listed building|commercial|3-phase|industrial)\b/i.test(rawText)) {
      requiresHumanReview = true;
      confidenceScore = 0.55;
      escalationReason = 'Non-standard / Heritage architectural archetype requires engineer sign-off';
    }

    // Structured lead log preserved in Vercel Runtime Logs
    console.log(
      '[ECOSMART_LEAD]',
      JSON.stringify({
        timestamp,
        leadName,
        phone: cleanPhone,
        email: cleanEmail,
        county: county || '',
        town: town || '',
        topic: topic || '',
        message: message || '',
        inquiryType,
        source
      })
    );

    // Build pre-filled WhatsApp handoff URL for Joe (089 981 2266)
    const waLines = [
      `Hi Joe, new EcoSmartHomes enquiry from ${leadName}:`,
      cleanPhone ? `Phone: ${cleanPhone}` : null,
      cleanEmail ? `Email: ${cleanEmail}` : null,
      county || town ? `Location: ${town || county}` : null,
      topic ? `Topic: ${topic}` : null,
      message ? `Details: ${message}` : null
    ].filter(Boolean);
    const whatsappUrl = `https://wa.me/353899812266?text=${encodeURIComponent(waLines.join('\n'))}`;

    // --- 3. AI Drafting Engine: Google Gemini Flash (with Deterministic Fallback) ---
    let emailSubject = '';
    let emailBodyHtml = '';

    const geminiApiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.GeminiBerAdvisor;

    if (geminiApiKey && !isUnsubscribe && !requiresHumanReview) {
      try {
        const systemPrompt = `You are the Senior Energy Advisory Assistant for EcoSmartHomes Ireland (Phone: 089 981 2266, Hours: Mon-Fri 09:00 - 17:00).
EcoSmartHomes is 100% independent (we do NOT install equipment, sell hardware, or take contractor commissions).
SEAI Grant Rules (Verified Jan 2027): Heat Pump up to €14,500 houses (€12,500 + €2,000 boiler scrappage, 9% VAT S&I, HLI ≤ 2.3); External Wall Wrap €3,000–€8,000; Solar PV €1,800 + €600 battery (pre-2025, 0% VAT bundled); Attic €1,100–€2,000 std (up to €2,500 enhanced).
BER Scale: Official 8-band scale (A0 to G, eff. 24 May 2026; legacy A1–G certs valid) where 'B' unlocks ~3.10%–3.25% Green Mortgages (vs ~4.15% market avg SVR) and 'A/A0' achieves NZEB/ZEB standard.

Generate a warm, concise, professional Irish email draft responding to this expression of interest.`;

        const leadInput = `Lead Info:
- Name: ${leadName}
- Location: ${town || county || 'Ireland'}
- Dwelling: ${dwellingType || 'Residential Home'}
- Current BER: ${currentBer || 'D'}
- Target Upgrades: ${targetUpgrades || topic || 'Heat Pump / Solar / Insulation'}
- Message: "${message || 'Inquiry regarding SEAI grants and independent survey'}"
- Inquiry Type: ${inquiryType}`;

        const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiApiKey,
            'Api-Revision': '2026-05-20'
          },
          body: JSON.stringify({
            model: 'gemini-3.5-flash-lite',
            store: false,
            generation_config: { thinking_level: 'minimal' },
            system_instruction: systemPrompt,
            input: leadInput,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  confidence_score: { type: 'number' },
                  inquiry_type: { type: 'string' },
                  email_subject: { type: 'string' },
                  email_body_html: { type: 'string' },
                  requires_human_review: { type: 'boolean' },
                  escalation_reason: { type: 'string', nullable: true }
                },
                required: ['email_subject', 'email_body_html']
              }
            }
          })
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const rawTextPart = extractInteractionText(geminiData);
          if (rawTextPart) {
            const aiResult = JSON.parse(rawTextPart);
            if (aiResult.email_subject && aiResult.email_body_html) {
              emailSubject = aiResult.email_subject;
              emailBodyHtml = aiResult.email_body_html;
              if (aiResult.confidence_score) confidenceScore = aiResult.confidence_score;
              if (aiResult.requires_human_review !== undefined) requiresHumanReview = aiResult.requires_human_review;
            }
          }
        } else {
          const errText = await geminiRes.text().catch(() => '');
          console.error('[contact] Gemini error:', geminiRes.status, errText.slice(0, 300));
        }
      } catch (aiErr) {
        console.warn('[contact] Gemini drafting fallback to local template:', aiErr.message);
      }
    }

    // Fallback deterministic templates if AI key not configured or GDPR/Escalation
    if (!emailSubject || !emailBodyHtml) {
      if (inquiryType === 'ESCALATE' && escalationReason === 'GDPR Unsubscribe Request') {
        emailSubject = 'EcoSmartHomes Ireland · Communication Preferences Updated';
        emailBodyHtml = `<p>Hello ${escapeHtml(leadName)},</p><p>You have been successfully opted out from EcoSmartHomes communications. Your details will no longer be contacted.</p><p>Regards,<br><strong>EcoSmartHomes Team</strong><br>089 981 2266 · hello@ecosmarthomes.ie</p>`;
      } else if (inquiryType === 'HOMEOWNER_SURVEY') {
        emailSubject = `Your EcoSmartHomes Energy Survey & SEAI Grant Roadmap (${town || county || 'Ireland'})`;
        emailBodyHtml = `<p>Hello ${escapeHtml(leadName)},</p>
<p>Thank you for requesting an independent home energy review with <strong>EcoSmartHomes Ireland</strong>.</p>
<p>As 100% independent energy advisors, we do not sell heat pumps, install insulation, or take contractor commissions. Our sole focus is protecting your home and maximizing your official SEAI grants (e.g. up to <strong>€12,500 for heat pumps</strong>, <strong>€8,000 for external wrap</strong>, and <strong>€1,800 for solar PV</strong> under the official 8-band BER scale).</p>
<p><strong>Next Steps:</strong></p>
<ul>
  <li>Our senior technical advisor Joe will review your property details (${escapeHtml(dwellingType || 'Domestic Home')}, BER ${escapeHtml(currentBer || 'D')}).</li>
  <li>To confirm your in-person technical survey and room-by-room HLI heat loss scan, you can book directly at <a href="https://www.ecosmarthomes.ie/checkout/">ecosmarthomes.ie/checkout/</a>.</li>
</ul>
<p>Feel free to reply directly to this email or call our team at <strong>089 981 2266</strong> (Mon-Fri 09:00 - 17:00).</p>
<p>Warm regards,<br>
<strong>Joe &amp; The Advisory Team</strong><br>
EcoSmartHomes Ireland<br>
089 981 2266 · <a href="https://www.ecosmarthomes.ie">ecosmarthomes.ie</a></p>`;
      } else if (inquiryType === 'CONTRACTOR_B2B') {
        emailSubject = `EcoSmartHomes Pro Network · Partnership Inquiry (${town || county || 'Ireland'})`;
        emailBodyHtml = `<p>Hello ${escapeHtml(leadName)},</p>
<p>Thank you for reaching out regarding our registered contractor &amp; partner network.</p>
<p>EcoSmartHomes provides verified, pre-screened technical expressions of interest to registered SEAI contractors across Ireland, complete with heat loss calculations (NSAI SR50-2), BER assessments, and verified homeowner budgets.</p>
<p>Our team is reviewing your details and will follow up shortly.</p>
<p>Regards,<br><strong>Contractor Operations Team</strong><br>EcoSmartHomes Ireland<br>089 981 2266</p>`;
      } else {
        emailSubject = `EcoSmartHomes · Response to Your Home Energy Inquiry`;
        emailBodyHtml = `<p>Hello ${escapeHtml(leadName)},</p>
<p>Thank you for contacting EcoSmartHomes Ireland. We have received your inquiry regarding energy upgrades and SEAI grant eligibility.</p>
<p>One of our independent advisors is reviewing your request and will provide tailored guidance within 24 business hours.</p>
<p>If your query is urgent, please call or WhatsApp us directly on <strong>089 981 2266</strong> (Mon-Fri 09:00 - 17:00).</p>
<p>Kind regards,<br><strong>EcoSmartHomes Advisory Team</strong><br>089 981 2266 · <a href="https://www.ecosmarthomes.ie">ecosmarthomes.ie</a></p>`;
      }
    }

    // --- 4. Resend Email Delivery (Owner Alert + Optional Homeowner Confirmation) ---
    let emailSent = false;
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const ownerRecipient = process.env.CONTACT_NOTIFICATION_EMAIL || 'hello@ecosmarthomes.ie';
      const fromAddress = process.env.RESEND_FROM_EMAIL || 'EcoSmartHomes Leads <onboarding@resend.dev>';
      const leadWaDigits = normalizePhoneForWhatsApp(cleanPhone);

      try {
        const alertPayload = {
          from: fromAddress,
          to: [ownerRecipient],
          subject: `[NEW LEAD] ${leadName} — ${topic || inquiryType}${county ? ` (${county})` : ''}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden;">
              <div style="background: #00241b; color: #ffffff; padding: 18px 22px;">
                <h2 style="margin: 0; font-size: 18px; color: #34f5c5;">New Website Callback / Lead Request</h2>
                <p style="margin: 4px 0 0 0; font-size: 13px; color: #cbd5e1;">Source: ${escapeHtml(source)} · ${escapeHtml(timestamp)}</p>
              </div>
              <div style="padding: 20px 22px; background: #ffffff; color: #0f172a;">
                <p style="margin: 0 0 8px 0;"><strong>Name:</strong> ${escapeHtml(leadName)}</p>
                <p style="margin: 0 0 8px 0;"><strong>Phone:</strong> ${cleanPhone ? `<a href="tel:${escapeHtml(cleanPhone)}">${escapeHtml(cleanPhone)}</a>` : 'Not provided'}</p>
                <p style="margin: 0 0 8px 0;"><strong>Email:</strong> ${cleanEmail ? `<a href="mailto:${escapeHtml(cleanEmail)}">${escapeHtml(cleanEmail)}</a>` : 'Not provided'}</p>
                <p style="margin: 0 0 8px 0;"><strong>County / Eircode:</strong> ${escapeHtml(town || county || 'Not provided')}</p>
                <p style="margin: 0 0 8px 0;"><strong>Service / Topic:</strong> ${escapeHtml(topic || inquiryType)}</p>
                <p style="margin: 0 0 14px 0;"><strong>Message:</strong><br>${escapeHtml(message || 'No additional notes')}</p>
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                  ${cleanPhone ? `<a href="tel:${escapeHtml(cleanPhone)}" style="background: #00241b; color: #34f5c5; padding: 10px 16px; border-radius: 8px; text-decoration: none; font-weight: bold;">Call Prospect</a>` : ''}
                  ${leadWaDigits ? `<a href="https://wa.me/${leadWaDigits}" style="background: #25D366; color: #00241b; padding: 10px 16px; border-radius: 8px; text-decoration: none; font-weight: bold;">WhatsApp Prospect</a>` : ''}
                </div>
              </div>
            </div>
          `
        };
        if (cleanEmail) {
          alertPayload.reply_to = cleanEmail;
        }

        const ownerRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(alertPayload)
        });
        if (ownerRes.ok) {
          emailSent = true;
        } else {
          const errText = await ownerRes.text();
          console.warn('Resend owner alert returned non-OK:', ownerRes.status, errText);
        }

        // Send homeowner confirmation only when a verified RESEND_FROM_EMAIL domain is configured
        if (cleanEmail && process.env.RESEND_FROM_EMAIL && !isUnsubscribe) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM_EMAIL,
              to: [cleanEmail],
              subject: emailSubject,
              html: emailBodyHtml
            })
          });
        }
      } catch (emailErr) {
        console.warn('Resend email dispatch error:', emailErr.message);
      }
    }

    // --- 5. Webhook Relay to Make.com / Zapier / HubSpot (if configured) ---
    let webhookSent = false;
    const makeWebhookUrl =
      process.env.MAKE_LEAD_WEBHOOK_URL ||
      process.env.HUBSPOT_WEBHOOK_URL ||
      process.env.LEAD_WEBHOOK_URL;
    if (makeWebhookUrl) {
      try {
        const whRes = await fetch(makeWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            timestamp,
            leadName,
            email: cleanEmail,
            phone: cleanPhone,
            county,
            town,
            topic,
            dwellingType,
            currentBer,
            targetUpgrades,
            message,
            source,
            inquiryType,
            confidenceScore,
            requiresHumanReview,
            escalationReason,
            emailSubject,
            emailBodyHtml
          })
        });
        if (whRes.ok) webhookSent = true;
      } catch (webhookErr) {
        console.warn('Optional Make/HubSpot webhook relay failed:', webhookErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      status: requiresHumanReview ? 'FLAGGED_FOR_HUMAN_REVIEW' : 'DRAFT_READY',
      delivery: {
        logged: true,
        emailSent,
        webhookSent,
        whatsappUrl
      },
      data: {
        confidence_score: confidenceScore,
        inquiry_type: inquiryType,
        email_subject: emailSubject,
        email_body_html: emailBodyHtml,
        requires_human_review: requiresHumanReview,
        escalation_reason: escalationReason
      }
    });
  } catch (err) {
    console.error('Contact API Error:', err);
    return res.status(500).json({ error: 'Internal server error processing expression of interest.' });
  }
}
