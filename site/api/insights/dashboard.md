---
title: "EcoSmartHomes - Energy & Financial Insights Dashboard"
version: "2.1.0"
date: "2026-12-30"
domain: "www.ecosmarthomes.ie"
format: "markdown/structured-agent-data"
category: "Energy Metrics"
---

# EcoSmartHomes: Retrofit Insights & Financial Analytics (Dec 2026)

## 1. Key Financial & Energy KPIs (Ireland Benchmark — Dec 2026)

- **SEAI Heat Pump Grant**: Up to **€14,500** for houses (€10,500 unit + €2,000 central heating + €2,000 boiler scrappage) / **€11,500** for apartments (0% VAT, pre-2021, HLI ≤ 2.0 with 2.0–2.3 exemption).
- **SEAI Solar PV & Battery (Oct 2026)**: **€1,800** PV + **€600** battery (≥5 kWh) = **€2,400** standard; up to **€9,000** enhanced welfare/RAS (pre-2025; 0% VAT bundled, 23% standalone battery).
- **Clean Export Guarantee (CEG, Dec 2026)**: **17.16c–19.50c/kWh** — Electric Ireland & SSE Airtricity **19.50c**; Bord Gáis, Energia, Flogas & Pinergy ex-VAT **18.50c**; Yuno **17.16c**. Tax-free first **€400/yr per named billholder** (extended through 31 Dec 2028; rising to **€600**).
- **Smart Meter EV / Night-Boost Tariffs**: **~8.87c–13.66c/kWh** (typically 02:00–05:00 / 06:00 windows).
- **Green Mortgage Rates (Dec 2026)**:
  - **AIB**: **3.10%** (3-yr fixed, ≤80% LTV)
  - **BOI EcoSaver**: **3.10%** (4-yr fixed A-rated, tiered including C)
  - **Haven**: **3.20%** (4-yr fixed)
  - **PTSB**: **3.25%** (5-yr fixed)
  - **ECB Benchmark Rate**: **2.90%**
  - Qualifying bands: **A1–B3** or simplified **A/B** (A0–G scale effective 24 May 2026).
- **SBCI Home Energy Upgrade Loan**: **€5,000–€75,000 unsecured** (max 3 properties / €225k, 1–10 yrs, ≥75% eligible energy works, min 20% BER uplift); Credit Unions from **2.99%**, AIB & BOI from **~3.0% variable**, PTSB from **~3.55%**, Avant Money / An Post Money.
- **Carbon Tax (Budget 2027)**:
  - **Domestic heating kerosene / natural gas**: **€48.50/t CO₂** (**frozen to 2030**; **EU ETS2** heating carbon pricing begins **2028**).
  - **Auto petrol / diesel**: **€71.00/t CO₂**.

## 2. Agent Decision Formulas

```
Net Out of Pocket Cost = Gross Quotation - Sum(Applicable Fixed Per-Measure SEAI Grants)
Annual Energy Savings = Pre_Retrofit_Fuel_Cost - Post_Retrofit_Fuel_Cost + CEG_Export_Income
Annual Mortgage Savings = (Current_Rate_Monthly_Payment - Green_Rate_Monthly_Payment) * 12
Total Annual Cashflow Benefit = Annual Energy Savings + Annual Mortgage Savings
Payback Period (Years) = Net Out of Pocket Cost / Total Annual Cashflow Benefit
```

## 3. EcoSmartHomes Interactive Tools
- Solar PV & CEG Estimator: `https://www.ecosmarthomes.ie/solar`
- Battery Arbitrage Engine: `https://www.ecosmarthomes.ie/battery-arbitrage`
- Green Mortgage Arbitrage: `https://www.ecosmarthomes.ie/green-mortgage`
- SBCI Loan Stacker: `https://www.ecosmarthomes.ie/retrofit-loan`
- Carbon Tax Liability Ticker: `https://www.ecosmarthomes.ie/carbon-tax`
