/**
 * js/solar-estimator.js
 * Satellite Roof-Scan AI & Clean Export Guarantee (CEG) Estimator
 * EcoSmartHomes Ireland · Powered by all 139 An Post Eircode Routing Keys + SEAI National BER Register Benchmarks
 */

(function() {
  'use strict';

  // Official 139 Irish Eircode routing keys -> town & county
  const ROUTING_KEYS = {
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

  // All 26 Irish county default irradiance, sun hours, and centroid coordinates
  const COUNTY_META = {
    Carlow:    { lat: 52.8365, lng: -6.9341, solar: 1015, sunHours: 1475 },
    Cavan:     { lat: 53.9908, lng: -7.3606, solar: 950,  sunHours: 1360 },
    Clare:     { lat: 52.8463, lng: -8.9807, solar: 970,  sunHours: 1400 },
    Cork:      { lat: 51.8985, lng: -8.4756, solar: 1025, sunHours: 1490 },
    Donegal:   { lat: 54.9547, lng: -7.7340, solar: 920,  sunHours: 1310 },
    Dublin:    { lat: 53.3498, lng: -6.2603, solar: 1005, sunHours: 1455 },
    Galway:    { lat: 53.2707, lng: -9.0568, solar: 960,  sunHours: 1380 },
    Kerry:     { lat: 52.2713, lng: -9.6999, solar: 1010, sunHours: 1465 },
    Kildare:   { lat: 53.2158, lng: -6.6669, solar: 990,  sunHours: 1435 },
    Kilkenny:  { lat: 52.6541, lng: -7.2448, solar: 1005, sunHours: 1460 },
    Laois:     { lat: 53.0328, lng: -7.2995, solar: 980,  sunHours: 1415 },
    Leitrim:   { lat: 54.1157, lng: -8.0020, solar: 935,  sunHours: 1335 },
    Limerick:  { lat: 52.6680, lng: -8.5710, solar: 980,  sunHours: 1420 },
    Longford:  { lat: 53.7276, lng: -7.7933, solar: 955,  sunHours: 1370 },
    Louth:     { lat: 53.9979, lng: -6.4059, solar: 980,  sunHours: 1420 },
    Mayo:      { lat: 53.8576, lng: -9.2988, solar: 940,  sunHours: 1345 },
    Meath:     { lat: 53.6528, lng: -6.6814, solar: 990,  sunHours: 1430 },
    Monaghan:  { lat: 54.2492, lng: -6.9683, solar: 950,  sunHours: 1360 },
    Offaly:    { lat: 53.2734, lng: -7.4889, solar: 975,  sunHours: 1410 },
    Roscommon: { lat: 53.6276, lng: -8.1891, solar: 955,  sunHours: 1370 },
    Sligo:     { lat: 54.2766, lng: -8.4761, solar: 925,  sunHours: 1320 },
    Tipperary: { lat: 52.4738, lng: -7.9056, solar: 990,  sunHours: 1435 },
    Waterford: { lat: 52.2593, lng: -7.1101, solar: 1045, sunHours: 1530 },
    Westmeath: { lat: 53.5264, lng: -7.3389, solar: 965,  sunHours: 1390 },
    Wexford:   { lat: 52.3369, lng: -6.4633, solar: 1060, sunHours: 1560 },
    Wicklow:   { lat: 52.9808, lng: -6.0446, solar: 1015, sunHours: 1475 }
  };

  const orientationMultipliers = {
    'South': 1.0,
    'South-East': 0.95,
    'South-West': 0.95,
    'East': 0.82,
    'West': 0.82
  };

  let currentLocationMeta = {
    town: 'Limerick',
    county: 'Limerick',
    routingKey: 'V94',
    ...COUNTY_META.Limerick
  };

  function formatSeaiMonthYear(isoDate) {
    if (!isoDate) return '2026';
    const parts = String(isoDate).split('-');
    if (parts.length < 2) return String(isoDate);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(parts[1], 10) - 1;
    return months[idx] ? `${months[idx]} ${parts[0]}` : parts[0];
  }

  function updateSeaiSolarStrip(county) {
    const strip = document.getElementById('seai-solar-benchmark-strip');
    if (!strip) return;
    const root = window.SEAI_BENCHMARKS;
    const cdata = root?.counties?.[county];
    if (!cdata || !cdata.solarPvCount) {
      strip.style.display = 'none';
      return;
    }

    const badge = document.getElementById('seai-solar-badge');
    const summary = document.getElementById('seai-solar-summary');
    const outputEl = document.getElementById('seai-solar-output');
    const arrayEl = document.getElementById('seai-solar-array');
    const battEl = document.getElementById('seai-solar-battery');

    const dateLabel = formatSeaiMonthYear(root.meta?.latestAssessmentDate || '');
    if (badge) badge.textContent = `SEAI REGISTER · ${dateLabel.toUpperCase()}`;
    if (summary) {
      summary.textContent = `Co. ${county}: ${cdata.solarPvCount.toLocaleString()} assessed homes with Solar PV (${cdata.solarPvPct}% of BERs)`;
    }
    if (outputEl) {
      outputEl.textContent = cdata.solarMedianOutputKwh
        ? `${cdata.solarMedianOutputKwh.toLocaleString()} kWh/yr`
        : '—';
    }
    if (arrayEl) {
      if (cdata.solarMedianPanels && cdata.solarMedianKwp) {
        arrayEl.textContent = `${cdata.solarMedianPanels} panels (${cdata.solarMedianKwp} kWp)`;
      } else if (cdata.solarMedianKwp) {
        arrayEl.textContent = `${cdata.solarMedianKwp} kWp`;
      } else {
        arrayEl.textContent = '—';
      }
    }
    if (battEl) {
      battEl.textContent = `${Math.round(cdata.batteryPctOfPv || 0)}%`;
    }

    strip.style.display = 'flex';
  }

  function updateSolarCalculations() {
    const slider = document.getElementById('solar-panel-slider');
    const panelCountEl = document.getElementById('solar-panel-count-display');
    const countySelect = document.getElementById('solar-county-select');
    const orientationSelect = document.getElementById('solar-orientation-select');
    const batteryToggle = document.getElementById('solar-battery-toggle');
    const roofGrid = document.getElementById('solar-roof-panel-grid');

    if (!slider) return;

    const panelCount = parseInt(slider.value, 10);
    const county = countySelect ? countySelect.value : (currentLocationMeta?.county || 'Limerick');
    const orientation = orientationSelect ? orientationSelect.value : 'South';
    const hasBattery = batteryToggle ? batteryToggle.checked : false;
    const cMeta = COUNTY_META[county] || COUNTY_META.Limerick;

    const systemSizeKwp = panelCount * 0.43; // 430W tier-1 panels
    if (panelCountEl) panelCountEl.textContent = `${panelCount} Panels (${systemSizeKwp.toFixed(1)} kWp)`;

    if (roofGrid) {
      roofGrid.innerHTML = '';
      for (let i = 0; i < panelCount; i++) {
        const p = document.createElement('div');
        p.className = 'roof-solar-panel';
        p.innerHTML = `<span class="panel-cell-glimmer"></span><span style="position: absolute; bottom: 3px; right: 4px; font-size: 7px; color: #38bdf8; font-weight: 700;">430W</span>`;
        roofGrid.appendChild(p);
      }
    }

    const baseYield = cMeta.solar || 980;
    const orientMult = orientationMultipliers[orientation] || 1.0;
    const totalAnnualKwh = Math.round(systemSizeKwp * baseYield * orientMult);

    const importTariff = 0.34;
    const exportTariff = 0.19; // 19c/kWh representative Dec 2026 CEG (range 17.16c–19.50c/kWh)

    const selfConsumptionPct = hasBattery ? 0.80 : 0.45;
    const exportPct = 1.0 - selfConsumptionPct;

    const selfConsumedKwh = Math.round(totalAnnualKwh * selfConsumptionPct);
    const exportedKwh = Math.round(totalAnnualKwh * exportPct);

    const annualBillSavings = Math.round(selfConsumedKwh * importTariff);
    const annualCegExport = Math.round(exportedKwh * exportTariff);
    const totalAnnualBenefit = annualBillSavings + annualCegExport;

    // SEAI Grant Calculation (2026 scheme: €700/kWp first 2kWp + €200/kWp up to 4kWp = max €1,800; + €600 ≥5kWh battery grant)
    let seaiGrant = 0;
    if (systemSizeKwp <= 2.0) {
      seaiGrant = Math.round(systemSizeKwp * 700);
    } else {
      seaiGrant = Math.min(1800, Math.round(1400 + (systemSizeKwp - 2.0) * 200));
    }
    if (hasBattery) {
      seaiGrant += 600;
    }

    const grossCost = Math.round((systemSizeKwp * 1250) + (hasBattery ? 2800 : 0));
    const netCost = Math.max(0, grossCost - seaiGrant);
    const paybackYears = (netCost / (totalAnnualBenefit || 1)).toFixed(1);
    const lifetimeSavings = Math.round((totalAnnualBenefit * 25) - netCost);

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setTxt('solar-val-kwh', `${totalAnnualKwh.toLocaleString()} kWh/yr`);
    setTxt('solar-val-bill-cut', `€${annualBillSavings.toLocaleString()}/yr`);
    setTxt('solar-val-ceg-cash', `€${annualCegExport.toLocaleString()}/yr`);
    setTxt('solar-val-total-benefit', `€${totalAnnualBenefit.toLocaleString()}/yr`);
    setTxt('solar-val-grant', `€${seaiGrant.toLocaleString()}`);
    setTxt('solar-val-net-cost', `€${netCost.toLocaleString()}`);
    setTxt('solar-val-payback', `${paybackYears} Years`);
    setTxt('solar-val-25yr', `€${lifetimeSavings.toLocaleString()}`);

    setTxt('hud-roof-area', `${(panelCount * 2.1).toFixed(1)} m² usable`);
    setTxt('hud-sun-hours', `${cMeta.sunHours.toLocaleString()} hrs/yr`);
    setTxt('hud-irradiance', `${baseYield.toLocaleString()} kWh/kWp`);

    updateSeaiSolarStrip(county);
  }

  function handleEircodeScan(eircodeVal) {
    const clean = String(eircodeVal || '').trim().toUpperCase().replace(/[\s-]+/g, '');
    const prefix = clean.slice(0, 3);
    const routing = ROUTING_KEYS[prefix];
    const countySelect = document.getElementById('solar-county-select');
    const hudBadge = document.getElementById('satellite-hud-location');
    const hudStatus = document.getElementById('satellite-scan-status');

    if (routing) {
      const cMeta = COUNTY_META[routing.county] || COUNTY_META.Limerick;
      currentLocationMeta = { town: routing.town, county: routing.county, routingKey: prefix, ...cMeta };

      if (hudBadge) {
        hudBadge.textContent = '';
        hudBadge.appendChild(document.createTextNode('📍 '));
        const strong = document.createElement('strong');
        strong.textContent = `${routing.town}, Co. ${routing.county}`;
        hudBadge.appendChild(strong);
        hudBadge.appendChild(document.createTextNode(` (Lat: ${cMeta.lat.toFixed(4)}, Lng: ${cMeta.lng.toFixed(4)})`));
      }
      if (hudStatus) {
        hudStatus.textContent = `🛰️ Routing key ${prefix} locked · Co. ${routing.county} Solar Profile (${cMeta.solar.toLocaleString()} kWh/kWp)`;
      }
      if (countySelect && COUNTY_META[routing.county]) {
        countySelect.value = routing.county;
      }
    } else if (prefix.length >= 3) {
      if (hudBadge) {
        hudBadge.textContent = `⚠️ Enter a valid Irish Eircode prefix (e.g. V94, Y35, D04, F92)`;
      }
      if (hudStatus) {
        hudStatus.textContent = `Select your county below or check the first 3 characters of your Eircode.`;
      }
    }

    updateSolarCalculations();
  }

  function initSolarEstimator() {
    const slider = document.getElementById('solar-panel-slider');
    const countySelect = document.getElementById('solar-county-select');
    const orientationSelect = document.getElementById('solar-orientation-select');
    const batteryToggle = document.getElementById('solar-battery-toggle');
    const eircodeInput = document.getElementById('solar-eircode-input');

    if (slider) slider.addEventListener('input', updateSolarCalculations);
    if (countySelect) {
      countySelect.addEventListener('change', () => {
        const county = countySelect.value;
        const cMeta = COUNTY_META[county] || COUNTY_META.Limerick;
        currentLocationMeta = { town: county, county, routingKey: '', ...cMeta };
        const hudBadge = document.getElementById('satellite-hud-location');
        if (hudBadge) {
          hudBadge.textContent = '';
          hudBadge.appendChild(document.createTextNode('📍 '));
          const strong = document.createElement('strong');
          strong.textContent = `Co. ${county}`;
          hudBadge.appendChild(strong);
          hudBadge.appendChild(document.createTextNode(` (Lat: ${cMeta.lat.toFixed(4)}, Lng: ${cMeta.lng.toFixed(4)})`));
        }
        updateSolarCalculations();
      });
    }
    if (orientationSelect) orientationSelect.addEventListener('change', updateSolarCalculations);
    if (batteryToggle) batteryToggle.addEventListener('change', updateSolarCalculations);

    if (eircodeInput) {
      eircodeInput.addEventListener('input', () => {
        handleEircodeScan(eircodeInput.value);
      });
    }

    handleEircodeScan(eircodeInput ? eircodeInput.value : 'V94 ED21');
    updateSolarCalculations();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSolarEstimator);
  } else {
    initSolarEstimator();
  }

  window.updateSolarCalculations = updateSolarCalculations;
})();
