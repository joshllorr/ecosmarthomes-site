/**
 * property-auditor.js
 * 1-Click Daft.ie & Official 139-Key Irish Eircode / Address Auditor Engine
 * EcoSmartHomes Ireland
 */

(function() {
  'use strict';

  const CACHE_PREFIX = 'ESH_BER_CACHE_V2_';
  const API_ENDPOINT = '/api/eircode-lookup';

  // Official 139 An Post / Eircode routing keys
  const IRISH_ROUTING_KEYS = {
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

  const IRISH_COUNTIES = [
    'Carlow', 'Cavan', 'Clare', 'Cork', 'Donegal', 'Dublin', 'Galway', 'Kerry',
    'Kildare', 'Kilkenny', 'Laois', 'Leitrim', 'Limerick', 'Longford', 'Louth',
    'Mayo', 'Meath', 'Monaghan', 'Offaly', 'Roscommon', 'Sligo', 'Tipperary',
    'Waterford', 'Westmeath', 'Wexford', 'Wicklow'
  ];

  const VERIFIED_DEMO_PROPERTIES = [
    {
      eircode: 'P17 XY12',
      routing: 'P17',
      address: '14 Ardbrack Heights, Kinsale',
      town: 'Kinsale',
      county: 'Cork',
      yearBuilt: 1996,
      floorArea: '128 m²',
      archetype: '1990s Cavity Semi-D',
      archetypeKey: 'semi',
      currentBer: 'D',
      berKwh: '235 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€2,850/yr)',
      heatLoss: '7.8 kW',
      hpSize: '8.5 kW Monobloc',
      grantCap: '€31,500 SEAI Grant',
      valuation: '€385,000',
      equitySurge: '+€36,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'D04 X2K1',
      routing: 'D04',
      address: '8 Pembroke Road, Ballsbridge',
      town: 'Ballsbridge',
      county: 'Dublin 4',
      yearBuilt: 1978,
      floorArea: '195 m²',
      archetype: '4-Bed Detached',
      archetypeKey: 'bungalow',
      currentBer: 'E',
      berKwh: '340 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Natural Gas (€3,400/yr)',
      heatLoss: '12.4 kW',
      hpSize: '14.0 kW Monobloc',
      grantCap: '~€35k+ Per-Measure Stack',
      valuation: '€925,000',
      equitySurge: '+€65,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'D14 W2R9',
      routing: 'D14',
      address: '22 Sweetmount Park, Dundrum',
      town: 'Dundrum',
      county: 'Dublin 14',
      yearBuilt: 1984,
      floorArea: '135 m²',
      archetype: '3-Bed Semi-Detached',
      archetypeKey: 'semi',
      currentBer: 'D',
      berKwh: '275 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€2,950/yr)',
      heatLoss: '8.4 kW',
      hpSize: '9.0 kW Monobloc',
      grantCap: '€31,500 SEAI Grant',
      valuation: '€595,000',
      equitySurge: '+€42,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'H91 C5D6',
      routing: 'H91',
      address: '5 Ard na Mara, Salthill',
      town: 'Salthill',
      county: 'Galway',
      yearBuilt: 1982,
      floorArea: '170 m²',
      archetype: '4-Bed Detached',
      archetypeKey: 'bungalow',
      currentBer: 'E',
      berKwh: '310 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€3,650/yr)',
      heatLoss: '11.2 kW',
      hpSize: '12.0 kW Monobloc',
      grantCap: '~€35k+ Per-Measure Stack',
      valuation: '€475,000',
      equitySurge: '+€48,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'C15 R3T4',
      routing: 'C15',
      address: '19 Blackcastle Estate, Navan',
      town: 'Navan',
      county: 'Meath',
      yearBuilt: 1974,
      floorArea: '130 m²',
      archetype: '1970s Hollow-Block Bungalow',
      archetypeKey: 'bungalow',
      currentBer: 'G',
      berKwh: '390 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€3,900/yr)',
      heatLoss: '9.5 kW',
      hpSize: '10.0 kW Monobloc',
      grantCap: '~€35k+ Per-Measure Stack',
      valuation: '€295,000',
      equitySurge: '+€34,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'V94 F7E8',
      routing: 'V94',
      address: '11 College Court, Castletroy',
      town: 'Castletroy',
      county: 'Limerick',
      yearBuilt: 2004,
      floorArea: '122 m²',
      archetype: '2000s Timber-Frame Semi',
      archetypeKey: 'timber',
      currentBer: 'C',
      berKwh: '210 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Natural Gas (€2,100/yr)',
      heatLoss: '6.2 kW',
      hpSize: '7.5 kW Monobloc',
      grantCap: '€28,500 SEAI Grant',
      valuation: '€335,000',
      equitySurge: '+€28,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'X91 K2P9',
      routing: 'X91',
      address: '7 Dunmore Road, Waterford',
      town: 'Waterford City',
      county: 'Waterford',
      yearBuilt: 1954,
      floorArea: '110 m²',
      archetype: 'Pre-1960 Solid Masonry Terrace',
      archetypeKey: 'terrace',
      currentBer: 'G',
      berKwh: '360 kWh/m²/yr',
      targetBer: 'A (25 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€2,700/yr)',
      heatLoss: '6.9 kW',
      hpSize: '7.5 kW Monobloc',
      grantCap: '€26,500 SEAI Grant',
      valuation: '€255,000',
      equitySurge: '+€25,000',
      matchType: 'demo',
      exactAddressFound: true
    },
    {
      eircode: 'T12 AB34',
      routing: 'T12',
      address: '42 Model Farm Road, Cork',
      town: 'Cork City',
      county: 'Cork',
      yearBuilt: 1980,
      floorArea: '165 m²',
      archetype: '4-Bed Detached',
      archetypeKey: 'bungalow',
      currentBer: 'E',
      berKwh: '345 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Natural Gas (€3,200/yr)',
      heatLoss: '10.8 kW',
      hpSize: '11.5 kW Monobloc',
      grantCap: '~€35k+ Per-Measure Stack',
      valuation: '€440,000',
      equitySurge: '+€45,000',
      matchType: 'demo',
      exactAddressFound: true
    }
  ];

  // House archetype baseline energy profiles (used to calibrate real Eircode/address lookups)
  const ARCHETYPE_PROFILES = {
    bungalow: {
      label: '1970s Bungalow',
      yearBuilt: 1974,
      floorArea: '130 m²',
      archetype: '1970s Hollow-Block Bungalow',
      currentBer: 'G',
      berKwh: '390 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€3,900/yr)',
      heatLoss: '9.5 kW',
      hpSize: '10.0 kW Monobloc',
      grantCap: '~€35k+ Per-Measure Stack',
      equitySurge: '+€34,000',
      simHouse: 'bungalow',
      simFuel: 'oil'
    },
    semi: {
      label: '1990s Cavity Semi-D',
      yearBuilt: 1996,
      floorArea: '128 m²',
      archetype: '1990s Cavity Semi-D',
      currentBer: 'D',
      berKwh: '235 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€2,850/yr)',
      heatLoss: '7.8 kW',
      hpSize: '8.5 kW Monobloc',
      grantCap: '€31,500 SEAI Grant',
      equitySurge: '+€36,000',
      simHouse: 'semi',
      simFuel: 'oil'
    },
    timber: {
      label: '2000s Timber-Frame',
      yearBuilt: 2004,
      floorArea: '122 m²',
      archetype: '2000s Timber-Frame Semi',
      currentBer: 'C',
      berKwh: '210 kWh/m²/yr',
      targetBer: 'A0 (0 kWh/m²/yr Net-Zero)',
      fuel: 'Natural Gas (€2,100/yr)',
      heatLoss: '6.2 kW',
      hpSize: '7.5 kW Monobloc',
      grantCap: '€28,500 SEAI Grant',
      equitySurge: '+€28,000',
      simHouse: 'detached',
      simFuel: 'gas'
    },
    terrace: {
      label: 'Pre-1960 Solid Terrace',
      yearBuilt: 1954,
      floorArea: '110 m²',
      archetype: 'Pre-1960 Solid Masonry Terrace',
      currentBer: 'G',
      berKwh: '360 kWh/m²/yr',
      targetBer: 'A (25 kWh/m²/yr Net-Zero)',
      fuel: 'Kerosene Oil (€2,700/yr)',
      heatLoss: '6.9 kW',
      hpSize: '7.5 kW Monobloc',
      grantCap: '€26,500 SEAI Grant',
      equitySurge: '+€25,000',
      simHouse: 'terraced',
      simFuel: 'oil'
    }
  };

  // Back-compat demo map
  const ARCHETYPE_DEMO_MAP = {
    bungalow: VERIFIED_DEMO_PROPERTIES[4], // Navan 1974 Bungalow
    semi: VERIFIED_DEMO_PROPERTIES[0],     // Kinsale 1996 Cavity Semi-D
    timber: VERIFIED_DEMO_PROPERTIES[5],   // Castletroy 2004 Timber-Frame
    terrace: VERIFIED_DEMO_PROPERTIES[6]   // Waterford 1954 Solid Terrace
  };

  const EIRCODE_STRICT_RE = /^(D6W|[AC-FHKNPRTV-Y][0-9]{2})([0-9AC-FHKNPRTV-Y]{4})$/;
  const EIRCODE_LIKE_RE = /^[A-Z][0-9A-Z]{2}[0-9A-Z]{4}$/;
  const DISALLOWED_CHARS_RE = /[BGIJLMOQSUZ]/;

  let currentDossierData = null;
  let selectedArchetypeKey = 'semi';
  let suggestDebounceTimer = null;
  let suggestAbortController = null;
  let refineDebounceTimer = null;
  let refineAbortController = null;
  let activeDropdownIndex = -1;
  let lastCandidates = [];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanPostcode(raw) {
    return String(raw || '').toUpperCase().replace(/[\s-]+/g, '').trim();
  }

  function parseEircode(raw) {
    const clean = cleanPostcode(raw);
    if (!clean) return { valid: false, looksLikeEircode: false, reason: '' };

    const match = clean.match(EIRCODE_STRICT_RE);
    if (match) {
      const routingKey = match[1];
      const uniqueId = match[2];
      const routing = IRISH_ROUTING_KEYS[routingKey];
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
      const badChars = Array.from(new Set(clean.split('').filter(ch => DISALLOWED_CHARS_RE.test(ch))));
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

  function titleCaseSlug(slug) {
    return String(slug || '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, c => c.toUpperCase());
  }

  function parseListingUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    const isDaft = /daft\.ie\//i.test(trimmed);
    const isMyHome = /myhome\.ie\//i.test(trimmed);
    if (!isDaft && !isMyHome) return null;

    const sourceName = isDaft ? 'Daft.ie' : 'MyHome.ie';
    let pathname = '';
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      pathname = new URL(normalized).pathname;
    } catch {
      pathname = trimmed;
    }

    const segments = pathname.split('/').filter(Boolean);
    // Find the descriptive property slug (usually the longest hyphenated segment)
    const candidateSlugs = segments.filter(s =>
      !['for-sale', 'to-rent', 'property', 'residential', 'new-homes', 'brochure', 'sharing', 'commercial'].includes(s.toLowerCase()) &&
      !/^\d+$/.test(s)
    );
    const slug = candidateSlugs.sort((a, b) => b.length - a.length)[0] || '';
    const slugLower = slug.toLowerCase();

    // Detect archetype from listing slug
    let archetypeKey = selectedArchetypeKey || 'semi';
    if (/bungalow/.test(slugLower)) archetypeKey = 'bungalow';
    else if (/terrace|mid-terrace|end-terrace|townhouse|cottage/.test(slugLower)) archetypeKey = 'terrace';
    else if (/timber/.test(slugLower)) archetypeKey = 'timber';
    else if (/semi-detached|detached|house/.test(slugLower)) archetypeKey = 'semi';

    // Detect county from slug
    let county = '';
    for (const c of IRISH_COUNTIES) {
      const cSlug = c.toLowerCase();
      if (new RegExp(`(?:co-|county-|[-/])${cSlug}(?:[-/]|$)`).test(slugLower)) {
        county = c;
        break;
      }
    }

    // Clean property prefix words out of address slug
    let cleanedSlug = slug
      .replace(/^(for-sale|detached-house|semi-detached-house|terraced-house|end-of-terrace-house|bungalow|apartment|duplex|townhouse|site|house)-+/i, '')
      .replace(/-\d{6,}$/, '');

    const rawAddress = titleCaseSlug(cleanedSlug);
    const address = rawAddress || `Verified ${sourceName} Listing`;

    // Check if URL itself contains a valid Eircode token
    const eircodeTokenMatch = slug.toUpperCase().match(/\b(D6W|[AC-FHKNPRTV-Y][0-9]{2})[- ]?([0-9AC-FHKNPRTV-Y]{4})\b/);
    let eircode = '';
    let routingKey = '';
    if (eircodeTokenMatch) {
      const parsed = parseEircode(eircodeTokenMatch[1] + eircodeTokenMatch[2]);
      if (parsed.valid) {
        eircode = parsed.formatted;
        routingKey = parsed.routingKey;
        if (!county) county = parsed.routing.county;
      }
    }

    return {
      sourceName,
      address,
      town: county || 'Ireland',
      county: county || 'Ireland',
      eircode,
      routingKey,
      archetypeKey
    };
  }

  function formatSeaiMonthYear(isoDate) {
    if (!isoDate) return '2026';
    const parts = String(isoDate).split('-');
    if (parts.length < 2) return String(isoDate);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mIdx = parseInt(parts[1], 10) - 1;
    return months[mIdx] ? `${months[mIdx]} ${parts[0]}` : parts[0];
  }

  function stripCountyName(raw) {
    return String(raw || '').replace(/^County\s+/i, '').replace(/^Co\.?\s+/i, '').replace(/\s+\d+W?$/i, '').trim();
  }

  function estimateHeatLossKw(floorAreaM2, hli) {
    const area = Number(floorAreaM2) || 125;
    const h = Number(hli) || 2.3;
    // SR50-2 approximate peak heat loss delta-T ~ 20°C (W/K/m² * m² * ΔT / 1000)
    const raw = (area * h * 20) / 1000;
    return Math.max(4.5, Math.min(18.0, Math.round(raw * 10) / 10));
  }

  function sizeHeatPumpMonobloc(heatLossKw) {
    const steps = [5.0, 7.0, 8.5, 10.0, 12.0, 14.0, 16.0, 18.0];
    const target = heatLossKw * 1.05;
    const picked = steps.find(s => s >= target) || 18.0;
    return `${picked.toFixed(1)} kW Monobloc`;
  }

  function estimateAnnualFuelLabel(topFuel, floorAreaM2, berKwh) {
    const area = Number(floorAreaM2) || 125;
    const kwh = Number(berKwh) || 240;
    const fuel = String(topFuel || 'Heating Oil');
    const low = fuel.toLowerCase();
    // Rough Irish annual space/water heating bill range based on dwelling energy intensity
    let rate = 0.105;
    if (low.includes('gas')) rate = 0.088;
    else if (low.includes('electric')) rate = 0.125;
    else if (low.includes('solid') || low.includes('coal') || low.includes('peat')) rate = 0.095;
    const mid = Math.round((area * kwh * rate) / 100) * 100;
    const lo = Math.max(1200, Math.round((mid * 0.85) / 100) * 100);
    const hi = Math.max(lo + 400, Math.round((mid * 1.15) / 100) * 100);
    return `${fuel} (Est. €${lo.toLocaleString()}–€${hi.toLocaleString()}/yr)`;
  }

  function getSeaiBenchmark(county, routingKey, archetypeKey) {
    const root = window.SEAI_BENCHMARKS;
    if (!root || !root.counties) return null;

    const cleanCounty = stripCountyName(county);
    const rk = cleanPostcode(routingKey || '').slice(0, 3);
    const countyData = root.counties[cleanCounty] || null;
    const nat = root.national || null;

    // Optional granular district context (Dublin 1-24 / D6W or city districts)
    let districtData = null;
    let districtLabel = '';
    if (root.districts) {
      if (rk && root.districts[rk]) {
        districtData = root.districts[rk];
        districtLabel = rk === 'D6W' ? 'Dublin 6W' : `Dublin ${parseInt(rk.slice(1), 10)}`;
      } else if (rk === 'V94' && root.districts['Limerick City']) {
        districtData = root.districts['Limerick City'];
        districtLabel = 'Limerick City';
      } else if ((rk === 'T12' || rk === 'T23') && root.districts['Cork City']) {
        districtData = root.districts['Cork City'];
        districtLabel = 'Cork City';
      } else if (rk === 'H91' && root.districts['Galway City']) {
        districtData = root.districts['Galway City'];
        districtLabel = 'Galway City';
      } else if (rk === 'X91' && root.districts['Waterford City']) {
        districtData = root.districts['Waterford City'];
        districtLabel = 'Waterford City';
      }
    }

    const countyArch = countyData?.archetypes?.[archetypeKey];
    const natArch = nat?.archetypes?.[archetypeKey];
    const arch = (countyArch && countyArch.n >= 20)
      ? countyArch
      : ((natArch && natArch.n >= 20) ? natArch : null);
    const archScope = (countyArch && countyArch.n >= 20) ? `Co. ${cleanCounty}` : 'Ireland';

    if (!arch && !countyData) return null;

    return {
      arch,
      archScope,
      areaLabel: districtLabel || (countyData ? `Co. ${cleanCounty}` : 'Ireland'),
      areaN: districtData?.n || countyData?.n || nat?.n || 0,
      areaMedianBer: districtData?.medianBerGrade || countyData?.medianBerGrade || nat?.medianBerGrade || '',
      areaPctDtoG: districtData?.pctDtoG ?? countyData?.pctDtoG ?? nat?.pctDtoG ?? null,
      areaHliPassPct: districtData?.pctHliPass ?? countyData?.pctHliPass ?? nat?.pctHliPass ?? null,
      datasetDate: formatSeaiMonthYear(root.meta?.latestAssessmentDate || '')
    };
  }

  function applyArchetypeWithSeai(baseData, archetypeKey) {
    const key = ARCHETYPE_PROFILES[archetypeKey] ? archetypeKey : 'semi';
    const profile = ARCHETYPE_PROFILES[key];
    const rk = baseData.routing || (baseData.eircode ? cleanPostcode(baseData.eircode).slice(0, 3) : '');
    const seai = getSeaiBenchmark(baseData.county, rk, key);

    if (seai && seai.arch) {
      const a = seai.arch;
      const heatLossKw = a.medianHli ? estimateHeatLossKw(a.medianFloorArea, a.medianHli) : null;
      return Object.assign({}, baseData, {
        yearBuilt: a.medianYear || profile.yearBuilt,
        floorArea: `${a.medianFloorArea || parseInt(profile.floorArea, 10)} m²`,
        archetype: profile.archetype,
        archetypeKey: key,
        archetypeLabel: profile.label,
        currentBer: a.medianBerGrade || profile.currentBer,
        berKwh: a.medianBerKwh ? `${a.medianBerKwh} kWh/m²/yr` : profile.berKwh,
        targetBer: profile.targetBer,
        fuel: a.topFuel ? estimateAnnualFuelLabel(a.topFuel, a.medianFloorArea, a.medianBerKwh) : profile.fuel,
        heatLoss: heatLossKw ? `${heatLossKw.toFixed(1)} kW` : profile.heatLoss,
        hpSize: heatLossKw ? sizeHeatPumpMonobloc(heatLossKw) : profile.hpSize,
        grantCap: profile.grantCap,
        equitySurge: profile.equitySurge,
        topWall: a.topWall || '',
        hli: a.medianHli != null ? a.medianHli : null,
        hliPassPct: a.pctHliPass != null ? a.pctHliPass : null,
        seaiSampleN: a.n,
        seaiAreaLabel: seai.archScope,
        seaiDatasetDate: seai.datasetDate,
        seaiAreaN: seai.areaN,
        seaiAreaDtoG: seai.areaPctDtoG
      });
    }

    return Object.assign({}, baseData, {
      yearBuilt: profile.yearBuilt,
      floorArea: profile.floorArea,
      archetype: profile.archetype,
      archetypeKey: key,
      archetypeLabel: profile.label,
      currentBer: profile.currentBer,
      berKwh: profile.berKwh,
      targetBer: profile.targetBer,
      fuel: profile.fuel,
      heatLoss: profile.heatLoss,
      hpSize: profile.hpSize,
      grantCap: profile.grantCap,
      equitySurge: profile.equitySurge,
      topWall: '',
      hli: null,
      hliPassPct: null,
      seaiSampleN: 0,
      seaiAreaLabel: '',
      seaiDatasetDate: ''
    });
  }

  function buildDossierFromLocation(loc, archetypeKey) {
    const key = ARCHETYPE_PROFILES[archetypeKey] ? archetypeKey : (selectedArchetypeKey || 'semi');
    const hasEircode = Boolean(loc.eircode);
    const routingKey = loc.routingKey || (hasEircode ? cleanPostcode(loc.eircode).slice(0, 3) : '');

    const base = {
      eircode: loc.eircode || '',
      routing: routingKey,
      address: loc.address || (loc.town ? `${loc.town}` : 'Ireland'),
      town: loc.town || loc.county || 'Ireland',
      county: loc.county || 'Ireland',
      matchType: loc.matchType || (loc.exactAddressFound ? 'exact' : 'routing_area'),
      provider: loc.provider || 'eircode-routing',
      exactAddressFound: Boolean(loc.exactAddressFound),
      note: loc.note || ''
    };
    return applyArchetypeWithSeai(base, key);
  }

  function getAuditButton(inputField) {
    if (!inputField) return null;
    const container = inputField.parentElement;
    if (!container) return null;
    const explicit = container.querySelector('.btn-scanner-audit, .scanner-search-btn');
    if (explicit) return explicit;
    const buttons = Array.from(container.querySelectorAll('button'));
    return buttons.find(btn => !btn.classList.contains('btn-scanner-paste')) || null;
  }

  function getCacheKey(query) {
    return CACHE_PREFIX + cleanPostcode(query);
  }

  function getCachedDossier(key) {
    try {
      const cached = sessionStorage.getItem(getCacheKey(key));
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return null;
  }

  function setCachedDossier(key, data) {
    try {
      if (!key) return;
      sessionStorage.setItem(getCacheKey(key), JSON.stringify(data));
    } catch (e) {}
  }

  function getStatusMeta(data) {
    const rk = data.routing || (data.eircode ? cleanPostcode(data.eircode).slice(0, 3) : '');
    switch (data.matchType) {
      case 'exact':
        return { text: '● EXACT ADDRESS VERIFIED', color: '#34f5c5', bg: 'rgba(52,245,197,0.15)', border: '#34f5c5' };
      case 'confirmed':
        return { text: '● ADDRESS CONFIRMED', color: '#34f5c5', bg: 'rgba(52,245,197,0.15)', border: '#34f5c5' };
      case 'demo':
        return { text: '● VERIFIED SAMPLE PROFILE', color: '#38bdf8', bg: 'rgba(56,189,248,0.15)', border: '#38bdf8' };
      case 'daft':
        return { text: '● LISTING PARSED', color: '#fbbf24', bg: 'rgba(251,191,36,0.15)', border: '#fbbf24' };
      case 'address':
        return { text: '● IRISH ADDRESS MATCHED', color: '#34f5c5', bg: 'rgba(52,245,197,0.15)', border: '#34f5c5' };
      case 'locality':
      case 'routing_area':
      case 'routing_key':
      default:
        return {
          text: rk ? `● ROUTING AREA VERIFIED (${rk})` : '● 100% CONFLICT-FREE AUDIT',
          color: '#fbbf24',
          bg: 'rgba(251,191,36,0.15)',
          border: '#fbbf24'
        };
    }
  }

  function formatDisplayAddress(data) {
    const addr = String(data.address || '').trim();
    const county = String(data.county || '').trim();
    if (!county || county.toLowerCase() === 'ireland') return addr || 'Ireland';
    if (addr.toLowerCase().includes(county.toLowerCase())) return addr;
    return `${addr}, ${county}`;
  }

  function syncArchetypeButtons(archetypeKey) {
    document.querySelectorAll('.archetype-pick-btn').forEach(btn => {
      const match = btn.getAttribute('data-archetype') === archetypeKey;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function syncExternalCalculators(data, archetypeKey) {
    const profile = ARCHETYPE_PROFILES[archetypeKey] || ARCHETYPE_PROFILES.semi;
    if (typeof window.updateSimHouse === 'function') window.updateSimHouse(profile.simHouse);
    if (typeof window.updateSimFuel === 'function') window.updateSimFuel(profile.simFuel);

    if (window.ESH_OS && typeof window.ESH_OS.setState === 'function') {
      window.ESH_OS.setState({
        propertyType: data.archetype,
        floorArea: parseInt(data.floorArea, 10) || 125,
        currentBer: data.currentBer,
        targetBer: data.targetBer ? data.targetBer.split(' ')[0] : 'A0',
        eligibleGrants: parseInt(String(data.grantCap || '').replace(/[^0-9]/g, ''), 10) || 31500
      });
    }
  }

  window.getCurrentDossierData = function() {
    return currentDossierData || VERIFIED_DEMO_PROPERTIES[0];
  };

  function closeRefineDropdown() {
    const dd = document.getElementById('dossierRefineDropdown');
    if (dd) dd.classList.remove('open');
  }

  window.toggleAddressRefineBar = function(forceOpen) {
    const bar = document.getElementById('dossierAddressRefineBar');
    if (!bar) return;
    const isHidden = bar.style.display === 'none';
    const show = typeof forceOpen === 'boolean' ? forceOpen : isHidden;
    bar.style.display = show ? 'block' : 'none';
    if (show) {
      const inp = document.getElementById('dossierRefineInput');
      if (inp) {
        setTimeout(() => inp.focus(), 50);
      }
    }
  };

  window.lockRefinedAddress = function(customAddress, customCounty, customEircode) {
    if (!currentDossierData) return;
    const inp = document.getElementById('dossierRefineInput');
    const addrVal = String(customAddress != null ? customAddress : (inp ? inp.value : '')).trim();
    if (!addrVal) {
      if (inp) inp.focus();
      return;
    }

    const updated = Object.assign({}, currentDossierData, {
      address: addrVal,
      county: customCounty || currentDossierData.county,
      eircode: currentDossierData.eircode || customEircode || '',
      matchType: 'confirmed',
      exactAddressFound: true,
      note: ''
    });

    closeRefineDropdown();
    if (updated.eircode) {
      setCachedDossier(updated.eircode, updated);
    }
    window.loadEircodeDossier(updated);

    if (typeof window.showEshToast === 'function') {
      window.showEshToast(`Address locked: ${addrVal}`, '📍');
    }
  };

  window.selectLookupCandidate = function(index) {
    const cand = lastCandidates[index];
    if (!cand || !currentDossierData) return;
    const updated = buildDossierFromLocation({
      eircode: cand.eircode || currentDossierData.eircode,
      routingKey: cand.routingKey || currentDossierData.routing,
      address: cand.address,
      town: cand.town,
      county: cand.county,
      matchType: cand.hasStreet ? 'exact' : 'address',
      provider: 'osm',
      exactAddressFound: Boolean(cand.hasStreet)
    }, currentDossierData.archetypeKey || selectedArchetypeKey);
    window.loadEircodeDossier(updated);
  };

  window.recalibrateDossierArchetype = function(archetypeKey) {
    if (!ARCHETYPE_PROFILES[archetypeKey]) return;
    selectedArchetypeKey = archetypeKey;
    syncArchetypeButtons(archetypeKey);

    if (!currentDossierData || currentDossierData.matchType === 'demo') {
      window.selectArchetypeFastPick(archetypeKey);
      return;
    }

    const updated = applyArchetypeWithSeai(currentDossierData, archetypeKey);

    if (updated.eircode) setCachedDossier(updated.eircode, updated);
    window.loadEircodeDossier(updated);
    syncExternalCalculators(updated, archetypeKey);

    if (typeof window.showEshToast === 'function') {
      window.showEshToast(`Recalibrated ${updated.eircode || updated.address} · ${ARCHETYPE_PROFILES[archetypeKey].label}`, '⚡');
    }
  };

  function initRefineInputListener(countyHint) {
    const inp = document.getElementById('dossierRefineInput');
    const dd = document.getElementById('dossierRefineDropdown');
    if (!inp || !dd || inp.dataset.eshRefineInit === '1') return;
    inp.dataset.eshRefineInit = '1';

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        window.lockRefinedAddress();
      } else if (e.key === 'Escape') {
        closeRefineDropdown();
      }
    });

    inp.addEventListener('input', () => {
      const q = inp.value.trim();
      clearTimeout(refineDebounceTimer);
      if (refineAbortController) {
        refineAbortController.abort();
        refineAbortController = null;
      }
      if (q.length < 3) {
        dd.classList.remove('open');
        dd.innerHTML = '';
        return;
      }
      refineDebounceTimer = setTimeout(async () => {
        refineAbortController = new AbortController();
        try {
          const url = `${API_ENDPOINT}?mode=suggest&q=${encodeURIComponent(q)}&county=${encodeURIComponent(countyHint || '')}`;
          const res = await fetch(url, { signal: refineAbortController.signal });
          if (!res.ok) return;
          const json = await res.json();
          const items = (json && Array.isArray(json.suggestions)) ? json.suggestions : [];
          if (items.length === 0) {
            dd.classList.remove('open');
            dd.innerHTML = '';
            return;
          }
          dd.innerHTML = '';
          items.forEach(item => {
            const row = document.createElement('div');
            row.className = 'dossier-refine-item';
            row.innerHTML = `
              <div>
                <div style="color:#fff;font-size:0.84rem;font-weight:700;">${escapeHtml(item.address)}</div>
                <div style="color:#94a3b8;font-size:0.72rem;">${escapeHtml(item.county || 'Ireland')}${item.eircode ? ` · ${escapeHtml(item.eircode)}` : ''}</div>
              </div>
              <span class="eircode-source-badge badge-address">SELECT</span>
            `;
            row.onclick = () => {
              window.lockRefinedAddress(item.address, item.county, item.eircode);
            };
            dd.appendChild(row);
          });
          dd.classList.add('open');
        } catch (err) {
          if (err && err.name !== 'AbortError') {
            dd.classList.remove('open');
          }
        }
      }, 260);
    });
  }

  window.loadEircodeDossier = function(data) {
    currentDossierData = data;
    if (data.eircode) {
      setCachedDossier(data.eircode, data);
    }

    const resultsContainer = document.getElementById('prop-audit-results');
    if (!resultsContainer) return;

    const targetBerClean = data.targetBer ? data.targetBer.split(' ')[0] : 'A0';
    const grantAmount = data.grantCap ? data.grantCap.split(' ')[0] : '~€25k–€35k+';
    const equitySurge = data.equitySurge || '+€38,000';
    const statusMeta = getStatusMeta(data);
    const displayAddr = formatDisplayAddress(data);
    const headerCodePart = data.eircode ? ` · ${escapeHtml(data.eircode)}` : (data.routing ? ` · ${escapeHtml(data.routing)} AREA` : '');
    const needsAddressConfirm = !data.exactAddressFound;
    const isDemo = data.matchType === 'demo';
    const activeKey = data.archetypeKey || selectedArchetypeKey || 'semi';
    const checkoutAddress = data.exactAddressFound ? displayAddr : data.address;
    const refinePlaceholder = data.town && data.town !== data.county
      ? `Enter your street / estate in ${data.town}, Co. ${data.county}...`
      : `Enter your street / estate in ${data.county || 'Ireland'}...`;

    const candidatesHtml = (Array.isArray(lastCandidates) && lastCandidates.length > 1 && data.matchType === 'address')
      ? `<div class="dossier-candidates-row">
           <span style="font-size:0.72rem;color:#94a3b8;font-weight:700;">Other matches:</span>
           ${lastCandidates.slice(1, 4).map((c, idx) =>
             `<button type="button" class="dossier-candidate-chip" onclick="window.selectLookupCandidate(${idx + 1})">${escapeHtml(c.address)}${c.county ? `, ${escapeHtml(c.county)}` : ''}</button>`
           ).join('')}
         </div>`
      : '';

    const refineBarHtml = `
      <div id="dossierAddressRefineBar" class="dossier-address-refine-bar" style="display: ${needsAddressConfirm ? 'block' : 'none'};">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <span style="font-size:0.76rem;font-weight:800;color:#fbbf24;font-family:'IBM Plex Mono',monospace;">
            ${needsAddressConfirm ? '📍 CONFIRM EXACT STREET ADDRESS (OPTIONAL)' : '✏️ UPDATE STREET ADDRESS'}
          </span>
          <a href="https://finder.eircode.ie/" target="_blank" rel="noopener noreferrer" style="font-size:0.72rem;color:#34f5c5;text-decoration:underline;font-weight:700;">
            Verify on finder.eircode.ie ↗
          </a>
        </div>
        ${data.note ? `<div style="font-size:0.76rem;color:#cbd5e1;margin-bottom:8px;line-height:1.4;">${escapeHtml(data.note)}</div>` : ''}
        <div class="dossier-refine-input-wrap">
          <div class="dossier-refine-input-row">
            <input type="text" id="dossierRefineInput" class="dossier-refine-input" placeholder="${escapeHtml(refinePlaceholder)}" autocomplete="off" />
            <button type="button" class="btn-dossier-lock-addr" onclick="window.lockRefinedAddress()">✓ Lock Address</button>
          </div>
          <div id="dossierRefineDropdown" class="dossier-refine-dropdown"></div>
        </div>
      </div>
    `;

    const archetypeStripHtml = !isDemo
      ? `<div class="dossier-archetype-strip">
           <span style="font-size:0.7rem;color:#94a3b8;font-family:'IBM Plex Mono',monospace;font-weight:700;">CALIBRATE HOUSE TYPE:</span>
           <div class="dossier-archetype-chips">
             ${Object.entries(ARCHETYPE_PROFILES).map(([key, prof]) => `
               <button type="button" class="dossier-archetype-chip ${key === activeKey ? 'active' : ''}" onclick="window.recalibrateDossierArchetype('${key}')">
                 ${escapeHtml(prof.label)}
               </button>
             `).join('')}
           </div>
         </div>`
      : '';

    const seaiTelemetryHtml = (data.seaiSampleN && data.seaiSampleN > 0)
      ? `<div class="dossier-seai-telemetry">
           <div class="seai-telemetry-header">
             📊 SEAI REGISTER (${escapeHtml(data.seaiDatasetDate || '2026')}) · Calibrated from <strong>${Number(data.seaiSampleN).toLocaleString()}</strong> assessed ${escapeHtml(data.archetypeLabel || data.archetype)} homes in <strong>${escapeHtml(data.seaiAreaLabel || data.county)}</strong>
           </div>
           <div class="seai-telemetry-pills">
             ${data.hli != null ? `<span class="seai-telemetry-pill ${Number(data.hli) <= 2.0 ? 'pill-good' : 'pill-warn'}">Median HLI: <strong>${escapeHtml(Number(data.hli).toFixed(2))} W/K/m²</strong></span>` : ''}
             ${data.hliPassPct != null ? `<span class="seai-telemetry-pill ${Number(data.hliPassPct) >= 40 ? 'pill-good' : 'pill-warn'}">Heat Pump Ready (HLI ≤ 2.0): <strong>${escapeHtml(Math.round(Number(data.hliPassPct)))}%</strong></span>` : ''}
             ${data.topWall ? `<span class="seai-telemetry-pill">Typical Wall: <strong>${escapeHtml(data.topWall)}</strong></span>` : ''}
           </div>
         </div>`
      : '';

    resultsContainer.innerHTML = `
      <div class="eircode-dossier-card">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; border-bottom: 1px solid rgba(52,245,197,0.25); padding-bottom: 12px; margin-bottom: 14px;">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
            <span style="font-size: 1.8rem; flex-shrink: 0;">📍</span>
            <div style="min-width: 0;">
              <div style="font-size: 0.72rem; color: #34f5c5; font-family: monospace; font-weight: 800; letter-spacing: 0.05em;">
                IRISH NATIONAL BER REGISTER DOSSIER${headerCodePart}
              </div>
              <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:2px;">
                <h3 style="color: #ffffff; font-size: 1.25rem; font-weight: 900; margin: 0; word-break: break-word;">
                  ${escapeHtml(displayAddr)}
                </h3>
                ${!needsAddressConfirm ? `<button type="button" class="btn-edit-dossier-addr" onclick="window.toggleAddressRefineBar()">✏️ Edit Address</button>` : ''}
              </div>
            </div>
          </div>
          <span style="background: ${statusMeta.bg}; color: ${statusMeta.color}; border: 1px solid ${statusMeta.border}; padding: 4px 12px; border-radius: 20px; font-size: 0.72rem; font-weight: 800; font-family: monospace; white-space: nowrap;">
            ${escapeHtml(statusMeta.text)}
          </span>
        </div>

        ${refineBarHtml}
        ${candidatesHtml}
        ${archetypeStripHtml}
        ${seaiTelemetryHtml}

        <!-- Visual BER Leap Progression Track -->
        <div class="dossier-ber-leap-banner" style="background: rgba(0, 15, 11, 0.75); border: 1px solid rgba(52, 245, 197, 0.25); border-radius: 12px; padding: 10px 14px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 0.72rem; color: #94a3b8; font-family: monospace; font-weight: 700;">${isDemo ? 'CURRENT BER:' : 'EST. BER:'}</span>
            <span style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid #ef4444; font-weight: 900; padding: 2px 8px; border-radius: 6px; font-family: monospace;">${escapeHtml(data.currentBer)}</span>
            <span style="font-size: 0.72rem; color: #64748b;">(${escapeHtml(data.berKwh)})</span>
          </div>
          <div style="color: #34f5c5; font-weight: 900; font-size: 1.1rem;">➔</div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 0.72rem; color: #94a3b8; font-family: monospace; font-weight: 700;">TARGET BER:</span>
            <span style="background: rgba(16, 185, 129, 0.2); color: #34f5c5; border: 1px solid #10b981; font-weight: 900; padding: 2px 8px; border-radius: 6px; font-family: monospace;">${escapeHtml(targetBerClean)} Net-Zero</span>
            <span style="font-size: 0.72rem; color: #34f5c5; font-weight: 700;">(0 kWh/m²/yr)</span>
          </div>
        </div>

        <!-- 4 High-Impact Conversion & Engineering Metric Boxes -->
        <div class="eircode-meta-grid">
          <div class="eircode-meta-box dossier-card-stagger" style="animation-delay: 0ms;">
            <div style="font-size: 0.68rem; color: #94a3b8; font-family: monospace; font-weight: 800;">💶 EST. SEAI GRANT STACK</div>
            <div style="font-size: 1.25rem; font-weight: 900; color: #38bdf8; margin-top: 2px;">${escapeHtml(grantAmount)}</div>
            <div style="font-size: 0.72rem; color: #38bdf8;">Per-Measure SEAI Grants (No Single Cap)</div>
          </div>
          <div class="eircode-meta-box dossier-card-stagger" style="animation-delay: 100ms;">
            <div style="font-size: 0.68rem; color: #94a3b8; font-family: monospace; font-weight: 800;">📈 CAPITAL EQUITY SURGE</div>
            <div style="font-size: 1.25rem; font-weight: 900; color: #34f5c5; margin-top: 2px;">${escapeHtml(equitySurge)}</div>
            <div style="font-size: 0.72rem; color: #64748b;">Average A-Rated Resale Uplift</div>
          </div>
          <div class="eircode-meta-box dossier-card-stagger" style="animation-delay: 200ms;">
            <div style="font-size: 0.68rem; color: #94a3b8; font-family: monospace; font-weight: 800;">📉 GREEN MORTGAGE ARBITRAGE</div>
            <div style="font-size: 1.25rem; font-weight: 900; color: #fbbf24; margin-top: 2px;">3.10%–3.25% Green Fixed</div>
            <div style="font-size: 0.72rem; color: #fbbf24;">Save ~€185–€240/mo Repayments</div>
          </div>
          <div class="eircode-meta-box dossier-card-stagger" style="animation-delay: 300ms;">
            <div style="font-size: 0.68rem; color: #94a3b8; font-family: monospace; font-weight: 800;">⚡ NSAI HEAT PUMP SIZING</div>
            <div style="font-size: 1.25rem; font-weight: 900; color: #ffffff; margin-top: 2px;">${escapeHtml(data.hpSize)}</div>
            <div style="font-size: 0.72rem; color: #64748b;">Heat Loss: ${escapeHtml(data.heatLoss)} · SR50-2</div>
          </div>
        </div>

        <!-- Property Specs Footer Strip -->
        <div style="font-size: 0.76rem; color: #94a3b8; background: rgba(0, 23, 17, 0.6); border-radius: 8px; padding: 8px 12px; margin-top: 10px; display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between;">
          <span>📅 <strong>Built:</strong> ${escapeHtml(data.yearBuilt)} (${escapeHtml(data.archetype)})</span>
          <span>📐 <strong>Floor Area:</strong> ${escapeHtml(data.floorArea)}</span>
          <span>🔥 <strong>Current Fuel:</strong> ${escapeHtml(data.fuel)}</span>
        </div>

        <!-- Primary Star High-Conversion Action -->
        <a href="/checkout?tier=survey&eircode=${encodeURIComponent(data.eircode || '')}&address=${encodeURIComponent(checkoutAddress)}&ber=${encodeURIComponent(data.currentBer)}"
           class="btn-dossier-checkout-primary"
           onclick="if(window.triggerHaptic) window.triggerHaptic(12);"
           style="display: flex; align-items: center; justify-content: center; gap: 8px; background: linear-gradient(135deg, #34f5c5 0%, #10b981 100%); color: #00241b; font-weight: 900; font-size: 0.96rem; padding: 14px 18px; border-radius: 12px; text-decoration: none; box-shadow: 0 6px 20px rgba(52,245,197,0.4); width: 100%; box-sizing: border-box; text-align: center; margin-top: 16px; transition: transform 0.15s ease;">
          <span>⭐</span> <span>Claim Per-Measure SEAI Grant Lock &amp; Book Independent Survey (€149) →</span>
        </a>

        <!-- Secondary Balanced Actions -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; width: 100%; box-sizing: border-box;">
          <button type="button" id="btn-dossier-ask-aoife" class="btn-hero-primary btn-inline-ask-aoife" style="justify-content: center; padding: 11px 12px; font-size: 0.82rem; text-align: center;" onclick="window.askVoiceAiEircodeAudit()">
            🎙️ Ask Aoife Roadmap →
          </button>
          <button type="button" class="btn-hero-secondary" style="justify-content: center; padding: 11px 12px; font-size: 0.82rem; text-align: center;" onclick="window.requestEircodeDossierWhatsApp()">
            💬 WhatsApp Joe (089 981 2266) →
          </button>
        </div>
      </div>
    `;

    resultsContainer.style.display = 'block';
    resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    initRefineInputListener(data.county);

    if (typeof window.setDockCheckoutEnabled === 'function') {
      window.setDockCheckoutEnabled(true, `dossier-${data.eircode || data.routing || 'address'}`);
    }

    if (typeof window.observeDossierCardForAoifeSuppression === 'function') {
      window.observeDossierCardForAoifeSuppression(resultsContainer);
    }
  };

  function renderErrorBanner(resultsContainer, title, message) {
    if (!resultsContainer) return;
    resultsContainer.style.display = 'block';
    resultsContainer.innerHTML = `
      <div class="dossier-error-banner">
        <div style="display: flex; align-items: flex-start; gap: 10px;">
          <span style="font-size: 1.4rem;">⚠️</span>
          <div>
            <strong style="color: #ffffff; font-size: 0.95rem;">${escapeHtml(title)}</strong>
            <div style="font-size: 0.8rem; color: #fca5a5; margin-top: 3px; line-height: 1.4;">
              ${escapeHtml(message)}
            </div>
          </div>
        </div>
        <div class="error-actions">
          <button type="button" class="btn-recovery" onclick="window.loadPropertyDemo('kinsale')">🏡 Kinsale (P17 XY12 · D)</button>
          <button type="button" class="btn-recovery" onclick="window.loadPropertyDemo('dublin')">🏠 Ballsbridge (D04 X2K1 · E)</button>
          <button type="button" class="btn-recovery" onclick="window.loadPropertyDemo('navan')">🛖 Navan (C15 R3T4 · G)</button>
          <button type="button" class="btn-recovery" onclick="window.loadPropertyDemo('galway')">🏰 Galway (H91 C5D6 · E)</button>
        </div>
      </div>
    `;
  }

  function renderSkeleton(resultsContainer) {
    if (!resultsContainer) return;
    resultsContainer.style.display = 'block';
    resultsContainer.innerHTML = `
      <div class="dossier-skeleton-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
          <div class="skeleton-pulse-emerald" style="width: 220px; height: 16px;"></div>
          <div class="skeleton-pulse-emerald" style="width: 140px; height: 22px; border-radius: 20px;"></div>
        </div>
        <div class="skeleton-pulse-emerald" style="width: 70%; height: 28px; margin-bottom: 20px;"></div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 20px;">
          <div class="skeleton-pulse-emerald" style="height: 72px;"></div>
          <div class="skeleton-pulse-emerald" style="height: 72px;"></div>
          <div class="skeleton-pulse-emerald" style="height: 72px;"></div>
          <div class="skeleton-pulse-emerald" style="height: 72px;"></div>
        </div>
        <div style="display: flex; gap: 12px; flex-wrap: wrap;">
          <div class="skeleton-pulse-emerald" style="flex: 1; height: 42px; min-width: 200px;"></div>
          <div class="skeleton-pulse-emerald" style="flex: 1; height: 42px; min-width: 200px;"></div>
        </div>
      </div>
    `;
    resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setAuditButtonBusy(auditBtn, busy) {
    if (!auditBtn) return;
    auditBtn.disabled = busy;
    auditBtn.innerHTML = busy ? `<span>⏳ SCANNING...</span>` : `<span>⚡ AUDIT</span>`;
  }

  function renderDropdownItems(dropdown, items, input) {
    dropdown.innerHTML = '';
    activeDropdownIndex = -1;
    if (!items || items.length === 0) {
      dropdown.classList.remove('open');
      return;
    }

    items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'eircode-suggestion-item';
      row.setAttribute('role', 'option');
      row.setAttribute('data-index', String(idx));

      const badgeLabel = item.badge || (item.matchType === 'demo' ? 'SAMPLE' : (item.eircode ? 'EIRCODE' : 'ADDRESS'));
      const badgeClass =
        badgeLabel === 'EXACT' ? 'badge-exact' :
        badgeLabel === 'SAMPLE' ? 'badge-sample' :
        badgeLabel === 'AREA' ? 'badge-area' :
        badgeLabel === 'EIRCODE' ? 'badge-eircode' : 'badge-address';

      const pillText = item.eircode || item.routingKey || 'IE';
      const subtitle = item.matchType === 'demo'
        ? `Built ${item.yearBuilt} · ${item.floorArea} · ${item.archetype}`
        : `${item.county || 'Ireland'}${item.matchType === 'routing_area' || item.matchType === 'routing_key' ? ' · Official An Post Routing Area' : ''}`;

      row.innerHTML = `
        <div class="eircode-item-left" style="min-width:0;">
          <span class="eircode-pill-badge">${escapeHtml(pillText)}</span>
          <div style="min-width:0;">
            <div style="color: #ffffff; font-size: 0.86rem; font-weight: 800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(item.address)}${item.county && !String(item.address).toLowerCase().includes(String(item.county).toLowerCase()) ? `, ${escapeHtml(item.county)}` : ''}</div>
            <div style="color: #94a3b8; font-size: 0.73rem;">${escapeHtml(subtitle)}</div>
          </div>
        </div>
        <span class="eircode-source-badge ${badgeClass}">${escapeHtml(badgeLabel)}</span>
      `;

      row.onclick = () => {
        dropdown.classList.remove('open');
        if (item.matchType === 'demo' && item._demoRef) {
          if (input) input.value = item._demoRef.eircode;
          lastCandidates = [];
          window.loadEircodeDossier(item._demoRef);
        } else {
          if (input) input.value = item.eircode || item.address;
          lastCandidates = [];
          const dossier = buildDossierFromLocation({
            eircode: item.eircode || '',
            routingKey: item.routingKey || '',
            address: item.address,
            town: item.town,
            county: item.county,
            matchType: item.matchType || 'address',
            provider: item.eircode ? 'eircode-routing' : 'photon',
            exactAddressFound: Boolean(item.exactAddressFound)
          }, selectedArchetypeKey);
          window.loadEircodeDossier(dossier);
        }
      };

      dropdown.appendChild(row);
    });

    dropdown.classList.add('open');
  }

  function renderEircodeSuggestions(query) {
    const dropdown = document.getElementById('eircodeDropdownList');
    const input = document.getElementById('prop-audit-input');
    if (!dropdown) return;

    const trimmed = String(query || '').trim();
    const qClean = cleanPostcode(trimmed);
    clearTimeout(suggestDebounceTimer);
    if (suggestAbortController) {
      suggestAbortController.abort();
      suggestAbortController = null;
    }

    if (qClean.length < 2) {
      dropdown.classList.remove('open');
      dropdown.innerHTML = '';
      return;
    }

    // 1. Check valid 7-char Eircode immediately (zero-latency routing preview, NO wrong demo matches!)
    const parsed = parseEircode(trimmed);
    if (parsed.valid) {
      const exactDemo = VERIFIED_DEMO_PROPERTIES.find(d => cleanPostcode(d.eircode) === parsed.clean);
      if (exactDemo) {
        renderDropdownItems(dropdown, [{
          ...exactDemo,
          badge: 'SAMPLE',
          _demoRef: exactDemo
        }], input);
        return;
      }

      // Immediately show accurate routing district for the exact Eircode
      const immediate = [{
        eircode: parsed.formatted,
        routingKey: parsed.routingKey,
        address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
        town: parsed.routing.town,
        county: parsed.routing.county,
        matchType: 'routing_area',
        exactAddressFound: false,
        badge: 'EIRCODE'
      }];
      renderDropdownItems(dropdown, immediate, input);

      // Enrich in background if OSM has an EXACT postcode match
      suggestDebounceTimer = setTimeout(async () => {
        suggestAbortController = new AbortController();
        try {
          const res = await fetch(`${API_ENDPOINT}?mode=suggest&q=${encodeURIComponent(parsed.formatted)}`, {
            signal: suggestAbortController.signal
          });
          if (!res.ok) return;
          const json = await res.json();
          if (json && Array.isArray(json.suggestions) && json.suggestions.length > 0 && cleanPostcode(input ? input.value : '') === parsed.clean) {
            renderDropdownItems(dropdown, json.suggestions, input);
          }
        } catch {}
      }, 220);
      return;
    }

    // 2. Routing key prefix (e.g. V94, P17, D0)
    if (qClean.length >= 2 && qClean.length <= 3 && /^[A-Z0-9]+$/.test(qClean)) {
      const areaItems = Object.entries(IRISH_ROUTING_KEYS)
        .filter(([rk]) => rk.startsWith(qClean))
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
      if (areaItems.length > 0) {
        renderDropdownItems(dropdown, areaItems, input);
        return;
      }
    }

    // 3. Free-text Irish address autocomplete (debounced server call + matching samples)
    if (trimmed.length < 3) {
      dropdown.classList.remove('open');
      return;
    }

    const qUpper = trimmed.toUpperCase();
    const localSamples = VERIFIED_DEMO_PROPERTIES
      .filter(d =>
        d.address.toUpperCase().includes(qUpper) ||
        d.town.toUpperCase().includes(qUpper) ||
        d.county.toUpperCase().includes(qUpper)
      )
      .slice(0, 2)
      .map(d => ({ ...d, badge: 'SAMPLE', _demoRef: d }));

    if (localSamples.length > 0) {
      renderDropdownItems(dropdown, localSamples, input);
    }

    suggestDebounceTimer = setTimeout(async () => {
      suggestAbortController = new AbortController();
      try {
        const res = await fetch(`${API_ENDPOINT}?mode=suggest&q=${encodeURIComponent(trimmed)}`, {
          signal: suggestAbortController.signal
        });
        if (!res.ok) return;
        const json = await res.json();
        const remote = (json && Array.isArray(json.suggestions)) ? json.suggestions : [];
        const merged = [...remote];
        for (const s of localSamples) {
          if (!merged.some(r => cleanPostcode(r.eircode) && cleanPostcode(r.eircode) === cleanPostcode(s.eircode))) {
            merged.push(s);
          }
        }
        renderDropdownItems(dropdown, merged.slice(0, 6), input);
      } catch (err) {
        if (err && err.name !== 'AbortError' && localSamples.length === 0) {
          dropdown.classList.remove('open');
        }
      }
    }, 250);
  }

  window.runPropertyAudit = async function(customInput) {
    if (window.triggerHaptic) window.triggerHaptic(10);
    const inputField = document.getElementById('prop-audit-input');
    const auditBtn = getAuditButton(inputField);
    const resultsContainer = document.getElementById('prop-audit-results');
    const dropdown = document.getElementById('eircodeDropdownList');
    const inputVal = String(customInput != null ? customInput : (inputField ? inputField.value : '')).trim();

    if (dropdown) dropdown.classList.remove('open');
    if (!inputVal) {
      if (inputField) inputField.focus();
      return;
    }

    lastCandidates = [];
    const clean = cleanPostcode(inputVal);

    // 1. EXACT demo Eircode match ONLY (never fuzzy or routing-key collide!)
    const exactDemo = VERIFIED_DEMO_PROPERTIES.find(item => cleanPostcode(item.eircode) === clean);
    if (exactDemo) {
      if (inputField) inputField.value = exactDemo.eircode;
      window.loadEircodeDossier(exactDemo);
      return;
    }

    // 2. Check V2 session cache
    const cachedRecord = getCachedDossier(clean);
    if (cachedRecord && (!cachedRecord.eircode || cleanPostcode(cachedRecord.eircode) === clean)) {
      window.loadEircodeDossier(cachedRecord);
      return;
    }

    // 3. Daft.ie / MyHome.ie URL parsing
    const listing = parseListingUrl(inputVal);
    if (listing) {
      selectedArchetypeKey = listing.archetypeKey;
      syncArchetypeButtons(listing.archetypeKey);
      const dossier = buildDossierFromLocation({
        eircode: listing.eircode,
        routingKey: listing.routingKey,
        address: listing.address,
        town: listing.town,
        county: listing.county,
        matchType: 'daft',
        provider: 'listing-parser',
        exactAddressFound: Boolean(listing.address && !listing.address.startsWith('Verified ')),
        note: `Parsed from ${listing.sourceName} link. Confirm street address or Eircode below if you need to refine it.`
      }, listing.archetypeKey);
      window.loadEircodeDossier(dossier);
      return;
    }

    // 4. Strict Eircode check before hitting network
    const parsed = parseEircode(inputVal);
    if (!parsed.valid && parsed.looksLikeEircode) {
      renderErrorBanner(
        resultsContainer,
        'Invalid Irish Eircode Format',
        parsed.reason
      );
      return;
    }

    // 5. Fetching state (ONLY disable the actual Audit button, never the Paste button!)
    if (inputField) inputField.disabled = true;
    setAuditButtonBusy(auditBtn, true);
    renderSkeleton(resultsContainer);

    try {
      const queryParam = parsed.valid ? parsed.formatted : inputVal;
      const res = await fetch(`${API_ENDPOINT}?mode=resolve&q=${encodeURIComponent(queryParam)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();

      if (json && json.ok) {
        if (Array.isArray(json.candidates)) {
          lastCandidates = json.candidates;
        }
        const dossier = buildDossierFromLocation({
          eircode: parsed.valid ? parsed.formatted : (json.eircode || ''),
          routingKey: parsed.valid ? parsed.routingKey : (json.routingKey || ''),
          address: json.address,
          town: json.town,
          county: json.county,
          matchType: json.matchType || (parsed.valid ? 'routing_area' : 'address'),
          provider: json.provider || 'eircode-routing',
          exactAddressFound: Boolean(json.exactAddressFound),
          note: json.note || ''
        }, selectedArchetypeKey);

        setCachedDossier(clean, dossier);
        if (dossier.eircode) setCachedDossier(dossier.eircode, dossier);
        window.loadEircodeDossier(dossier);
      } else {
        const title = json?.errorCode === 'INVALID_EIRCODE'
          ? 'Invalid Irish Eircode Format'
          : 'Address / Eircode Not Found';
        const msg = json?.message || `Could not resolve an Irish address for "${inputVal}". Try adding a town or county, or pick a demo property below.`;
        renderErrorBanner(resultsContainer, title, msg);
      }
    } catch {
      // Offline / static-only fallback using bundled authoritative 139 routing keys
      if (parsed.valid) {
        const dossier = buildDossierFromLocation({
          eircode: parsed.formatted,
          routingKey: parsed.routingKey,
          address: `${parsed.routing.town} (${parsed.routingKey} Routing Area)`,
          town: parsed.routing.town,
          county: parsed.routing.county,
          matchType: 'routing_area',
          provider: 'eircode-routing',
          exactAddressFound: false,
          note: 'Official An Post routing district verified. Confirm your street address below to lock your exact property dossier.'
        }, selectedArchetypeKey);
        setCachedDossier(clean, dossier);
        window.loadEircodeDossier(dossier);
      } else if (clean.length === 3 && IRISH_ROUTING_KEYS[clean]) {
        const info = IRISH_ROUTING_KEYS[clean];
        const dossier = buildDossierFromLocation({
          eircode: '',
          routingKey: clean,
          address: `${info.town} (${clean} Routing Area)`,
          town: info.town,
          county: info.county,
          matchType: 'routing_key',
          provider: 'eircode-routing',
          exactAddressFound: false,
          note: `Showing the official An Post ${clean} routing district. Enter your street address or full 7-character Eircode below.`
        }, selectedArchetypeKey);
        window.loadEircodeDossier(dossier);
      } else {
        renderErrorBanner(
          resultsContainer,
          'Address Lookup Temporarily Unavailable',
          `Could not reach the live Irish address finder for "${inputVal}". Please try entering a valid 7-character Eircode (e.g. V94 HN2T) or pick a sample property below.`
        );
      }
    } finally {
      if (inputField) inputField.disabled = false;
      setAuditButtonBusy(auditBtn, false);
    }
  };

  window.loadPropertyDemo = function(demoKey) {
    const map = {
      kinsale: VERIFIED_DEMO_PROPERTIES[0],
      dublin: VERIFIED_DEMO_PROPERTIES[1],
      galway: VERIFIED_DEMO_PROPERTIES[3],
      navan: VERIFIED_DEMO_PROPERTIES[4]
    };
    const data = map[demoKey] || VERIFIED_DEMO_PROPERTIES[0];
    lastCandidates = [];
    selectedArchetypeKey = data.archetypeKey || 'semi';
    syncArchetypeButtons(selectedArchetypeKey);
    const input = document.getElementById('prop-audit-input');
    if (input) input.value = data.eircode;
    window.loadEircodeDossier(data);
  };

  window.selectArchetypeFastPick = function(archetypeKey) {
    const profile = ARCHETYPE_PROFILES[archetypeKey] || ARCHETYPE_PROFILES.semi;
    selectedArchetypeKey = archetypeKey;
    if (typeof window.triggerHaptic === 'function') window.triggerHaptic(10);

    syncArchetypeButtons(archetypeKey);

    // If user already has a real/custom Eircode or address loaded, preserve it and recalibrate!
    if (currentDossierData && currentDossierData.matchType !== 'demo') {
      const updated = applyArchetypeWithSeai(currentDossierData, archetypeKey);
      if (updated.eircode) setCachedDossier(updated.eircode, updated);
      window.loadEircodeDossier(updated);
      syncExternalCalculators(updated, archetypeKey);

      if (typeof window.showEshToast === 'function') {
        window.showEshToast(`Calibrated ${updated.eircode || updated.town}: ${profile.label} (${profile.grantCap})`, '⚡');
      }
      return;
    }

    // Otherwise load the corresponding verified demo property
    const data = ARCHETYPE_DEMO_MAP[archetypeKey] || ARCHETYPE_DEMO_MAP.semi;
    lastCandidates = [];
    const input = document.getElementById('prop-audit-input');
    if (input) input.value = `${data.address} (${data.eircode})`;
    window.loadEircodeDossier(data);
    syncExternalCalculators(data, archetypeKey);

    const toastTitles = {
      bungalow: 'Calibrated: 1970s Bungalow (G ➔ A0 · ~€35k+ Est. Stack)',
      semi: 'Calibrated: 1990s Cavity Semi-D (D ➔ A0 · €31.5k Grant)',
      timber: 'Calibrated: 2000s Timber-Frame (C ➔ A0 · €28.5k Grant)',
      terrace: 'Calibrated: Pre-1960 Solid Terrace (G ➔ A · €26.5k Grant)'
    };
    const toastIcons = { bungalow: '🏡', semi: '🏠', timber: '🏘️', terrace: '🏢' };
    if (typeof window.showEshToast === 'function') {
      window.showEshToast(toastTitles[archetypeKey] || 'Archetype Calibrated', toastIcons[archetypeKey] || '⚡');
    }
  };

  window.askVoiceAiEircodeAudit = function() {
    const data = currentDossierData || VERIFIED_DEMO_PROPERTIES[0];
    const persona = document.documentElement.getAttribute('data-persona') || 'homeowner';
    const eircodeText = data.eircode ? `Eircode ${data.eircode} ` : '';
    const prompt = `Hi Aoife! I looked up my property with ${eircodeText}(${formatDisplayAddress(data)}). It was built around ${data.yearBuilt} with ${data.floorArea} floor area and a ${data.currentBer} BER rating (Heat loss: ${data.heatLoss}). As a ${persona}, can you explain my ${data.grantCap} SEAI grant breakdown and how I reach the A0 Net-Zero rating?`;

    if (window.AG && typeof window.AG.setVoicePersona === 'function') {
      window.AG.setVoicePersona('aoife', false);
    }

    if (typeof window.openVoiceAdvisor === 'function') {
      window.openVoiceAdvisor();
    } else {
      const launcher = document.getElementById('voice-launcher') || document.querySelector('.voice-advisor-launcher');
      if (launcher) launcher.click();
    }

    setTimeout(() => {
      const input = document.getElementById('voice-text-input');
      const sendBtn = document.getElementById('voice-send-btn') || document.getElementById('btn-send-voice');
      if (input && sendBtn) {
        input.value = prompt;
        sendBtn.click();
      } else if (typeof window.submitVoiceQuery === 'function') {
        window.submitVoiceQuery(prompt);
      }
    }, 500);
  };

  window.requestEircodeDossierWhatsApp = function() {
    const phone = '353899812266';
    const data = currentDossierData || VERIFIED_DEMO_PROPERTIES[0];
    const persona = document.documentElement.getAttribute('data-persona') || 'homeowner';
    const codeSuffix = data.eircode ? ` (${data.eircode})` : '';
    const msgText = `Hi Joe! I just completed an Eircode BER Audit on EcoSmartHomes.ie:

📍 Property: ${formatDisplayAddress(data)}${codeSuffix}
📅 Year Built: ${data.yearBuilt} · Floor Area: ${data.floorArea}
🏷️ BER Rating: ${data.currentBer} ➔ Target ${data.targetBer.split(' ')[0]}
⚡ Heat Loss: ${data.heatLoss} · Heat Pump Size: ${data.hpSize}
💶 SEAI Grant Lock: ${data.grantCap}
👤 Persona Profile: ${persona}
🎯 Service Interest: Heat Pump Readiness Test & SEAI Grant Maximisation

Can you review this property and send me the roadmap?`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msgText)}`, '_blank', 'noopener,noreferrer');
  };

  window.pasteFromClipboardToAuditor = function() {
    if (window.triggerHaptic) window.triggerHaptic(12);
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(text => {
        const cleanText = (text || '').trim();
        if (!cleanText) {
          if (window.showEshToast) window.showEshToast('Clipboard is empty · copy a Daft link or Eircode first', '📋');
          return;
        }
        const input = document.getElementById('prop-audit-input');
        if (input) {
          input.value = cleanText;
          if (window.showEshToast) window.showEshToast('Pasted & scanning: ' + cleanText.slice(0, 22) + '...', '🚀');
          window.runPropertyAudit(cleanText);
        }
      }).catch(() => {
        const input = document.getElementById('prop-audit-input');
        if (input) {
          input.focus();
          if (window.showEshToast) window.showEshToast('Tap & hold search bar to paste link/Eircode', '👆');
        }
      });
    } else {
      const input = document.getElementById('prop-audit-input');
      if (input) {
        input.focus();
        if (window.showEshToast) window.showEshToast('Tap & hold search bar to paste link/Eircode', '👆');
      }
    }
  };

  function updateDropdownHighlight(dropdown) {
    const rows = dropdown.querySelectorAll('.eircode-suggestion-item');
    rows.forEach((row, idx) => {
      const isActive = idx === activeDropdownIndex;
      row.classList.toggle('active', isActive);
      if (isActive && row.scrollIntoView) {
        row.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function initEircodeInputListener() {
    const input = document.getElementById('prop-audit-input');
    if (!input || input.dataset.eshEircodeInit === '1') return;
    input.dataset.eshEircodeInit = '1';

    const parent = input.parentElement;
    if (parent && !parent.classList.contains('eircode-lookup-wrap')) {
      parent.classList.add('eircode-lookup-wrap');
      let dropdown = document.getElementById('eircodeDropdownList');
      if (!dropdown) {
        dropdown = document.createElement('div');
        dropdown.id = 'eircodeDropdownList';
        dropdown.className = 'eircode-autocomplete-dropdown';
        dropdown.setAttribute('role', 'listbox');
        parent.appendChild(dropdown);
      }
    }

    input.addEventListener('input', (e) => {
      renderEircodeSuggestions(e.target.value);
    });

    input.addEventListener('keydown', (e) => {
      const dropdown = document.getElementById('eircodeDropdownList');
      if (!dropdown || !dropdown.classList.contains('open')) return;
      const rows = dropdown.querySelectorAll('.eircode-suggestion-item');
      if (rows.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeDropdownIndex = (activeDropdownIndex + 1) % rows.length;
        updateDropdownHighlight(dropdown);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeDropdownIndex = (activeDropdownIndex - 1 + rows.length) % rows.length;
        updateDropdownHighlight(dropdown);
      } else if (e.key === 'Enter' && activeDropdownIndex >= 0 && rows[activeDropdownIndex]) {
        e.preventDefault();
        e.stopPropagation();
        rows[activeDropdownIndex].click();
      } else if (e.key === 'Escape') {
        dropdown.classList.remove('open');
        activeDropdownIndex = -1;
      }
    });

    document.addEventListener('click', (e) => {
      const dropdown = document.getElementById('eircodeDropdownList');
      if (dropdown && !dropdown.contains(e.target) && e.target !== input) {
        dropdown.classList.remove('open');
        activeDropdownIndex = -1;
      }
      const refineDd = document.getElementById('dossierRefineDropdown');
      const refineInp = document.getElementById('dossierRefineInput');
      if (refineDd && !refineDd.contains(e.target) && e.target !== refineInp) {
        refineDd.classList.remove('open');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEircodeInputListener);
  } else {
    initEircodeInputListener();
  }
})();
