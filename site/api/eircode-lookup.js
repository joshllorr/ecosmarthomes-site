/**
 * /api/eircode-lookup.js
 * Vercel Serverless Function: Official 139-Key Irish Eircode Validation & Live Address Lookup
 * Supports optional AUTOADDRESS_API_KEY / GOOGLE_MAPS_API_KEY with strict free OSM/Photon fallback.
 * Never returns mismatched Eircodes or fabricated street addresses.
 */

export const ROUTING_KEYS = {
  // A
  A41: { town: 'Ballyboughal', county: 'Dublin' },
  A42: { town: 'Garristown', county: 'Dublin' },
  A45: { town: 'Oldtown', county: 'Dublin' },
  A63: { town: 'Greystones / Delgany', county: 'Wicklow' },
  A67: { town: 'Wicklow / Rathnew', county: 'Wicklow' },
  A75: { town: 'Castleblayney / Ballybay', county: 'Monaghan' },
  A81: { town: 'Carrickmacross', county: 'Monaghan' },
  A82: { town: 'Kells / Virginia', county: 'Meath' },
  A83: { town: 'Enfield / Summerhill', county: 'Meath' },
  A84: { town: 'Ashbourne', county: 'Meath' },
  A85: { town: 'Dunshaughlin / Ratoath', county: 'Meath' },
  A86: { town: 'Dunboyne', county: 'Meath' },
  A91: { town: 'Dundalk', county: 'Louth' },
  A92: { town: 'Drogheda / Ardee', county: 'Louth' },
  A94: { town: 'Blackrock / Booterstown', county: 'Dublin' },
  A96: { town: 'Glenageary / Dún Laoghaire', county: 'Dublin' },
  A98: { town: 'Bray', county: 'Wicklow' },
  // C
  C15: { town: 'Navan', county: 'Meath' },
  // D
  D01: { town: 'Dublin 1', county: 'Dublin' },
  D02: { town: 'Dublin 2', county: 'Dublin' },
  D03: { town: 'Dublin 3', county: 'Dublin' },
  D04: { town: 'Dublin 4', county: 'Dublin' },
  D05: { town: 'Dublin 5', county: 'Dublin' },
  D06: { town: 'Dublin 6', county: 'Dublin' },
  D07: { town: 'Dublin 7', county: 'Dublin' },
  D08: { town: 'Dublin 8', county: 'Dublin' },
  D09: { town: 'Dublin 9', county: 'Dublin' },
  D10: { town: 'Dublin 10', county: 'Dublin' },
  D11: { town: 'Dublin 11', county: 'Dublin' },
  D12: { town: 'Dublin 12', county: 'Dublin' },
  D13: { town: 'Dublin 13', county: 'Dublin' },
  D14: { town: 'Dublin 14', county: 'Dublin' },
  D15: { town: 'Dublin 15', county: 'Dublin' },
  D16: { town: 'Dublin 16', county: 'Dublin' },
  D17: { town: 'Dublin 17', county: 'Dublin' },
  D18: { town: 'Dublin 18', county: 'Dublin' },
  D20: { town: 'Dublin 20', county: 'Dublin' },
  D22: { town: 'Dublin 22', county: 'Dublin' },
  D24: { town: 'Dublin 24', county: 'Dublin' },
  D6W: { town: 'Dublin 6W', county: 'Dublin' },
  // E
  E21: { town: 'Cahir', county: 'Tipperary' },
  E25: { town: 'Cashel', county: 'Tipperary' },
  E32: { town: 'Carrick-on-Suir', county: 'Tipperary' },
  E34: { town: 'Tipperary', county: 'Tipperary' },
  E41: { town: 'Thurles', county: 'Tipperary' },
  E45: { town: 'Nenagh', county: 'Tipperary' },
  E53: { town: 'Roscrea', county: 'Tipperary' },
  E91: { town: 'Clonmel', county: 'Tipperary' },
  // F
  F12: { town: 'Claremorris', county: 'Mayo' },
  F23: { town: 'Castlebar', county: 'Mayo' },
  F26: { town: 'Ballina', county: 'Mayo' },
  F28: { town: 'Westport', county: 'Mayo' },
  F31: { town: 'Ballinrobe', county: 'Mayo' },
  F35: { town: 'Ballyhaunis', county: 'Mayo' },
  F42: { town: 'Roscommon', county: 'Roscommon' },
  F45: { town: 'Castlerea', county: 'Roscommon' },
  F52: { town: 'Boyle', county: 'Roscommon' },
  F56: { town: 'Ballymote', county: 'Sligo' },
  F91: { town: 'Sligo', county: 'Sligo' },
  F92: { town: 'Letterkenny', county: 'Donegal' },
  F93: { town: 'Lifford', county: 'Donegal' },
  F94: { town: 'Donegal', county: 'Donegal' },
  // H
  H12: { town: 'Cavan', county: 'Cavan' },
  H14: { town: 'Belturbet', county: 'Cavan' },
  H16: { town: 'Cootehill', county: 'Cavan' },
  H18: { town: 'Monaghan', county: 'Monaghan' },
  H23: { town: 'Clones', county: 'Monaghan' },
  H53: { town: 'Ballinasloe', county: 'Galway' },
  H54: { town: 'Tuam', county: 'Galway' },
  H62: { town: 'Loughrea', county: 'Galway' },
  H65: { town: 'Athenry', county: 'Galway' },
  H71: { town: 'Clifden', county: 'Galway' },
  H91: { town: 'Galway', county: 'Galway' },
  // K
  K32: { town: 'Balbriggan', county: 'Dublin' },
  K34: { town: 'Skerries', county: 'Dublin' },
  K36: { town: 'Malahide', county: 'Dublin' },
  K45: { town: 'Lusk', county: 'Dublin' },
  K56: { town: 'Rush', county: 'Dublin' },
  K67: { town: 'Swords', county: 'Dublin' },
  K78: { town: 'Lucan', county: 'Dublin' },
  // N
  N37: { town: 'Athlone', county: 'Westmeath' },
  N39: { town: 'Longford', county: 'Longford' },
  N41: { town: 'Carrick-on-Shannon', county: 'Leitrim' },
  N91: { town: 'Mullingar', county: 'Westmeath' },
  // P
  P12: { town: 'Macroom', county: 'Cork' },
  P14: { town: 'Crookstown', county: 'Cork' },
  P17: { town: 'Kinsale', county: 'Cork' },
  P24: { town: 'Cobh', county: 'Cork' },
  P25: { town: 'Midleton', county: 'Cork' },
  P31: { town: 'Ballincollig', county: 'Cork' },
  P32: { town: 'Donoughmore', county: 'Cork' },
  P36: { town: 'Youghal', county: 'Cork' },
  P43: { town: 'Carrigaline', county: 'Cork' },
  P47: { town: 'Dunmanway', county: 'Cork' },
  P51: { town: 'Mallow', county: 'Cork' },
  P56: { town: 'Charleville', county: 'Cork' },
  P61: { town: 'Fermoy', county: 'Cork' },
  P67: { town: 'Mitchelstown', county: 'Cork' },
  P72: { town: 'Bandon', county: 'Cork' },
  P75: { town: 'Bantry', county: 'Cork' },
  P81: { town: 'Skibbereen', county: 'Cork' },
  P85: { town: 'Clonakilty', county: 'Cork' },
  // R
  R14: { town: 'Athy', county: 'Kildare' },
  R21: { town: 'Muine Bheag', county: 'Carlow' },
  R32: { town: 'Portlaoise', county: 'Laois' },
  R35: { town: 'Tullamore', county: 'Offaly' },
  R42: { town: 'Birr', county: 'Offaly' },
  R45: { town: 'Edenderry', county: 'Offaly' },
  R51: { town: 'Kildare', county: 'Kildare' },
  R56: { town: 'Curragh Camp', county: 'Kildare' },
  R93: { town: 'Carlow', county: 'Carlow' },
  R95: { town: 'Kilkenny', county: 'Kilkenny' },
  // T
  T12: { town: 'Cork City South & Centre', county: 'Cork' },
  T23: { town: 'Cork City North', county: 'Cork' },
  T34: { town: 'Whitechurch', county: 'Cork' },
  T45: { town: 'Little Island / Glanmire', county: 'Cork' },
  T56: { town: 'Watergrasshill', county: 'Cork' },
  // V
  V14: { town: 'Shannon', county: 'Clare' },
  V15: { town: 'Kilrush', county: 'Clare' },
  V23: { town: 'Caherciveen', county: 'Kerry' },
  V31: { town: 'Listowel', county: 'Kerry' },
  V35: { town: 'Kilmallock', county: 'Limerick' },
  V42: { town: 'Newcastle West', county: 'Limerick' },
  V92: { town: 'Tralee', county: 'Kerry' },
  V93: { town: 'Killarney', county: 'Kerry' },
  V94: { town: 'Limerick', county: 'Limerick' },
  V95: { town: 'Ennis', county: 'Clare' },
  // W
  W12: { town: 'Newbridge', county: 'Kildare' },
  W23: { town: 'Maynooth / Celbridge / Leixlip', county: 'Kildare' },
  W34: { town: 'Monasterevin', county: 'Kildare' },
  W91: { town: 'Naas', county: 'Kildare' },
  // X
  X35: { town: 'Dungarvan', county: 'Waterford' },
  X42: { town: 'Kilmacthomas', county: 'Waterford' },
  X91: { town: 'Waterford', county: 'Waterford' },
  // Y
  Y14: { town: 'Arklow', county: 'Wicklow' },
  Y21: { town: 'Enniscorthy', county: 'Wexford' },
  Y25: { town: 'Gorey', county: 'Wexford' },
  Y34: { town: 'New Ross', county: 'Wexford' },
  Y35: { town: 'Wexford', county: 'Wexford' }
};

const EIRCODE_STRICT_RE = /^(D6W|[AC-FHKNPRTV-Y][0-9]{2})([0-9AC-FHKNPRTV-Y]{4})$/;
const EIRCODE_LIKE_RE = /^[A-Z][0-9A-Z]{2}[0-9A-Z]{4}$/;
const DISALLOWED_CHARS_RE = /[BGIJLMOQSUZ]/;
const USER_AGENT = 'EcoSmartHomes-Ireland/1.0 (https://www.ecosmarthomes.ie)';

function cleanPostcode(raw) {
  return String(raw || '').toUpperCase().replace(/[\s-]+/g, '').trim();
}

export function parseEircode(raw) {
  const clean = cleanPostcode(raw);
  if (!clean) return { valid: false, looksLikeEircode: false, reason: '' };

  const match = clean.match(EIRCODE_STRICT_RE);
  if (match) {
    const routingKey = match[1];
    const uniqueId = match[2];
    const routing = ROUTING_KEYS[routingKey];
    if (routing) {
      return {
        valid: true,
        clean,
        formatted: `${routingKey} ${uniqueId}`,
        routingKey,
        uniqueId,
        routing
      };
    }
    return {
      valid: false,
      looksLikeEircode: true,
      clean,
      reason: `"${routingKey}" is not an official An Post Eircode routing key. Check the first 3 characters or search by street address.`
    };
  }

  if (clean.length === 7 && EIRCODE_LIKE_RE.test(clean)) {
    const badChars = [...new Set(clean.split('').filter(ch => DISALLOWED_CHARS_RE.test(ch)))];
    if (badChars.length > 0) {
      return {
        valid: false,
        looksLikeEircode: true,
        clean,
        reason: `Irish Eircodes never contain the letter${badChars.length > 1 ? 's' : ''} ${badChars.join(', ')}. Check for typos (e.g. 0 vs O, 1 vs I) or search by street address.`
      };
    }
    return {
      valid: false,
      looksLikeEircode: true,
      clean,
      reason: `"${raw}" does not match the official Irish Eircode format (e.g. V94 HN2T or D02 X285). Try searching by street address instead.`
    };
  }

  return { valid: false, looksLikeEircode: false, clean, reason: '' };
}

function stripCountyPrefix(county) {
  return String(county || '').replace(/^County\s+/i, '').replace(/^Co\.?\s+/i, '').trim();
}

function buildStreetFromOsm(addr, fallbackName) {
  if (!addr) return '';
  const houseRoad = [addr.house_number, addr.road || addr.pedestrian || addr.footway].filter(Boolean).join(' ').trim();
  if (houseRoad) return houseRoad;
  if (addr.building && addr.residential) return `${addr.building}, ${addr.residential}`;
  if (addr.amenity && addr.residential) return `${addr.amenity}, ${addr.residential}`;
  if (addr.residential) return addr.residential;
  if (addr.building) return addr.building;
  if (addr.estate) return addr.estate;
  if (addr.amenity) return addr.amenity;
  if (fallbackName && !EIRCODE_STRICT_RE.test(cleanPostcode(fallbackName))) {
    const parts = String(fallbackName).split(',').map(s => s.trim()).filter(Boolean);
    if (parts[0] && !/^(County\s|Éire|Ireland)/i.test(parts[0])) {
      return parts[0];
    }
  }
  return '';
}

function hasSpecificStreet(addr) {
  if (!addr) return false;
  return Boolean(
    addr.house_number ||
    addr.road ||
    addr.residential ||
    addr.pedestrian ||
    addr.building ||
    addr.amenity ||
    addr.estate
  );
}

function formatOsmHit(hit, routingFallback) {
  const addr = hit.address || {};
  const rawPostcode = cleanPostcode(addr.postcode);
  const parsedPc = rawPostcode ? parseEircode(rawPostcode) : { valid: false };
  const eircode = parsedPc.valid ? parsedPc.formatted : '';
  const routingKey = parsedPc.valid ? parsedPc.routingKey : (routingFallback?.routingKey || '');

  const locality = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || '';
  const cityOrTown = addr.city || addr.town || addr.village || (routingFallback?.town) || '';
  const county = stripCountyPrefix(addr.county) || (routingFallback?.county) || '';
  const street = buildStreetFromOsm(addr, hit.name);

  const addressParts = [];
  if (street) addressParts.push(street);
  if (locality && locality.toLowerCase() !== street.toLowerCase()) addressParts.push(locality);
  if (cityOrTown && !addressParts.some(p => p.toLowerCase() === cityOrTown.toLowerCase())) {
    addressParts.push(cityOrTown);
  }

  return {
    address: addressParts.join(', ') || (hit.display_name ? hit.display_name.split(',').slice(0, 3).join(', ').trim() : ''),
    street,
    locality,
    town: cityOrTown || locality || county,
    county,
    eircode,
    routingKey,
    lat: hit.lat ? parseFloat(hit.lat) : null,
    lng: hit.lon ? parseFloat(hit.lon) : null,
    hasStreet: hasSpecificStreet(addr),
    rawPostcode
  };
}

async function fetchJsonWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryAutoaddress(parsed) {
  const key = process.env.AUTOADDRESS_API_KEY;
  if (!key) return null;

  const url = `https://api.autoaddress.ie/2.0/findaddress?key=${encodeURIComponent(key)}&address=${encodeURIComponent(parsed.formatted)}&vanityMode=true&addressProfileName=Postal`;
  const data = await fetchJsonWithTimeout(url, { headers: { Accept: 'application/json' } }, 4000);
  if (!data || !data.postcode) return null;

  if (cleanPostcode(data.postcode) !== parsed.clean) return null;

  const lines = Array.isArray(data.reformattedAddress)
    ? data.reformattedAddress.map(l => String(l || '').trim()).filter(Boolean)
    : [];
  const address = lines.join(', ') || `${parsed.routing.town} (${parsed.routingKey} Routing Area)`;
  const county = stripCountyPrefix(data.reformattedAddress?.[lines.length - 1] || parsed.routing.county) || parsed.routing.county;

  return {
    ok: true,
    matchType: 'exact',
    provider: 'autoaddress',
    exactAddressFound: lines.length > 0,
    eircode: parsed.formatted,
    routingKey: parsed.routingKey,
    address,
    town: parsed.routing.town,
    county,
    lat: data.geographicAddress?.location?.latitude ?? null,
    lng: data.geographicAddress?.location?.longitude ?? null
  };
}

async function tryGoogleGeocoding(parsed) {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(parsed.formatted)}&components=country:IE&key=${encodeURIComponent(key)}`;
  const data = await fetchJsonWithTimeout(url, { headers: { Accept: 'application/json' } }, 4000);
  if (!data || data.status !== 'OK' || !Array.isArray(data.results)) return null;

  const exactHit = data.results.find(result => {
    const pc = (result.address_components || []).find(c => Array.isArray(c.types) && c.types.includes('postal_code'));
    return pc && cleanPostcode(pc.long_name || pc.short_name) === parsed.clean;
  });
  if (!exactHit) return null;

  const getComp = (type) => {
    const c = (exactHit.address_components || []).find(x => Array.isArray(x.types) && x.types.includes(type));
    return c ? c.long_name : '';
  };

  let address = String(exactHit.formatted_address || '')
    .replace(/,\s*Ireland$/i, '')
    .replace(new RegExp(',?\\s*' + parsed.routingKey + '\\s*' + parsed.uniqueId + '\\b', 'i'), '')
    .replace(/,\s*$/, '')
    .trim();

  const town = getComp('locality') || getComp('postal_town') || getComp('sublocality') || parsed.routing.town;
  const county = stripCountyPrefix(getComp('administrative_area_level_1') || parsed.routing.county) || parsed.routing.county;

  if (!address) {
    address = [getComp('street_number'), getComp('route'), town].filter(Boolean).join(', ');
  }

  return {
    ok: true,
    matchType: 'exact',
    provider: 'google',
    exactAddressFound: Boolean(address),
    eircode: parsed.formatted,
    routingKey: parsed.routingKey,
    address: address || `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
    town,
    county,
    lat: exactHit.geometry?.location?.lat ?? null,
    lng: exactHit.geometry?.location?.lng ?? null
  };
}

async function tryNominatimExactEircode(parsed) {
  const url = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(parsed.formatted)}&countrycodes=ie&format=jsonv2&addressdetails=1&limit=3`;
  const results = await fetchJsonWithTimeout(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, 4500);
  if (!Array.isArray(results) || results.length === 0) return null;

  // STRICT RULE: Only accept a result whose normalized postcode EXACTLY matches the requested Eircode.
  const exactHits = results.filter(hit => cleanPostcode(hit?.address?.postcode) === parsed.clean);
  if (exactHits.length === 0) return null;

  const formatted = exactHits.map(hit => formatOsmHit(hit, {
    routingKey: parsed.routingKey,
    town: parsed.routing.town,
    county: parsed.routing.county
  }));

  const best = formatted.find(h => h.hasStreet) || formatted[0];
  if (best.hasStreet && best.address) {
    return {
      ok: true,
      matchType: 'exact',
      provider: 'osm',
      exactAddressFound: true,
      eircode: parsed.formatted,
      routingKey: parsed.routingKey,
      address: best.address,
      town: best.town || parsed.routing.town,
      county: best.county || parsed.routing.county,
      lat: best.lat,
      lng: best.lng
    };
  }

  const localityLabel = best.locality || best.town || parsed.routing.town;
  return {
    ok: true,
    matchType: 'locality',
    provider: 'osm',
    exactAddressFound: false,
    eircode: parsed.formatted,
    routingKey: parsed.routingKey,
    address: `${localityLabel} (${parsed.routingKey} Routing Area)`,
    town: best.town || parsed.routing.town,
    county: best.county || parsed.routing.county,
    lat: best.lat,
    lng: best.lng,
    note: 'Eircode verified in Irish postal district. Confirm your street address below to lock your exact property dossier.'
  };
}

function buildRoutingFallback(parsed) {
  return {
    ok: true,
    matchType: 'routing_area',
    provider: 'eircode-routing',
    exactAddressFound: false,
    eircode: parsed.formatted,
    routingKey: parsed.routingKey,
    address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
    town: parsed.routing.town,
    county: parsed.routing.county,
    lat: null,
    lng: null,
    note: 'Official An Post routing district verified. Confirm your street address below to lock your exact property dossier.'
  };
}

async function resolveAddressText(query, countyHint) {
  const fullQuery = countyHint && !query.toLowerCase().includes(countyHint.toLowerCase())
    ? `${query}, ${countyHint}`
    : query;
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fullQuery)}&countrycodes=ie&format=jsonv2&addressdetails=1&limit=5`;
  const results = await fetchJsonWithTimeout(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, 4500);
  if (!Array.isArray(results) || results.length === 0) {
    return {
      ok: false,
      errorCode: 'NOT_FOUND',
      message: `No Irish address found for "${query}". Try adding a town or county, or enter a valid Eircode (e.g. V94 HN2T).`
    };
  }

  const seen = new Set();
  const candidates = [];
  for (const hit of results) {
    if (hit?.address?.country_code && hit.address.country_code.toLowerCase() !== 'ie') continue;
    const item = formatOsmHit(hit, null);
    if (!item.address) continue;
    const dedupeKey = `${item.address.toLowerCase()}|${item.county.toLowerCase()}|${item.eircode}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    candidates.push(item);
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      errorCode: 'NOT_FOUND',
      message: `No Irish address found for "${query}". Try adding a town or county, or enter a valid Eircode.`
    };
  }

  const best = candidates[0];
  return {
    ok: true,
    matchType: 'address',
    provider: 'osm',
    exactAddressFound: Boolean(best.hasStreet),
    eircode: best.eircode,
    routingKey: best.routingKey,
    address: best.address,
    town: best.town || best.locality || best.county,
    county: best.county || 'Ireland',
    lat: best.lat,
    lng: best.lng,
    candidates: candidates.slice(0, 5)
  };
}

async function suggestQuery(rawQuery, countyHint) {
  const trimmed = String(rawQuery || '').trim();
  if (trimmed.length < 2) return { ok: true, suggestions: [] };

  const parsed = parseEircode(trimmed);
  if (parsed.valid) {
    const suggestions = [];
    const osmHit = await tryNominatimExactEircode(parsed);
    if (osmHit && osmHit.exactAddressFound) {
      suggestions.push({
        eircode: osmHit.eircode,
        routingKey: osmHit.routingKey,
        address: osmHit.address,
        town: osmHit.town,
        county: osmHit.county,
        matchType: 'exact',
        exactAddressFound: true,
        badge: 'EXACT'
      });
    }
    suggestions.push({
      eircode: parsed.formatted,
      routingKey: parsed.routingKey,
      address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
      town: parsed.routing.town,
      county: parsed.routing.county,
      matchType: 'routing_area',
      exactAddressFound: false,
      badge: 'EIRCODE'
    });
    return { ok: true, suggestions };
  }

  const compactUpper = cleanPostcode(trimmed);
  if (compactUpper.length >= 2 && compactUpper.length <= 3 && /^[A-Z0-9]+$/.test(compactUpper)) {
    const areaMatches = Object.entries(ROUTING_KEYS)
      .filter(([rk]) => rk.startsWith(compactUpper))
      .slice(0, 6)
      .map(([rk, info]) => ({
        eircode: '',
        routingKey: rk,
        address: `${info.town} (${rk} Routing Area)`,
        town: info.town,
        county: info.county,
        matchType: 'routing_key',
        exactAddressFound: false,
        badge: 'AREA'
      }));
    if (areaMatches.length > 0) {
      return { ok: true, suggestions: areaMatches };
    }
  }

  if (trimmed.length < 3) return { ok: true, suggestions: [] };

  const photonQuery = countyHint && !trimmed.toLowerCase().includes(countyHint.toLowerCase())
    ? `${trimmed}, ${countyHint}`
    : trimmed;
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(photonQuery)}&limit=8&bbox=-10.7,51.3,-5.3,55.5&lang=en`;
  const data = await fetchJsonWithTimeout(photonUrl, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, 3500);

  if (!data || !Array.isArray(data.features)) {
    return { ok: true, suggestions: [] };
  }

  const seen = new Set();
  const suggestions = [];

  for (const feat of data.features) {
    const props = feat?.properties;
    if (!props || props.countrycode !== 'IE') continue;

    const county = stripCountyPrefix(props.county || props.state);
    if (countyHint && county && !county.toLowerCase().includes(stripCountyPrefix(countyHint).toLowerCase())) {
      continue;
    }

    const namePart = [props.housenumber, props.street || props.name].filter(Boolean).join(' ').trim();
    const cleanName = namePart && !EIRCODE_STRICT_RE.test(cleanPostcode(namePart)) ? namePart : '';
    const locality = props.locality || props.district || '';
    const city = props.city || '';

    const parts = [];
    if (cleanName) parts.push(cleanName);
    if (locality && !/ED$/i.test(locality) && locality.toLowerCase() !== cleanName.toLowerCase()) parts.push(locality);
    if (city && !/^The Municipal District/i.test(city) && !parts.some(p => p.toLowerCase() === city.toLowerCase())) {
      parts.push(city);
    }

    const address = parts.join(', ');
    if (!address) continue;

    const pcParsed = props.postcode ? parseEircode(props.postcode) : { valid: false };
    const eircode = pcParsed.valid ? pcParsed.formatted : '';
    const routingKey = pcParsed.valid ? pcParsed.routingKey : '';

    const dedupeKey = `${address.toLowerCase()}|${county.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    suggestions.push({
      eircode,
      routingKey,
      address,
      town: city || (locality && !/ED$/i.test(locality) ? locality : '') || county,
      county: county || 'Ireland',
      matchType: 'address',
      exactAddressFound: Boolean(props.housenumber || props.street || props.osm_value === 'residential'),
      badge: 'ADDRESS'
    });

    if (suggestions.length >= 6) break;
  }

  return { ok: true, suggestions };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, errorCode: 'METHOD_NOT_ALLOWED', message: 'Method not allowed. Use GET.' });
  }

  const rawQuery = String(req.query?.q || '').trim();
  const mode = String(req.query?.mode || 'resolve').toLowerCase();
  const countyHint = stripCountyPrefix(req.query?.county || '');

  if (!rawQuery) {
    return res.status(400).json({ ok: false, errorCode: 'EMPTY_QUERY', message: 'Query parameter q is required.' });
  }

  if (rawQuery.length > 200) {
    return res.status(400).json({ ok: false, errorCode: 'QUERY_TOO_LONG', message: 'Query is too long.' });
  }

  try {
    if (mode === 'suggest') {
      const payload = await suggestQuery(rawQuery, countyHint);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(200).json(payload);
    }

    // mode === 'resolve'
    const parsed = parseEircode(rawQuery);
    if (parsed.valid) {
      const result =
        (await tryAutoaddress(parsed)) ||
        (await tryGoogleGeocoding(parsed)) ||
        (await tryNominatimExactEircode(parsed)) ||
        buildRoutingFallback(parsed);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(200).json(result);
    }

    if (parsed.looksLikeEircode) {
      return res.status(200).json({
        ok: false,
        errorCode: 'INVALID_EIRCODE',
        message: parsed.reason
      });
    }

    const compactUpper = cleanPostcode(rawQuery);
    if (compactUpper.length === 3 && ROUTING_KEYS[compactUpper]) {
      const info = ROUTING_KEYS[compactUpper];
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(200).json({
        ok: true,
        matchType: 'routing_key',
        provider: 'eircode-routing',
        exactAddressFound: false,
        eircode: '',
        routingKey: compactUpper,
        address: `${info.town} (${compactUpper} Routing Area)`,
        town: info.town,
        county: info.county,
        note: `Showing the official An Post ${compactUpper} routing district. Enter your street address or full 7-character Eircode to lock your property dossier.`
      });
    }

    const addrResult = await resolveAddressText(rawQuery, countyHint);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).json(addrResult);
  } catch (err) {
    console.error('Eircode lookup error:', err);
    return res.status(500).json({
      ok: false,
      errorCode: 'LOOKUP_ERROR',
      message: 'Address lookup is temporarily unavailable. Please try again or select your house type below.'
    });
  }
}
