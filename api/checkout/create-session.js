/**
 * /api/checkout/create-session.js
 * Serverless API endpoint to create Stripe Checkout Sessions with dynamic 2026 pricing tiers
 * Includes structured booking telemetry and Resend owner email alerts.
 */

const TIER_PRICES = {
  'survey': { name: 'Home Energy Diagnostic Survey (On-Site)', amount: 14900, desc: 'Full 32-county on-site inspection, SR50-2 radiator sizing & 12-page roadmap.' },
  'masterplan': { name: 'Full Retrofit Masterplan (Full House)', amount: 29900, desc: 'Deep retrofit advisory, Solar PV geocoding, battery arbitrage & tender RFP.' },
  'tender': { name: 'Heat Pump Compliance & Tender Pack', amount: 19900, desc: 'Independent quote red-lining, SR50-2 compliance check & milestone contract template.' },
  'installer': { name: 'Installer Radiator & Heat Loss Pack (Digital)', amount: 4900, desc: 'Digital room-by-room heat loss & radiator sizing spec sheet (24-48h turnaround).' },
  'ber-report': { name: 'BER Upgrade Simulator Report (Digital)', amount: 2900, desc: 'Instant 8-band BER uplift simulation, property equity surge & green mortgage savings.' },
  'solar-report': { name: 'Solar PV + Battery Yield Report (Digital)', amount: 2900, desc: 'Instant regional solar yield, CEG ~18.5c–19.5c/kWh export income & battery ROI timeline.' },
  'estate-agent': { name: 'Estate Agent Energy Pack', amount: 9900, desc: 'Listing-ready marketing summary and buyer upgrade roadmap.' },
  'vendor-proof': { name: 'Vendor Proof Pack (Estate Agent On-Site Survey & Dossier)', amount: 14900, desc: 'Full 32-county on-site inspection, HLI/SR50-2 check, SEAI grant schedule & branded Buyer/Broker PDF Dossier.' },
  'developer-audit': { name: 'Developer Pre-Retrofit Audit', amount: 49900, desc: 'Full building engineering audit and NZEB Part L zero-emission roadmap.' }
};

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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { property_profile, financials, scanner_data, customer, tier = 'survey' } = req.body || {};

    const tierConfig = TIER_PRICES[tier] || TIER_PRICES['survey'];
    const timestamp = new Date().toISOString();
    const priceEur = (tierConfig.amount / 100).toFixed(2);
    const priceWholeEur = (tierConfig.amount / 100).toFixed(0);
    const customerName = customer?.full_name || 'Homeowner';
    const customerPhone = (customer?.phone_number || '').trim();
    const customerEmail = (customer?.email || '').trim().toLowerCase();
    const customerCounty = customer?.county || 'Ireland';
    const agencyName = (customer?.agency_name || '').trim();
    const askingPrice = property_profile?.asking_price !== undefined && property_profile?.asking_price !== null
      ? String(property_profile.asking_price).trim()
      : '';

    // Structured booking log preserved in Vercel Runtime Logs
    console.log(
      '[ECOSMART_BOOKING]',
      JSON.stringify({
        timestamp,
        tier,
        packageName: tierConfig.name,
        priceEur,
        customer,
        property_profile,
        ...(agencyName ? { agency_name: agencyName } : {}),
        ...(askingPrice ? { asking_price: askingPrice } : {})
      })
    );

    // Owner email alert via Resend (fires for both Stripe checkouts and direct reservations)
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const ownerRecipient = process.env.CONTACT_NOTIFICATION_EMAIL || 'joehr4838@gmail.com';
      const fromAddress = process.env.RESEND_FROM_EMAIL || 'EcoSmartHomes Bookings <onboarding@resend.dev>';
      const leadWaDigits = normalizePhoneForWhatsApp(customerPhone);

      try {
        const alertPayload = {
          from: fromAddress,
          to: [ownerRecipient],
          subject: `[NEW BOOKING] ${customerName} — ${tierConfig.name} (€${priceWholeEur})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden;">
              <div style="background: #00241b; color: #ffffff; padding: 18px 22px;">
                <h2 style="margin: 0; font-size: 18px; color: #34f5c5;">New Survey / Package Booking</h2>
                <p style="margin: 4px 0 0 0; font-size: 13px; color: #cbd5e1;">${escapeHtml(tierConfig.name)} (€${escapeHtml(priceEur)}) · ${escapeHtml(timestamp)}</p>
              </div>
              <div style="padding: 20px 22px; background: #ffffff; color: #0f172a;">
                <p style="margin: 0 0 8px 0;"><strong>Customer Name:</strong> ${escapeHtml(customerName)}</p>
                <p style="margin: 0 0 8px 0;"><strong>Phone:</strong> ${customerPhone ? `<a href="tel:${escapeHtml(customerPhone)}">${escapeHtml(customerPhone)}</a>` : 'Not provided'}</p>
                <p style="margin: 0 0 8px 0;"><strong>Email:</strong> ${customerEmail ? `<a href="mailto:${escapeHtml(customerEmail)}">${escapeHtml(customerEmail)}</a>` : 'Not provided'}</p>
                <p style="margin: 0 0 8px 0;"><strong>County / Eircode:</strong> ${escapeHtml(customerCounty)}</p>
                ${agencyName ? `<p style="margin: 0 0 8px 0;"><strong>Agency / Valuer:</strong> ${escapeHtml(agencyName)}</p>` : ''}
                ${askingPrice ? `<p style="margin: 0 0 8px 0;"><strong>Asking Price:</strong> ${escapeHtml(askingPrice)}</p>` : ''}
                <p style="margin: 0 0 8px 0;"><strong>Package:</strong> ${escapeHtml(tierConfig.name)} (€${escapeHtml(priceEur)})</p>
                <p style="margin: 0 0 14px 0;"><strong>Property Profile:</strong> ${escapeHtml(property_profile?.archetype || 'semi-detached')} · Start BER ${escapeHtml(property_profile?.ber_start || 'D')}</p>
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                  ${customerPhone ? `<a href="tel:${escapeHtml(customerPhone)}" style="background: #00241b; color: #34f5c5; padding: 10px 16px; border-radius: 8px; text-decoration: none; font-weight: bold;">Call Customer</a>` : ''}
                  ${leadWaDigits ? `<a href="https://wa.me/${leadWaDigits}" style="background: #25D366; color: #00241b; padding: 10px 16px; border-radius: 8px; text-decoration: none; font-weight: bold;">WhatsApp Customer</a>` : ''}
                </div>
              </div>
            </div>
          `
        };
        if (customerEmail) {
          alertPayload.reply_to = customerEmail;
        }

        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(alertPayload)
        });
        if (!emailRes.ok) {
          const errText = await emailRes.text();
          console.warn('Resend booking alert returned non-OK:', emailRes.status, errText);
        }
      } catch (emailErr) {
        console.warn('Resend booking alert error (non-blocking):', emailErr.message);
      }
    }

    const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

    if (STRIPE_KEY) {
      const stripe = require('stripe')(STRIPE_KEY);
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'eur',
            product_data: {
              name: tierConfig.name,
              description: tierConfig.desc,
            },
            unit_amount: tierConfig.amount,
          },
          quantity: 1,
        }],
        mode: 'payment',
        success_url: `https://www.ecosmarthomes.ie/checkout/thank-you.html?session_id={CHECKOUT_SESSION_ID}&tier=${tier}`,
        cancel_url: 'https://www.ecosmarthomes.ie/pricing/',
        customer_email: customerEmail || undefined,
        metadata: {
          tier: tier,
          package_name: tierConfig.name,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_county: customerCounty,
          property_archetype: property_profile?.archetype || 'semi-detached',
          ber_start: property_profile?.ber_start || 'D',
          boiler_image: scanner_data?.boiler_image_url || 'none',
          ...(askingPrice ? { asking_price: askingPrice } : {}),
          ...(agencyName ? { agency_name: agencyName } : {})
        }
      });

      return res.status(200).json({ id: session.id, url: session.url });
    }

    // Direct success URL fallback if STRIPE_SECRET_KEY not mounted in environment
    const directUrl = `/checkout/thank-you.html?name=${encodeURIComponent(customerName)}&tier=${tier}&eircode=${encodeURIComponent(customerCounty)}&price=${priceEur}`;
    return res.status(200).json({ id: 'DIRECT-RESERVE', url: directUrl });

  } catch (err) {
    console.error('Stripe session creation error:', err);
    return res.status(500).json({ error: 'Checkout session initialization failed: ' + err.message });
  }
}
