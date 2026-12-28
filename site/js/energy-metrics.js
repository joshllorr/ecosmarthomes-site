/* EcoSmartHomes Shared Energy Metrics & Grants Module (Dec 2026 SEAI & EPBD Unified Scale: A0 to G) */
window.ECOSMART_METRICS = window.ECOSMART_METRICS || {};

window.ECOSMART_METRICS.version = "Dec 2026 SEAI & EPBD Unified Scale";
window.ECOSMART_METRICS.effectiveDate = "2026-12-28";

window.ECOSMART_METRICS.grants = {
  heat_pump: {
    amount: 14500,
    base_amount: 12500,
    scrappage_bonus: 2000,
    apartment_amount: 11500,
    label: "Air-to-Water Heat Pump package (up to €12,500 base + €2,000 boiler scrappage; €11,500 apts)",
    category: "Heating",
    scheme: "SEAI Home Energy Grants",
    updated: "2026-12-28"
  },
  wall_insulation: {
    amount: 8000,
    range: "€3,000–€8,000",
    label: "External Wall Insulation (€3,000–€8,000 by house type)",
    category: "Fabric",
    scheme: "SEAI Home Energy Grants",
    updated: "2026-12-28"
  },
  windows_doors: { amount: 5600, label: "Triple Glazed Windows & Doors", category: "Fabric", scheme: "SEAI Home Energy Grants", updated: "2026-05-01" },
  attic_insulation: {
    amount: 2000,
    standard_tiers: { apartment: 1100, mid_terrace: 1400, semi_detached: 1500, detached: 2000 },
    enhanced_max: 2500,
    label: "Attic Insulation (€1,100–€2,000 std; up to €2,500 enhanced FTB/welfare/HAP/RAS)",
    category: "Fabric",
    scheme: "SEAI Home Energy Grants",
    updated: "2026-12-28"
  },
  solar_pv: {
    amount: 1800,
    battery_grant: 600,
    combined_standard: 2400,
    welfare_ras_max: 9000,
    eligible_build: "pre-2025",
    label: "Rooftop Solar PV (pre-2025; €1,800 PV + €600 ≥5 kWh battery; 0% VAT bundled / 23% battery-only; up to €9,000 welfare/RAS)",
    category: "Microgeneration",
    scheme: "Solar PV Grant (Oct 2026 Expansion)",
    updated: "2026-12-28"
  },
  solar_battery: {
    amount: 600,
    label: "Solar Battery Storage (≥5 kWh, Oct 2026)",
    vat_note: "0% VAT bundled with PV; 23% VAT standalone",
    category: "Microgeneration",
    scheme: "Solar PV Grant (Oct 2026 Expansion)",
    updated: "2026-12-28"
  },
  heating_controls: { amount: 700, label: "Smart Heating Controls Upgrade", category: "Controls", scheme: "SEAI Grants", updated: "2026-05-01" },
  one_stop_shop: { amount: 35000, label: "One Stop Shop (Whole-House Deep Retrofit)", category: "Deep Retrofit", scheme: "One Stop Shop", note: "Fixed per-measure grants deducted upfront (no single headline cap; deep retrofits typically stack to €25,000–€35,000+)", updated: "2026-12-28" },
  solar_export_payments: { amount_min: 190, amount_max: 340, label: "Clean Export Guarantee (CEG Payouts)", category: "Microgeneration", scheme: "Clean Export Guarantee", note: "~18.5c–19.5c/kWh standard export credit (range 17.16c–19.50c)", updated: "2026-12-28" }
};

// Official New Irish BER Scale (A0 to G) — EPBD Framework
window.ECOSMART_METRICS.ber_scale = {
  'A0': { label: 'A0', minKwh: 0,   maxKwh: 42,  kwh: 30,  co2: 0.2, color: '#1d4ed8', fuelEst: 350,  desc: 'Zero-Emission Building (ZEB / NZEB) · ≤42 kWh/m²/yr · Positive Energy Grid Contributor' },
  'A':  { label: 'A',  minKwh: 43,  maxKwh: 75,  kwh: 60,  co2: 0.6, color: '#00875a', fuelEst: 650,  desc: 'Deep Retrofit Gold Standard · ≤75 kWh/m²/yr · Heat Pump + Solar + Full Wrap' },
  'B':  { label: 'B',  minKwh: 76,  maxKwh: 150, kwh: 115, co2: 1.6, color: '#22c55e', fuelEst: 1200, desc: 'SEAI National Cost-Optimal Standard · ≤150 kWh/m²/yr · Minimum Target for Grants' },
  'C':  { label: 'C',  minKwh: 151, maxKwh: 225, kwh: 190, co2: 2.8, color: '#84cc16', fuelEst: 1950, desc: 'Moderate Efficiency · ≤225 kWh/m²/yr · Typical 2000s Housing Stock' },
  'D':  { label: 'D',  minKwh: 226, maxKwh: 275, kwh: 250, co2: 4.2, color: '#eab308', fuelEst: 2750, desc: 'Typical Irish Average · ≤275 kWh/m²/yr · 1980s-1990s Semi-D' },
  'E':  { label: 'E',  minKwh: 276, maxKwh: 325, kwh: 300, co2: 5.4, color: '#f97316', fuelEst: 3400, desc: 'Poor Thermal Efficiency · ≤325 kWh/m²/yr · High Heat Loss (~2.10 W/m²K Walls)' },
  'F':  { label: 'F',  minKwh: 326, maxKwh: 375, kwh: 350, co2: 6.6, color: '#ea580c', fuelEst: 4200, desc: 'Severe Heat Loss · ≤375 kWh/m²/yr · EU EPBD 2030 Mandatory Upgrade Target' },
  'G':  { label: 'G',  minKwh: 376, maxKwh: 650, kwh: 450, co2: 8.5, color: '#dc2626', fuelEst: 5400, desc: 'Worst Performance (>375 kWh/m²/yr) · Deep Retrofit Stack (€25k–€35k+ per-measure) or €0 Warmer Homes' }
};

window.ECOSMART_METRICS.calcNetCost = function(grossCost, measures) {
  let grantTotal = 0;
  if (measures.includes('heat_pump')) grantTotal += this.grants.heat_pump.amount;
  if (measures.includes('attic_insulation')) grantTotal += this.grants.attic_insulation.amount;
  if (measures.includes('wall_insulation')) grantTotal += this.grants.wall_insulation.amount;
  if (measures.includes('solar_pv')) grantTotal += this.grants.solar_pv.amount;
  if (measures.includes('solar_battery')) grantTotal += this.grants.solar_battery.amount;
  if (measures.includes('one_stop_shop')) grantTotal += this.grants.one_stop_shop.amount;
  return Math.max(0, grossCost - grantTotal);
};
