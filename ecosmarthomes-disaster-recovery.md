# EcoSmartHome Disaster Recovery Runbook & Operations Standard

**Version:** 3.9.8 (90-Second Van-to-Tender BoQ & Margin Locker / Trade Counter Pick-List Engine)  
**Last Updated:** September 10, 2026  
**Release Tag:** `v3.9.8-installer-boq-margin-locker`  
**Classification:** Internal Technical Operations, Disaster Recovery & Architecture Standard  
**Target Audience:** Joe (Platform Owner) & Antigravity AI Engineering Team  

---

## 🚨 Emergency Incident Response Protocol (Quick Start)

If the live production site is reported down, if tools/modals fail to load, or if checkout/voice services experience degradation, execute these diagnostic and recovery procedures immediately:

### 1. Check Cloud Status Dashboards
- **Vercel Hosting & Edge Network:** [status.vercel.com](https://status.vercel.com)
- **Supabase Database & Auth:** [status.supabase.com](https://status.supabase.com)
- **Stripe Payments & Webhooks:** [status.stripe.com](https://status.stripe.com)
- **Google Cloud / Web Audio APIs:** [status.cloud.google.com](https://status.cloud.google.com)

### 2. Isolate the Failure Domain
- **HTTP 500 / 502 / 504 on Webpages:** Check Vercel edge deployment logs or DNS A/CNAME records.
- **Client-Side Script Errors / Stuck Modals:** Check asset integrity in `/js/smart-nav.js`, `/js/persona-router.js`, `/js/property-auditor.js`, `/js/esh-os.js`, `/js/voice-advisor.js`.
- **CSS Stacking / Floating Button Collision:**
  - Verify `z-index` hierarchy in `/css/smart-nav.css`:
    - Floating Blueprint Pill (`.eco-os-floating-blueprint`): `z-index: 99990;`
    - Radial Hub Container (`.fab-radial-container`): `z-index: 1050;`
    - Fixed Bottom Dock (`#esh-mobile-dock`): `z-index: 999990;`
    - Modal Scrims & Drawers (`#esh-side-drawer`, `#esh-drawer-overlay`): `z-index: 1000000;`
  - Ensure mobile floating blueprint stays anchored to bottom-left:
    `left: 14px; bottom: calc(84px + env(safe-area-inset-bottom, 16px)); right: auto;`
- **Persona Switching / Click Event Lock:** Verify that `initAntigravityVoiceHubListeners` in `smart-nav.js` does NOT attach listeners to `document.documentElement` (`<html>`) or `document.body`, and that `window._voicePersonaSyncing` re-entrancy lock is functioning.
- **Payment / Booking Errors (`/checkout/`):** Verify Stripe webhook signing secret (`STRIPE_WEBHOOK_SECRET`) and Supabase PostgreSQL pool connection.

### 3. Immediate Git / Vercel Rollback Protocol

To immediately restore the platform to the certified stable release tag (`v3.9-ecos-8bar`):
```pwsh
cd c:\xampp\htdocs\EcoSmartHome\site

# 1. Fetch remote tags and commits
git fetch --all --tags

# 2. Hard reset local workspace to certified release tag
git reset --hard v3.9-ecos-8bar

# 3. Synchronize /site/ mirror directory
python scratch/sync_full_mirror.py

# 4. Trigger instant Vercel redeployment
git push origin main --force
```

---

## 🏗️ Production Architecture & Core System Map (v3.9.0)

### 1. Unified One-Page In-Place Persona System (`smart-nav.js` & `index.html`)
- **Five Dedicated Real-Time Views (Zero Page Reload, Zero Scroll Hijacking):**
  1. 🏠 **Homeowner Portal (`#view-panel-homeowner`):** Day-1 Positive Cashflow Out-of-Pocket Decider (SBCI 3.55% green loan amortization vs. displaced fuel bills with zero-scroll dual-mode switcher), Carbon Tax Rescue, Heat Loss Indicator (HLI), ~19c Solar CEG calculator, and stacked per-measure SEAI One-Stop-Shop Deep Retrofit grants (typically up to €35,000+).
  2. 💼 **Estate Agent Portal (`#view-panel-agent`):** In-place double-engine with Vendor Equity Surge (+€38,500 vendor uplift) and Vendor Objection Shield / Price-Chipping Defense Matrix (2026 SEAI OSS statutory grants up to €35k + 3.45% Green Mortgage interest savings + 1-click WhatsApp rebuttal generator), Daft.ie/MyHome.ie compliant copy generator, and secondary due diligence drawer.
  3. ⚡ **Installer Portal (`#view-panel-installer`):** In-place dual-engine Step 2 with NSAI SR50-2:2024 low-flow radiator sizing matrix (45°C flow, Delta-T 30) and Primary Hydraulic & Pipe Velocity Sizer (flow rate, 1.0 m/s velocity check, 22mm lockout warning, and defrost volumiser sizing), tender RFP generator, and outsourced technical survey dispatch.
  4. 🛡️ **Audit & Review Command Center (`#view-panel-audit`):** 100% conflict-free contractor quote red-liner, multimodal AI Computer Vision Snap & Audit dropzone (`#snap-audit`), and buffer tank verification.
  5. 🔍 **View All Tools (`#view-panel-all`):** Complete catalogue of all 11+ independent Irish energy engines.
- **Desktop Persona Pills & Mobile Dropdown Capsule:**
  - High-visibility pill bar in desktop header (`.persona-pill`).
  - Adaptive dropdown capsule on mobile (`#mobile-persona-toggle-btn` + `#mobile-current-persona-label`).
  - Active state attributes mirrored onto root: `<html data-persona="...">` and `<body data-persona="...">`.
- **Event Listener Scope Protection:**
  - All advisor audio listeners in `initAntigravityVoiceHubListeners` are bound strictly to explicit element IDs (`accordion-btn-installer`, `accordion-btn-agent`, `accordion-btn-homeowner`) with guards excluding `<html>` and `<body>`.
  - Re-entrancy guard `window._voicePersonaSyncing` prevents voice persona synchronization from looping back into UI resets.

### 2. Modernized 8-Bar Irish BER Scale Standard (G to A0)
- **Official SEAI & Dept of Housing Framework (May 24, 2026):**
  - Legacy 15-band sub-tier notation (`A1-A3, B1-B3, C1-C3, D1-D2, E1-E2`) has been completely modernized into Ireland's 8 primary energy categories: **`G, F, E, D, C, B, A, A0`**.
  - **A0 Rating:** Zero-Emission Building (ZEB) / Net-Zero energy exporter (< 0 kWh/m²/yr, micro-generation exporter).
- **Universal Baseline Progression:**
  - Standardized across EcoOS Live, Private Energy Notebook, and Technical Dossiers to **`G ➔ A0`**.
  - Statutory Grant Cap: **`Up to €35,000`** in One-Stop-Shop Deep Retrofit combined funding (replacing outdated €10,500 single-measure references).
- **Retroactive Client Session Migration:**
  - `loadInitialState()` in `/js/esh-os.js` automatically upgrades legacy cached `localStorage` data (`D1` / `A2` / `10500`) to `G` / `A0` and `€35,000`.

### 3. Native iOS/Android Mobile Bottom Navigation Dock (`#esh-mobile-dock`)
- **Five Fixed Touch Targets (Height: 65px + Safe Area Inset):**
  1. `[ 🏠 Home ]`: Returns instantly to Homeowner portal (`window.onMobileDockHome()`).
  2. `[ 🎛️ Profiles ]`: Opens the full modal persona selector (`window.onMobileDockProfiles()`).
  3. `[ 🛡️ Central Elevated FAB ]` (`#mobile-dock-audit-fab`):
     - High-contrast cyan shield icon inside an elevated 54px circle (`top: -14px`) with emerald glow.
     - Tapping activates the **Audit & Review Command Center** (`window.onMobileDockAudit()`), smoothly transitions to `#view-panel-audit`, and scrolls straight to `#snap-audit`.
     - Displays active illuminated halo (`.dock-fab-center.active`) when Audit persona is active.
     - Universal routing handler with `isMainAppPage()` and `getMainAppHomeUrl()` guarantees seamless operation across root, subdirectory (`/site/`), and local `file:///` test environments.
  4. `[ 📋 Reports ]`: Slides open the off-canvas Mobile Tool Sheet Modal (`#esh-mobile-tool-sheet`) with all 11 energy engines.
  5. `[ 💳 Checkout ]`: Direct shortcut to `/checkout/` (€149 Survey Booking).

### 4. Zero-Overlap Mobile UI/UX Layout Clearance
- **Floating Blueprint Pill (`.eco-os-floating-blueprint`):**
  - **Desktop Viewport (> 768px):** Anchored to bottom-right (`bottom: 24px; right: 24px;`).
  - **Mobile Viewport (≤ 768px):** Anchored cleanly to the **bottom-left**:
    `left: 14px; right: auto; bottom: calc(84px + env(safe-area-inset-bottom, 16px));`
  - Compacted mobile font sizing ensures 14px clearance above the dock and zero overlap with the center `🛡️` button or right-hand `+` radial FAB.
- **Desktop Zero Dead Space:**
  - Removed redundant 420px dark green bottom void below copyright bar on desktop viewports by resetting `padding-bottom: 0 !important;` on desktop while maintaining a clean 75px clearance spacer on mobile.

### 5. Static Sidebar Tools Tab & Right-Anchored Drawer
- Pinned static sidebar trigger tab (`#esh-side-tab-toggle`) positioned on the right viewport edge.
- Off-canvas tool drawer (`#esh-side-drawer`) opens cleanly from the right edge with high-contrast persona accordions and direct tool launchers.

### 6. The 11 Core Irish Energy Engines
1. **Contractor Quote vs Fair Market Price Speedometer:** `/quote-auditor/` (`quote-auditor/index.html`)
2. **1-Tap Contractor Quote Comparator & Dispute Generator:** `/quote-comparator/` (`quote-comparator/index.html`)
3. **Irish Carbon Tax Shield & Retrofit War Room Terminal:** `/#carbon-tax-war-room` & `/carbon-tax/` (Statutory €64 -> €100/tonne penalty clock, laser defense pods).
4. **Live Irish Green Mortgage Arbitrage Bank Ticker:** `/#green-mortgage-ticker` & `/green-mortgage/` (AIB 3.45%, Haven 3.45%, BOI 3.55%, PTSB 3.60%).
5. **Interactive 26-County Irish Solar & Micro-Climate Yield Map:** `/#county-solar-map` & `/solar/` (~17c–19.5c/kWh Clean Export earnings, local installer directory).
6. **SEAI One-Stop-Shop vs Individual Grants Decision Matrix:** `/#grant-matrix-calculator` (Turnkey OSS vs Direct Contractor Hiring).
7. **Interactive Before vs After House Transformation Cutaway Slider:** `/#transformation-slider` (Official 8-Step G to A0 Net-Zero Energy Scale).
8. **1-Click Daft.ie & Eircode Property Auditor:** Hero Scanner on `/` (8 Irish building archetypes, floor area, year built).
9. **NSAI SR50-2:2024 Low-Flow Radiator & Heat Pump Sizer:** `/radiator-sizer/`
10. **Official Simplified BER Scale (A0 to G) "What-If" Matrix:** `/ber-matrix/`
11. **Contractor Tender Specification RFP Generator:** `/tender-generator/`

---

## 🔒 Security, Business Contacts & Anti-Tamper Configuration

### 1. Official Communications Direct Route
- **WhatsApp Support & Consultation Dispatch:** `+353 83 966 2197` (International: `353839662197`, Local: `083 966 2197`)
- **Automated Routing:** Verified across `/js/whatsapp-widget.js`, `api/whatsapp-bot.js`, and all tool dossier dispatchers.

### 2. Analytics & Conversion Tracking
- **Google Tag Manager Container ID:** `AW-3013797648`
- **Verification:** Verified 200 OK hits across all HTML pages with `window.dataLayer` enhanced conversion tracking.

### 3. Vercel Staging Mirror Parity Rule
- Production root and `/site/` staging directory MUST maintain 100% byte-for-byte synchronization.
- Automated validation: Dual-directory parity verified across all 11+ engines, style sheets, and scripts.

---

## 🧪 Operational Health & Verification Test Commands

Run these health checks inside `c:\xampp\htdocs\EcoSmartHome\site` after any deployment or recovery action:

```pwsh
# 1. Master Enterprise Audit (25/25 Checks)
python scratch/run_comprehensive_audit.py

# 2. Functional Regression Suite (All 8 Modules)
python scratch/test_functional_regression.py

# 3. Mobile Top Menu Slider & Responsive Navigation Test
python scratch/test_mobile_top_slider.py

# 4. Agent Routing & Web Audio Chime Test
python scratch/test_agent_routing.py

# 5. Quick Implementation Checklist (Frontend, Backend, DB, Security, Analytics)
python scratch/test_implementation_checklist.py
```

---

## 📞 Emergency Escalation Contacts

| Role | Contact Name | Channel | Response SLA |
| :--- | :--- | :--- | :--- |
| **Platform Owner** | Joe | Direct Call / WhatsApp (+353 83 966 2197) | Immediate (< 15 mins) |
| **Lead AI Architect** | Antigravity AI Engineering | GitHub Issues / Workspace Transcript | < 1 hour (Critical) |
| **Edge Hosting** | Vercel Enterprise Support | vercel.com/help | < 2 hours |
| **Payment Processor** | Stripe Priority Support | dashboard.stripe.com | < 2 hours |
| **Telemetry Database** | Supabase Cloud Support | supabase.com/dashboard | < 4 hours |

---

### Version 3.9.8 Release Notes (September 10, 2026)
- **90-Second Van-to-Tender BoQ & Margin Locker (Installer Idea 3)**:
  - Upgraded Step 3 of the 3-Step Installer Van-to-Verdict Sizing Portal (`#installer-rescue-wizard`) to a 3-way seamless mode switcher toggling between `[📋 Client-Ready SEAI Tender]`, `[🛡️ Cowboy Quote Defroster]`, and `[📦 Trade BoQ & Margin Locker]` with zero vertical elongation or layout shifts.
  - **Itemized Irish Trade Counter Pick-List**: Dynamically compiles merchant-ready Bill of Quantities (Chadwicks / Heat Merchants / Davies) mapped to property sizing: R290 monobloc heat pump, rapid recovery 200L/300L cylinder, 28mm/35mm copper runs, Caleffi anti-freeze valves, Adey MagnaClean filter, 50L volumiser, ADBV bypass valve, Type 22 convector radiators, digital TRVs, 32A rotary isolator, Modbus energy submeter, and chemical dosing packs.
  - **Interactive Margin Locker Slider & Presets**: Contractor markup slider ranging from 15% to 40% (default 25%) with quick-select presets (20%, 25%, 30%, 35%) recalculating net trade materials, fixed labor fee, locked contractor margin, turnkey quotation, and homeowner net outlay after the €6,500 SEAI grant.
  - **Irish 10/40/50 Payment Milestone Breakdown**: Automatically calculates statutory cashflow stages: Stage 1 (10% Booking Deposit), Stage 2 (40% Driveway Delivery & Plant Delivery), and Stage 3 (50% Commissioning, NSAI Sign-Off & SEAI Grant Processing).
  - **Dynamic Multi-Archetype Recalibration**: Calibrated across all 4 property archetypes (`3-Bed Semi-D 115m²`, `4-Bed Detached 175m²`, `3-Bed Bungalow 130m²`, `2-Bed Apartment 75m²`).
  - **Dual 1-Tap Clipboard Dispatch Engines**:
    - Merchant Order Pick-List (`window.copyMerchantBoqList()`): Dispatches structured SKU schedule directly to merchant trade counters over WhatsApp or Email.
    - Driveway Tender Pitch (`window.copyDrivewayTender()`): Formats clean, professional homeowner quotation complete with milestone payment schedule and SEAI grant deduction for on-the-spot closing in the driveway.
  - **Off-Canvas Side Drawer Integration**: Incremented Installer Hub badge to 9 Tools (`#accordion-panel-installer`) and added direct launcher (`window.openInstallerBoqLocker(event)`).
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.7 Release Notes (September 10, 2026)
- **Cowboy Quote Defroster & Margin Shield (Installer Idea 2)**:
  - Upgraded Step 3 of the 3-Step Installer Van-to-Verdict Sizing Portal (`#installer-rescue-wizard`) into a dual-mode tab switcher toggling seamlessly between `[📋 Client-Ready SEAI Tender Draft]` and `[🛡️ Cowboy Quote Defroster (Spec & Margin Shield)]` with zero vertical elongation or layout shift.
  - Side-by-Side Quality vs. Cut-Corner Matrix: Contrasts registered NSAI SR50-2 installation (€13,800 turnkey) with unregistered budget installs (€10,500 budget) across flow temperature (45°C low-flow COP 4.2 vs 65°C high-flow COP 2.6), radiator heat delivery (resized Type 22 convectors vs old Type 11 single panels), primary hydraulics (28mm copper + 50L volumiser vs 22mm choked pipe), and SEAI grant sign-off assurance (100% guaranteed pass vs clawback risk).
  - 10-Year True Cost of Ownership (TCO) Calculator: Proves mathematically that the "cheaper" cowboy quote burns €9,800+ extra in ESB compressor electricity and €1,500+ in emergency callouts, demonstrating the quality quote saves €6,500+ net over 10 years.
  - Dynamic Archetype Calibration: Automatically re-tunes all hardware specs, prices, and TCO balances across all 4 property footprints (`3-Bed Semi 115m²`, `4-Bed Detached 175m²`, `3-Bed Bungalow 130m²`, `2-Bed Apt 75m²`).
  - 1-Tap WhatsApp "Client Quality Defense Script" (`window.copyCowboyQuoteDefense()`): Generates an educational, non-confrontational explanation ready to paste into WhatsApp, SMS, or Email right from the van.
  - Off-canvas side drawer (`#accordion-panel-installer`): Incremented tool count badge to 8 Tools and added direct launcher (`window.openInstallerQuoteDefroster(event)`).
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.6 Release Notes (September 10, 2026)
- **NSAI SR50-2 Primary Flow & Pipe Velocity Sizer (The Anti-Lockout Hydraulic Shield)**:
  - Implemented an in-place double-engine mode switcher in Step 2 of the 3-Step Installer Van-to-Verdict Sizing Portal (`#installer-rescue-wizard`), toggling seamlessly between `[📐 Room Radiator Schedule (ΔT 30)]` and `[🌊 Primary Pipe & Velocity Sizer (Anti-Lockout)]` with zero vertical page bloat and zero layout shifts.
  - **Hydraulic Physics & NSAI SR50-2:2024 Compliance**:
    - Calculates primary mass flow rate based on archetype heat pump capacity (5.0kW, 8.5kW, 9.5kW, 12.0kW) and design temperature difference (\( \dot{m} = \frac{Q}{C_p \times \Delta T} \)).
    - Dual Delta-T Selector Pills (`ΔT 5°C Monobloc Benchmark` vs `ΔT 7°C Split System Standard`).
    - Real-time pipe velocity calculations (\( v = \frac{\dot{V}}{A} \)) verifying water flow against NSAI SR50-2 domestic velocity ceiling of **1.0 m/s**:
      - 22mm copper (ID ~20.2mm): flags acoustic erosion, cavitation, and high head loss lockouts (e.g. 1.27 m/s ❌ for 8.5kW).
      - 28mm copper (ID ~26.2mm): validates low-resistance compliant runs (0.75 m/s ✅).
      - 35mm copper (ID ~32.6mm): validates high-capacity runs for 12kW units (0.69 m/s ✅).
    - Defrost buffer and volumiser sizing (35L–75L) to prevent compressor freeze-trips during sub-zero defrost reverse cycles.
  - **4-Item Telemetry Grid**: Design Flow Rate (L/min & L/h), Recommended Primary Pipework, 22mm Existing Run Velocity Risk, and Defrost Volumiser Requirement.
  - **NSAI SR50-2 Diagnostic & Anti-Lockout Verdict Box**: Delivers clear, contractor-grade warnings explaining why connecting monobloc units to 22mm pipework causes lockouts.
  - **1-Tap Clipboard Dispatch Specification** (`window.copyHydraulicSpec()`): Generates full technical primary hydraulic spec formatted for supplier orders (Chadwicks / Heat Merchants) and site pipefitters.
  - **Secondary Tools Drawer Integration**: Added direct launcher in `#accordion-panel-installer` with smooth scroll and incremented tool counter to 7 Tools.
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.5 Release Notes (September 10, 2026)
- **Buyer Borrowing Power Booster (The Mortgage Ceiling Expander)**:
  - Integrated dedicated flagship tool card (`#agentBorrowingBoosterCard`) inside the collapsible Agent Due Diligence & Valuation Suite (`#agent-secondary-drawer`), preserving single-page zero-stacking architecture with 0 vertical page bloat on the main portal fold.
  - Interactive Central Bank 4x Macroprudential Rules & Green Mortgage Engine: Models how moving a home to an A0-standard unlocks a 3.45% Green Mortgage fixed rate (saving ~€258/mo on loan repayments) and displaced fuel/solar savings (~€275/mo), creating a +€533/mo net cash buffer.
  - Under bank underwriter debt-service criteria and green exception guidelines, this disposable cash buffer expands the buyer's qualifying mortgage ceiling by up to +€42,500 to +€51,000, turning previously rejected or capped-out bidders into bank-qualified buyers who can meet full asking price.
  - Interactive Joint Household Income Slider & Fast-Pick Presets (€55k, €85k, €115k, €145k).
  - 4-Item Telemetry Grid: Standard Loan Limit (4x), 3.45% Green Mortgage APR, Monthly Energy & Loan Surplus (+€533/mo), and Boosted Borrowing Ceiling (€382,500 / +€42,500 Buying Power).
  - 1-Tap Broker & Buyer Pre-Approval Explainer Script Copier (`window.copyBorrowingBoosterPitch()`) with instant toast feedback.
  - Added direct quick launcher in Step 2 of `#agent-rescue-wizard` with smooth scroll and visual focus glow.
  - Updated Estate Agent Hub in off-canvas drawer (`#accordion-panel-agent`) with new launcher and incremented badge count to 8 Tools.
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.4 Release Notes (September 10, 2026)
- **1-Click Multi-Format Listing Pack (Daft.ie, Window Display & Vendor Pitch)**:
  - Upgraded Step 3 of the 3-Step Estate Agent Commission-Booster (`#agent-rescue-wizard`) into a dynamic 3-way multi-format tab switcher (`#agentListingPackTabs`), delivering instant medium-optimized marketing assets with zero layout shifts or vertical page bloat:
    1. `📋 Daft.ie / MyHome.ie Feature Bullets`: Character-optimized, high-converting portal copy highlighting pre-assessed 2026 SEAI OSS grants (up to €35,000) and 3.45% Green Mortgage eligibility.
    2. `🪟 High-Street Window Display Teaser`: High-contrast, punchy 2-line print teaser card tailored for agency front windows.
    3. `🤝 Vendor Mandate Pitch`: Exact kitchen-table conversion script agents use to secure exclusive sole-agency instructions against rival agencies.
  - Zero-Stacking Footprint: Fixed scrollable container (`max-height: 180px; overflow-y: auto;`) preserves exact single-fold geometry across all 3 formats without pushing down adjacent controls.
  - Dynamic Contextual CTA Button: Copy button label and toast response update automatically based on selected format (`window.copyAgentListingPack()`). Full backward compatibility with `#lbl-daft-blurb-text` and `#btn-copy-daft-action`.
  - Real-Time Recalibration: Seamlessly synchronizes with the official 8-bar BER scale standard (`G` to `A0`) and property asking price inputs.
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.3 Release Notes (September 10, 2026)
- **Vendor Objection Shield / Buyer Price-Chipping Defense Matrix**:
  - Implemented in-place double-engine mode switcher in Step 2 of the 3-Step Estate Agent Commission-Booster (`#agent-rescue-wizard`), toggling seamlessly between `📈 Vendor Equity Surge` and `🛡️ Buyer Price-Chipping Defense (Objection Shield)` with 0 vertical page bloat.
  - Mathematical rebuttal matrix calibrated to official 8-bar BER scale (`G` to `A0`): disarms buyer low-ball bids using 2026 statutory SEAI One-Stop-Shop grant caps (up to €35,000), real net renovation outlay, 25-year 3.45% Green Mortgage interest savings, and net lifetime purchaser surplus.
  - The Agent's Mathematical Armor Verdict box provides instant authoritative confirmation that low-ball discounts are mathematically unjustified.
  - 1-Tap WhatsApp Rebuttal Script Copier (`window.copyAgentDefenseWhatsApp()`) equips agents with instant, polite, and data-backed rebuttal messages ready to dispatch to bidding buyers.
  - Integrated dedicated Objection Shield card in `#agent-secondary-drawer` and added direct launcher in the side drawer accordion (`#accordion-panel-agent`) with tool counter updated to 7 tools.
  - 100% byte-for-byte dual-directory parity between `site/` and `site/site/`.

### Version 3.9.2 Release Notes (September 10, 2026)
- **Aoife AI 30-Second Audio Briefing Player (Voice-First Trust Engine)**:
  - Built high-speed voice synthesis engine (`js/aoife-audio-briefing.js`) utilizing native Web Speech API with automatic Irish voice localization (`en-IE`, 'Moira', 'Aoife') and natural UK/English fallback.
  - Synthesized dual-tone melodic Celtic fifth Web Audio intro chime (C5 523.25Hz -> G5 783.99Hz) preceding speech output with zero audio context suspension issues.
  - Symmetrically embedded into Hero Simulator Action Bar (`#heroAoifeBriefingPlayer`) side-by-side with €149 survey booking CTA in a responsive 2-column grid adding 0 vertical page bloat.
  - Integrated 4-topic Audio Studio into Homeowner Secondary Toolbox Drawer (`#drawer-aoife-audio-studio`) featuring selectable topics: 2026 SEAI Grants (€35k OSS), Day-1 Cashflow (SBCI 3.55%), Carbon Tax Shield (€100/tonne escalator), and NSAI SR50-2 Heat Pump Sizing.
  - Real-time animated acoustic equalizer waveform (5 dancing bars with `@keyframes waveDance`), pulsing avatar orb, synchronized 30-second progress bar, elapsed timer, and live subtitle ticker.
  - Added direct quick launcher to Homeowner Tools section in `esh-side-drawer`.

### Version 3.9.1 Release Notes (September 10, 2026)
- **Irish Home Archetype Fast-Picks (1-Click "Recognize My House")**:
  - Integrated 4-tile instant archetype deck (`1970s Bungalow`, `1990s Cavity Semi-D`, `2000s Timber-Frame`, `Pre-1960 Solid Terrace`) directly into Hero Scanner and Homeowner Secondary Toolbox Drawer (`#homeowner-secondary-drawer`).
  - Zero-scroll single-page architecture preserved: replaced obsolete static demo buttons with a compact grid adding 0 vertical page bloat.
  - Full multi-engine orchestration via `window.selectArchetypeFastPick`: automatically synchronizes Eircode input, architectural dossier, 3-Second Hero Simulator, Day-1 Positive Cashflow Decider, and floating EcoOS blueprint state.
  - Strict compliance with official 8-bar BER scale standard (`G` to `A0`) and 2026 SEAI One-Stop-Shop grant caps (up to €35,000).
  - Added fast-pick direct launcher to Homeowner Tools section of `esh-side-drawer`.

### Version 3.9.0 Release Notes (September 9, 2026)
- **Modernized 8-Bar Scale (G to A0)**: Deprecated legacy 15-band `D1 ➔ A2` data; standardized on G ➔ A0 with €35,000 One-Stop-Shop grant cap and automatic localStorage migration.
- **Mobile Dock Center Button Transformation**: Converted center FAB from redundant `🔄` return button to high-contrast `🛡️` Audit & Review portal launcher with active illumination.
- **Mobile UI/UX Layout Collision Resolution**: Left-docked floating blueprint pill on mobile (`left: 14px; bottom: 84px`), completely eliminating collisions with the dock FAB and radial `+` trigger.
- **Desktop Persona Switching Event Scope Resolution**: Eliminated `<html>` listener capture bug in `initAntigravityVoiceHubListeners`, delivering instant desktop portal switching with zero reload.
- **Eliminated Desktop Dead Space**: Removed 420px void below footer copyright on desktop viewports.
- **Static Sidebar Tools Pin & Drawer Anchoring**: Anchored tools drawer to the right with pinned static sidebar tab.

