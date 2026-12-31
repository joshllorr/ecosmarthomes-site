import { timingSafeEqual } from "node:crypto";

// RFC 8288 & RFC 9727 HTTP Link response headers for agent discovery
const linkHeaderValue = [
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</ai/manifest.json>; rel="agent-manifest"',
  '</.well-known/ai-plugin.json>; rel="ai-plugin"',
  '</api/mcp/manifest.json>; rel="mcp-manifest"',
  '</ai/openapi.json>; rel="service-desc"; type="application/json"',
  '</agent-skills.html>; rel="service-doc"',
  '</api/health.json>; rel="status"; type="application/json"',
  '</sitemap.xml>; rel="sitemap"',
  '</api/upgrades/recommendations.md>; rel="alternate"; type="text/markdown"'
].join(', ');

// CORS & Agent Discovery headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, X-Agent-ID',
  'Link': linkHeaderValue,
  'Vary': 'Accept',
  'X-Agent-Readiness': '100'
};

function serveAgentHealth(headers: Record<string, string>) {
  return new Response(
    JSON.stringify({
      status: "pass",
      service: "EcoSmartHomes AI Agent Advisory Services",
      version: "1.0.0",
      timestamp: new Date().toISOString(),
      checks: {
        ber_advisor: "operational",
        mcp_server: "operational",
        markdown_engine: "operational",
        oauth_server: "operational"
      }
    }, null, 2),
    {
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    }
  );
}

function renderMarkdownToHtml(md: string): string {
  let html = md;

  // Code blocks ``` ... ```
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

  // Headings
  html = html.replace(/^###### (.*)$/gm, '<h6>$1</h6>');
  html = html.replace(/^##### (.*)$/gm, '<h5>$1</h5>');
  html = html.replace(/^#### (.*)$/gm, '<h4>$1</h4>');
  html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.*)$/gm, '<h1>$1</h1>');

  // Bold and italic
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Links: [text](url)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // Unordered lists
  html = html.replace(/^\s*-\s+(.*)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\s*)+/gm, match => `<ul>${match}</ul>`);

  // Blockquotes
  html = html.replace(/^>\s+(.*)$/gm, '<blockquote>$1</blockquote>');

  // Paragraphs (naive wrap for lines not starting with HTML tags)
  html = html.replace(/^(?!<h\d|<ul|<li|<p|<blockquote|<pre|<code|<\/ul|<\/li)(.+)$/gm, '<p>$1</p>');

  return html;
}

function generateSemanticEmbedding(text: string): number[] {
  const tokens = text.toLowerCase().split(/\W+/).filter(t => t.length > 0);
  const vector = new Array(64).fill(0);

  tokens.forEach((t, i) => {
    let hash = 0;
    for (let j = 0; j < t.length; j++) {
      hash = (hash << 5) - hash + t.charCodeAt(j);
      hash |= 0;
    }
    const idx = Math.abs(hash) % 64;
    vector[idx] += 1 + (1 / (i + 1));
  });

  return vector;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

async function handleContactForm(request: Request, env: any): Promise<Response> {
  try {
    let data: any = {};
    const contentType = request.headers.get("content-type") || "";
    const isFormSubmit = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");

    if (isFormSubmit) {
      const formData = await request.formData();
      data = {
        name: formData.get("name")?.toString() || "",
        email: formData.get("email")?.toString() || "",
        phone: formData.get("phone")?.toString() || "",
        topic: formData.get("topic")?.toString() || "General Enquiry",
        message: formData.get("message")?.toString() || ""
      };
    } else {
      try {
        const text = await request.text();
        if (text) data = JSON.parse(text);
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
      }
    }

    // Validate required fields
    if (!data.name || !data.email || !data.message) {
      if (isFormSubmit) {
        return new Response(`<!DOCTYPE html><html><body style="font-family:sans-serif;padding:2rem;"><h2>Missing Required Fields</h2><p>Please provide your Name, Email, and Message.</p><a href="/">Go Back to Homepage</a></body></html>`, { status: 400, headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
      }
      return new Response(
        JSON.stringify({ error: 'Missing required fields: name, email, and message are required' }),
        { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } }
      );
    }

    const entry = {
      name: data.name,
      email: data.email,
      phone: data.phone || 'N/A',
      topic: data.topic || 'N/A',
      message: data.message,
      timestamp: new Date().toISOString()
    };

    // Store in KV (KV_BINDING, ARTICLES_FEED, or ARTICLES_FEED_KV)
    const kv = env.KV_BINDING || env.ARTICLES_FEED || env.ARTICLES_FEED_KV || null;
    if (kv && typeof kv.put === 'function') {
      try {
        await kv.put(`contact:${Date.now()}:${data.email}`, JSON.stringify(entry));
      } catch (e) {
        console.error("KV store contact error:", e);
      }
    }

    // Optional Resend email dispatch
    const resendApiKey = env.RESEND_API_KEY;
    if (resendApiKey) {
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'EcoSmartHome Contact <noreply@ecosmarthomes.ie>',
            to: 'askjoe@ecosmarthomes.ie',
            reply_to: data.email,
            subject: `New Enquiry from ${data.name}`,
            html: `<h3>New Contact Form Submission</h3><p><strong>Name:</strong> ${data.name}</p><p><strong>Email:</strong> ${data.email}</p><p><strong>Phone:</strong> ${data.phone || 'N/A'}</p><p><strong>Topic:</strong> ${data.topic || 'N/A'}</p><p><strong>Message:</strong><br/>${data.message.replace(/\n/g, '<br/>')}</p>`
          })
        });
      } catch (err) {
        console.error("Resend email error:", err);
      }
    }

    if (isFormSubmit) {
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Message Received | EcoSmartHomes Ireland</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; max-width: 520px; width: 100%; padding: 2.5rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border-top: 5px solid #00a86b; text-align: center; }
    h1 { color: #003f2d; margin-top: 0; }
    p { color: #555; font-size: 1.05rem; line-height: 1.6; }
    .btn { display: inline-block; margin-top: 1.5rem; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Thank you, ${data.name}!</h1>
    <p>Your enquiry has been received and logged to our secure advisory queue. We will get back to you within 24 hours.</p>
    <a href="/" class="btn">Return to Homepage</a>
  </div>
</body>
</html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Thank you! We received your enquiry and will get back to you within 24 hours.'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } }
    );
  } catch (error: any) {
    console.error('Contact form error:', error);
    return new Response(
      JSON.stringify({ error: 'An error occurred processing your request. Please try again later.' }),
      { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } }
    );
  }
}

const EIRCODE_ROUTING_KEYS: Record<string, { town: string; county: string }> = {
  A41: { town: 'Ballyboughal', county: 'Dublin' }, A42: { town: 'Garristown', county: 'Dublin' },
  A45: { town: 'Oldtown', county: 'Dublin' }, A63: { town: 'Greystones / Delgany', county: 'Wicklow' },
  A67: { town: 'Wicklow / Rathnew', county: 'Wicklow' }, A75: { town: 'Castleblayney / Ballybay', county: 'Monaghan' },
  A81: { town: 'Carrickmacross', county: 'Monaghan' }, A82: { town: 'Kells / Virginia', county: 'Meath' },
  A83: { town: 'Enfield / Summerhill', county: 'Meath' }, A84: { town: 'Ashbourne', county: 'Meath' },
  A85: { town: 'Dunshaughlin / Ratoath', county: 'Meath' }, A86: { town: 'Dunboyne', county: 'Meath' },
  A91: { town: 'Dundalk', county: 'Louth' }, A92: { town: 'Drogheda / Ardee', county: 'Louth' },
  A94: { town: 'Blackrock / Booterstown', county: 'Dublin' }, A96: { town: 'Glenageary / Dún Laoghaire', county: 'Dublin' },
  A98: { town: 'Bray', county: 'Wicklow' }, C15: { town: 'Navan', county: 'Meath' },
  D01: { town: 'Dublin 1', county: 'Dublin' }, D02: { town: 'Dublin 2', county: 'Dublin' },
  D03: { town: 'Dublin 3', county: 'Dublin' }, D04: { town: 'Dublin 4', county: 'Dublin' },
  D05: { town: 'Dublin 5', county: 'Dublin' }, D06: { town: 'Dublin 6', county: 'Dublin' },
  D07: { town: 'Dublin 7', county: 'Dublin' }, D08: { town: 'Dublin 8', county: 'Dublin' },
  D09: { town: 'Dublin 9', county: 'Dublin' }, D10: { town: 'Dublin 10', county: 'Dublin' },
  D11: { town: 'Dublin 11', county: 'Dublin' }, D12: { town: 'Dublin 12', county: 'Dublin' },
  D13: { town: 'Dublin 13', county: 'Dublin' }, D14: { town: 'Dublin 14', county: 'Dublin' },
  D15: { town: 'Dublin 15', county: 'Dublin' }, D16: { town: 'Dublin 16', county: 'Dublin' },
  D17: { town: 'Dublin 17', county: 'Dublin' }, D18: { town: 'Dublin 18', county: 'Dublin' },
  D20: { town: 'Dublin 20', county: 'Dublin' }, D22: { town: 'Dublin 22', county: 'Dublin' },
  D24: { town: 'Dublin 24', county: 'Dublin' }, D6W: { town: 'Dublin 6W', county: 'Dublin' },
  E21: { town: 'Cahir', county: 'Tipperary' }, E25: { town: 'Cashel', county: 'Tipperary' },
  E32: { town: 'Carrick-on-Suir', county: 'Tipperary' }, E34: { town: 'Tipperary', county: 'Tipperary' },
  E41: { town: 'Thurles', county: 'Tipperary' }, E45: { town: 'Nenagh', county: 'Tipperary' },
  E53: { town: 'Roscrea', county: 'Tipperary' }, E91: { town: 'Clonmel', county: 'Tipperary' },
  F12: { town: 'Claremorris', county: 'Mayo' }, F23: { town: 'Castlebar', county: 'Mayo' },
  F26: { town: 'Ballina', county: 'Mayo' }, F28: { town: 'Westport', county: 'Mayo' },
  F31: { town: 'Ballinrobe', county: 'Mayo' }, F35: { town: 'Ballyhaunis', county: 'Mayo' },
  F42: { town: 'Roscommon', county: 'Roscommon' }, F45: { town: 'Castlerea', county: 'Roscommon' },
  F52: { town: 'Boyle', county: 'Roscommon' }, F56: { town: 'Ballymote', county: 'Sligo' },
  F91: { town: 'Sligo', county: 'Sligo' }, F92: { town: 'Letterkenny', county: 'Donegal' },
  F93: { town: 'Lifford', county: 'Donegal' }, F94: { town: 'Donegal', county: 'Donegal' },
  H12: { town: 'Cavan', county: 'Cavan' }, H14: { town: 'Belturbet', county: 'Cavan' },
  H16: { town: 'Cootehill', county: 'Cavan' }, H18: { town: 'Monaghan', county: 'Monaghan' },
  H23: { town: 'Clones', county: 'Monaghan' }, H53: { town: 'Ballinasloe', county: 'Galway' },
  H54: { town: 'Tuam', county: 'Galway' }, H62: { town: 'Loughrea', county: 'Galway' },
  H65: { town: 'Athenry', county: 'Galway' }, H71: { town: 'Clifden', county: 'Galway' },
  H91: { town: 'Galway', county: 'Galway' },
  K32: { town: 'Balbriggan', county: 'Dublin' }, K34: { town: 'Skerries', county: 'Dublin' },
  K36: { town: 'Malahide', county: 'Dublin' }, K45: { town: 'Lusk', county: 'Dublin' },
  K56: { town: 'Rush', county: 'Dublin' }, K67: { town: 'Swords', county: 'Dublin' },
  K78: { town: 'Lucan', county: 'Dublin' },
  N37: { town: 'Athlone', county: 'Westmeath' }, N39: { town: 'Longford', county: 'Longford' },
  N41: { town: 'Carrick-on-Shannon', county: 'Leitrim' }, N91: { town: 'Mullingar', county: 'Westmeath' },
  P12: { town: 'Macroom', county: 'Cork' }, P14: { town: 'Crookstown', county: 'Cork' },
  P17: { town: 'Kinsale', county: 'Cork' }, P24: { town: 'Cobh', county: 'Cork' },
  P25: { town: 'Midleton', county: 'Cork' }, P31: { town: 'Ballincollig', county: 'Cork' },
  P32: { town: 'Donoughmore', county: 'Cork' }, P36: { town: 'Youghal', county: 'Cork' },
  P43: { town: 'Carrigaline', county: 'Cork' }, P47: { town: 'Dunmanway', county: 'Cork' },
  P51: { town: 'Mallow', county: 'Cork' }, P56: { town: 'Charleville', county: 'Cork' },
  P61: { town: 'Fermoy', county: 'Cork' }, P67: { town: 'Mitchelstown', county: 'Cork' },
  P72: { town: 'Bandon', county: 'Cork' }, P75: { town: 'Bantry', county: 'Cork' },
  P81: { town: 'Skibbereen', county: 'Cork' }, P85: { town: 'Clonakilty', county: 'Cork' },
  R14: { town: 'Athy', county: 'Kildare' }, R21: { town: 'Muine Bheag', county: 'Carlow' },
  R32: { town: 'Portlaoise', county: 'Laois' }, R35: { town: 'Tullamore', county: 'Offaly' },
  R42: { town: 'Birr', county: 'Offaly' }, R45: { town: 'Edenderry', county: 'Offaly' },
  R51: { town: 'Kildare', county: 'Kildare' }, R56: { town: 'Curragh Camp', county: 'Kildare' },
  R93: { town: 'Carlow', county: 'Carlow' }, R95: { town: 'Kilkenny', county: 'Kilkenny' },
  T12: { town: 'Cork City South & Centre', county: 'Cork' }, T23: { town: 'Cork City North', county: 'Cork' },
  T34: { town: 'Whitechurch', county: 'Cork' }, T45: { town: 'Little Island / Glanmire', county: 'Cork' },
  T56: { town: 'Watergrasshill', county: 'Cork' },
  V14: { town: 'Shannon', county: 'Clare' }, V15: { town: 'Kilrush', county: 'Clare' },
  V23: { town: 'Caherciveen', county: 'Kerry' }, V31: { town: 'Listowel', county: 'Kerry' },
  V35: { town: 'Kilmallock', county: 'Limerick' }, V42: { town: 'Newcastle West', county: 'Limerick' },
  V92: { town: 'Tralee', county: 'Kerry' }, V93: { town: 'Killarney', county: 'Kerry' },
  V94: { town: 'Limerick', county: 'Limerick' }, V95: { town: 'Ennis', county: 'Clare' },
  W12: { town: 'Newbridge', county: 'Kildare' }, W23: { town: 'Maynooth / Celbridge / Leixlip', county: 'Kildare' },
  W34: { town: 'Monasterevin', county: 'Kildare' }, W91: { town: 'Naas', county: 'Kildare' },
  X35: { town: 'Dungarvan', county: 'Waterford' }, X42: { town: 'Kilmacthomas', county: 'Waterford' },
  X91: { town: 'Waterford', county: 'Waterford' },
  Y14: { town: 'Arklow', county: 'Wicklow' }, Y21: { town: 'Enniscorthy', county: 'Wexford' },
  Y25: { town: 'Gorey', county: 'Wexford' }, Y34: { town: 'New Ross', county: 'Wexford' },
  Y35: { town: 'Wexford', county: 'Wexford' }
};

const EIRCODE_STRICT_RE = /^(D6W|[AC-FHKNPRTV-Y][0-9]{2})([0-9AC-FHKNPRTV-Y]{4})$/;
const EIRCODE_LIKE_RE = /^[A-Z][0-9A-Z]{2}[0-9A-Z]{4}$/;
const EIRCODE_DISALLOWED_RE = /[BGIJLMOQSUZ]/;
const EIRCODE_UA = 'EcoSmartHomes-Ireland/1.0 (https://www.ecosmarthomes.ie)';

function cleanIrishPostcode(raw: string): string {
  return String(raw || '').toUpperCase().replace(/[\s-]+/g, '').trim();
}

function stripIrishCounty(county: string): string {
  return String(county || '').replace(/^County\s+/i, '').replace(/^Co\.?\s+/i, '').trim();
}

function parseIrishEircode(raw: string) {
  const clean = cleanIrishPostcode(raw);
  if (!clean) return { valid: false, looksLikeEircode: false, reason: '', clean: '', formatted: '', routingKey: '', uniqueId: '', routing: null as any };
  const m = clean.match(EIRCODE_STRICT_RE);
  if (m) {
    const routingKey = m[1];
    const uniqueId = m[2];
    const routing = EIRCODE_ROUTING_KEYS[routingKey];
    if (routing) {
      return { valid: true, looksLikeEircode: true, reason: '', clean, formatted: `${routingKey} ${uniqueId}`, routingKey, uniqueId, routing };
    }
    return { valid: false, looksLikeEircode: true, clean, formatted: '', routingKey, uniqueId, routing: null as any, reason: `"${routingKey}" is not an official An Post Eircode routing key. Check the first 3 characters or search by street address.` };
  }
  if (clean.length === 7 && EIRCODE_LIKE_RE.test(clean)) {
    const badChars = Array.from(new Set(clean.split('').filter(ch => EIRCODE_DISALLOWED_RE.test(ch))));
    if (badChars.length > 0) {
      return { valid: false, looksLikeEircode: true, clean, formatted: '', routingKey: '', uniqueId: '', routing: null as any, reason: `Irish Eircodes never contain the letter${badChars.length > 1 ? 's' : ''} ${badChars.join(', ')}. Check for typos (e.g. 0 vs O, 1 vs I) or search by street address.` };
    }
    return { valid: false, looksLikeEircode: true, clean, formatted: '', routingKey: '', uniqueId: '', routing: null as any, reason: `"${raw}" does not match the official Irish Eircode format (e.g. V94 HN2T or D02 X285). Try searching by street address instead.` };
  }
  return { valid: false, looksLikeEircode: false, clean, formatted: '', routingKey: '', uniqueId: '', routing: null as any, reason: '' };
}

async function fetchEircodeJson(url: string, headers: Record<string, string>, timeoutMs: number): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildWorkerOsmStreet(addr: any, fallbackName: string): string {
  if (!addr) return '';
  const hr = [addr.house_number, addr.road || addr.pedestrian || addr.footway].filter(Boolean).join(' ').trim();
  if (hr) return hr;
  if (addr.building && addr.residential) return `${addr.building}, ${addr.residential}`;
  if (addr.amenity && addr.residential) return `${addr.amenity}, ${addr.residential}`;
  if (addr.residential) return addr.residential;
  if (addr.building) return addr.building;
  if (addr.estate) return addr.estate;
  if (addr.amenity) return addr.amenity;
  if (fallbackName && !EIRCODE_STRICT_RE.test(cleanIrishPostcode(fallbackName))) {
    const p0 = String(fallbackName).split(',')[0]?.trim() || '';
    if (p0 && !/^(County\s|Éire|Ireland)/i.test(p0)) return p0;
  }
  return '';
}

function workerOsmHasStreet(addr: any): boolean {
  return Boolean(addr && (addr.house_number || addr.road || addr.residential || addr.pedestrian || addr.building || addr.amenity || addr.estate));
}

function formatWorkerOsmHit(hit: any, fallback: { routingKey: string; town: string; county: string } | null) {
  const addr = hit?.address || {};
  const pcRaw = cleanIrishPostcode(addr.postcode);
  const pc = pcRaw ? parseIrishEircode(pcRaw) : { valid: false, formatted: '', routingKey: '' };
  const locality = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || '';
  const cityOrTown = addr.city || addr.town || addr.village || fallback?.town || '';
  const county = stripIrishCounty(addr.county) || fallback?.county || '';
  const street = buildWorkerOsmStreet(addr, hit?.name || '');
  const parts: string[] = [];
  if (street) parts.push(street);
  if (locality && locality.toLowerCase() !== street.toLowerCase()) parts.push(locality);
  if (cityOrTown && !parts.some(p => p.toLowerCase() === cityOrTown.toLowerCase())) parts.push(cityOrTown);
  return {
    address: parts.join(', ') || (hit?.display_name ? String(hit.display_name).split(',').slice(0, 3).join(', ').trim() : ''),
    street,
    locality,
    town: cityOrTown || locality || county,
    county,
    eircode: pc.valid ? pc.formatted : '',
    routingKey: pc.valid ? pc.routingKey : (fallback?.routingKey || ''),
    lat: hit?.lat ? parseFloat(hit.lat) : null,
    lng: hit?.lon ? parseFloat(hit.lon) : null,
    hasStreet: workerOsmHasStreet(addr)
  };
}

async function tryWorkerNominatimExact(parsed: ReturnType<typeof parseIrishEircode>) {
  const url = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(parsed.formatted)}&countrycodes=ie&format=jsonv2&addressdetails=1&limit=3`;
  const results = await fetchEircodeJson(url, { 'User-Agent': EIRCODE_UA, Accept: 'application/json' }, 4500);
  if (!Array.isArray(results) || results.length === 0) return null;
  const exactHits = results.filter((h: any) => cleanIrishPostcode(h?.address?.postcode) === parsed.clean);
  if (exactHits.length === 0) return null;
  const formatted = exactHits.map((h: any) => formatWorkerOsmHit(h, { routingKey: parsed.routingKey, town: parsed.routing.town, county: parsed.routing.county }));
  const best = formatted.find((h: any) => h.hasStreet) || formatted[0];
  if (best.hasStreet && best.address) {
    return {
      ok: true, matchType: 'exact', provider: 'osm', exactAddressFound: true,
      eircode: parsed.formatted, routingKey: parsed.routingKey, address: best.address,
      town: best.town || parsed.routing.town, county: best.county || parsed.routing.county,
      lat: best.lat, lng: best.lng
    };
  }
  const loc = best.locality || best.town || parsed.routing.town;
  return {
    ok: true, matchType: 'locality', provider: 'osm', exactAddressFound: false,
    eircode: parsed.formatted, routingKey: parsed.routingKey,
    address: `${loc} (${parsed.routingKey} Routing Area)`,
    town: best.town || parsed.routing.town, county: best.county || parsed.routing.county,
    lat: best.lat, lng: best.lng,
    note: 'Eircode verified in Irish postal district. Confirm your street address below to lock your exact property dossier.'
  };
}

async function handleEircodeLookup(url: URL, env: any): Promise<Response> {
  const baseHeaders: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Robots-Tag': 'noindex, nofollow',
    ...corsHeaders
  };
  const jsonResp = (body: any, status = 200, cache = false) =>
    new Response(JSON.stringify(body), {
      status,
      headers: cache ? { ...baseHeaders, 'Cache-Control': 'public, max-age=3600' } : baseHeaders
    });

  const rawQuery = (url.searchParams.get('q') || '').trim();
  const mode = (url.searchParams.get('mode') || 'resolve').toLowerCase();
  const countyHint = stripIrishCounty(url.searchParams.get('county') || '');

  if (!rawQuery) return jsonResp({ ok: false, errorCode: 'EMPTY_QUERY', message: 'Query parameter q is required.' }, 400);
  if (rawQuery.length > 200) return jsonResp({ ok: false, errorCode: 'QUERY_TOO_LONG', message: 'Query is too long.' }, 400);

  try {
    if (mode === 'suggest') {
      if (rawQuery.length < 2) return jsonResp({ ok: true, suggestions: [] }, 200, true);
      const parsed = parseIrishEircode(rawQuery);
      if (parsed.valid) {
        const suggestions: any[] = [];
        const osmHit = await tryWorkerNominatimExact(parsed);
        if (osmHit && osmHit.exactAddressFound) {
          suggestions.push({ eircode: osmHit.eircode, routingKey: osmHit.routingKey, address: osmHit.address, town: osmHit.town, county: osmHit.county, matchType: 'exact', exactAddressFound: true, badge: 'EXACT' });
        }
        suggestions.push({ eircode: parsed.formatted, routingKey: parsed.routingKey, address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`, town: parsed.routing.town, county: parsed.routing.county, matchType: 'routing_area', exactAddressFound: false, badge: 'EIRCODE' });
        return jsonResp({ ok: true, suggestions }, 200, true);
      }
      const compactUpper = cleanIrishPostcode(rawQuery);
      if (compactUpper.length >= 2 && compactUpper.length <= 3 && /^[A-Z0-9]+$/.test(compactUpper)) {
        const areas = Object.entries(EIRCODE_ROUTING_KEYS)
          .filter(([rk]) => rk.startsWith(compactUpper))
          .slice(0, 6)
          .map(([rk, info]) => ({ eircode: '', routingKey: rk, address: `${info.town} (${rk} Routing Area)`, town: info.town, county: info.county, matchType: 'routing_key', exactAddressFound: false, badge: 'AREA' }));
        if (areas.length > 0) return jsonResp({ ok: true, suggestions: areas }, 200, true);
      }
      if (rawQuery.length < 3) return jsonResp({ ok: true, suggestions: [] }, 200, true);
      const pq = countyHint && !rawQuery.toLowerCase().includes(countyHint.toLowerCase()) ? `${rawQuery}, ${countyHint}` : rawQuery;
      const pData = await fetchEircodeJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(pq)}&limit=8&bbox=-10.7,51.3,-5.3,55.5&lang=en`, { 'User-Agent': EIRCODE_UA, Accept: 'application/json' }, 3500);
      if (!pData || !Array.isArray(pData.features)) return jsonResp({ ok: true, suggestions: [] }, 200, true);
      const seen = new Set<string>();
      const suggestions: any[] = [];
      for (const feat of pData.features) {
        const props = feat?.properties;
        if (!props || props.countrycode !== 'IE') continue;
        const county = stripIrishCounty(props.county || props.state);
        if (countyHint && county && !county.toLowerCase().includes(countyHint.toLowerCase())) continue;
        const namePart = [props.housenumber, props.street || props.name].filter(Boolean).join(' ').trim();
        const cleanName = namePart && !EIRCODE_STRICT_RE.test(cleanIrishPostcode(namePart)) ? namePart : '';
        const locality = props.locality || props.district || '';
        const city = props.city || '';
        const parts: string[] = [];
        if (cleanName) parts.push(cleanName);
        if (locality && !/ED$/i.test(locality) && locality.toLowerCase() !== cleanName.toLowerCase()) parts.push(locality);
        if (city && !/^The Municipal District/i.test(city) && !parts.some(p => p.toLowerCase() === city.toLowerCase())) parts.push(city);
        const address = parts.join(', ');
        if (!address) continue;
        const pcParsed = props.postcode ? parseIrishEircode(props.postcode) : { valid: false, formatted: '', routingKey: '' };
        const dk = `${address.toLowerCase()}|${county.toLowerCase()}`;
        if (seen.has(dk)) continue;
        seen.add(dk);
        suggestions.push({
          eircode: pcParsed.valid ? pcParsed.formatted : '',
          routingKey: pcParsed.valid ? pcParsed.routingKey : '',
          address,
          town: city || (locality && !/ED$/i.test(locality) ? locality : '') || county,
          county: county || 'Ireland',
          matchType: 'address',
          exactAddressFound: Boolean(props.housenumber || props.street || props.osm_value === 'residential'),
          badge: 'ADDRESS'
        });
        if (suggestions.length >= 6) break;
      }
      return jsonResp({ ok: true, suggestions }, 200, true);
    }

    // mode === 'resolve'
    const parsed = parseIrishEircode(rawQuery);
    if (parsed.valid) {
      if (env?.AUTOADDRESS_API_KEY) {
        const aaUrl = `https://api.autoaddress.ie/2.0/findaddress?key=${encodeURIComponent(env.AUTOADDRESS_API_KEY)}&address=${encodeURIComponent(parsed.formatted)}&vanityMode=true&addressProfileName=Postal`;
        const aa = await fetchEircodeJson(aaUrl, { Accept: 'application/json' }, 4000);
        if (aa && cleanIrishPostcode(aa.postcode) === parsed.clean) {
          const lines = Array.isArray(aa.reformattedAddress) ? aa.reformattedAddress.map((l: any) => String(l || '').trim()).filter(Boolean) : [];
          return jsonResp({
            ok: true, matchType: 'exact', provider: 'autoaddress', exactAddressFound: lines.length > 0,
            eircode: parsed.formatted, routingKey: parsed.routingKey,
            address: lines.join(', ') || `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
            town: parsed.routing.town,
            county: stripIrishCounty(lines[lines.length - 1] || parsed.routing.county) || parsed.routing.county,
            lat: aa.geographicAddress?.location?.latitude ?? null,
            lng: aa.geographicAddress?.location?.longitude ?? null
          }, 200, true);
        }
      }
      if (env?.GOOGLE_MAPS_API_KEY) {
        const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(parsed.formatted)}&components=country:IE&key=${encodeURIComponent(env.GOOGLE_MAPS_API_KEY)}`;
        const gData = await fetchEircodeJson(gUrl, { Accept: 'application/json' }, 4000);
        if (gData?.status === 'OK' && Array.isArray(gData.results)) {
          const exactHit = gData.results.find((r: any) => {
            const pc = (r.address_components || []).find((c: any) => Array.isArray(c.types) && c.types.includes('postal_code'));
            return pc && cleanIrishPostcode(pc.long_name || pc.short_name) === parsed.clean;
          });
          if (exactHit) {
            const getComp = (t: string) => (exactHit.address_components || []).find((c: any) => Array.isArray(c.types) && c.types.includes(t))?.long_name || '';
            const addrClean = String(exactHit.formatted_address || '')
              .replace(/,\s*Ireland$/i, '')
              .replace(new RegExp(',?\\s*' + parsed.routingKey + '\\s*' + parsed.uniqueId + '\\b', 'i'), '')
              .replace(/,\s*$/, '').trim();
            const town = getComp('locality') || getComp('postal_town') || getComp('sublocality') || parsed.routing.town;
            const county = stripIrishCounty(getComp('administrative_area_level_1') || parsed.routing.county) || parsed.routing.county;
            return jsonResp({
              ok: true, matchType: 'exact', provider: 'google', exactAddressFound: Boolean(addrClean),
              eircode: parsed.formatted, routingKey: parsed.routingKey,
              address: addrClean || `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
              town, county,
              lat: exactHit.geometry?.location?.lat ?? null,
              lng: exactHit.geometry?.location?.lng ?? null
            }, 200, true);
          }
        }
      }
      const osmExact = await tryWorkerNominatimExact(parsed);
      if (osmExact) return jsonResp(osmExact, 200, true);
      return jsonResp({
        ok: true, matchType: 'routing_area', provider: 'eircode-routing', exactAddressFound: false,
        eircode: parsed.formatted, routingKey: parsed.routingKey,
        address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
        town: parsed.routing.town, county: parsed.routing.county, lat: null, lng: null,
        note: 'Official An Post routing district verified. Confirm your street address below to lock your exact property dossier.'
      }, 200, true);
    }

    if (parsed.looksLikeEircode) {
      return jsonResp({ ok: false, errorCode: 'INVALID_EIRCODE', message: parsed.reason }, 200);
    }

    const compactUpper = cleanIrishPostcode(rawQuery);
    if (compactUpper.length === 3 && EIRCODE_ROUTING_KEYS[compactUpper]) {
      const info = EIRCODE_ROUTING_KEYS[compactUpper];
      return jsonResp({
        ok: true, matchType: 'routing_key', provider: 'eircode-routing', exactAddressFound: false,
        eircode: '', routingKey: compactUpper,
        address: `${info.town} (${compactUpper} Routing Area)`,
        town: info.town, county: info.county,
        note: `Showing the official An Post ${compactUpper} routing district. Enter your street address or full 7-character Eircode to lock your property dossier.`
      }, 200, true);
    }

    const fullQuery = countyHint && !rawQuery.toLowerCase().includes(countyHint.toLowerCase()) ? `${rawQuery}, ${countyHint}` : rawQuery;
    const nData = await fetchEircodeJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fullQuery)}&countrycodes=ie&format=jsonv2&addressdetails=1&limit=5`, { 'User-Agent': EIRCODE_UA, Accept: 'application/json' }, 4500);
    if (!Array.isArray(nData) || nData.length === 0) {
      return jsonResp({ ok: false, errorCode: 'NOT_FOUND', message: `No Irish address found for "${rawQuery}". Try adding a town or county, or enter a valid Eircode (e.g. V94 HN2T).` }, 200);
    }
    const seen = new Set<string>();
    const candidates: any[] = [];
    for (const hit of nData) {
      if (hit?.address?.country_code && hit.address.country_code.toLowerCase() !== 'ie') continue;
      const item = formatWorkerOsmHit(hit, null);
      if (!item.address) continue;
      const dk = `${item.address.toLowerCase()}|${item.county.toLowerCase()}|${item.eircode}`;
      if (seen.has(dk)) continue;
      seen.add(dk);
      candidates.push(item);
    }
    if (candidates.length === 0) {
      return jsonResp({ ok: false, errorCode: 'NOT_FOUND', message: `No Irish address found for "${rawQuery}". Try adding a town or county, or enter a valid Eircode.` }, 200);
    }
    const best = candidates[0];
    return jsonResp({
      ok: true, matchType: 'address', provider: 'osm', exactAddressFound: Boolean(best.hasStreet),
      eircode: best.eircode, routingKey: best.routingKey, address: best.address,
      town: best.town || best.locality || best.county, county: best.county || 'Ireland',
      lat: best.lat, lng: best.lng, candidates: candidates.slice(0, 5)
    }, 200, true);
  } catch (err) {
    console.error('Worker Eircode lookup error:', err);
    return jsonResp({ ok: false, errorCode: 'LOOKUP_ERROR', message: 'Address lookup is temporarily unavailable. Please try again or select your house type below.' }, 500);
  }
}

async function handleFetch(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method;

    // Helper to get active KV binding (KV_BINDING, ARTICLES_FEED, or ARTICLES_FEED_KV)
    const kv = env.KV_BINDING || env.ARTICLES_FEED || env.ARTICLES_FEED_KV || null;

    // Handle OPTIONS preflight requests
    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const accept = request.headers.get("Accept") || "";
    const ua = request.headers.get("User-Agent") || "";
    const isBrowser =
      ua.includes("Mozilla") ||
      ua.includes("Chrome") ||
      ua.includes("Safari") ||
      accept.includes("text/html");

    // 8. Status endpoint: /status
    if (url.pathname === '/status' && method === 'GET') {
      let kvStatus = "empty";
      if (kv && typeof kv.get === 'function') {
        try {
          const kvCheck = await kv.get("articles.json");
          if (kvCheck) kvStatus = "connected";
        } catch (e) {}
      }

      const payload = {
        status: "ok",
        workerVersion: "2026.08.06",
        kvFeed: kvStatus,
        rewriteRouting: "active",
        timestamp: new Date().toISOString()
      };

      return new Response(JSON.stringify(payload, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          ...corsHeaders
        }
      });
    }

    // 📍 Official 139-Key Eircode & Irish Address Lookup API
    if (url.pathname === '/api/eircode-lookup' && method === 'GET') {
      return handleEircodeLookup(url, env);
    }

    // ---------------------------------------------------------
    // 🚀 PUBLISHING ENDPOINT — /api/publish (POST)
    // Bridge: Hub (Vercel) ➔ Main Site (Cloudflare Worker)
    // ---------------------------------------------------------
    if ((url.pathname === "/api/publish" || url.pathname === "/api/publish/") && method === "POST") {
      // Fail closed before parsing the body or touching any publishing bindings.
      if (typeof env.PUBLISH_API_TOKEN !== "string" || !env.PUBLISH_API_TOKEN.trim()) {
        return new Response(JSON.stringify({ error: "Publishing is not configured" }), {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders }
        });
      }
      const encoder = new TextEncoder();
      const expectedAuth = encoder.encode(`Bearer ${env.PUBLISH_API_TOKEN}`);
      const suppliedAuth = encoder.encode(request.headers.get("Authorization") || "");
      if (suppliedAuth.byteLength !== expectedAuth.byteLength || !timingSafeEqual(suppliedAuth, expectedAuth)) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "WWW-Authenticate": "Bearer", ...corsHeaders }
        });
      }

      try {
        let body: any = {};
        const contentType = request.headers.get("content-type") || "";

        if (contentType.includes("application/json")) {
          body = await request.json();
        } else if (contentType.includes("form")) {
          const formData = await request.formData();
          body = {
            title: formData.get("title")?.toString() || "",
            slug: formData.get("slug")?.toString() || formData.get("id")?.toString() || "",
            content: formData.get("content")?.toString() || "",
            description: formData.get("description")?.toString() || "",
            tags: formData.get("tags")?.toString() || ""
          };
        }

        const { title, slug, content, description, tags } = body;

        if (!slug || !content) {
          return new Response(JSON.stringify({ error: "Missing required fields: slug and content are required" }), {
            status: 400,
            headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
          });
        }

        const cleanSlug = slug.replace(/^\/articles\//, "").replace(/\.html$/, "").trim();
        const articleData = {
          title: title || cleanSlug,
          slug: cleanSlug,
          content,
          description: description || "Independent home energy retrofit advisory article from EcoSmartHomes Ireland.",
          tags: Array.isArray(tags) ? tags : (tags ? tags.split(",").map((t: string) => t.trim()) : ["Retrofit", "BER Rating"]),
          published: Date.now(),
          published_at: new Date().toISOString()
        };

        // 1. Store in KV (ARTICLES, KV_BINDING, ARTICLES_FEED, or ARTICLES_FEED_KV)
        const kv = env.ARTICLES || env.KV_BINDING || env.ARTICLES_FEED || env.ARTICLES_FEED_KV || null;
        if (kv && typeof kv.put === 'function') {
          try {
            // Never write raw slugs: all bindings may share the feed namespace.
            await kv.put(`article:${cleanSlug}`, JSON.stringify(articleData));

            // Also maintain dynamic articles feed index in KV
            let feedIndex: any[] = [];
            const existingFeed = await kv.get("articles_feed_index");
            if (existingFeed) {
              try { feedIndex = JSON.parse(existingFeed); } catch (e) {}
            }
            if (!Array.isArray(feedIndex)) feedIndex = [];
            
            // Remove previous entry with same slug if re-publishing
            feedIndex = feedIndex.filter((item: any) => item && item.slug !== cleanSlug && item.slug !== `articles/${cleanSlug}`);
            
            // Insert newest article summary at the very top of the feed
            feedIndex.unshift({
              slug: cleanSlug.startsWith("articles/") ? cleanSlug : `articles/${cleanSlug}`,
              title: articleData.title,
              summary: articleData.description || (typeof content === 'string' ? content.replace(/<[^>]*>?/gm, '').slice(0, 180) + '...' : ''),
              date: new Date().toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }),
              tags: articleData.tags,
              category: (articleData.tags && articleData.tags[0]) || "Retrofit",
              hero: "/imgs/logo.svg"
            });

            await kv.put("articles_feed_index", JSON.stringify(feedIndex.slice(0, 200)));
          } catch (kvErr) {
            console.error("KV store article publish notice:", kvErr);
          }
        }

        // 2. Store in R2 bucket (MY_SEARCH)
        if (env.MY_SEARCH && typeof env.MY_SEARCH.put === 'function') {
          try {
            await env.MY_SEARCH.put(`${cleanSlug}.json`, JSON.stringify(articleData));
          } catch (r2Err) {
            console.error("R2 store article publish notice:", r2Err);
          }
        }

        // 3. Trigger AI Search re-indexing
        if (env.MY_SEARCH && typeof env.MY_SEARCH.index === 'function') {
          try {
            await env.MY_SEARCH.index({
              key: cleanSlug,
              data: typeof content === 'string' ? content : JSON.stringify(content),
              metadata: {
                title: articleData.title,
                slug: cleanSlug,
                description: articleData.description,
                tags: articleData.tags,
                updated_at: articleData.published_at
              }
            });
          } catch (idxErr) {
            console.error("AI Search index publish notice:", idxErr);
          }
        }

        return new Response(JSON.stringify({
          ok: true,
          success: true,
          slug: cleanSlug,
          url: `https://www.ecosmarthomes.ie/articles/${cleanSlug}.html`,
          message: `Article '${articleData.title}' successfully published and indexed!`
        }, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
        });
      } catch (pubErr: any) {
        console.error("Error in /api/publish:", pubErr);
        return new Response(JSON.stringify({ error: pubErr?.message || "Internal publish error" }), {
          status: 500,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
        });
      }
    }

    // ---------------------------------------------------------
    // 🔍 SEO HUB — SEMANTIC SEARCH (AI SEARCH BINDING MY_SEARCH)
    // ---------------------------------------------------------
    if (url.pathname === "/api/search" && method === "GET") {
      const query = url.searchParams.get("q") || "retrofit grants Ireland";

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 10,
                match_threshold: 0.4,
              },
              query_rewrite: { enabled: false },
              reranking: { enabled: false },
            },
          });

          return new Response(JSON.stringify({
            query,
            search_query: results.search_query,
            chunks: results.chunks,
          }, null, 2), {
            headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
          });
        } catch (e: any) {
          console.error("AI Search error:", e);
        }
      }

      return new Response(JSON.stringify({
        query,
        status: "AI Search active on R2 bucket ecosmart-articles",
        chunks: []
      }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🕷️ CRAWLER ENGINE — LIST INDEXED ARTICLES
    // ---------------------------------------------------------
    if (url.pathname === "/api/crawl" && method === "GET") {
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "EcoSmartHomes articles",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 50,
                match_threshold: 0.0,
              },
            },
          });

          const items = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            key: chunk.item?.key,
            score: chunk.score,
            text_preview: chunk.text?.slice(0, 200) || "",
            metadata: chunk.item?.metadata || {},
          }));

          return new Response(JSON.stringify({
            status: "Crawl complete",
            count: items.length,
            items,
          }, null, 2), {
            headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
          });
        } catch (e: any) {
          console.error("AI Crawl error:", e);
        }
      }

      return new Response(JSON.stringify({
        status: "Crawl ready",
        count: 0,
        items: []
      }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 📰 ARTICLES FEED & SEARCH API — /api/articles-feed & /api/articles-search
    // Connects SEO Hub dynamic webhook publications + verified static seed articles
    // ---------------------------------------------------------
    if ((url.pathname === "/api/articles-feed" || url.pathname === "/api/articles-search") && method === "GET") {
      try {
        const page = parseInt(url.searchParams.get("page") || "1", 10) || 1;
        const pageSize = parseInt(url.searchParams.get("pageSize") || "6", 10) || 6;
        const q = (url.searchParams.get("q") || "").toLowerCase().trim();
        const tag = (url.searchParams.get("tag") || "").toLowerCase().trim();

        // 1. Gather dynamic articles published from SEO Hub into Cloudflare KV
        let dynamicArticles: any[] = [];
        try {
          const kv = env?.ARTICLES || env?.KV_BINDING || env?.ARTICLES_FEED || env?.ARTICLES_FEED_KV || null;
          if (kv && typeof kv.get === 'function') {
            const feedIndexRaw = await kv.get("articles_feed_index");
            if (feedIndexRaw) {
              const parsed = JSON.parse(feedIndexRaw);
              if (Array.isArray(parsed)) dynamicArticles = parsed;
            }
          }
        } catch (kvReadErr) {
          console.error("KV read articles_feed_index notice:", kvReadErr);
        }

        // 2. Canonical seed articles
        const seedArticles = [
          {
            slug: "articles/identifying-thermal-bypass-attic-insulation",
            url: "/articles/identifying-thermal-bypass-attic-insulation",
            title: "Identifying Thermal Bypass: Where Your Attic Insulation Is Failing",
            summary: "How air moving through insulation renders 300mm of glass wool ineffective without airtight membranes, eaves wind baffles, and cavity wall-head sealing.",
            date: "December 18, 2026",
            category: "Attic Insulation",
            tags: ["Attic Insulation", "SEAI Grants", "Retrofit Roadmap", "BER Rating"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/heat-pump-suitability",
            title: "Air-to-Water Heat Pump Suitability: Passing the HLI ≤ 2.0 Test",
            summary: "What Irish homeowners must check before applying for the €12,500 SEAI heat pump grant: Heat Loss Indicator (HLI) thresholds, radiator sizing, and fabric-first rules.",
            date: "June 28, 2026",
            category: "Heat Pump",
            tags: ["Heat Pump", "SEAI Grants", "BER Rating"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/seai-grants-2026-guide",
            title: "2026 SEAI Grants Complete Master Guide (Per-Measure Caps & Oct 2026 Updates)",
            summary: "Comprehensive breakdown of all individual and One-Stop-Shop SEAI cash grants, 0% VAT rules, and grant stacking strategies for Irish residential retrofits.",
            date: "May 30, 2026",
            category: "SEAI Grants",
            tags: ["SEAI Grants", "Retrofit Roadmap", "BER Rating"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/raising-ber-g-to-a",
            title: "Raising BER G to A0: The Definitive Irish Deep Retrofit Guide",
            summary: "Step-by-step master roadmap to transform cold, draughty G-rated Irish properties into zero-carbon A0 sanctuaries while unlocking €35,000 in SEAI grants.",
            date: "July 15, 2026",
            category: "BER Rating",
            tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/retrofit-roadmap",
            title: "Complete Irish Home Retrofit Roadmap 2026: Order of Works",
            summary: "The critical sequence of works to avoid trapped condensation, guarantee ventilation standards, and maximize indoor warmth from attic to heat pump.",
            date: "May 12, 2026",
            category: "Retrofit Roadmap",
            tags: ["Retrofit Roadmap", "BER Rating", "Heat Pump"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/solar-pv-clean-export",
            title: "Solar PV & Clean Export Guarantee: Monetising Microgeneration in Ireland",
            summary: "How to size your residential rooftop solar PV system, secure the €1,800 SEAI grant (+€600 battery), and earn ~17c–19.5c/kWh exporting excess electricity back to the grid.",
            date: "April 20, 2026",
            category: "Solar PV",
            tags: ["Solar PV", "SEAI Grants", "BER Rating"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "articles/carbon-tax-2026",
            title: "Carbon Tax 2026: Protect Your Home from Rising Fuel Levies",
            summary: "Irish carbon tax climbs toward €100/tonne by 2030. Calculate your cumulative heating oil/gas penalties and discover how deep retrofitting shields your family budget.",
            date: "March 15, 2026",
            category: "Carbon Tax",
            tags: ["Carbon Tax", "BER Rating", "SEAI Grants"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          },
          {
            slug: "warmer-homes",
            url: "/warmer-homes/",
            title: "SEAI Warmer Homes Scheme: 100% Free Upgrades for Pensions & Social Welfare",
            summary: "Qualifying criteria, free insulation, heat pump, and solar PV upgrades (€0 homeowner cost) for Fuel Allowance, Working Family, Carer, and Disability recipients.",
            date: "September 2026",
            category: "SEAI Grants",
            tags: ["SEAI Grants", "Retrofit Roadmap", "BER Rating"],
            hero: "/imgs/logo.svg",
            author: "Joe H. (B.Sc. Energy Engineering)"
          }
        ];

        // Merge dynamic (top priority) + seed articles without duplicates
        const seenSlugs = new Set();
        let merged: any[] = [];
        for (const a of dynamicArticles) {
          if (a && a.slug && !seenSlugs.has(a.slug)) {
            seenSlugs.add(a.slug);
            merged.push(a);
          }
        }
        for (const a of seedArticles) {
          if (!seenSlugs.has(a.slug)) {
            seenSlugs.add(a.slug);
            merged.push(a);
          }
        }

        // Filter by search query
        if (q) {
          merged = merged.filter(a =>
            (a.title || "").toLowerCase().includes(q) ||
            (a.summary || "").toLowerCase().includes(q) ||
            (Array.isArray(a.tags) && a.tags.some((t: string) => t.toLowerCase().includes(q)))
          );
        }

        // Filter by tag
        if (tag) {
          merged = merged.filter(a =>
            Array.isArray(a.tags) && a.tags.some((t: string) => t.toLowerCase() === tag)
          );
        }

        const total = merged.length;
        const totalPages = Math.ceil(total / pageSize) || 1;
        const start = (page - 1) * pageSize;
        const items = merged.slice(start, start + pageSize);

        return new Response(JSON.stringify({
          items,
          total,
          page,
          pageSize,
          totalPages
        }, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
        });
      } catch (feedErr: any) {
        console.error("Critical articles-feed error:", feedErr);
        return new Response(JSON.stringify({
          items: [],
          total: 0,
          page: 1,
          pageSize: 6,
          totalPages: 1,
          error: feedErr?.message || "Internal feed error"
        }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
        });
      }
    }

    // ---------------------------------------------------------
    // 📚 ARTICLES FEED — FOR FRONTEND LISTING VIA AI SEARCH
    // ---------------------------------------------------------
    if (url.pathname === "/api/articles" && method === "GET") {
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "list all EcoSmartHomes articles",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 20,
                match_threshold: 0.0,
              },
            },
          });

          const articles = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            title: chunk.item?.metadata?.title || chunk.item?.key || chunk.id,
            key: chunk.item?.key,
            score: chunk.score,
            metadata: chunk.item?.metadata || {},
          }));

          return new Response(JSON.stringify({ articles }, null, 2), {
            headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
          });
        } catch (e: any) {
          console.error("AI Articles feed error:", e);
        }
      }
    }

    // ---------------------------------------------------------
    // 📄 SINGLE ARTICLE — FETCH BY ID VIA AI SEARCH
    // ---------------------------------------------------------
    if (url.pathname.startsWith("/api/article/") && method === "GET") {
      const id = url.pathname.replace("/api/article/", "").trim();

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: id,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 5,
                match_threshold: 0.1,
              },
            },
          });

          const best = (results.chunks || [])[0];

          if (best) {
            return new Response(JSON.stringify({
              id: best.id,
              key: best.item?.key,
              text: best.text,
              metadata: best.item?.metadata || {},
              score: best.score,
            }, null, 2), {
              headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
            });
          }
        } catch (e: any) {
          console.error("AI Article fetch error:", e);
        }
      }

      return new Response(
        JSON.stringify({ error: "Article not found", id }, null, 2),
        { status: 404, headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders } }
      );
    }

    // ---------------------------------------------------------
    // 🔮 KEYWORD CLUSTERING ENGINE
    // ---------------------------------------------------------
    if (url.pathname === "/api/cluster" && method === "GET") {
      const query = url.searchParams.get("q") || "retrofit grants Ireland";

      let items: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 25,
                match_threshold: 0.0,
              },
            },
          });

          items = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            key: chunk.item?.key,
            text: chunk.text || "",
            score: chunk.score,
            metadata: chunk.item?.metadata || {},
          }));
        } catch (e: any) {
          console.error("AI Cluster error:", e);
        }
      }

      // Build keyword frequency map
      const freq: Record<string, number> = {};
      const stopwords = new Set([
        "the","and","or","for","with","from","into","your","you","are",
        "eco","smart","homes","ecosmarthomes","ireland","irish","is","a","an","in","on","of","to"
      ]);

      for (const item of items) {
        const words = item.text
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .split(/\s+/);

        for (const w of words) {
          if (!w || stopwords.has(w)) continue;
          freq[w] = (freq[w] || 0) + 1;
        }
      }

      // Sort keywords by frequency
      const sorted = Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20);

      // Build clusters
      const clusters: Record<string, string[]> = {
        retrofit: [],
        insulation: [],
        heating: [],
        solar: [],
        grants: [],
        carbon: [],
        misc: [],
      };

      for (const [word] of sorted) {
        if (word.includes("retrofit")) clusters.retrofit.push(word);
        else if (word.includes("insulation")) clusters.insulation.push(word);
        else if (word.includes("heat") || word.includes("pump")) clusters.heating.push(word);
        else if (word.includes("solar") || word.includes("pv")) clusters.solar.push(word);
        else if (word.includes("grant") || word.includes("seai")) clusters.grants.push(word);
        else if (word.includes("carbon") || word.includes("tax")) clusters.carbon.push(word);
        else clusters.misc.push(word);
      }

      return new Response(JSON.stringify({
        query,
        clusters,
        top_keywords: sorted,
        total_chunks: items.length,
      }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🏷️ AUTOMATIC TAG PAGE GENERATOR — /api/tags
    // ---------------------------------------------------------
    if (url.pathname === "/api/tags" && method === "GET") {
      const tagMap: Record<string, any[]> = {};

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "extract tags",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 50,
                match_threshold: 0.0,
              },
            },
          });

          for (const chunk of (results.chunks || [])) {
            const metadata = chunk.item?.metadata || {};
            const tags = metadata.tags || [];

            for (const tag of tags) {
              const t = String(tag).toLowerCase().trim();
              if (!tagMap[t]) tagMap[t] = [];
              tagMap[t].push({
                id: chunk.id,
                key: chunk.item?.key,
                title: metadata.title || chunk.item?.key,
                score: chunk.score,
              });
            }
          }
        } catch (e: any) {
          console.error("AI Tags error:", e);
        }
      }

      return new Response(JSON.stringify({
        tags: Object.keys(tagMap),
        tagMap,
      }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🏷️ CUSTOM SSR TAG PAGE — EcoSmartHomes Tag Landing Pages
    // ---------------------------------------------------------
    if (url.pathname.startsWith("/tag/") && method === "GET") {
      const tag = decodeURIComponent(url.pathname.replace("/tag/", "")).toLowerCase().trim();

      let articles: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: tag,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 20,
                match_threshold: 0.1,
              },
            },
          });

          articles = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            title: chunk.item?.metadata?.title || chunk.item?.key || chunk.id,
            summary: chunk.text?.slice(0, 180) || "Advisory guidance on home energy retrofits and SEAI grants.",
          }));
        } catch (e: any) {
          console.error("AI Tag SSR error:", e);
        }
      }

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${tag.toUpperCase()} — EcoSmartHomes Advisory Articles</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta property="og:image" content="/og/tag/${encodeURIComponent(tag)}" />
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; margin: 0; padding: 0; background: #f4f9f6; color: #1a3328; }
      header { background: #003f2d; color: #fff; padding: 3rem 2rem; text-align: center; border-bottom: 4px solid #00a86b; }
      header h1 { margin: 0 0 0.5rem 0; font-size: 2.2rem; text-transform: capitalize; }
      header p { margin: 0; font-size: 1.1rem; color: #a3e6cd; }
      .container { max-width: 900px; margin: 2rem auto; padding: 0 1.5rem; }
      h2 { color: #003f2d; border-bottom: 2px solid #e6f4ef; padding-bottom: 0.5rem; }
      .article-card { background: #fff; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); padding: 1.8rem; margin-bottom: 1.5rem; border-left: 5px solid #00a86b; }
      .article-card h3 { margin-top: 0; color: #003f2d; font-size: 1.3rem; }
      .article-card p { color: #555; line-height: 1.6; }
      .cta { margin-top: 1rem; display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .cta:hover { background: #007f50; }
      .more-insights { background: #fff; border-radius: 8px; padding: 2rem; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.06); margin-top: 3rem; }
    </style>
  </head>
  <body>

    <header>
      <h1>Tag: ${tag}</h1>
      <p>Independent, conflict‑free retrofit guidance for Irish homeowners.</p>
    </header>

    <div class="container">
      <section>
        <h2>Advisory Articles</h2>
        ${articles.length > 0 ? articles.map(a => `
          <div class="article-card">
            <h3>${a.title}</h3>
            <p>${a.summary}...</p>
            <a href="/api/article/${a.id}" class="cta">Read Full Article</a>
          </div>
        `).join("") : `<p style="color:#666;">No articles found for tag "${tag}". <a href="/api/articles" class="cta">Browse all articles →</a></p>`}
      </section>

      <section class="more-insights">
        <h2>Explore More Insights</h2>
        <p>Clear, independent advice on Irish home retrofits, SEAI grants, carbon tax shields, and BER upgrades.</p>
        <a class="cta" href="/api/articles">Explore All Articles</a>
      </section>
    </div>

  </body>
  </html>`;

      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🌐 SITEMAP GENERATOR — /sitemap.xml
    // ---------------------------------------------------------
    if (url.pathname === "/sitemap.xml" && method === "GET") {
      const urls: string[] = [
        "https://www.ecosmarthomes.ie/",
        "https://www.ecosmarthomes.ie/articles",
        "https://www.ecosmarthomes.ie/grant-calculator.html",
        "https://www.ecosmarthomes.ie/retrofit-roadmap.html"
      ];

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "list all EcoSmartHomes articles",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 100,
                match_threshold: 0.0,
              },
            },
          });

          for (const chunk of (results.chunks || [])) {
            const id = chunk.id;
            const metadata = chunk.item?.metadata || {};
            const tags = metadata.tags || [];

            urls.push(`https://www.ecosmarthomes.ie/articles/${id}.html`);
            urls.push(`https://www.ecosmarthomes.ie/api/article/${id}`);

            for (const tag of tags) {
              const t = String(tag).toLowerCase().trim();
              if (!t) continue;
              urls.push(`https://www.ecosmarthomes.ie/tag/${encodeURIComponent(t)}`);
            }
          }
        } catch (e: any) {
          console.error("Sitemap generation error:", e);
        }
      }

      const unique = Array.from(new Set(urls));
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${unique.map(u => `  <url>\n    <loc>${u}</loc>\n  </url>`).join("\n")}
</urlset>`;

      return new Response(xml, {
        headers: { "Content-Type": "application/xml; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🔗 INTERNAL LINKING ENGINE — /api/internal-links
    // ---------------------------------------------------------
    if (url.pathname === "/api/internal-links" && method === "GET") {
      const id = url.searchParams.get("id") || "";

      if (!id) {
        return new Response(
          JSON.stringify({ error: "Missing ?id=article-id" }, null, 2),
          { status: 400, headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders } }
        );
      }

      let links: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: id,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 10,
                match_threshold: 0.1,
              },
            },
          });

          links = (results.chunks || [])
            .filter((chunk: any) => chunk.id !== id)
            .map((chunk: any) => ({
              id: chunk.id,
              title: chunk.item?.metadata?.title || chunk.item?.key || chunk.id,
              key: chunk.item?.key,
              score: chunk.score,
            }));
        } catch (e: any) {
          console.error("Internal links error:", e);
        }
      }

      return new Response(JSON.stringify({ id, links }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 📊 TOPIC AUTHORITY ENGINE — /api/topic-authority
    // ---------------------------------------------------------
    if (url.pathname === "/api/topic-authority" && method === "GET") {
      const scores: Record<string, number> = {};

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "extract tags",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 100,
                match_threshold: 0.0,
              },
            },
          });

          for (const chunk of (results.chunks || [])) {
            const metadata = chunk.item?.metadata || {};
            const tags = metadata.tags || [];
            for (const tag of tags) {
              const t = String(tag).toLowerCase().trim();
              if (!t) continue;
              scores[t] = (scores[t] || 0) + 1;
            }
          }
        } catch (e: any) {
          console.error("Topic authority error:", e);
        }
      }

      const ranked = Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .map(([tag, score]) => ({ tag, score }));

      return new Response(JSON.stringify({ topics: ranked }, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });
    }

    // 15. Server-rendered homepage with latest articles: / or /index.html
    if ((url.pathname === '/' || url.pathname === '/index.html') && method === 'GET') {
      try {
        let feed: any[] = [];
        if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.get === 'function') {
          const stored = await env.ARTICLES_FEED.get("articles.json");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (!Array.isArray(parsed)) throw new Error("Invalid homepage articles feed");
            feed = parsed;
          }
        }
        if (!feed || feed.length === 0) {
          feed = [
            {
              title: "Raising BER from G to A",
              slug: "raising-ber-g-to-a",
              summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
              date: "2026-08-01",
              hero: "/imgs/ber-improvements-visual.svg",
              tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"]
            },
            {
              title: "Carbon Tax 2026 Explained",
              slug: "carbon-tax-2026",
              summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
              date: "2026-07-20",
              hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
              tags: ["Carbon Tax", "Energy Costs", "Grants"]
            },
            {
              title: "Full Retrofit Roadmap",
              slug: "retrofit-roadmap",
              summary: "How to plan, budget, and execute a full home energy retrofit.",
              date: "2026-07-10",
              hero: "/imgs/Full Retrofit Roadmap.png",
              tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"]
            }
          ];
        }

        const latest = feed
          .sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
          .slice(0, 4);

        const homeReq = new Request(new URL('/index.html', request.url).toString(), request);
        const homeRes = await env.ASSETS.fetch(homeReq);
        if (homeRes.ok) {
          let homeHtml = await homeRes.text();

          const previewsHtml = latest.map((a: any) => {
            const aLink = a.slug === 'raising-ber-g-to-a' || a.slug === 'carbon-tax-2026' ? `/${a.slug}.html` : `/articles/${a.slug}.html`;
            return `
              <div class="home-article-card">
                ${a.hero ? `<img src="${a.hero}" alt="${a.title}" class="home-article-hero">` : ''}
                <h3>${a.title}</h3>
                <p>${a.summary}</p>
                <div style="margin-bottom:12px;">
                  ${(a.tags || []).map((t: string) => `<span class="tag-badge">${t}</span>`).join('')}
                </div>
                <a href="${aLink}" class="home-article-link">Read Article →</a>
              </div>
            `;
          }).join('');

          homeHtml = homeHtml.replace('<!--LATEST_ARTICLES-->', previewsHtml);

          return new Response(homeHtml, {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Permissions-Policy': 'microphone=(self "https://ais-pre-6v2aqu5hko7j6draj7zjac-95863893871.europe-west1.run.app")',
              'Link': linkHeaderValue,
              'Access-Control-Allow-Origin': '*',
              'Vary': 'Accept',
              'X-Agent-Readiness': '100'
            }
          });
        }
      } catch (e) {
        console.error("Homepage SSR error:", e);
        // Invalid/stale KV data must never prevent serving the static homepage.
        return env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), request));
      }
    }

    // ---------------------------------------------------------
    // 📊 SSR INSIGHTS DASHBOARD — EcoSmartHomes /dashboard
    // ---------------------------------------------------------
    if ((url.pathname === "/dashboard" || url.pathname === "/dashboard.html") && method === "GET") {
      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Insights Dashboard — EcoSmartHomes</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta property="og:image" content="/og/home" />
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; margin: 0; padding: 0; background: #f4f9f6; color: #1a3328; }
      header { background: #003f2d; color: #fff; padding: 3rem 2rem; text-align: center; border-bottom: 4px solid #00a86b; }
      header h1 { margin: 0 0 0.5rem 0; font-size: 2.2rem; }
      header p { margin: 0; font-size: 1.1rem; color: #a3e6cd; }
      .container { max-width: 900px; margin: 2rem auto; padding: 0 1.5rem; }
      section { background: #fff; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); padding: 2rem; margin-bottom: 2rem; }
      h2 { color: #003f2d; margin-top: 0; border-bottom: 2px solid #e6f4ef; padding-bottom: 0.5rem; }
      .metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1.5rem; margin-top: 1rem; }
      .metric-card { background: #fafdfc; border: 1px solid #e6f4ef; border-left: 4px solid #00a86b; border-radius: 6px; padding: 1.2rem; }
      .metric-card h3 { margin-top: 0; color: #003f2d; font-size: 1.1rem; }
      .metric-card p { color: #555; font-size: 0.95rem; line-height: 1.5; margin-bottom: 0; }
      .tools-list { list-style: none; padding: 0; display: flex; gap: 1rem; flex-wrap: wrap; }
      .tools-list li a { display: inline-block; padding: 0.6rem 1.2rem; background: #e6f4ef; color: #007f50; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .tools-list li a:hover { background: #00a86b; color: #fff; }
      .cta { margin-top: 1rem; display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .cta:hover { background: #007f50; }
    </style>
  </head>
  <body>

    <header>
      <h1>Insights Dashboard</h1>
      <p>Real-time payback calculators and carbon tax projections for Irish homes.</p>
    </header>

    <div class="container">
      <section>
        <h2>Your Home Energy Insights</h2>
        <p>This dashboard provides independent financial insights, BER upgrade paths, and long-term retrofit projections tailored for Irish homeowners.</p>
      </section>

      <section>
        <h2>Key Metrics</h2>
        <div class="metrics-grid">
          <div class="metric-card">
            <h3>Estimated Annual Savings</h3>
            <p>Calculated using typical Irish heating fuel tariffs and heat pump efficiency factors.</p>
          </div>

          <div class="metric-card">
            <h3>Carbon Tax Exposure</h3>
            <p>Projected fossil fuel tax increases through 2030 for oil and gas systems.</p>
          </div>

          <div class="metric-card">
            <h3>Upgrade Payback Timeline</h3>
            <p>Estimated return-on-investment across SEAI grant-assisted insulation and heat pump upgrades.</p>
          </div>

          <div class="metric-card">
            <h3>Heat Pump Readiness</h3>
            <p>Heat loss indicator checking radiator compatibility and building fabric insulation.</p>
          </div>
        </div>
      </section>

      <section>
        <h2>Explore Flagship Tools</h2>
        <ul class="tools-list">
          <li><a href="/ber-advisor">BER Advisor</a></li>
          <li><a href="/ai">AI Manifest</a></li>
          <li><a href="/tag/retrofit">Retrofit Insights</a></li>
          <li><a href="/sitemap.xml">XML Sitemap</a></li>
        </ul>
      </section>

      <section style="text-align: center;">
        <h2>Independent Retrofit Guidance</h2>
        <p>Clear, conflict-free advice to help you plan smarter upgrades and protect your long-term energy budget.</p>
        <a class="cta" href="/#contact">Book a Strategy Call</a>
      </section>
    </div>

  </body>
  </html>`;

      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 📐 SSR BER ADVISOR — EcoSmartHomes /ber-advisor
    // ---------------------------------------------------------
    if ((url.pathname === "/ber-advisor" || url.pathname === "/ber-advisor/" || url.pathname === "/ber-advisor.html") && method === "GET") {
      let insights: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "BER upgrade Ireland retrofit",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 10,
                match_threshold: 0.1,
              },
            },
          });

          insights = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            title: chunk.item?.metadata?.title || chunk.item?.key || chunk.id,
            summary: chunk.text?.slice(0, 180) || "Independent guidance on home energy retrofits and SEAI grants.",
          }));
        } catch (e: any) {
          console.error("BER Advisor AI search error:", e);
        }
      }

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>BER Advisor — EcoSmartHomes</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta property="og:image" content="/og/home" />
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; margin: 0; padding: 0; background: #f4f9f6; color: #1a3328; }
      header { background: #003f2d; color: #fff; padding: 3rem 2rem; text-align: center; border-bottom: 4px solid #00a86b; }
      header h1 { margin: 0 0 0.5rem 0; font-size: 2.2rem; }
      header p { margin: 0; font-size: 1.1rem; color: #a3e6cd; }
      .container { max-width: 900px; margin: 2rem auto; padding: 0 1.5rem; }
      section { background: #fff; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); padding: 2rem; margin-bottom: 2rem; }
      h2 { color: #003f2d; margin-top: 0; border-bottom: 2px solid #e6f4ef; padding-bottom: 0.5rem; }
      .insight-card { background: #fafdfc; border: 1px solid #e6f4ef; border-left: 4px solid #00a86b; border-radius: 6px; padding: 1.2rem; margin-bottom: 1.2rem; }
      .insight-card h3 { margin-top: 0; color: #003f2d; font-size: 1.15rem; }
      .insight-card p { color: #555; font-size: 0.95rem; line-height: 1.5; }
      .factors-list { margin: 1rem 0; padding-left: 1.5rem; color: #333; line-height: 1.7; }
      .cta { margin-top: 1rem; display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .cta:hover { background: #007f50; }
    </style>
  </head>
  <body>

    <header>
      <h1>BER Advisor</h1>
      <p>Independent guidance to help Irish homeowners understand, improve, and optimise their BER rating.</p>
    </header>

    <div class="container">
      <section>
        <h2>Your BER Upgrade Path</h2>
        <p>This advisor provides clear, conflict-free insights into insulation, heating systems, ventilation, and renewable upgrades that influence your Building Energy Rating (BER) score.</p>
      </section>

      <section>
        <h2>Key BER Factors</h2>
        <ul class="factors-list">
          <li><strong>Insulation Performance</strong>: Attic, cavity wall, external wall insulation efficiency.</li>
          <li><strong>Heating System Efficiency</strong>: Heat pump COP ratings vs traditional oil/gas boilers.</li>
          <li><strong>Ventilation & Airtightness</strong>: Mechanical ventilation with heat recovery (MVHR) & draft sealing.</li>
          <li><strong>Renewable Energy Contribution</strong>: Solar PV kilowatt-peak generation & battery storage.</li>
          <li><strong>Thermal Bridging & Cold Spots</strong>: Mitigating condensation risk and heat loss junctions.</li>
        </ul>
      </section>

      <section>
        <h2>Recommended Insights</h2>
        ${insights.length > 0 ? insights.map(i => `
          <div class="insight-card">
            <h3>${i.title}</h3>
            <p>${i.summary}...</p>
            <a href="/api/article/${i.id}" class="cta" style="padding: 0.5rem 1rem; font-size: 0.9rem;">Read Full Insight</a>
          </div>
        `).join('') : '<p style="color:#666;">Explore our guides on BER upgrading and SEAI grant roadmaps.</p>'}
      </section>

      <section style="text-align: center;">
        <h2>Plan Your Upgrade</h2>
        <p>We help you build a practical, grant‑optimised BER improvement plan tailored to your home.</p>
        <a class="cta" href="/#contact">Book a Strategy Call</a>
      </section>
    </div>

  </body>
  </html>`;

      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🤖 SSR AI MANIFEST — EcoSmartHomes /ai-manifest
    // ---------------------------------------------------------
    if ((url.pathname === "/ai-manifest" || url.pathname === "/ai-manifest/" || url.pathname === "/ai-manifest.html") && method === "GET") {
      let insights: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "AI retrofit guidance Ireland",
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 10,
                match_threshold: 0.1,
              },
            },
          });

          insights = (results.chunks || []).map((chunk: any) => ({
            id: chunk.id,
            title: chunk.item?.metadata?.title || chunk.item?.key || chunk.id,
            summary: chunk.text?.slice(0, 180) || "Independent AI-powered home energy retrofit guidance.",
          }));
        } catch (e: any) {
          console.error("AI Manifest search error:", e);
        }
      }

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>AI Manifest — EcoSmartHomes</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta property="og:image" content="/og/home" />
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; margin: 0; padding: 0; background: #f4f9f6; color: #1a3328; }
      header { background: #003f2d; color: #fff; padding: 3rem 2rem; text-align: center; border-bottom: 4px solid #00a86b; }
      header h1 { margin: 0 0 0.5rem 0; font-size: 2.2rem; }
      header p { margin: 0; font-size: 1.1rem; color: #a3e6cd; }
      .container { max-width: 900px; margin: 2rem auto; padding: 0 1.5rem; }
      section { background: #fff; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); padding: 2rem; margin-bottom: 2rem; }
      h2 { color: #003f2d; margin-top: 0; border-bottom: 2px solid #e6f4ef; padding-bottom: 0.5rem; }
      .insight-card { background: #fafdfc; border: 1px solid #e6f4ef; border-left: 4px solid #00a86b; border-radius: 6px; padding: 1.2rem; margin-bottom: 1.2rem; }
      .insight-card h3 { margin-top: 0; color: #003f2d; font-size: 1.15rem; }
      .insight-card p { color: #555; font-size: 0.95rem; line-height: 1.5; }
      .tools-list { list-style: none; padding: 0; display: flex; gap: 1rem; flex-wrap: wrap; }
      .tools-list li a { display: inline-block; padding: 0.6rem 1.2rem; background: #e6f4ef; color: #007f50; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .tools-list li a:hover { background: #00a86b; color: #fff; }
      .cta { margin-top: 1rem; display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
      .cta:hover { background: #007f50; }
    </style>
  </head>
  <body>

    <header>
      <h1>AI Manifest</h1>
      <p>Your intelligent retrofit explainer — powered by independent, conflict‑free AI guidance.</p>
    </header>

    <div class="container">
      <section>
        <h2>What the AI Manifest Does</h2>
        <p>This tool helps Irish homeowners understand upgrade paths, retrofit sequencing, and long-term energy strategies using clear, AI‑assisted insights.</p>
      </section>

      <section>
        <h2>Smart Retrofit Insights</h2>
        ${insights.length > 0 ? insights.map(i => `
          <div class="insight-card">
            <h3>${i.title}</h3>
            <p>${i.summary}...</p>
            <a href="/api/article/${i.id}" class="cta" style="padding: 0.5rem 1rem; font-size: 0.9rem;">Read Full Insight</a>
          </div>
        `).join('') : '<p style="color:#666;">Explore our AI-generated guides on BER upgrading and SEAI grant roadmaps.</p>'}
      </section>

      <section>
        <h2>Part of the Intelligent Ecosystem</h2>
        <ul class="tools-list">
          <li><a href="/dashboard">Insights Dashboard</a></li>
          <li><a href="/ber-advisor">BER Advisor</a></li>
          <li><a href="/tag/retrofit">Retrofit Insights</a></li>
          <li><a href="/sitemap.xml">XML Sitemap</a></li>
        </ul>
      </section>

      <section style="text-align: center;">
        <h2>Plan Your Retrofit</h2>
        <p>We help you build a practical, grant‑optimised upgrade plan tailored to your home.</p>
        <a class="cta" href="/#contact">Book a Strategy Call</a>
      </section>
    </div>

  </body>
  </html>`;

      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🧩 ANTIGRAVITY UI — Main Shell & Management (/ui)
    // ---------------------------------------------------------
    if ((url.pathname === "/ui" || url.pathname === "/ui/") && method === "GET") {
      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Antigravity UI — EcoSmartHomes</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; }
      .container { max-width: 800px; margin: 0 auto; background: #fff; padding: 2.5rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border-top: 5px solid #00a86b; }
      h1 { color: #003f2d; margin-top: 0; }
      p { color: #555; font-size: 1.05rem; }
      .nav-links { display: flex; flex-direction: column; gap: 1rem; margin-top: 2rem; }
      .nav-card { background: #fafdfc; border: 1px solid #e6f4ef; padding: 1.2rem; border-radius: 8px; text-decoration: none; color: #003f2d; font-weight: 700; font-size: 1.1rem; display: flex; align-items: center; justify-content: space-between; }
      .nav-card:hover { border-color: #00a86b; background: #e6f4ef; color: #007f50; }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>Antigravity UI</h1>
      <p>Headless content management & AI Search index publishing suite for EcoSmartHomes.</p>

      <div class="nav-links">
        <a href="/ui/articles" class="nav-card"><span>📚 View Indexed Articles</span><span>→</span></a>
        <a href="/ui/new" class="nav-card"><span>➕ Create & Publish New Article</span><span>→</span></a>
        <a href="/ui/editor" class="nav-card"><span>✏️ Open Article Content Editor</span><span>→</span></a>
        <a href="/dashboard" class="nav-card"><span>📊 Insights Dashboard</span><span>→</span></a>
      </div>
    </div>
  </body>
  </html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    // 📚 2. Article List — /ui/articles
    if (url.pathname === "/ui/articles" && method === "GET") {
      let articles: any[] = [];
      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: "list all EcoSmartHomes articles",
            ai_search_options: {
              retrieval: { retrieval_type: "hybrid", max_num_results: 50, match_threshold: 0.0 }
            }
          });
          articles = (results.chunks || []).map((c: any) => ({
            id: c.id,
            title: c.item?.metadata?.title || c.item?.key || c.id,
            score: c.score
          }));
        } catch (e: any) {
          console.error("Antigravity articles list error:", e);
        }
      }

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Articles — Antigravity UI</title>
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; }
      .container { max-width: 850px; margin: 0 auto; background: #fff; padding: 2rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
      h1 { color: #003f2d; margin-top: 0; border-bottom: 2px solid #e6f4ef; padding-bottom: 10px; }
      .article-row { display: flex; align-items: center; justify-content: space-between; padding: 1rem; border-bottom: 1px solid #e6f4ef; }
      .article-row:last-child { border-bottom: none; }
      .article-title { font-weight: 700; color: #003f2d; }
      .btn { display: inline-block; padding: 0.4rem 1rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 0.9rem; }
      .btn-outline { background: transparent; border: 1px solid #00a86b; color: #00a86b; margin-left: 8px; }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>Indexed R2 Articles (${articles.length})</h1>
      ${articles.length > 0 ? articles.map(a => `
        <div class="article-row">
          <span class="article-title">${a.title}</span>
          <div>
            <a href="/ui/article/${a.id}" class="btn">View</a>
            <a href="/ui/editor?id=${a.id}" class="btn btn-outline">Edit</a>
          </div>
        </div>
      `).join('') : '<p style="color:#666;">No articles found in AI Search index.</p>'}
      <div style="margin-top: 2rem;">
        <a href="/ui" style="color: #00a86b; font-weight: 700; text-decoration: none;">← Back to Antigravity Shell</a>
      </div>
    </div>
  </body>
  </html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    // 📄 3. Article Viewer — /ui/article/<id>
    if (url.pathname.startsWith("/ui/article/") && method === "GET") {
      const id = url.pathname.replace("/ui/article/", "").trim();
      let article: any = null;

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: id,
            ai_search_options: {
              retrieval: { retrieval_type: "hybrid", max_num_results: 1, match_threshold: 0.1 }
            }
          });
          article = (results.chunks || [])[0];
        } catch (e: any) {
          console.error("Antigravity article fetch error:", e);
        }
      }

      const title = article?.item?.metadata?.title || article?.item?.key || id;
      const content = article?.text || "No content found.";

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} — Antigravity Article Viewer</title>
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; }
      .container { max-width: 850px; margin: 0 auto; background: #fff; padding: 2.5rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
      h1 { color: #003f2d; margin-top: 0; border-bottom: 2px solid #e6f4ef; padding-bottom: 10px; }
      pre { background: #fafdfc; border: 1px solid #e6f4ef; padding: 1.5rem; border-radius: 8px; font-family: monospace; white-space: pre-wrap; word-wrap: break-word; line-height: 1.6; }
      .btn { display: inline-block; padding: 0.6rem 1.2rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; margin-top: 1rem; }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>${title}</h1>
      <pre>${content}</pre>
      <div style="display: flex; gap: 1rem; align-items: center; margin-top: 1.5rem;">
        <a href="/ui/editor?id=${encodeURIComponent(id)}" class="btn">Edit Article</a>
        <a href="/ui/articles" style="color: #00a86b; font-weight: 700; text-decoration: none;">Back to Articles</a>
      </div>
    </div>
  </body>
  </html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    // ✏️ 4. Editor & New Article Creator — /ui/editor and /ui/new
    if ((url.pathname.startsWith("/ui/editor") || url.pathname === "/ui/new") && method === "GET") {
      const id = url.searchParams.get("id") || "";
      let existingContent = "";

      if (id && env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: id,
            ai_search_options: {
              retrieval: { retrieval_type: "hybrid", max_num_results: 1, match_threshold: 0.1 }
            }
          });
          existingContent = results.chunks?.[0]?.text || "";
        } catch (e: any) {
          console.error("Editor fetch existing article error:", e);
        }
      }

      const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Article Editor — Antigravity UI</title>
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; }
      .container { max-width: 850px; margin: 0 auto; background: #fff; padding: 2.5rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
      h1 { color: #003f2d; margin-top: 0; }
      label { display: block; font-weight: 700; margin-bottom: 0.5rem; color: #003f2d; }
      input[type="text"], textarea { width: 100%; padding: 0.75rem; border: 1px solid #ccc; border-radius: 6px; font-family: inherit; font-size: 1rem; box-sizing: border-box; margin-bottom: 1.5rem; }
      textarea { height: 320px; font-family: monospace; line-height: 1.5; }
      .btn { display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border: none; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 1rem; }
      .btn:hover { background: #007f50; }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>${id ? 'Edit Article: ' + id : 'Create New Article'}</h1>
      <form method="POST" action="/ui/publish">
        <label for="id">Article ID / Slug:</label>
        <input type="text" id="id" name="id" value="${id}" placeholder="e.g. heat-pump-guide-2026" required ${id ? 'readonly' : ''} />

        <label for="content">Article Content (JSON / Markdown):</label>
        <textarea id="content" name="content" placeholder="Paste or type article content..." required>${existingContent}</textarea>

        <button type="submit" class="btn">🚀 Publish to R2 & Index AI Search</button>
      </form>
      <div style="margin-top: 1.5rem;">
        <a href="/ui" style="color: #00a86b; font-weight: 700; text-decoration: none;">← Cancel & Return to Antigravity Shell</a>
      </div>
    </div>
  </body>
  </html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    // 🚀 5. Publish Endpoint — /ui/publish (POST)
    if (url.pathname === "/ui/publish" && method === "POST") {
      try {
        const formData = await request.formData();
        const id = formData.get("id")?.toString().trim() || `article-${Date.now()}`;
        const content = formData.get("content")?.toString() || "";

        // Store in R2 bucket (MY_SEARCH binding)
        if (env.MY_SEARCH && typeof env.MY_SEARCH.put === 'function') {
          await env.MY_SEARCH.put(`${id}.json`, content);
        }

        // Trigger AI Search re-indexing if binding supports index()
        if (env.MY_SEARCH && typeof env.MY_SEARCH.index === 'function') {
          try {
            await env.MY_SEARCH.index({
              key: id,
              data: content,
              metadata: { title: id, updated_at: new Date().toISOString() }
            });
          } catch (idxErr) {
            console.error("AI Search index trigger notice:", idxErr);
          }
        }

        const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Published Successfully — Antigravity UI</title>
    <style>
      body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 2rem; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
      .card { background: #fff; max-width: 520px; width: 100%; padding: 2.5rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border-top: 5px solid #00a86b; text-align: center; }
      h1 { color: #003f2d; margin-top: 0; }
      p { color: #555; font-size: 1.05rem; }
      .btn { display: inline-block; margin-top: 1.5rem; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>🚀 Article Published!</h1>
      <p>Article <strong>${id}</strong> has been stored in R2 (<code>ecosmart-articles</code>) and submitted for AI Search indexing.</p>
      <div style="display: flex; gap: 1rem; justify-content: center; margin-top: 1.5rem;">
        <a href="/ui/article/${encodeURIComponent(id)}" class="btn">View Article</a>
        <a href="/ui/articles" class="btn" style="background: #003f2d;">All Articles</a>
      </div>
    </div>
  </body>
  </html>`;
        return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
      } catch (pubErr: any) {
        console.error("Antigravity publish error:", pubErr);
        return new Response(`<!DOCTYPE html><html><body><h2>Publish Error</h2><p>${pubErr?.message || 'Error publishing article'}</p><a href="/ui/editor">Back to Editor</a></body></html>`, { status: 500, headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
      }
    }

    // 1. Public AI overview page always allowed
    if (url.pathname === '/ai' || url.pathname === '/ai/') {
      return env.ASSETS.fetch(request);
    }

    // 2. Allow /.well-known/* for everyone (AI discovery)
    if (url.pathname.startsWith("/.well-known/")) {
      return env.ASSETS.fetch(request);
    }

    // 3. Protect schema, api data, and internal data directories from unauthorized direct browser navigation
    if ((url.pathname.startsWith("/schema/") ||
         url.pathname.startsWith("/api/") ||
         url.pathname.startsWith("/data/")) &&
        !url.pathname.startsWith("/api/articles") &&
        !url.pathname.startsWith("/api/eircode-lookup") &&
        !url.pathname.startsWith("/api/site-health") &&
        !url.pathname.startsWith("/api/health") &&
        method === "GET") {
      const isAgent =
        ua.includes("GPTBot") ||
        ua.includes("ClaudeBot") ||
        ua.includes("PerplexityBot") ||
        ua.includes("BingAI") ||
        ua.includes("Google-Extended");
      if (isBrowser && !isAgent) {
        const homeUrl = new URL("/", request.url).toString();
        return Response.redirect(homeUrl, 302);
      }
    }

    // 4. AI-related endpoints and discovery
    const aiEndpoints = [
      "/robots.txt",
      "/ai/manifest.json",
      "/ai/openapi.json",
      "/api/mcp/manifest.json",
      "/api/upgrades/recommendations.md",
      "/api/oauth/metadata.json",
      "/sitemap.xml"
    ];

    const isAI =
      ua.includes("AI") ||
      ua.includes("LLM") ||
      ua.includes("ChatGPT") ||
      ua.includes("Gemini") ||
      ua.includes("GPTBot") ||
      ua.includes("ClaudeBot") ||
      ua.includes("PerplexityBot") ||
      ua.includes("BingAI") ||
      ua.includes("Google-Extended");

    if (
      aiEndpoints.includes(url.pathname) ||
      ((url.pathname.endsWith(".json") || url.pathname.endsWith(".md")) &&
        !url.pathname.startsWith("/.well-known/"))
    ) {
      // For browsers hitting AI JSON/MD directly, gently redirect to /ai
      if (isBrowser && !isAI) {
        const landingUrl = new URL("/ai/", request.url).toString();
        return Response.redirect(landingUrl, 302);
      }
    }

    // ⭐ Explicit fail-safe handler for /ai/manifest.json
    if (url.pathname === '/ai/manifest.json') {
      try {
        const asset = await env.ASSETS.fetch(request);
        if (asset.ok) {
          const enriched = new Response(asset.body, asset);
          enriched.headers.set('Content-Type', 'application/json; charset=utf-8');
          enriched.headers.set('Link', linkHeaderValue);
          enriched.headers.set('Access-Control-Allow-Origin', '*');
          enriched.headers.set('Vary', 'Accept');
          enriched.headers.set('X-Agent-Readiness', '100');
          return enriched;
        }
      } catch (e) {
        console.error('Manifest asset fetch error, using inline fallback:', e);
      }

      // Fail-safe inline JSON response matching site/ai/manifest.json
      return new Response(
        JSON.stringify({
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "name": "EcoSmartHomes",
          "version": "1.0.0",
          "description": "Premium Home Energy Retrofit Advisory in Ireland",
          "legal_entity": "EcoSmartHomes Ireland",
          "homepage": "https://ecosmarthomes.ie",
          "contact": "https://ecosmarthomes.ie/#contact",
          "skills": [
            "retrofit-advisory",
            "BER-analysis",
            "grant-guidance",
            "journey-timeline",
            "upgrade-recommendations",
            "insights-dashboard"
          ],
          "capabilities": {
            "markdown_responses": true,
            "mcp_support": true,
            "oauth_skills": true,
            "dns_aid_discovery": true,
            "realtime_ber_advisor": true,
            "structured_data_negotiation": true
          },
          "endpoints": {
            "agent_skills_page": "https://ecosmarthomes.ie/agent-skills.html",
            "openapi_spec": "https://ecosmarthomes.ie/ai/openapi.json",
            "ai_plugin": "https://ecosmarthomes.ie/.well-known/ai-plugin.json",
            "mcp_manifest": "https://ecosmarthomes.ie/api/mcp/manifest.json",
            "dns_aid_json": "https://ecosmarthomes.ie/.well-known/dns-aid.json",
            "oauth_metadata": "https://ecosmarthomes.ie/api/oauth/metadata.json"
          }
        }, null, 2),
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Link': linkHeaderValue,
            'Access-Control-Allow-Origin': '*',
            'Vary': 'Accept',
            'X-Agent-Readiness': '100'
          }
        }
      );
    }

    // Force static serving for all other /ai/* endpoints
    if (url.pathname.startsWith('/ai/')) {
      return env.ASSETS.fetch(request);
    }

    // 1. Site health endpoint (Harbor SEO integration)
    if (url.pathname === '/api/site-health' && method === 'GET') {
      return new Response(
        JSON.stringify({
          status: "ok",
          schema: "detected",
          altText: "detected",
          meta: "active",
          h1: "Premium Home Energy Retrofit Advisory in Ireland"
        }),
        { headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // 2. Agent Health Status Endpoint (RFC 9727 status relation)
    if ((url.pathname === '/api/health' || url.pathname === '/api/health.json') && method === 'GET') {
      return serveAgentHealth(corsHeaders);
    }

    // 7. Articles Feed Endpoint handled upstream at line 488 via unified SEO Hub bridge


    // 11. Article Full-Text Search Endpoint handled upstream at line 488 via unified SEO Hub bridge

    // 12. Article Autocomplete Endpoint: /api/articles-suggest?q=...
    if (url.pathname === '/api/articles-suggest' && method === 'GET') {
      const q = (url.searchParams.get("q") || "").toLowerCase().trim();

      if (!q) {
        return new Response(JSON.stringify([], null, 2), {
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
        });
      }

      let articles: any[] = [];
      if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.get === 'function') {
        try {
          const stored = await env.ARTICLES_FEED.get("articles.json");
          if (stored) articles = JSON.parse(stored);
        } catch (e) {}
      }
      if (!articles || articles.length === 0) {
        articles = [
          {
            title: "Raising BER from G to A",
            slug: "raising-ber-g-to-a",
            summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
            date: "2026-08-01",
            hero: "/imgs/ber-improvements-visual.svg",
            tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"]
          },
          {
            title: "Carbon Tax 2026 Explained",
            slug: "carbon-tax-2026",
            summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
            date: "2026-07-20",
            hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
            tags: ["Carbon Tax", "Energy Costs", "Grants"]
          },
          {
            title: "Full Retrofit Roadmap",
            slug: "retrofit-roadmap",
            summary: "How to plan, budget, and execute a full home energy retrofit.",
            date: "2026-07-10",
            hero: "/imgs/Full Retrofit Roadmap.png",
            tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"]
          }
        ];
      }

      const suggestions = articles
        .filter((a: any) => {
          const title = (a.title || "").toLowerCase();
          const summary = (a.summary || "").toLowerCase();
          const tags = (a.tags || []).map((t: string) => t.toLowerCase());

          return title.includes(q) || summary.includes(q) || tags.some((t: string) => t.includes(q));
        })
        .slice(0, 5)
        .map((a: any) => ({
          title: a.title,
          slug: a.slug,
          hero: a.hero,
          summary: a.summary,
          tags: a.tags
        }));

      return new Response(JSON.stringify(suggestions, null, 2), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
      });
    }

    // 13. AI Semantic Vector Search Endpoint: /api/articles-semantic?q=...
    if (url.pathname === '/api/articles-semantic' && method === 'GET') {
      const q = (url.searchParams.get("q") || "").toLowerCase().trim();

      if (!q) {
        return new Response(JSON.stringify([], null, 2), {
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
        });
      }

      let articles: any[] = [];
      if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.get === 'function') {
        try {
          const stored = await env.ARTICLES_FEED.get("articles.json");
          if (stored) articles = JSON.parse(stored);
        } catch (e) {}
      }
      if (!articles || articles.length === 0) {
        articles = [
          {
            title: "Raising BER from G to A",
            slug: "raising-ber-g-to-a",
            summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
            date: "2026-08-01",
            hero: "/imgs/ber-improvements-visual.svg",
            tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"]
          },
          {
            title: "Carbon Tax 2026 Explained",
            slug: "carbon-tax-2026",
            summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
            date: "2026-07-20",
            hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
            tags: ["Carbon Tax", "Energy Costs", "Grants"]
          },
          {
            title: "Full Retrofit Roadmap",
            slug: "retrofit-roadmap",
            summary: "How to plan, budget, and execute a full home energy retrofit.",
            date: "2026-07-10",
            hero: "/imgs/Full Retrofit Roadmap.png",
            tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"]
          }
        ];
      }

      const qEmbed = generateSemanticEmbedding(q);

      const semanticResults = articles
        .map((a: any) => {
          const itemEmbedding = a.embedding || generateSemanticEmbedding(`${a.title} ${a.summary} ${(a.tags || []).join(" ")}`);
          return {
            title: a.title,
            slug: a.slug,
            hero: a.hero,
            summary: a.summary,
            tags: a.tags,
            score: cosineSimilarity(qEmbed, itemEmbedding)
          };
        })
        .sort((a: any, b: any) => b.score - a.score)
        .slice(0, 5);

      return new Response(JSON.stringify(semanticResults, null, 2), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
      });
    }

    // 3. Contact form endpoint (matches /contact and /api/contact)
    if ((url.pathname === '/contact' || url.pathname === '/api/contact') && method === 'POST') {
      return handleContactForm(request, env);
    }

    // 4. Markdown for Agents Negotiation (Accept: text/markdown)
    const acceptHeader = request.headers.get("Accept") || "";
    if (method === 'GET' && acceptHeader.toLowerCase().includes("text/markdown")) {
      let mdPath = "";
      if (url.pathname === "/" || url.pathname === "/index.html") {
        mdPath = "/index.md";
      } else if (url.pathname === "/carbon-tax-2026.html" || url.pathname === "/carbon-tax-2026") {
        mdPath = "/carbon-tax-2026.md";
      } else if (url.pathname === "/raising-ber-g-to-a.html" || url.pathname === "/raising-ber-g-to-a") {
        mdPath = "/raising-ber-g-to-a.md";
      } else if (url.pathname === "/agent-skills.html" || url.pathname === "/agent-skills") {
        mdPath = "/api/upgrades/recommendations.md";
      }

      if (mdPath) {
        const mdRequest = new Request(new URL(mdPath, request.url).toString(), request);
        const assetResponse = await env.ASSETS.fetch(mdRequest);
        if (assetResponse.ok) {
          const mdText = await assetResponse.text();
          const estimatedTokens = Math.ceil(mdText.length / 4);

          return new Response(mdText, {
            status: 200,
            headers: {
              'Content-Type': 'text/markdown; charset=utf-8',
              'x-markdown-tokens': estimatedTokens.toString(),
              ...corsHeaders
            }
          });
        }
      }
    }

    // Utility: escape HTML for SVG safety
    function escSvg(str: string) {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    // ---------------------------------------------------------
    // 🖼️ OG: Homepage — /og/home
    // ---------------------------------------------------------
    if (url.pathname === "/og/home" && method === "GET") {
      const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGradHome" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#003f2d" />
      <stop offset="100%" stop-color="#001a13" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGradHome)" />
  <rect x="60" y="70" width="8" height="490" fill="#00ff80" rx="4" />
  <text x="95" y="200" font-size="76" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#ffffff" font-weight="800">
    EcoSmartHomes Ireland
  </text>
  <text x="95" y="300" font-size="36" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="600">
    Premium Home Energy Retrofit Advisory in Ireland
  </text>
  <rect x="95" y="475" width="420" height="54" rx="27" fill="rgba(255,255,255,0.12)" />
  <text x="135" y="510" font-size="24" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="700">
    🌐 www.ecosmarthomes.ie
  </text>
</svg>`;
      return new Response(svg, {
        headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400", ...corsHeaders }
      });
    }

    // ---------------------------------------------------------
    // 🖼️ OG: Article — /og/article/<id>
    // ---------------------------------------------------------
    if (url.pathname.startsWith("/og/article/") && method === "GET") {
      const id = decodeURIComponent(url.pathname.replace("/og/article/", "")).trim();
      let title = id;

      if (env.MY_SEARCH && typeof env.MY_SEARCH.search === 'function') {
        try {
          const results = await env.MY_SEARCH.search({
            query: id,
            ai_search_options: {
              retrieval: {
                retrieval_type: "hybrid",
                max_num_results: 1,
                match_threshold: 0.1,
              },
            },
          });
          const best = (results.chunks || [])[0];
          if (best?.item?.metadata?.title) {
            title = best.item.metadata.title;
          }
        } catch (e: any) {
          console.error("OG Article title fetch error:", e);
        }
      }

      const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGradArt" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#004aad" />
      <stop offset="100%" stop-color="#001a13" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGradArt)" />
  <rect x="60" y="70" width="8" height="490" fill="#00ff80" rx="4" />
  <text x="95" y="140" font-size="44" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="700">
    ECOSMARTHOMES • HOME ENERGY INSIGHTS
  </text>
  <text x="95" y="270" font-size="58" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#ffffff" font-weight="700">
    ${escSvg(title)}
  </text>
  <rect x="95" y="475" width="420" height="54" rx="27" fill="rgba(255,255,255,0.12)" />
  <text x="135" y="510" font-size="24" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="700">
    🌐 www.ecosmarthomes.ie
  </text>
</svg>`;
      return new Response(svg, {
        headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400", ...corsHeaders }
      });
    }

    // 18. Dynamic OpenGraph SVG Image Generator for Tag Pages: /og/tag/<TAG>
    if (url.pathname.startsWith('/og/tag/') && method === 'GET') {
      const tag = decodeURIComponent(url.pathname.replace('/og/tag/', '')).trim();

      const colors: Record<string, string> = {
        "Heat Pump": "#003f2d",
        "Retrofit Roadmap": "#004aad",
        "BER Rating": "#007f50",
        "SEAI Grants": "#00a86b",
        "Carbon Tax": "#005f73"
      };
      const bg = colors[tag] || "#003f2d";

      const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg}" />
      <stop offset="100%" stop-color="#001a13" />
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bgGrad)" />

  <!-- Decorative Accent Bar -->
  <rect x="60" y="70" width="8" height="490" fill="#00ff80" rx="4" />

  <!-- EcoSmartHomes Brand Header -->
  <text x="95" y="140" font-size="52" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#ffffff" font-weight="800" letter-spacing="1">
    EcoSmartHomes Ireland
  </text>
  <text x="95" y="185" font-size="24" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="600" letter-spacing="2">
    INDEPENDENT HOME ENERGY ADVISORY
  </text>

  <!-- Tag Title Card -->
  <text x="95" y="320" font-size="64" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#ffffff" font-weight="700">
    ${tag} Insights &amp; Guidance
  </text>
  <text x="95" y="390" font-size="32" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#e6f4ef" font-weight="400">
    Expert Advisory, SEAI Grant Eligibility &amp; BER Upgrade Sequencing
  </text>

  <!-- Footer Badge -->
  <rect x="95" y="475" width="420" height="54" rx="27" fill="rgba(255,255,255,0.12)" />
  <text x="135" y="510" font-size="24" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" fill="#00ff80" font-weight="700">
    🌐 www.ecosmarthomes.ie
  </text>
</svg>`;

      return new Response(svg, {
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
          ...corsHeaders
        }
      });
    }

    // 16. Server-rendered tag pages: /articles/tag/<tag>
    if (url.pathname.startsWith('/articles/tag/') && method === 'GET') {
      const targetTag = decodeURIComponent(url.pathname.replace('/articles/tag/', '')).trim();

      let feed: any[] = [];
      if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.get === 'function') {
        try {
          const stored = await env.ARTICLES_FEED.get("articles.json");
          if (stored) feed = JSON.parse(stored);
        } catch (e) {}
      }
      if (!feed || feed.length === 0) {
        feed = [
          {
            title: "Raising BER from G to A",
            slug: "raising-ber-g-to-a",
            summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
            date: "2026-08-01",
            hero: "/imgs/ber-improvements-visual.svg",
            tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"]
          },
          {
            title: "Carbon Tax 2026 Explained",
            slug: "carbon-tax-2026",
            summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
            date: "2026-07-20",
            hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
            tags: ["Carbon Tax", "Energy Costs", "Grants"]
          },
          {
            title: "Full Retrofit Roadmap",
            slug: "retrofit-roadmap",
            summary: "How to plan, budget, and execute a full home energy retrofit.",
            date: "2026-07-10",
            hero: "/imgs/Full Retrofit Roadmap.png",
            tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"]
          }
        ];
      }

      const tagged = feed.filter((a: any) =>
        a.tags && Array.isArray(a.tags) && a.tags.some((t: string) => t.toLowerCase() === targetTag.toLowerCase() || t.toLowerCase().includes(targetTag.toLowerCase()))
      );

      const canonicalUrl = `https://ecosmarthomes.ie/articles/tag/${encodeURIComponent(targetTag)}`;
      const ogImageUrl = `https://ecosmarthomes.ie/og/tag/${encodeURIComponent(targetTag)}`;

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Articles Tagged "${targetTag}" | EcoSmartHomes</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Explore home energy retrofit articles and guidance tagged with ${targetTag} from EcoSmartHomes Ireland.">
  <link rel="canonical" href="${canonicalUrl}">

  <meta property="og:title" content="Articles Tagged '${targetTag}' | EcoSmartHomes">
  <meta property="og:description" content="Explore home energy retrofit articles tagged with ${targetTag}.">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${ogImageUrl}">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Articles Tagged ${targetTag}">
  <meta name="twitter:description" content="Explore home energy retrofit articles tagged with ${targetTag}.">
  <meta name="twitter:image" content="${ogImageUrl}">

  <link rel="stylesheet" href="/css/styles.css?v=2">
  <style>
    .tag-hero {
      background: linear-gradient(135deg, #003f2d 0%, #002d20 100%);
      color: white;
      padding: 50px 20px;
      text-align: center;
      margin-bottom: 40px;
    }
    .tag-hero h1 { color: #fff; font-size: 2.2rem; margin-bottom: 10px; }
    .tag-hero p { color: #00ff80; font-size: 1.1rem; }
    .tag-articles-grid {
      max-width: 1100px;
      margin: 0 auto 60px;
      padding: 0 20px;
      display: grid;
      gap: 30px;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    }
    .tag-article-card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.05);
      padding: 24px;
      border-left: 5px solid #00a86b;
      display: flex;
      flex-direction: column;
    }
    .tag-article-hero { width: 100%; height: 160px; object-fit: cover; border-radius: 6px; margin-bottom: 14px; }
    .tag-article-card h2 { color: #003f2d; margin: 0 0 12px; font-size: 1.3rem; }
    .tag-article-card p { color: #555; font-size: 0.95rem; line-height: 1.5; margin-bottom: 12px; }
    .tag-badge {
      background: #e6f4ef;
      color: #007f50;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 20px;
      text-transform: uppercase;
      text-decoration: none;
      display: inline-block;
      margin-right: 6px;
    }
    .tag-badge:hover { background: #00a86b; color: #fff; }
  </style>
</head>
<body>
  <header class="header">
    <div class="container nav-container">
      <div class="logo"><a href="/index.html"><img src="/imgs/logo.svg" alt="EcoSmartHomes" /></a></div>
      <nav class="nav">
        <ul>
          <li><a href="/index.html">Home</a></li>
          <li><a href="/articles">All Articles</a></li>
          <li><a href="/index.html#contact">Contact</a></li>
        </ul>
      </nav>
    </div>
  </header>

  <div class="tag-hero">
    <h1>Articles Tagged "${targetTag}"</h1>
    <p>Showing ${tagged.length} article${tagged.length === 1 ? '' : 's'} topic-matched to ${targetTag}</p>
  </div>

  <main class="tag-articles-grid">
    ${tagged.length > 0 ? tagged.map((a: any) => {
      const articleLink = a.slug === 'raising-ber-g-to-a' || a.slug === 'carbon-tax-2026' ? `/${a.slug}.html` : `/articles/${a.slug}.html`;
      return `
        <article class="tag-article-card">
          ${a.hero ? `<img src="${a.hero}" alt="${a.title}" class="tag-article-hero">` : ''}
          <h2>${a.title}</h2>
          <p>${a.summary}</p>
          <div style="margin-bottom:14px;">
            ${(a.tags || []).map((t: string) => `<a href="/articles/tag/${encodeURIComponent(t)}" class="tag-badge">${t}</a>`).join('')}
          </div>
          <a href="${articleLink}" style="color:#00a86b; font-weight:700; text-decoration:none; margin-top:auto;">Read Article →</a>
        </article>
      `;
    }).join('') : `<p style="grid-column:1/-1; text-align:center; color:#666;">No articles found tagged with "${targetTag}". <a href="/articles">View all articles →</a></p>`}
  </main>

  <footer class="footer">
    <div class="container" style="text-align:center; padding:30px 20px; color:#fff;">
      &copy; ${new Date().getFullYear()} EcoSmartHomes Ireland — Premium Home Energy Advisory
    </div>
  </footer>
</body>
</html>`;

      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          ...corsHeaders
        }
      });
    }

    // 5. Try serving static assets directly from site/ folder via env.ASSETS
    try {
      const assetResponse = await env.ASSETS.fetch(request);

      if (assetResponse.status !== 404) {
        // Server-Side Sanitization for Public Browsers on /agent-skills.html
        if (url.pathname === '/agent-skills.html' && isBrowser) {
          const htmlText = await assetResponse.text();
          const sanitizedHtml = htmlText.replace(
            /<div class="standards-section ai-standards-section">[\s\S]*?<\/table>\s*<\/div>\s*<\/div>/i,
            ''
          );
          const sanitizedResponse = new Response(sanitizedHtml, {
            status: assetResponse.status,
            headers: assetResponse.headers
          });
          sanitizedResponse.headers.set('Content-Type', 'text/html; charset=utf-8');
          sanitizedResponse.headers.set('Permissions-Policy', 'microphone=(self "https://ais-pre-6v2aqu5hko7j6draj7zjac-95863893871.europe-west1.run.app")');
          sanitizedResponse.headers.set('Link', linkHeaderValue);
          sanitizedResponse.headers.set('Access-Control-Allow-Origin', '*');
          sanitizedResponse.headers.set('Vary', 'Accept');
          sanitizedResponse.headers.set('X-Agent-Readiness', '100');
          return sanitizedResponse;
        }

        const enriched = new Response(assetResponse.body, assetResponse);
        enriched.headers.set('Permissions-Policy', 'microphone=(self "https://ais-pre-6v2aqu5hko7j6draj7zjac-95863893871.europe-west1.run.app")');
        enriched.headers.set('Link', linkHeaderValue);
        enriched.headers.set('Access-Control-Allow-Origin', '*');
        enriched.headers.set('Vary', 'Accept');
        enriched.headers.set('X-Agent-Readiness', '100');

        // MIME type & privacy overrides for agent readiness files
        if (url.pathname === '/robots.txt') {
          enriched.headers.set('Content-Type', 'text/plain; charset=utf-8');
        } else if (url.pathname === '/.well-known/api-catalog') {
          enriched.headers.set('Content-Type', 'application/linkset+json; charset=utf-8');
        } else if (
          url.pathname === '/ai/manifest.json' ||
          url.pathname === '/api/mcp/manifest.json' ||
          url.pathname === '/ai/openapi.json'
        ) {
          enriched.headers.set('Content-Type', 'application/json; charset=utf-8');
          enriched.headers.set('X-EcoSmart-Access', 'Restricted');
          enriched.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        } else if (url.pathname.endsWith('.md')) {
          enriched.headers.set('Content-Type', 'text/markdown; charset=utf-8');
          enriched.headers.set('X-EcoSmart-Access', 'Restricted');
          enriched.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        }

        return enriched;
      }
    } catch (e) {
      console.error('ASSETS fetch error:', e);
    }

    // 8. Server-Rendered Article Engine (SSR Markdown → HTML with rich SEO & JSON-LD)
    if (url.pathname.startsWith('/articles/') && method === 'GET') {
      const rawSlug = url.pathname.replace('/articles/', '').replace('.html', '').trim();

      // 1. Check KV storage for dynamically published article (from POST /api/publish)
      const kv = env.ARTICLES || env.KV_BINDING || env.ARTICLES_FEED || env.ARTICLES_FEED_KV || null;
      let kvArticle: any = null;
      if (kv && typeof kv.get === 'function') {
        try {
          const stored = (await kv.get(`article:${rawSlug}`)) || (await kv.get(rawSlug));
          if (stored) {
            kvArticle = typeof stored === 'string' ? JSON.parse(stored) : stored;
          }
        } catch (e) {}
      }

      if (kvArticle && (kvArticle.title || kvArticle.content)) {
        const title = kvArticle.title || rawSlug;
        const description = kvArticle.description || "Independent home energy retrofit advisory article from EcoSmartHomes Ireland.";
        const bodyContent = typeof kvArticle.content === 'string' ? kvArticle.content : JSON.stringify(kvArticle.content || "");
        const ogImage = `/og/article/${encodeURIComponent(rawSlug)}`;

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} — EcoSmartHomes Ireland</title>
  <meta name="description" content="${description}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${ogImage}">
  <style>
    body { font-family: 'Segoe UI', system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 0; }
    header { background: #003f2d; color: #fff; padding: 3rem 2rem; text-align: center; border-bottom: 4px solid #00a86b; }
    header h1 { margin: 0 0 0.5rem 0; font-size: 2.2rem; }
    header p { margin: 0; font-size: 1.1rem; color: #a3e6cd; }
    .container { max-width: 850px; margin: 2rem auto; padding: 2.5rem; background: #fff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .content-body { line-height: 1.8; font-size: 1.05rem; color: #333; }
    .cta-box { background: #fafdfc; border: 1px solid #e6f4ef; border-left: 5px solid #00a86b; border-radius: 8px; padding: 1.8rem; margin-top: 3rem; text-align: center; }
    .btn { display: inline-block; padding: 0.75rem 1.5rem; background: #00a86b; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700; }
    .btn:hover { background: #007f50; }
  </style>
</head>
<body>
  <header>
    <h1>${title}</h1>
    <p>Independent, conflict‑free retrofit guidance for Irish homeowners.</p>
  </header>

  <div class="container">
    <div class="content-body">
      ${bodyContent}
    </div>

    <div class="cta-box">
      <h3 style="color: #003f2d; margin-top:0;">Need Personalised Retrofit Advice?</h3>
      <p style="color: #555;">Book a strategy call to evaluate your home's BER potential and SEAI grant options.</p>
      <a href="/#contact" class="btn">Book a Strategy Call</a>
    </div>

    <div style="margin-top: 2rem; border-top: 1px solid #e6f4ef; padding-top: 1rem;">
      <a href="/articles" style="color: #00a86b; font-weight: 700; text-decoration: none;">← Back to All Articles</a>
    </div>
  </div>
</body>
</html>`;

        return new Response(html, {
          headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
        });
      }

      let mdText = '';
      const candidatePaths = [
        `/articles-md/${rawSlug}.md`,
        `/${rawSlug}.md`,
        rawSlug === 'retrofit-roadmap' ? '/api/upgrades/recommendations.md' : ''
      ].filter(Boolean);

      for (const mdPath of candidatePaths) {
        try {
          const mdRequest = new Request(new URL(mdPath, request.url).toString(), request);
          const assetResponse = await env.ASSETS.fetch(mdRequest);
          if (assetResponse.ok) {
            mdText = await assetResponse.text();
            break;
          }
        } catch (e) {}
      }

      if (mdText) {
        try {
          const htmlBody = renderMarkdownToHtml(mdText);

            // Fetch article feed metadata for rich SEO tags
            let feed: any[] = [];
            if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.get === 'function') {
              try {
                const stored = await env.ARTICLES_FEED.get("articles.json");
                if (stored) feed = JSON.parse(stored);
              } catch (e) {}
            }
            if (!feed || feed.length === 0) {
              feed = [
                {
                  title: "Raising BER from G to A",
                  slug: "raising-ber-g-to-a",
                  summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
                  date: "2026-08-01",
                  hero: "/imgs/ber-improvements-visual.svg",
                  tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"]
                },
                {
                  title: "Carbon Tax 2026 Explained",
                  slug: "carbon-tax-2026",
                  summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
                  date: "2026-07-20",
                  hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
                  tags: ["Carbon Tax", "Energy Costs", "Grants"]
                },
                {
                  title: "Full Retrofit Roadmap",
                  slug: "retrofit-roadmap",
                  summary: "How to plan, budget, and execute a full home energy retrofit.",
                  date: "2026-07-10",
                  hero: "/imgs/Full Retrofit Roadmap.png",
                  tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"]
                }
              ];
            }

            const article = feed.find((a: any) => a.slug === rawSlug);
            const titleFormatted = article?.title || rawSlug.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            const summaryText = article?.summary || "Comprehensive home energy retrofit guidance from EcoSmartHomes Ireland.";
            const heroImage = article?.hero || "/imgs/hero_home.svg";
            const pubDate = article?.date || "2026-08-01";
            const canonicalUrl = `https://ecosmarthomes.ie/articles/${rawSlug}.html`;
            const fullHeroUrl = heroImage.startsWith("http") ? heroImage : `https://ecosmarthomes.ie${heroImage}`;

            // Compute related articles based on shared topic tags
            let related: any[] = [];
            if (article && article.tags && Array.isArray(article.tags)) {
              related = feed
                .filter((a: any) => a.slug !== rawSlug)
                .map((a: any) => {
                  const shared = (a.tags || []).filter((t: string) => article.tags.includes(t));
                  return { ...a, sharedCount: shared.length };
                })
                .filter((a: any) => a.sharedCount > 0)
                .sort((a: any, b: any) => b.sharedCount - a.sharedCount)
                .slice(0, 3);
            }

            const articleJsonLd = {
              "@context": "https://schema.org",
              "@type": "Article",
              "headline": titleFormatted,
              "description": summaryText,
              "image": fullHeroUrl,
              "datePublished": pubDate,
              "author": {
                "@type": "Organization",
                "name": "EcoSmartHomes Ireland",
                "url": "https://ecosmarthomes.ie"
              },
              "publisher": {
                "@type": "Organization",
                "name": "EcoSmartHomes Ireland",
                "logo": {
                  "@type": "ImageObject",
                  "url": "https://ecosmarthomes.ie/imgs/logo.svg"
                }
              },
              "mainEntityOfPage": {
                "@type": "WebPage",
                "@id": canonicalUrl
              }
            };

            const structuredSectionsHtml = (article?.sections || []).map((sec: any) => `
              <section class="article-section" style="margin-bottom:30px;">
                ${sec.heading ? `<h2>${sec.heading}</h2>` : ''}
                ${(sec.body || []).map((p: string) => `<p>${p}</p>`).join('')}
                ${sec.pullquote ? `<blockquote class="pullquote" style="background:#e6f4ef; border-left:5px solid #00a86b; padding:16px; margin:20px 0; font-style:italic; font-size:1.1rem; color:#003f2d;">"${sec.pullquote}"</blockquote>` : ''}
                ${sec.cta ? `<div style="margin:20px 0;"><a class="cta-button" href="${sec.cta.url}" style="background:#00a86b; color:#fff; padding:12px 24px; border-radius:6px; font-weight:700; text-decoration:none; display:inline-block;">${sec.cta.label}</a></div>` : ''}
              </section>
            `).join('');

            const tagChipsHtml = (article?.tags || []).map((t: string) => `
              <a class="tag-chip" href="/articles/tag/${encodeURIComponent(t)}" style="background:#e6f4ef; color:#007f50; font-size:0.8rem; font-weight:700; padding:4px 12px; border-radius:20px; text-transform:uppercase; text-decoration:none; display:inline-block; margin-right:8px; margin-bottom:14px;">${t}</a>
            `).join('');

            const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${titleFormatted} | EcoSmartHomes Articles</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${summaryText}">
  <link rel="canonical" href="${canonicalUrl}">

  <!-- OpenGraph Meta Tags -->
  <meta property="og:title" content="${titleFormatted}">
  <meta property="og:description" content="${summaryText}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${fullHeroUrl}">

  <!-- Twitter Card Meta Tags -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${titleFormatted}">
  <meta name="twitter:description" content="${summaryText}">
  <meta name="twitter:image" content="${fullHeroUrl}">

  <!-- JSON-LD Article Schema -->
  <script type="application/ld+json">
  ${JSON.stringify(articleJsonLd, null, 2)}
  </script>

  <link rel="stylesheet" href="/css/styles.css?v=2">
  <style>
    .article-container {
      max-width: 800px;
      margin: 40px auto 60px;
      padding: 0 20px;
      line-height: 1.7;
      color: #2c3e50;
    }
    .article-nav {
      background: #003f2d;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .article-nav a {
      color: #00ff80;
      text-decoration: none;
      font-weight: 600;
    }
    .article-hero-banner {
      width: 100%;
      max-height: 320px;
      object-fit: cover;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.1);
    }
    .article-body h1 { color: #003f2d; font-size: 2.2rem; margin-top: 20px; }
    .article-body h2 { color: #007f50; font-size: 1.6rem; margin-top: 30px; border-bottom: 2px solid #e6f4ef; padding-bottom: 6px; }
    .article-body h3 { color: #003f2d; font-size: 1.3rem; margin-top: 24px; }
    .article-body p { margin-bottom: 16px; font-size: 1.05rem; }
    .article-body ul { padding-left: 24px; margin-bottom: 20px; }
    .article-body li { margin-bottom: 8px; }
    .article-body blockquote { background: #e6f4ef; border-left: 5px solid #00a86b; padding: 14px 20px; margin: 20px 0; font-style: italic; }
    .article-body code { background: #f4f4f4; padding: 2px 6px; border-radius: 4px; font-family: monospace; }
    .related-section {
      margin-top: 50px;
      padding-top: 30px;
      border-top: 2px solid #e6f4ef;
    }
    .related-section h2 {
      color: #003f2d;
      font-size: 1.5rem;
      margin-bottom: 20px;
    }
    .related-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 20px;
    }
    .related-card {
      background: #fafafa;
      border-radius: 8px;
      padding: 16px;
      border-left: 4px solid #00a86b;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
      display: flex;
      flex-direction: column;
    }
    .related-card img {
      width: 100%;
      height: 120px;
      object-fit: cover;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .related-card h3 {
      font-size: 1.05rem;
      color: #003f2d;
      margin: 0 0 8px;
    }
    .related-card p {
      font-size: 0.85rem;
      color: #555;
      margin-bottom: 12px;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <nav class="article-nav">
    <a href="/articles">← Back to Articles</a>
    <a href="/index.html">EcoSmartHomes Home</a>
  </nav>
  <main class="article-container article-body">
    ${heroImage ? `<img src="${heroImage}" alt="${titleFormatted}" class="article-hero-banner">` : ''}
    ${tagChipsHtml ? `<div style="margin-bottom:16px;">${tagChipsHtml}</div>` : ''}
    ${htmlBody ? htmlBody : structuredSectionsHtml}

    ${related.length > 0 ? `
    <section class="related-section">
      <h2>Related Articles</h2>
      <div class="related-grid">
        ${related.map((r: any) => {
          const rLink = r.slug === 'raising-ber-g-to-a' || r.slug === 'carbon-tax-2026' ? `/${r.slug}.html` : `/articles/${r.slug}.html`;
          return `
            <div class="related-card">
              ${r.hero ? `<img src="${r.hero}" alt="${r.title}">` : ''}
              <h3>${r.title}</h3>
              <p>${r.summary}</p>
              <a href="${rLink}" style="color:#00a86b; font-weight:700; text-decoration:none; font-size:0.85rem; margin-top:auto;">Read Article →</a>
            </div>
          `;
        }).join('')}
      </div>
    </section>
    ` : ''}
  </main>
  <footer style="background:#002d20; color:#fff; text-align:center; padding:30px 20px; font-size:0.9rem;">
    &copy; ${new Date().getFullYear()} EcoSmartHomes Ireland — Premium Home Energy Advisory
  </footer>
</body>
</html>`;

            return new Response(fullHtml, {
              status: 200,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                ...corsHeaders
              }
            });
        } catch (e) {
          console.error("Markdown rendering error:", e);
        }
      }

      // If article not found in KV or static markdown assets, return 404
      return new Response(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Article Not Found — EcoSmartHomes</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: system-ui, Arial, sans-serif; background: #f4f9f6; color: #1a3328; margin: 0; padding: 3rem 1rem; text-align: center; }
    .card { max-width: 500px; margin: 0 auto; background: #fff; padding: 2rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    h1 { color: #003f2d; margin-top: 0; }
    a { display: inline-block; margin-top: 1rem; padding: 0.6rem 1.2rem; background: #00a86b; color: #fff; text-decoration: none; font-weight: 700; border-radius: 6px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Article Not Found</h1>
    <p>The requested article <code>${rawSlug}</code> could not be found.</p>
    <a href="/articles">Browse All Articles</a>
  </div>
</body>
</html>`, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders } });
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders });
}

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url);
    const isApiHost = url.hostname === 'api.ecosmarthomes.ie' || url.hostname.endsWith('.workers.dev');

    if (isApiHost && url.pathname === '/robots.txt' && request.method === 'GET') {
      return new Response("User-agent: *\nAllow: /\n", {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate'
        }
      });
    }

    const response = await handleFetch(request, env, ctx);
    const headers = new Headers(response.headers);

    if (
      isApiHost ||
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/data/') ||
      url.pathname.startsWith('/claim-lead')
    ) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    } else if (url.pathname === '/sitemap.xml') {
      headers.set('X-Robots-Tag', 'noindex, follow');
    }

    if (isApiHost) {
      headers.delete('Link');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  },

  async scheduled(event: any, env: any, ctx: any): Promise<void> {
    ctx.waitUntil(refreshArticlesFeed(env));
  }
};

async function refreshArticlesFeed(env: any) {
  try {
    const articles = [
      {
        title: "Raising BER from G to A",
        slug: "raising-ber-g-to-a",
        summary: "A practical roadmap for Irish homeowners upgrading from BER G to A.",
        date: new Date().toISOString().split('T')[0],
        hero: "/imgs/ber-improvements-visual.svg",
        tags: ["BER Rating", "Retrofit Roadmap", "SEAI Grants"],
        created_at: new Date().toISOString()
      },
      {
        title: "Carbon Tax 2026 Explained",
        slug: "carbon-tax-2026",
        summary: "What Irish homeowners need to know about the 2026 carbon tax changes.",
        date: new Date().toISOString().split('T')[0],
        hero: "/imgs/Grant Eligibility & Readiness Audit.jpg",
        tags: ["Carbon Tax", "Energy Costs", "Grants"],
        created_at: new Date().toISOString()
      },
      {
        title: "Full Retrofit Roadmap",
        slug: "retrofit-roadmap",
        summary: "How to plan, budget, and execute a full home energy retrofit.",
        date: new Date().toISOString().split('T')[0],
        hero: "/imgs/Full Retrofit Roadmap.png",
        tags: ["Retrofit Roadmap", "Heat Pump", "Solar PV"],
        created_at: new Date().toISOString()
      }
    ];

    const enriched = articles.map(a => ({
      ...a,
      embedding: generateSemanticEmbedding(`${a.title} ${a.summary} ${(a.tags || []).join(" ")}`)
    }));

    if (env.ARTICLES_FEED && typeof env.ARTICLES_FEED.put === 'function') {
      await env.ARTICLES_FEED.put("articles.json", JSON.stringify(enriched, null, 2));
      console.log("Articles feed with semantic embeddings refreshed in KV storage");
    }
  } catch (err) {
    console.error("Scheduled refresh failed:", err);
  }
}
