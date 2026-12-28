/**
 * site/js/carbon-clock.js
 * Irish Carbon Tax & Fossil Fuel Penalty Escalator Engine (2026-2030)
 * EcoSmartHomes Ireland
 */

(function() {
  'use strict';

  // National Carbon Tax Base Ticker
  // May 1, 2026 Baseline: ~€420,000,000 collected annually (~€13.31 per second across Ireland)
  const START_DATE = new Date('2026-05-01T00:00:00Z').getTime();
  const BASE_COLLECTED = 428500000;
  const RATE_PER_SEC = 13.58;

  function initNationalTicker() {
    const tickerEl = document.getElementById('national-carbon-ticker');
    if (!tickerEl) return;

    function tick() {
      const now = Date.now();
      const elapsedSec = Math.max(0, (now - START_DATE) / 1000);
      const totalTax = BASE_COLLECTED + (elapsedSec * RATE_PER_SEC);
      tickerEl.textContent = '€' + Math.floor(totalTax).toLocaleString();
      requestAnimationFrame(tick);
    }
    tick();
  }

  // Budget 2027 Statutory Domestic Heating Carbon Tax (frozen 2026-2030)
  // Auto fuels (petrol/diesel) sit at €71.00/tonne separately.
  const DOMESTIC_CARBON_TAX = 48.50;

  // Illustrative EU ETS2 residential heating carbon price scenario (scheduled from 2028; market-determined)
  const ETS2_ILLUSTRATIVE = {
    2026: 0,
    2027: 0,
    2028: 45.00,
    2029: 50.00,
    2030: 55.00
  };

  // Emissions per fuel unit (kg CO2) and Irish VAT rate applied on top of carbon tax
  // Kerosene: 2.54 kg CO2 / Litre (13.5% VAT)
  // Natural Gas: 0.203 kg CO2 / kWh (9% VAT)
  // LPG: 1.55 kg CO2 / Litre (13.5% VAT)
  // Coal/Solid Fuel: 3.85 kg CO2 / kg (13.5% VAT)
  const emissionFactors = {
    'oil': { factor: 2.54, vat: 0.135, unit: 'Litres', defaultVol: 1800, min: 500, max: 4000, step: 100 },
    'gas': { factor: 0.203, vat: 0.09, unit: 'kWh', defaultVol: 16000, min: 4000, max: 35000, step: 1000 },
    'lpg': { factor: 1.55, vat: 0.135, unit: 'Litres', defaultVol: 2200, min: 500, max: 5000, step: 100 },
    'coal': { factor: 3.85, vat: 0.135, unit: 'Bags (40kg)', defaultVol: 40, min: 10, max: 120, step: 5, multiplier: 40 }
  };

  function updateHouseholdCarbonMath() {
    const fuelSelect = document.getElementById('tax-fuel-type');
    const volSlider = document.getElementById('tax-volume-slider');
    const volDisplay = document.getElementById('tax-volume-display');

    if (!fuelSelect || !volSlider) return;

    const fuelType = fuelSelect.value || 'oil';
    const fuelConfig = emissionFactors[fuelType] || emissionFactors['oil'];
    const volume = parseFloat(volSlider.value) || fuelConfig.defaultVol;
    const vatPctLabel = (fuelConfig.vat * 100).toFixed(fuelConfig.vat === 0.09 ? 0 : 1);

    if (volDisplay) {
      volDisplay.textContent = `${volume.toLocaleString()} ${fuelConfig.unit}/year`;
    }

    // Calculate annual CO2 in Tonnes
    const effectiveUnits = fuelType === 'coal' ? volume * (fuelConfig.multiplier || 40) : volume;
    const co2TonnesPerYear = (effectiveUnits * fuelConfig.factor) / 1000;

    let cumulativeTax2026to2030 = 0;
    const years = [2026, 2027, 2028, 2029, 2030];

    years.forEach(year => {
      const combinedRate = DOMESTIC_CARBON_TAX + ETS2_ILLUSTRATIVE[year];
      const totalYearTax = co2TonnesPerYear * combinedRate * (1 + fuelConfig.vat);

      cumulativeTax2026to2030 += totalYearTax;

      const yearEl = document.getElementById(`tax-val-${year}`);
      if (yearEl) {
        yearEl.textContent = `€${Math.round(totalYearTax).toLocaleString()}`;
      }
    });

    const statutoryOnly5Yr = co2TonnesPerYear * DOMESTIC_CARBON_TAX * (1 + fuelConfig.vat) * 5;
    const roundedCum = Math.round(cumulativeTax2026to2030);
    const roundedStat = Math.round(statutoryOnly5Yr);
    const roundedEts2 = Math.max(0, roundedCum - roundedStat);

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const year2026Tax = co2TonnesPerYear * DOMESTIC_CARBON_TAX * (1 + fuelConfig.vat);
    const year2030Tax = co2TonnesPerYear * (DOMESTIC_CARBON_TAX + ETS2_ILLUSTRATIVE[2030]) * (1 + fuelConfig.vat);

    setTxt('tax-val-2026-bite', `€${Math.round(year2026Tax).toLocaleString()}/yr`);
    setTxt('tax-val-2030-bite', `€${Math.round(year2030Tax).toLocaleString()}/yr`);
    setTxt('tax-val-cumulative', `€${roundedCum.toLocaleString()}`);
    setTxt(
      'tax-val-breakdown',
      `€${roundedStat.toLocaleString()} Irish carbon tax (€48.50/t) + ~€${roundedEts2.toLocaleString()} illustrative 2028–2030 EU ETS2 (incl. ${vatPctLabel}% VAT)`
    );
    setTxt('tax-val-co2-tonnes', `${co2TonnesPerYear.toFixed(1)} Tonnes CO₂/yr`);

    // Inaction comparison: 5 years of fuel + tax inflation vs Heat Pump Net Cost
    const totalEstimatedFossilSpend5Yr = Math.round((volume * 1.25 * 5) + cumulativeTax2026to2030);
    setTxt('tax-val-inaction-spend', `€${totalEstimatedFossilSpend5Yr.toLocaleString()}`);
  }

  function handleFuelChange() {
    const fuelSelect = document.getElementById('tax-fuel-type');
    const volSlider = document.getElementById('tax-volume-slider');
    const volLabel = document.getElementById('tax-slider-label');

    if (!fuelSelect || !volSlider) return;

    const fuelType = fuelSelect.value;
    const config = emissionFactors[fuelType] || emissionFactors['oil'];

    volSlider.min = config.min;
    volSlider.max = config.max;
    volSlider.step = config.step;
    volSlider.value = config.defaultVol;

    if (volLabel) {
      volLabel.textContent = `Annual Fuel Consumption (${config.unit}):`;
    }

    updateHouseholdCarbonMath();
  }

  function initCarbonApp() {
    initNationalTicker();

    const fuelSelect = document.getElementById('tax-fuel-type');
    const volSlider = document.getElementById('tax-volume-slider');

    if (fuelSelect) fuelSelect.addEventListener('change', handleFuelChange);
    if (volSlider) volSlider.addEventListener('input', updateHouseholdCarbonMath);

    updateHouseholdCarbonMath();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCarbonApp);
  } else {
    initCarbonApp();
  }

  window.updateHouseholdCarbonMath = updateHouseholdCarbonMath;
})();
