/**
 * /api/solar-estimate.js
 * Vercel Serverless Function: Irish Solar PV & Clean Export Guarantee (CEG) Engine
 * Covers all 26 Irish counties and attaches live SEAI National BER Register county PV benchmarks.
 */

import fs from 'fs';
import path from 'path';

let cachedBenchmarks = null;
function loadSeaiBenchmarks() {
  if (cachedBenchmarks !== null) return cachedBenchmarks;
  try {
    const filePath = path.join(process.cwd(), 'data', 'seai-benchmarks.json');
    cachedBenchmarks = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    cachedBenchmarks = false;
  }
  return cachedBenchmarks;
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
    const {
      eircode = '',
      county = 'Limerick',
      panels = 10,
      hasBattery = false,
      orientation = 'South',
      monthlyBill = 180
    } = req.body || {};

    const panelCount = Math.max(4, Math.min(24, parseInt(panels, 10) || 10));
    const systemSizeKwp = (panelCount * 0.43); // 430W modern tier-1 panels

    // All 26 Irish county solar regional yield factors (kWh per kWp per year)
    const regionalYields = {
      Carlow: 1015, Cavan: 950, Clare: 970, Cork: 1025,
      Donegal: 920, Dublin: 1005, Galway: 960, Kerry: 1010,
      Kildare: 990, Kilkenny: 1005, Laois: 980, Leitrim: 935,
      Limerick: 980, Longford: 955, Louth: 980, Mayo: 940,
      Meath: 990, Monaghan: 950, Offaly: 975, Roscommon: 955,
      Sligo: 925, Tipperary: 990, Waterford: 1045, Westmeath: 965,
      Wexford: 1060, Wicklow: 1015
    };

    const orientationMultipliers = {
      'South': 1.0,
      'South-East': 0.95,
      'South-West': 0.95,
      'East': 0.82,
      'West': 0.82
    };

    const baseYield = regionalYields[county] || 980;
    const orientMult = orientationMultipliers[orientation] || 1.0;

    const totalAnnualKwh = Math.round(systemSizeKwp * baseYield * orientMult);

    const exportTariffPerKwh = 0.19; // 19c/kWh representative Dec 2026 Irish CEG (range 17.16c–19.50c/kWh)
    const importTariffPerKwh = 0.34;

    const selfConsumptionPercent = hasBattery ? 0.80 : 0.45;
    const exportPercent = 1.0 - selfConsumptionPercent;

    const selfConsumedKwh = Math.round(totalAnnualKwh * selfConsumptionPercent);
    const exportedKwh = Math.round(totalAnnualKwh * exportPercent);

    const annualBillSavings = Math.round(selfConsumedKwh * importTariffPerKwh);
    const annualCegExportEarnings = Math.round(exportedKwh * exportTariffPerKwh);
    const totalAnnualBenefit = annualBillSavings + annualCegExportEarnings;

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
    const lifetime25YrSavings = Math.round((totalAnnualBenefit * 25) - netCost);

    const benchmarks = loadSeaiBenchmarks();
    const cBench = benchmarks && benchmarks.counties ? benchmarks.counties[county] : null;
    const seaiCountyBenchmark = cBench ? {
      county,
      solarPvCount: cBench.solarPvCount,
      solarPvPct: cBench.solarPvPct,
      solarMedianOutputKwh: cBench.solarMedianOutputKwh,
      solarMedianKwp: cBench.solarMedianKwp,
      solarMedianPanels: cBench.solarMedianPanels,
      batteryPctOfPv: cBench.batteryPctOfPv,
      latestAssessmentDate: benchmarks.meta?.latestAssessmentDate || ''
    } : null;

    return res.status(200).json({
      success: true,
      data: {
        eircode,
        county,
        panels: panelCount,
        systemSizeKwp: parseFloat(systemSizeKwp.toFixed(2)),
        hasBattery,
        orientation,
        totalAnnualKwh,
        selfConsumedKwh,
        exportedKwh,
        annualBillSavings,
        annualCegExportEarnings,
        totalAnnualBenefit,
        seaiGrant,
        grossCost,
        netCost,
        paybackYears: parseFloat(paybackYears),
        lifetime25YrSavings,
        co2SavedKgPerYear: Math.round(totalAnnualKwh * 0.348),
        seaiCountyBenchmark
      }
    });
  } catch (err) {
    console.error('Solar estimator error:', err);
    return res.status(500).json({ error: 'Solar calculation failed: ' + (err.message || err) });
  }
}
