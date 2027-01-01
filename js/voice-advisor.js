/**
 * site/js/voice-advisor.js
 * EcoSmartHomes AI Voice Advisor Engine (Siri/ChatGPT Ambient Hologram Mode)
 * Features:
 * - 3 Personas: Aoife (Homeowner), Eimear (Estate Agent), Declan (Installer)
 * - Siri/ChatGPT Fluid Multi-Ring Waveform Hologram Orb
 * - Hands-Free Ambient Mode for continuous browsing commentary
 * - Instant Eircode Voice Auto-Audit
 * - 1-Click PDF Summary & WhatsApp Direct Lead Sync
 */

(function() {
  'use strict';

  let currentPersona = 'homeowner';
  let isListening = false;
  let isSpeaking = false;
  let isHandsFree = false;
  let conversationHistory = [];
  let recognition = null;
  let selectedVoice = null;
  let customSystemPrompt = null;
  let customVoiceSettings = null;

  // Gemini Live Interactions WebRTC state
  const GEMINI_LIVE_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
  let liveSession = {
    active: false,
    connecting: false,
    muted: false,
    interactionId: null,
    authToken: null,
    mediaStream: null,
    pc: null,
    dc: null,
    reconnecting: false,
    transcripts: new Map()
  };
  let liveLeadState = {};
  let liveLeadLastPostedSignature = '';
  let liveLeadSyncStatus = 'pending'; // 'pending' | 'syncing' | 'synced' | 'error'
  let liveAudioUnavailable = false;
  let ttsAbortController = null;
  let ttsBlobUrl = null;

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdownSafe(text) {
    return escapeHtml(text)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
  }

  const EIRCODE_REGIONS = {
    'V94': { county: 'Co. Limerick', zone: 'Midwest Zone', solar: 950, avgBer: 'D2', avgGrant: '€26,500' },
    'V95': { county: 'Co. Clare', zone: 'Midwest Zone', solar: 940, avgBer: 'D1', avgGrant: '€24,000' },
    'D01': { county: 'Dublin 1', zone: 'East Coast', solar: 950, avgBer: 'E1', avgGrant: '€28,000' },
    'D02': { county: 'Dublin 2', zone: 'East Coast', solar: 950, avgBer: 'D2', avgGrant: '€26,500' },
    'D04': { county: 'Dublin 4', zone: 'East Coast', solar: 950, avgBer: 'D1', avgGrant: '€25,000' },
    'D06': { county: 'Dublin 6', zone: 'East Coast', solar: 950, avgBer: 'E2', avgGrant: '€32,000' },
    'D14': { county: 'Dublin 14', zone: 'South Dublin', solar: 950, avgBer: 'C3', avgGrant: '€21,000' },
    'D18': { county: 'Dublin 18', zone: 'South Dublin', solar: 960, avgBer: 'C2', avgGrant: '€18,500' },
    'A94': { county: 'Blackrock, Dublin', zone: 'South Dublin', solar: 960, avgBer: 'D1', avgGrant: '€24,500' },
    'A96': { county: 'Dún Laoghaire', zone: 'South Dublin', solar: 960, avgBer: 'D2', avgGrant: '€26,000' },
    'T12': { county: 'Cork City South', zone: 'South Coast', solar: 980, avgBer: 'D2', avgGrant: '€27,000' },
    'T23': { county: 'Cork City North', zone: 'South Coast', solar: 980, avgBer: 'E1', avgGrant: '€29,500' },
    'H91': { county: 'Galway City', zone: 'West Coast', solar: 910, avgBer: 'D2', avgGrant: '€26,000' },
    'X91': { county: 'Waterford City', zone: 'Sunny South-East', solar: 1030, avgBer: 'D1', avgGrant: '€25,000' },
    'Y35': { county: 'Wexford Town', zone: 'Sunny South-East', solar: 1050, avgBer: 'D2', avgGrant: '€26,000' },
    'R95': { county: 'Kilkenny City', zone: 'South East', solar: 980, avgBer: 'D1', avgGrant: '€24,000' },
    'R32': { county: 'Portlaoise, Laois', zone: 'Midlands', solar: 940, avgBer: 'D2', avgGrant: '€26,500' },
    'W91': { county: 'Naas, Kildare', zone: 'Greater Dublin', solar: 950, avgBer: 'C3', avgGrant: '€22,000' },
    'F91': { county: 'Sligo Town', zone: 'North West', solar: 880, avgBer: 'E1', avgGrant: '€29,000' }
  };

  const PERSONA_CONFIGS = {
    homeowner: {
      key: 'homeowner',
      aliases: ['aoife', 'homeowner'],
      advisorName: 'Aoife',
      title: 'Senior Retrofit Advisor',
      name: 'Aoife · Senior Retrofit AI',
      subtitle: 'EcoSmartHomes Ireland · Online',
      avatar: '👩‍💼',
      avatarBg: '#10b981',
      accentColor: '#34f5c5',
      glowColor: 'rgba(52, 245, 197, 0.5)',
      launcherText: '🎙️ Ask Aoife (Voice AI)',
      welcome: "Dia dhuit! I'm Aoife, your independent energy advisor. Ask me anything about SEAI grants, radiator sizing, or keeping your home cosy without overpaying.",
      apiEndpoint: '/api/voice-advisor',
      rate: 0.94,
      pitch: 1.02,
      toastMsg: 'Switched to Aoife (Homeowner Advisor)',
      chips: [
        { label: "📉 Lower Heating Bills", query: "How can I lower my heating bills this winter?" },
        { label: "💶 2026 Grant Eligibility", query: "What grants am I eligible for in 2026?" },
        { label: "🔥 Heat Pump Check", query: "Is my home suitable for a heat pump?" },
        { label: "📐 Radiator Sizing", query: "Can you check if my radiators are big enough?" },
        { label: "🏷️ Improve BER Rating", query: "How do I improve my BER rating?" },
        { label: "⚡ Cheapest High-Impact Upgrade", query: "What’s the cheapest upgrade with the biggest impact?" },
        { label: "🛡️ Carbon Tax Projections", query: "Can you explain carbon tax increases for my home?" },
        { label: "☀️ Solar PV Suitability", query: "Is solar worth it for my roof?" }
      ]
    },
    agent: {
      key: 'agent',
      aliases: ['eimear', 'agent', 'estate-agent'],
      advisorName: 'Eimear',
      title: 'Estate Agent Energy Advisor',
      name: 'Eimear · Real Estate AI',
      subtitle: 'Property Energy & Valuation Advisor · Online',
      avatar: '💼',
      avatarBg: '#f59e0b',
      accentColor: '#fbbf24',
      glowColor: 'rgba(251, 191, 36, 0.5)',
      launcherText: '🎙️ Ask Eimear (Real Estate AI)',
      welcome: "Hello, I’m Eimear — your energy advisor for property listings. Let’s make your BER and upgrade options crystal clear for buyers.",
      apiEndpoint: '/api/voice-eimear',
      rate: 1.0,
      pitch: 1.05,
      toastMsg: 'Switched to Eimear (Real Estate Advisor)',
      chips: [
        { label: "🏷️ Explain BER to Buyers", query: "How do I explain the BER rating to buyers?" },
        { label: "📈 BER Uplift with Insulation", query: "What’s the BER uplift if the homeowner adds insulation?" },
        { label: "📄 Listing Energy Summary", query: "Can you prepare a listing-ready energy summary?" },
        { label: "💎 Energy Valuation Uplift", query: "How do energy upgrades affect valuation?" },
        { label: "💶 Viewing Grant Script", query: "What grants should I mention during viewings?" },
        { label: "✍️ Listing Copywriting", query: "What’s the best way to phrase energy features in a listing?" },
        { label: "💡 Running Cost Queries", query: "How do I answer buyer questions about running costs?" },
        { label: "📊 Simulate BER Uplift", query: "Can you simulate the BER uplift for this property?" }
      ]
    },
    installer: {
      key: 'installer',
      aliases: ['declan', 'installer', 'contractor'],
      advisorName: 'Declan',
      title: 'NSAI SR50 Technical Advisor',
      name: 'Declan · Installer AI',
      subtitle: 'NSAI SR50 Technical Advisor · Online',
      avatar: '⚡',
      avatarBg: '#38bdf8',
      accentColor: '#38bdf8',
      glowColor: 'rgba(56, 189, 248, 0.5)',
      launcherText: '🎙️ Ask Declan (Installer AI)',
      welcome: "How's it going? I'm Declan — here to help with sizing, SR50 checks, and anything technical you need.",
      apiEndpoint: '/api/voice-declan',
      rate: 0.92,
      pitch: 0.98,
      toastMsg: 'Switched to Declan (Installer Technical Advisor)',
      chips: [
        { label: "📐 Room Heat Loss (Watts)", query: "What’s the heat loss for this room?" },
        { label: "🌡️ Rad Sizing at 45°C Flow", query: "Is this radiator big enough at 45 degrees?" },
        { label: "⚡ Heat Pump kW Sizing", query: "What size heat pump does this house need?" },
        { label: "📜 NSAI SR50 Check", query: "Can you check SR50 compliance for this layout?" },
        { label: "🛢️ Buffer Tank Audit", query: "Do I need a buffer tank here?" },
        { label: "📊 Low-Temp Rad Output", query: "What’s the output of this rad at low temp?" },
        { label: "🚰 Primary Pipe Sizing", query: "Is the pipework okay for a heat pump?" },
        { label: "📈 Optimal Flow Temp", query: "Can you give me the proper flow temperature?" }
      ]
    }
  };

  function resolvePersonaKey(key) {
    if (!key) return 'homeowner';
    const cleanKey = key.toLowerCase();
    for (const [pKey, cfg] of Object.entries(PERSONA_CONFIGS)) {
      if (pKey === cleanKey || cfg.aliases.includes(cleanKey)) return pKey;
    }
    return 'homeowner';
  }

  function applyPersonaTheme(cfg) {
    document.documentElement.style.setProperty('--persona-accent', cfg.accentColor);
    document.documentElement.style.setProperty('--persona-glow', cfg.glowColor);

    const launcher = document.getElementById('voice-launcher');
    if (launcher) {
      launcher.style.borderColor = cfg.accentColor;
      launcher.style.boxShadow = `0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px ${cfg.glowColor}`;
    }

    const modal = document.getElementById('voice-modal');
    if (modal) {
      modal.style.borderColor = cfg.accentColor;
      modal.style.boxShadow = `0 25px 60px rgba(0, 0, 0, 0.7), 0 0 30px ${cfg.glowColor}`;
    }

    const avatars = document.querySelectorAll('.hologram-avatar');
    avatars.forEach(av => {
      av.innerText = cfg.avatar;
      av.style.background = cfg.avatarBg;
      av.style.borderColor = cfg.accentColor;
    });

    const waves = document.querySelectorAll('.hologram-wave');
    waves.forEach(w => w.style.borderColor = cfg.accentColor);
  }

  window.setVoicePersona = function(personaKey, showToast = false) {
    stopStudioTTS();
    stopLiveCall(true);
    const resolvedKey = resolvePersonaKey(personaKey);
    currentPersona = resolvedKey;
    const cfg = PERSONA_CONFIGS[resolvedKey];
    conversationHistory = [];
    liveLeadState = {};
    liveLeadLastPostedSignature = '';
    liveLeadSyncStatus = 'pending';
    renderLiveLeadCard();

    applyPersonaTheme(cfg);

    const launcherLabel = document.querySelector('#voice-launcher span.launcher-label');
    if (launcherLabel) launcherLabel.innerText = cfg.launcherText;

    const nameEl = document.getElementById('voice-advisor-name');
    const subEl = document.getElementById('voice-advisor-sub');
    if (nameEl) nameEl.innerText = cfg.name;
    if (subEl) subEl.innerText = cfg.subtitle;

    const chatBody = document.getElementById('voice-chat-body');
    if (chatBody) {
      chatBody.innerHTML = `<div class="voice-msg advisor">${escapeHtml(cfg.welcome)}</div>`;
    }

    const chipContainer = document.querySelector('.quick-prompts-row');
    if (chipContainer) {
      chipContainer.innerHTML = cfg.chips.map(c => `
        <span class="quick-prompt-chip" data-query="${escapeHtml(c.query)}">${escapeHtml(c.label)}</span>
      `).join('');
      attachChipListeners();
    }

    const pdfBar = document.getElementById('voice-action-toolbar');
    if (pdfBar) pdfBar.style.display = 'none';

    updateLiveCallUI();

    if (showToast && typeof window.showEshToast === 'function') {
      window.showEshToast(cfg.toastMsg, cfg.avatar);
    }
  };

  function detectContextPersona() {
    const params = new URLSearchParams(window.location.search);
    const urlPersona = params.get('persona') || params.get('role');
    if (urlPersona) return resolvePersonaKey(urlPersona);

    const path = window.location.pathname.toLowerCase();
    if (path.includes('agent') || path.includes('property-auditor') || path.includes('daft-hud') || path.includes('eimear')) {
      return 'agent';
    }
    if (path.includes('installer') || path.includes('radiator-sizer') || path.includes('tender-generator') || path.includes('declan') || path.includes('contractor')) {
      return 'installer';
    }
    return 'homeowner';
  }

  function injectVoiceAdvisorUI() {
    if (document.getElementById('voice-advisor-container')) return;

    const initialKey = detectContextPersona();
    currentPersona = initialKey;
    const initialCfg = PERSONA_CONFIGS[initialKey];

    const container = document.createElement('div');
    container.id = 'voice-advisor-container';
    container.setAttribute('data-screen-id', 'esh_voice_assistant');
    container.innerHTML = `
      <!-- Floating Hologram Launcher -->
      <div id="voice-launcher" class="voice-advisor-launcher">
        <div class="hologram-orb-container" id="launcher-hologram-orb">
          <div class="hologram-wave wave-1"></div>
          <div class="hologram-wave wave-2"></div>
          <div class="hologram-wave wave-3"></div>
          <div class="hologram-avatar" style="width: 28px; height: 28px; font-size: 1rem;">${initialCfg.avatar}</div>
        </div>
        <span class="launcher-label" style="font-weight: 700; font-size: 0.9rem;">${initialCfg.launcherText}</span>
      </div>

      <!-- Advisor Modal Drawer -->
      <div id="voice-modal" class="voice-advisor-modal">
        <div class="voice-modal-header" style="background: rgba(0, 36, 27, 0.95); padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div class="hologram-orb-container" id="modal-hologram-orb">
              <div class="hologram-wave wave-1"></div>
              <div class="hologram-wave wave-2"></div>
              <div class="hologram-wave wave-3"></div>
              <div id="voice-advisor-avatar" class="hologram-avatar">${initialCfg.avatar}</div>
            </div>
            <div>
              <div id="voice-advisor-name" style="font-weight: 800; font-size: 0.95rem; color: #fff;">${initialCfg.name}</div>
              <div id="voice-advisor-sub" style="font-size: 0.72rem; color: #34f5c5; font-family: 'IBM Plex Mono', monospace;">${initialCfg.subtitle}</div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <button id="btn-hands-free-toggle" title="Toggle Hands-Free Commentary Mode" onclick="window.toggleHandsFreeMode()" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); color: #cbd5e1; font-size: 0.75rem; font-weight: 800; padding: 4px 8px; border-radius: 6px; cursor: pointer;">
              🎧 Ambient
            </button>
            <button id="voice-close-btn" aria-label="Close Voice Advisor" style="background: none; border: none; color: #94a3b8; font-size: 1.3rem; cursor: pointer; padding: 4px;">✕</button>
          </div>
        </div>

        <!-- Gemini Live HD WebRTC Call Bar -->
        <div class="voice-live-bar" id="voice-live-bar">
          <div class="voice-live-controls">
            <button type="button" id="voice-live-call-btn" class="voice-live-call-btn" onclick="window.toggleLiveVoiceCall()">
              📞 Talk Live with ${escapeHtml(initialCfg.advisorName)}
            </button>
            <button type="button" id="voice-live-mute-btn" class="voice-live-mute-btn" onclick="window.toggleLiveMute()">
              🎙️ Mute
            </button>
          </div>
          <span id="voice-live-badge" class="voice-live-badge">TEXT + VOICE</span>
        </div>

        <!-- Live Captured Lead / Booking Summary Card -->
        <div id="voice-live-lead-card" class="voice-live-lead-card" aria-live="polite"></div>

        <!-- Instant Eircode Voice Auto-Audit Bar -->
        <div class="eircode-voice-bar" style="background: #001711; border-bottom: 1px solid rgba(255,255,255,0.06); padding: 8px 16px; display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 0.9rem;">📍</span>
          <input type="text" id="voice-eircode-input" placeholder="Enter Eircode (e.g. V94 ABC1) for instant voice audit..." style="flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.15); color: #fff; padding: 6px 10px; border-radius: 6px; font-size: 0.78rem; text-transform: uppercase;" />
          <button type="button" onclick="window.runEircodeVoiceAudit()" style="background: #34f5c5; color: #001711; font-weight: 800; border: none; padding: 6px 10px; border-radius: 6px; font-size: 0.75rem; cursor: pointer; white-space: nowrap;">
            ⚡ Audit
          </button>
        </div>

        <!-- 1-Click Action Toolbar (PDF & WhatsApp) -->
        <div id="voice-action-toolbar" style="display: none; background: #001f17; border-bottom: 1px solid rgba(255,255,255,0.08); padding: 8px 14px; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 0.75rem; color: #94a3b8; font-family: 'IBM Plex Mono', monospace;">📄 Session Dossier Ready</span>
          <div style="display: flex; gap: 6px;">
            <button type="button" id="btn-download-pdf" onclick="window.downloadConversationPDF()" style="background: #34f5c5; color: #001711; font-weight: 800; font-size: 0.75rem; padding: 5px 10px; border-radius: 6px; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
              <span>📥 Download PDF</span>
            </button>
            <button type="button" id="btn-whatsapp-sync" onclick="window.sendConversationToWhatsApp()" style="background: #25d366; color: #fff; font-weight: 800; font-size: 0.75rem; padding: 5px 10px; border-radius: 6px; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
              <span>💬 WhatsApp</span>
            </button>
          </div>
        </div>

        <div id="voice-chat-body" class="voice-modal-body">
          <div class="voice-msg advisor">${initialCfg.welcome}</div>
        </div>

        <!-- Acoustic Waveform Status -->
        <div id="voice-acoustic-bar" class="acoustic-waveform" style="background: #001711; border-top: 1px solid rgba(255,255,255,0.08); display: none; padding: 8px 16px; align-items: center; gap: 8px;">
          <div style="display: flex; gap: 3px; align-items: center;">
            <div style="width: 3px; height: 14px; background: var(--persona-accent); border-radius: 2px; animation: avatarThrob 0.6s infinite alternate;"></div>
            <div style="width: 3px; height: 20px; background: var(--persona-accent); border-radius: 2px; animation: avatarThrob 0.4s infinite alternate 0.2s;"></div>
            <div style="width: 3px; height: 10px; background: var(--persona-accent); border-radius: 2px; animation: avatarThrob 0.5s infinite alternate 0.4s;"></div>
          </div>
          <span id="voice-status-text" style="font-size: 0.75rem; color: #cbd5e1; font-weight: 700; margin-left: 6px;">Listening...</span>
        </div>

        <!-- Footer / Input -->
        <div class="voice-modal-footer" style="padding: 12px 16px; background: #001711; border-top: 1px solid rgba(255,255,255,0.08);">
          <div class="quick-prompts-row" style="overflow-x: auto; white-space: nowrap; padding-bottom: 8px; display: flex; gap: 8px;">
            ${initialCfg.chips.map(c => `<span class="quick-prompt-chip" data-query="${c.query}" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #cbd5e1; font-size: 0.75rem; padding: 4px 10px; border-radius: 12px; cursor: pointer; white-space: nowrap;">${c.label}</span>`).join('')}
          </div>

          <div class="voice-input-row" style="display: flex; gap: 8px; align-items: center; margin-top: 6px;">
            <button id="voice-mic-trigger" class="voice-mic-btn" title="Click to Speak" aria-label="Toggle microphone for voice input" style="width: 40px; height: 40px; border-radius: 50%; background: var(--persona-accent); color: #001711; border: none; font-size: 1.1rem; cursor: pointer; display: flex; align-items: center; justify-content: center;">🎙️</button>
            <input type="text" id="voice-text-input" class="voice-text-input" aria-label="Ask energy advisor" placeholder="Speak or type a question..." style="flex: 1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); color: #fff; padding: 10px 14px; border-radius: 25px; font-size: 0.85rem;" />
            <button id="voice-send-btn" aria-label="Send message" style="background: #003628; border: 1px solid var(--persona-accent); color: var(--persona-accent); border-radius: 50%; width: 40px; height: 40px; cursor: pointer; font-size: 1rem; display: flex; align-items: center; justify-content: center;">➤</button>
          </div>
        </div>
      </div>
      <audio id="voice-live-audio" autoplay playsinline style="display:none;"></audio>
      <audio id="voice-tts-audio" playsinline style="display:none;"></audio>
    `;

    document.body.appendChild(container);
    applyPersonaTheme(initialCfg);
    initVoiceEvents();
    attachChipListeners();
  }

  function attachChipListeners() {
    document.querySelectorAll('.quick-prompt-chip').forEach(chip => {
      chip.onclick = () => {
        const query = chip.getAttribute('data-query');
        if (query) sendUserMessage(query);
      };
    });
  }

  // ==========================================
  // Instant Eircode Voice Auto-Audit
  // ==========================================
  window.runEircodeVoiceAudit = function() {
    const input = document.getElementById('voice-eircode-input');
    if (!input) return;
    const rawVal = input.value.trim().toUpperCase().replace(/\s+/g, '');
    if (!rawVal || rawVal.length < 3) {
      alert("Please enter a valid Irish Eircode (e.g. V94 ABC1 or D04 XY12).");
      return;
    }

    const routeKey = rawVal.slice(0, 3);
    const region = EIRCODE_REGIONS[routeKey] || { county: 'Ireland', zone: 'National Grid', solar: 950, avgBer: 'D1', avgGrant: '€25,000' };
    const cfg = PERSONA_CONFIGS[currentPersona];

    let spokenMessage = "";
    if (currentPersona === 'agent') {
      spokenMessage = `Found property record in ${region.county}. Typical baseline rating is ${region.avgBer}, with an estimated valuation uplift of thirty-eight thousand euro when upgraded to an A rating under green mortgage rates.`;
    } else if (currentPersona === 'installer') {
      spokenMessage = `Located in ${region.county}. Regional solar yield is approximately ${region.solar} kilowatt hours per kilowatt peak. NSAI SR50 design requires low temperature flow at 45 degrees.`;
    } else {
      spokenMessage = `Found your property in ${region.county}! Homes in your area are typically rated ${region.avgBer} and qualify for up to ${region.avgGrant} in SEAI retrofit grants.`;
    }

    sendUserMessage(`Eircode Audit: ${rawVal}`);
  };

  // ==========================================
  // Hands-Free Ambient Audio Toggle
  // ==========================================
  window.toggleHandsFreeMode = function() {
    isHandsFree = !isHandsFree;
    const btn = document.getElementById('btn-hands-free-toggle');
    const modal = document.getElementById('voice-modal');
    if (btn) {
      btn.innerText = isHandsFree ? '🎧 Ambient: ON' : '🎧 Ambient';
      btn.style.background = isHandsFree ? 'var(--persona-accent)' : 'rgba(255,255,255,0.08)';
      btn.style.color = isHandsFree ? '#001711' : '#cbd5e1';
    }
    if (modal) {
      modal.classList.toggle('hands-free-minimized', isHandsFree);
    }
    if (isHandsFree && typeof window.showEshToast === 'function') {
      window.showEshToast(`Hands-Free Ambient Mode Enabled`, '🎧');
    }
  };

  function initSpeechSynthesis() {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        selectedVoice = voices.find(v => v.lang === 'en-IE' || v.name.includes('Ireland')) ||
                        voices.find(v => v.lang === 'en-GB' && (v.name.includes('Female') || v.name.includes('Natural') || v.name.includes('Male'))) ||
                        voices.find(v => v.lang.startsWith('en')) || null;
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  function initSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IE';

      recognition.onstart = () => {
        isListening = true;
        updateAcousticUI(true, 'Listening (en-IE)...');
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) sendUserMessage(transcript);
      };

      recognition.onerror = (event) => {
        isListening = false;
        updateAcousticUI(false);
      };

      recognition.onend = () => {
        isListening = false;
        if (!isSpeaking) updateAcousticUI(false);
      };
    }
  }

  function updateAcousticUI(active, text = '') {
    const bar = document.getElementById('voice-acoustic-bar');
    const status = document.getElementById('voice-status-text');
    if (bar && status) {
      bar.style.display = active ? 'flex' : 'none';
      status.innerText = text;
    }
  }

  function updateHologramSpeakingState(speaking) {
    const orbs = document.querySelectorAll('.hologram-orb-container');
    orbs.forEach(orb => orb.classList.toggle('speaking', speaking));
  }

  function stopStudioTTS() {
    if (ttsAbortController) {
      try { ttsAbortController.abort(); } catch {}
      ttsAbortController = null;
    }
    const ttsAudio = document.getElementById('voice-tts-audio');
    if (ttsAudio) {
      try { ttsAudio.pause(); } catch {}
      ttsAudio.removeAttribute('src');
      try { ttsAudio.load(); } catch {}
    }
    if (ttsBlobUrl) {
      try { URL.revokeObjectURL(ttsBlobUrl); } catch {}
      ttsBlobUrl = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    if (!liveSession.active) {
      isSpeaking = false;
      updateHologramSpeakingState(false);
      updateAcousticUI(false);
    }
  }
  window.stopEcoSmartTTS = stopStudioTTS;

  function fallbackBrowserSpeak(text, cfg) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = customVoiceSettings?.rate || cfg.rate;
    utterance.pitch = customVoiceSettings?.pitch || cfg.pitch;
    if (selectedVoice) utterance.voice = selectedVoice;

    utterance.onstart = () => {
      isSpeaking = true;
      updateHologramSpeakingState(true);
      updateAcousticUI(true, `${cfg.advisorName} speaking...`);
    };

    utterance.onend = () => {
      isSpeaking = false;
      updateHologramSpeakingState(false);
      updateAcousticUI(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  function speakAdvisor(text) {
    const spoken = String(text || '').trim();
    if (!spoken) return;

    stopStudioTTS();
    const cfg = PERSONA_CONFIGS[currentPersona];
    const ttsAudio = document.getElementById('voice-tts-audio');

    if (!ttsAudio) {
      fallbackBrowserSpeak(spoken, cfg);
      return;
    }

    const controller = new AbortController();
    ttsAbortController = controller;
    updateAcousticUI(true, `Preparing ${cfg.advisorName}'s Irish voice...`);

    fetch('/api/voice-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: spoken, persona: cfg.key }),
      signal: controller.signal
    })
      .then((res) => {
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (ttsAbortController !== controller) return;
        ttsBlobUrl = URL.createObjectURL(blob);
        ttsAudio.src = ttsBlobUrl;

        ttsAudio.onplay = () => {
          isSpeaking = true;
          updateHologramSpeakingState(true);
          updateAcousticUI(true, `${cfg.advisorName} speaking (Irish Studio)...`);
        };
        ttsAudio.onended = () => {
          stopStudioTTS();
        };
        ttsAudio.onerror = () => {
          if (ttsAbortController === controller) {
            stopStudioTTS();
            fallbackBrowserSpeak(spoken, cfg);
          }
        };

        return ttsAudio.play();
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        if (ttsAbortController === controller) {
          stopStudioTTS();
          fallbackBrowserSpeak(spoken, cfg);
        }
      });
  }

  function collectPropertyContext() {
    if (typeof window.getCurrentDossierData !== 'function') return null;
    const d = window.getCurrentDossierData();
    if (!d) return null;
    return {
      eircode: d.eircode,
      address: d.address,
      county: d.county,
      yearBuilt: d.yearBuilt,
      floorArea: d.floorArea,
      currentBer: d.currentBer,
      targetBer: d.targetBer,
      heatLoss: d.heatLoss,
      hpSize: d.hpSize,
      grantCap: d.grantCap
    };
  }

  function appendChatBubble(role, text, extraHtml = '') {
    const chatBody = document.getElementById('voice-chat-body');
    if (!chatBody) return null;
    const bubble = document.createElement('div');
    bubble.className = `voice-msg ${role === 'user' ? 'user' : 'advisor'}`;
    if (extraHtml) {
      bubble.innerHTML = extraHtml;
    } else {
      bubble.textContent = text;
    }
    chatBody.appendChild(bubble);
    chatBody.scrollTop = chatBody.scrollHeight;
    return bubble;
  }

  function updateLiveCallUI() {
    const cfg = PERSONA_CONFIGS[currentPersona];
    const callBtn = document.getElementById('voice-live-call-btn');
    const muteBtn = document.getElementById('voice-live-mute-btn');
    const badge = document.getElementById('voice-live-badge');

    if (callBtn) {
      callBtn.classList.remove('connecting', 'live');
      if (liveSession.connecting) {
        callBtn.classList.add('connecting');
        callBtn.disabled = true;
        callBtn.innerText = '⏳ Connecting...';
      } else if (liveSession.active) {
        callBtn.classList.add('live');
        callBtn.disabled = false;
        callBtn.innerText = '🔴 End Live Call';
      } else {
        callBtn.disabled = false;
        callBtn.innerText = `📞 Talk Live with ${cfg.advisorName}`;
      }
    }

    if (muteBtn) {
      muteBtn.classList.toggle('visible', liveSession.active);
      muteBtn.classList.toggle('muted', liveSession.muted);
      muteBtn.innerText = liveSession.muted ? '🔇 Muted' : '🎙️ Mute';
    }

    if (badge) {
      badge.classList.remove('connecting', 'live');
      if (liveSession.connecting) {
        badge.classList.add('connecting');
        badge.innerText = 'CONNECTING';
      } else if (liveSession.active) {
        badge.classList.add('live');
        badge.innerText = '● HD LIVE AUDIO';
      } else {
        badge.innerText = 'TEXT + VOICE';
      }
    }
  }

  function buildWhatsAppLeadUrl() {
    const cfg = PERSONA_CONFIGS[currentPersona];
    const lines = [`Hi Joe, live voice enquiry captured by ${cfg.advisorName}:`];
    const s = liveLeadState;
    if (s.name) lines.push(`Name: ${s.name}`);
    if (s.phoneNumber) lines.push(`Phone: ${s.phoneNumber}`);
    if (s.email) lines.push(`Email: ${s.email}`);
    if (s.eircode || s.address) lines.push(`Property: ${[s.address, s.eircode].filter(Boolean).join(' ')}`);
    if (s.dwellingType) lines.push(`Dwelling: ${s.dwellingType}`);
    if (s.yearBuilt) lines.push(`Year Built: ${s.yearBuilt}`);
    if (s.currentBer) lines.push(`BER: ${s.currentBer}`);
    if (s.preferredDate) lines.push(`Preferred Date: ${s.preferredDate}`);
    if (s.grantInterest) lines.push(`Grants: ${s.grantInterest}`);
    if (s.reason) lines.push(`Handoff Reason: ${s.reason}`);
    if (s.notes || s.summary) lines.push(`Notes: ${s.notes || s.summary}`);
    return `https://wa.me/353899812266?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function renderLiveLeadCard() {
    const card = document.getElementById('voice-live-lead-card');
    if (!card) return;
    const keys = Object.keys(liveLeadState).filter(k => liveLeadState[k] !== undefined && liveLeadState[k] !== null && liveLeadState[k] !== '');
    if (keys.length === 0) {
      card.classList.remove('visible');
      card.innerHTML = '';
      return;
    }

    const s = liveLeadState;
    const fields = [
      ['Name', s.name],
      ['Phone', s.phoneNumber],
      ['Email', s.email],
      ['Eircode / Address', [s.address, s.eircode].filter(Boolean).join(' · ')],
      ['Dwelling / Year', [s.dwellingType, s.yearBuilt].filter(Boolean).join(' · ')],
      ['Current BER', s.currentBer],
      ['Preferred Date', s.preferredDate],
      ['Grants', s.grantInterest],
      ['Report Interest', s.advisoryReportInterest === true ? 'Yes (€149 Survey / Roadmap)' : ''],
      ['Escalation', s.reason]
    ].filter(([, v]) => Boolean(v));

    let statusLabel = 'Capturing details...';
    let statusClass = '';
    if (liveLeadSyncStatus === 'syncing') {
      statusLabel = 'Sending to Joe...';
    } else if (liveLeadSyncStatus === 'synced') {
      statusLabel = '✅ Synced to Joe';
      statusClass = 'synced';
    } else if (liveLeadSyncStatus === 'error') {
      statusLabel = 'Send via WhatsApp below';
    }

    const waHref = buildWhatsAppLeadUrl();
    card.innerHTML = `
      <div class="voice-live-lead-header">
        <span class="voice-live-lead-title">📋 Captured Enquiry Details</span>
        <span class="voice-live-lead-status ${statusClass}">${escapeHtml(statusLabel)}</span>
      </div>
      <div class="voice-live-lead-grid">
        ${fields.map(([label, val]) => `<div class="voice-live-lead-item"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(val)}</div>`).join('')}
      </div>
      <div class="voice-live-lead-actions">
        <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener" class="voice-live-wa-btn">💬 Send to Joe on WhatsApp</a>
      </div>
    `;
    card.classList.add('visible');
  }

  async function syncLeadToBackend() {
    const s = liveLeadState;
    if (!s.phoneNumber && !s.email) return false;
    const signature = JSON.stringify(s);
    if (signature === liveLeadLastPostedSignature) return liveLeadSyncStatus === 'synced';

    const cfg = PERSONA_CONFIGS[currentPersona];
    liveLeadSyncStatus = 'syncing';
    renderLiveLeadCard();

    const detailLines = [
      s.eircode ? `Eircode: ${s.eircode}` : null,
      s.address ? `Address: ${s.address}` : null,
      s.dwellingType ? `Dwelling: ${s.dwellingType}` : null,
      s.yearBuilt ? `Year Built: ${s.yearBuilt}` : null,
      s.preferredDate ? `Preferred Date: ${s.preferredDate}` : null,
      s.grantInterest ? `Grant Interest: ${s.grantInterest}` : null,
      s.advisoryReportInterest ? 'Interested in €149 Survey / Advisory Report' : null,
      s.reason ? `Handoff Reason: ${s.reason}` : null,
      s.notes || s.summary ? `Notes: ${s.notes || s.summary}` : null
    ].filter(Boolean);

    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: s.name || 'Live Voice Caller',
          phone: s.phoneNumber || '',
          email: s.email || '',
          county: s.eircode || s.address || '',
          dwellingType: s.dwellingType || '',
          currentBer: s.currentBer || '',
          targetUpgrades: s.grantInterest || '',
          topic: s.reason ? `Voice Escalation: ${s.reason}` : `Live Voice Enquiry (${cfg.advisorName})`,
          message: detailLines.join(' | ') || 'Lead captured during live voice call.',
          source: `Gemini Live Voice Advisor (${cfg.advisorName})`
        })
      });
      if (resp.ok) {
        liveLeadLastPostedSignature = signature;
        liveLeadSyncStatus = 'synced';
        renderLiveLeadCard();
        return true;
      }
      liveLeadSyncStatus = 'error';
      renderLiveLeadCard();
      return false;
    } catch {
      liveLeadSyncStatus = 'error';
      renderLiveLeadCard();
      return false;
    }
  }

  function sendLiveEvent(payload) {
    if (liveSession.dc && liveSession.dc.readyState === 'open') {
      liveSession.dc.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  function handleLiveFunctionCall(ev) {
    const args = (ev && typeof ev.arguments === 'object' && ev.arguments !== null) ? ev.arguments : {};
    const toolName = ev.name || '';
    const allowedKeys = [
      'name', 'phoneNumber', 'email', 'eircode', 'address',
      'dwellingType', 'yearBuilt', 'currentBer', 'preferredDate',
      'grantInterest', 'advisoryReportInterest', 'reason', 'notes', 'summary'
    ];

    for (const k of allowedKeys) {
      if (args[k] !== undefined && args[k] !== null && args[k] !== '') {
        liveLeadState[k] = args[k];
      }
    }

    renderLiveLeadCard();
    const hasContact = Boolean(liveLeadState.phoneNumber || liveLeadState.email);
    if (hasContact) {
      // Dispatch asynchronously so the tool result returns immediately (<1s)
      syncLeadToBackend();
    }

    let summary = 'Details noted on screen.';
    if (toolName === 'hand_off_to_joe') {
      summary = hasContact
        ? 'Escalated to Joe and forwarding contact details now.'
        : 'Escalation card shown. Ask the caller for their phone number or email so Joe can follow up.';
    } else if (hasContact) {
      summary = 'Contact and booking details captured and being sent to Joe.';
    }

    sendLiveEvent({
      event_type: 'function_result',
      call_id: ev.call_id,
      name: toolName,
      is_error: false,
      result: {
        ok: true,
        captured: true,
        hasContact,
        summary
      }
    });
  }

  function handleLiveEvent(raw) {
    let ev = null;
    try {
      ev = JSON.parse(raw);
    } catch {
      return;
    }
    if (!ev || !ev.event_type) return;
    const cfg = PERSONA_CONFIGS[currentPersona];

    if (ev.event_type === 'output.transcript.start') {
      liveSession.transcripts.set(ev.transcript_id, {
        source: ev.source === 'user' ? 'user' : 'model',
        parts: []
      });
    } else if (ev.event_type === 'output.transcript.delta') {
      const entry = liveSession.transcripts.get(ev.transcript_id);
      if (ev.transcription_type === 'interim') {
        if (ev.text) {
          const prefix = (ev.source === 'user') ? 'You: ' : `${cfg.advisorName}: `;
          updateAcousticUI(true, `${prefix}${ev.text}`);
        }
      } else if (entry && ev.text) {
        entry.parts.push(ev.text);
      }
    } else if (ev.event_type === 'output.transcript.stop') {
      const entry = liveSession.transcripts.get(ev.transcript_id);
      if (entry) {
        const finalText = entry.parts.join('').trim();
        if (finalText) {
          const role = entry.source === 'user' ? 'user' : 'advisor';
          appendChatBubble(role, finalText);
          conversationHistory.push({
            sender: role === 'user' ? 'user' : 'advisor',
            text: finalText,
            citation: role === 'advisor' ? 'Gemini Live · Irish SEAI/SR50/DEAP Grounded' : undefined
          });
          const pdfBar = document.getElementById('voice-action-toolbar');
          if (pdfBar) pdfBar.style.display = 'flex';
        }
        liveSession.transcripts.delete(ev.transcript_id);
      }
    } else if (ev.event_type === 'interaction.status_update') {
      if (ev.status === 'in_progress' || ev.status === 'requires_action') {
        updateHologramSpeakingState(true);
        updateAcousticUI(true, `${cfg.advisorName} speaking...`);
      } else if (ev.status === 'idle') {
        updateHologramSpeakingState(false);
        if (liveSession.active) {
          updateAcousticUI(true, liveSession.muted ? 'Muted (tap Mute to speak)' : 'Live — Listening...');
        }
      }
    } else if (ev.event_type === 'output.interrupted') {
      updateHologramSpeakingState(false);
      if (liveSession.active) {
        updateAcousticUI(true, 'Listening...');
      }
    } else if (ev.event_type === 'function_call') {
      handleLiveFunctionCall(ev);
    } else if (ev.event_type === 'interaction.requires_reconnection') {
      if (liveSession.active && !liveSession.reconnecting && liveSession.mediaStream) {
        liveSession.reconnecting = true;
        updateAcousticUI(true, 'Reconnecting live audio...');
        try {
          if (liveSession.pc) liveSession.pc.close();
        } catch {}
        connectWebRtcLeg(liveSession.interactionId, liveSession.authToken, liveSession.mediaStream)
          .catch(() => {
            appendChatBubble('advisor', 'Live audio connection dropped. You can tap Talk Live again or continue typing below.');
            stopLiveCall(false);
          })
          .finally(() => {
            liveSession.reconnecting = false;
          });
      }
    } else if (ev.event_type === 'interaction.completed' || ev.event_type === 'interaction.cancelled') {
      stopLiveCall(false);
    } else if (ev.event_type === 'error') {
      console.error('[Gemini Live] Server event error:', ev.error);
      if (!liveSession.reconnecting) {
        appendChatBubble('advisor', 'Live audio encountered a connection issue. Please try again or continue by text.');
        stopLiveCall(false);
      }
    }
  }

  function waitForIceGathering(pc, timeoutMs = 2000) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }, timeoutMs);
      function onState() {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', onState);
          resolve();
        }
      }
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  async function connectWebRtcLeg(interactionId, authToken, mediaStream) {
    const pc = new RTCPeerConnection();
    liveSession.pc = pc;

    mediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !liveSession.muted;
      pc.addTrack(track, mediaStream);
    });

    const audioEl = document.getElementById('voice-live-audio');
    pc.ontrack = (ev) => {
      if (audioEl) {
        audioEl.srcObject = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream([ev.track]);
        audioEl.play().catch(() => {});
      }
    };

    const dc = pc.createDataChannel('events');
    liveSession.dc = dc;
    const cfg = PERSONA_CONFIGS[currentPersona];

    dc.onopen = () => {
      liveSession.active = true;
      liveSession.connecting = false;
      updateLiveCallUI();
      updateAcousticUI(true, `Connected to ${cfg.advisorName} — say hello!`);
    };

    dc.onmessage = (msgEv) => {
      if (typeof msgEv.data === 'string') {
        handleLiveEvent(msgEv.data);
      }
    };

    dc.onerror = () => {
      if (!liveSession.reconnecting && liveSession.active) {
        updateAcousticUI(true, 'Live connection interrupted...');
      }
    };

    dc.onclose = () => {
      if (!liveSession.reconnecting && liveSession.active) {
        stopLiveCall(false);
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 2000);

    const sdpRes = await fetch(
      `${GEMINI_LIVE_API_BASE}/interactions/${encodeURIComponent(interactionId)}:webrtc?auth_token=${encodeURIComponent(authToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer_sdp: pc.localDescription.sdp })
      }
    );

    if (!sdpRes.ok) {
      throw new Error(`WebRTC negotiation failed (${sdpRes.status})`);
    }

    const { answer_sdp } = await sdpRes.json();
    if (!answer_sdp) {
      throw new Error('Missing answer_sdp from Gemini Live');
    }

    await pc.setRemoteDescription({ type: 'answer', sdp: answer_sdp });
  }

  async function startLiveCall() {
    if (liveSession.active || liveSession.connecting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      appendChatBubble('advisor', 'Your browser does not support live WebRTC audio. You can still type or use standard voice below.');
      return;
    }

    stopStudioTTS();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (recognition && isListening) {
      try { recognition.stop(); } catch {}
    }

    const cfg = PERSONA_CONFIGS[currentPersona];
    liveSession.connecting = true;
    liveSession.muted = false;
    updateLiveCallUI();
    updateAcousticUI(true, 'Requesting microphone...');

    let mediaStream = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch {
      liveSession.connecting = false;
      updateLiveCallUI();
      updateAcousticUI(false);
      appendChatBubble('advisor', 'Microphone access was blocked. Allow microphone permission to talk live, or type your question below.');
      return;
    }

    liveSession.mediaStream = mediaStream;
    updateAcousticUI(true, `Connecting live to ${cfg.advisorName}...`);

    try {
      const tokenRes = await fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: cfg.key,
          propertyContext: collectPropertyContext()
        })
      });

      const tokenData = await tokenRes.json().catch(() => ({}));

      if (tokenRes.status === 503 && tokenData.configured === false) {
        liveAudioUnavailable = true;
        stopLiveCall(false);
        appendChatBubble('advisor', 'HD Live Voice is almost ready — add GEMINI_API_KEY in Vercel to activate real-time calls. Meanwhile, you can type or use standard voice below.');
        return;
      }

      if (!tokenRes.ok || !tokenData.success || !tokenData.interactionId || !tokenData.authToken) {
        throw new Error(tokenData.error || 'Could not start live session');
      }

      liveSession.interactionId = tokenData.interactionId;
      liveSession.authToken = tokenData.authToken;

      await connectWebRtcLeg(tokenData.interactionId, tokenData.authToken, mediaStream);
    } catch (err) {
      console.error('[Gemini Live] Start failed:', err);
      stopLiveCall(false);
      appendChatBubble('advisor', `Couldn't connect live HD audio right now (${err.message || 'network error'}). You can continue by text below or call Joe on 089 981 2266.`);
    }
  }

  function stopLiveCall(sendComplete = true) {
    const dc = liveSession.dc;
    const pc = liveSession.pc;
    const stream = liveSession.mediaStream;

    liveSession.active = false;
    liveSession.connecting = false;
    liveSession.reconnecting = false;
    liveSession.muted = false;
    liveSession.dc = null;
    liveSession.pc = null;
    liveSession.mediaStream = null;
    liveSession.interactionId = null;
    liveSession.authToken = null;
    liveSession.transcripts.clear();

    if (sendComplete && dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify({ event_type: 'interaction.complete' }));
      } catch {}
    }

    if (dc) {
      try { dc.close(); } catch {}
    }
    if (pc) {
      try { pc.close(); } catch {}
    }
    if (stream) {
      stream.getTracks().forEach((track) => {
        try { track.stop(); } catch {}
      });
    }

    const audioEl = document.getElementById('voice-live-audio');
    if (audioEl) {
      audioEl.srcObject = null;
    }

    updateHologramSpeakingState(false);
    updateAcousticUI(false);
    updateLiveCallUI();
  }

  window.toggleLiveVoiceCall = function() {
    if (liveSession.active || liveSession.connecting) {
      stopLiveCall(true);
    } else {
      startLiveCall();
    }
  };

  window.toggleLiveMute = function() {
    if (!liveSession.active || !liveSession.mediaStream) return;
    liveSession.muted = !liveSession.muted;
    liveSession.mediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !liveSession.muted;
    });
    updateLiveCallUI();
    updateAcousticUI(true, liveSession.muted ? 'Muted (tap Mute to speak)' : 'Live — Listening...');
  };

  async function sendUserMessage(text) {
    const chatBody = document.getElementById('voice-chat-body');
    const inputField = document.getElementById('voice-text-input');
    if (inputField) inputField.value = '';

    appendChatBubble('user', text);

    // Route mid-session text / Eircode audits directly into the active Gemini Live call
    if (liveSession.active && liveSession.dc && liveSession.dc.readyState === 'open') {
      conversationHistory.push({ sender: 'user', text });
      sendLiveEvent({
        event_type: 'input',
        content: [{ type: 'text', text }],
        mode: 'immediate'
      });
      const pdfBar = document.getElementById('voice-action-toolbar');
      if (pdfBar) pdfBar.style.display = 'flex';
      return;
    }

    const thinkingBubble = document.createElement('div');
    thinkingBubble.className = 'voice-msg advisor thinking';
    thinkingBubble.innerHTML = `<span>Thinking...</span>`;
    chatBody.appendChild(thinkingBubble);
    chatBody.scrollTop = chatBody.scrollHeight;

    const cfg = PERSONA_CONFIGS[currentPersona];
    const propertyContext = collectPropertyContext();

    try {
      const response = await fetch(cfg.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          persona: cfg.key,
          propertyContext: propertyContext,
          history: conversationHistory.slice(-4)
        })
      });

      const resData = await response.json();
      thinkingBubble.remove();

      if (response.ok && resData.data) {
        const { speechText, displayText, citation, recommendedAction } = resData.data;

        let formattedHtml = displayText ? formatInlineMarkdownSafe(displayText) : escapeHtml(speechText);

        if (citation) {
          formattedHtml += `<div style="margin-top:8px;font-size:0.75rem;color:#34f5c5;font-family:'IBM Plex Mono',monospace;">📜 Standard: ${escapeHtml(citation)}</div>`;
        }

        if (recommendedAction) {
          formattedHtml += `<div style="margin-top:8px;"><a href="/checkout/" style="background:#f59e0b;color:#001711;font-weight:800;font-size:0.78rem;padding:4px 10px;border-radius:6px;text-decoration:none;display:inline-block;">👉 ${escapeHtml(recommendedAction)} →</a></div>`;
        }

        appendChatBubble('advisor', '', formattedHtml);

        conversationHistory.push({ sender: 'user', text: text });
        conversationHistory.push({ sender: 'advisor', text: speechText || displayText, citation });

        const pdfBar = document.getElementById('voice-action-toolbar');
        if (pdfBar) pdfBar.style.display = 'flex';

        if (speechText) speakAdvisor(speechText);
      } else {
        appendChatBubble('advisor', "Apologies, I couldn't reach the advisor network right now. Please feel free to call our team directly at 089 981 2266.");
      }
    } catch (err) {
      thinkingBubble.remove();
      appendChatBubble('advisor', "Network connection interrupted. Please try again or call us at 089 981 2266.");
    }
  }

  // PDF Generator
  window.downloadConversationPDF = function() {
    if (!conversationHistory || conversationHistory.length === 0) {
      alert("Please ask at least one question to generate your consultation summary.");
      return;
    }

    const cfg = PERSONA_CONFIGS[currentPersona];
    const docId = `ESH-CONSULT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const dateStr = new Date().toLocaleDateString('en-IE', { day: '2-digit', month: 'short', year: 'numeric' });

    let qAndAHtml = "";
    let currentQ = "";
    for (const item of conversationHistory) {
      if (item.sender === 'user') {
        currentQ = item.text;
      } else if (item.sender === 'advisor') {
        qAndAHtml += `
          <div style="margin-bottom: 16px; padding: 14px 16px; background: #f8fafc; border-left: 4px solid #003f2d; border-radius: 6px;">
            <div style="font-weight: 800; font-size: 0.92rem; color: #00241b; margin-bottom: 6px;">
              💬 Question: "${escapeHtml(currentQ)}"
            </div>
            <div style="font-size: 0.86rem; color: #334155; line-height: 1.5; margin-bottom: 6px;">
              ${formatInlineMarkdownSafe(item.text)}
            </div>
            ${item.citation ? `<div style="font-size: 0.72rem; color: #059669; font-family: monospace; font-weight: 700;">📜 Technical Standard: ${escapeHtml(item.citation)}</div>` : ''}
          </div>
        `;
      }
    }

    const printHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>EcoSmartHomes Consultation Dossier · ${docId}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #003f2d; padding-bottom: 12px; margin-bottom: 18px; }
    .logo-text { font-size: 1.4rem; font-weight: 900; color: #00241b; }
    .logo-text span { color: #10b981; }
    .meta-box { font-size: 0.78rem; text-align: right; color: #64748b; font-family: monospace; }
    .advisor-pill { display: inline-flex; align-items: center; gap: 6px; background: #ecfdf5; border: 1px solid #10b981; color: #065f46; padding: 4px 10px; border-radius: 12px; font-size: 0.78rem; font-weight: 700; margin-bottom: 14px; }
    .grants-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0; }
    .grant-card { background: #f0fdf4; border: 1px solid #86efac; padding: 10px 12px; border-radius: 8px; }
    .cta-box { background: #00241b; color: #fff; padding: 16px 20px; border-radius: 10px; margin-top: 20px; text-align: center; }
    .cta-box a { color: #34f5c5; font-weight: 800; text-decoration: none; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="no-print" style="background: #00241b; color: #34f5c5; padding: 10px 20px; text-align: center; font-weight: 800; font-size: 0.85rem; margin-bottom: 20px;">
    🖨️ Click "Print" or "Save as PDF" in your browser's print dialog to save your consultation summary.
    <button onclick="window.print()" style="margin-left: 14px; background: #34f5c5; color: #001711; font-weight: 900; border: none; padding: 6px 14px; border-radius: 6px; cursor: pointer;">Print / Save PDF</button>
  </div>

  <div class="header">
    <div>
      <div class="logo-text">EcoSmart<span>Homes</span> Ireland</div>
      <div style="font-size: 0.78rem; color: #059669; font-weight: 700;">100% Conflict-Free Independent Energy Advisory</div>
    </div>
    <div class="meta-box">
      <div><strong>Dossier ID:</strong> ${docId}</div>
      <div><strong>Date:</strong> ${dateStr}</div>
      <div><strong>Status:</strong> Verified AI Consultation</div>
    </div>
  </div>

  <div class="advisor-pill">
    <span>${cfg.avatar}</span>
    <span>Consultation Lead: ${cfg.advisorName} (${cfg.title})</span>
  </div>

  <h2 style="font-size: 1.15rem; color: #00241b; margin: 0 0 10px 0;">📋 Key Inquiries & Engineering Findings</h2>
  ${qAndAHtml}

  <h2 style="font-size: 1.15rem; color: #00241b; margin: 18px 0 8px 0;">💶 2027 Irish Retrofit Grant & Financial Safeguards</h2>
  <div class="grants-grid">
    <div class="grant-card">
      <strong style="color: #065f46; font-size: 0.82rem; display: block;">SEAI Deep Retrofit Grant</strong>
      <span style="font-size: 1.1rem; font-weight: 900; color: #00241b;">~€25k–€35k+ Typical Stack</span>
      <p style="font-size: 0.72rem; color: #475569; margin: 2px 0 0 0;">Fixed per-measure SEAI grants (no single cap) for multi-measure B2/A-rating upgrades.</p>
    </div>
    <div class="grant-card">
      <strong style="color: #065f46; font-size: 0.82rem; display: block;">Heat Pump & Radiator Grant</strong>
      <span style="font-size: 1.1rem; font-weight: 900; color: #00241b;">Up to €14,500</span>
      <p style="font-size: 0.72rem; color: #475569; margin: 2px 0 0 0;">€12,500 base + €2,000 boiler scrappage (€11,500 apts) · NSAI SR50 compliant.</p>
    </div>
    <div class="grant-card">
      <strong style="color: #065f46; font-size: 0.82rem; display: block;">Solar PV + Battery Storage</strong>
      <span style="font-size: 1.1rem; font-weight: 900; color: #00241b;">€1,800 Grant (+€600 Battery) + ~19c/kWh Export</span>
      <p style="font-size: 0.72rem; color: #475569; margin: 2px 0 0 0;">Cuts electricity bills by 60% with day/night arbitrage.</p>
    </div>
    <div class="grant-card">
      <strong style="color: #065f46; font-size: 0.82rem; display: block;">3.10%–3.25% Green Fixed Mortgage</strong>
      <span style="font-size: 1.1rem; font-weight: 900; color: #00241b;">~€154–€199/month Saved</span>
      <p style="font-size: 0.72rem; color: #475569; margin: 2px 0 0 0;">Unlocks green fixed rates on BER A1–B3 (or simplified A / B) ratings.</p>
    </div>
  </div>

  <div class="cta-box">
    <h3 style="margin: 0 0 6px 0; font-size: 1.05rem; color: #fff;">Need an On-Site Engineer Inspection or NSAI Verification?</h3>
    <p style="font-size: 0.82rem; color: #cbd5e1; margin: 0 0 10px 0;">
      Book our 32-County Home Energy Diagnostic Survey (€149) or WhatsApp our engineering desk.
    </p>
    <div style="font-size: 0.85rem;">
      <a href="https://www.ecosmarthomes.ie/checkout/?tier=survey&price=149">🏡 Book On-Site Survey (€149)</a> · 
      <a href="https://wa.me/353899812266">💬 WhatsApp: 089 981 2266</a>
    </div>
  </div>

  <div style="margin-top: 18px; text-align: center; font-size: 0.7rem; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px;">
    EcoSmartHomes Ireland · Grounded in NSAI SR50, SEAI SR54:2024 & DEAP 4.2.2 · Phone: 089 981 2266 · info@ecosmarthomes.ie
  </div>
</body>
</html>
    `;

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(printHtml);
      printWin.document.close();
    } else {
      alert("Please allow pop-ups to download or view your PDF summary.");
    }
  };

  // WhatsApp Direct Sync
  window.sendConversationToWhatsApp = function() {
    if (!conversationHistory || conversationHistory.length === 0) {
      alert("Please ask a question first to send your summary to WhatsApp.");
      return;
    }

    const cfg = PERSONA_CONFIGS[currentPersona];
    let msg = `*EcoSmartHomes Ireland — AI Consultation Summary*\n`;
    msg += `*Advisor:* ${cfg.advisorName} (${cfg.title})\n\n`;

    conversationHistory.forEach(item => {
      if (item.sender === 'user') {
        msg += `*Q:* ${item.text}\n`;
      } else if (item.sender === 'advisor') {
        msg += `*A:* ${item.text.replace(/<[^>]*>?/gm, '').slice(0, 180)}...\n\n`;
      }
    });

    msg += `I'd like to discuss the next steps with an EcoSmartHomes engineer.`;
    const waUrl = `https://wa.me/353899812266?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  };

  function ensureVoiceBackdrop() {
    let overlay = document.getElementById('voice-backdrop-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'voice-backdrop-overlay';
      overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);backdrop-filter:blur(4px);z-index:9998;display:none;';
      document.body.appendChild(overlay);
      overlay.onclick = () => {
        window.closeVoiceAdvisorModal();
      };
    }
    return overlay;
  }

  function initVoiceEvents() {
    const launcher = document.getElementById('voice-launcher');
    const modal = document.getElementById('voice-modal');
    const closeBtn = document.getElementById('voice-close-btn');
    const micBtn = document.getElementById('voice-mic-trigger');
    const sendBtn = document.getElementById('voice-send-btn');
    const textInput = document.getElementById('voice-text-input');

    launcher.onclick = () => {
      window.openVoiceAdvisorModal();
      if (textInput) textInput.focus();
    };

    closeBtn.onclick = () => {
      window.closeVoiceAdvisorModal();
    };

    micBtn.onclick = () => {
      if (liveSession.active) {
        window.toggleLiveMute();
        return;
      }
      if (!liveAudioUnavailable && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof RTCPeerConnection !== 'undefined') {
        startLiveCall();
        return;
      }
      if (!recognition) {
        alert('Voice input is not supported in this browser. You can type your query in the box.');
        return;
      }
      if (isListening) {
        recognition.stop();
      } else {
        recognition.start();
      }
    };

    sendBtn.onclick = () => {
      const val = textInput.value.trim();
      if (val) sendUserMessage(val);
    };

    textInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const val = textInput.value.trim();
        if (val) sendUserMessage(val);
      }
    };
  }

  window.openVoiceAdvisorModal = function() {
    const modal = document.getElementById('voice-modal');
    if (modal) modal.classList.add('open');
    const overlay = ensureVoiceBackdrop();
    if (overlay) overlay.classList.add('open');
  };

  window.closeVoiceAdvisorModal = function() {
    stopStudioTTS();
    stopLiveCall(true);
    const modal = document.getElementById('voice-modal');
    if (modal) modal.classList.remove('open');
    const overlay = document.getElementById('voice-backdrop-overlay');
    if (overlay) overlay.classList.remove('open');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (recognition && isListening) recognition.stop();
    updateHologramSpeakingState(false);
  };

  window.openPersonaVoiceModal = function(personaKey) {
    window.setVoicePersona(personaKey, false);
    window.openVoiceAdvisorModal();
  };

  document.addEventListener('DOMContentLoaded', () => {
    injectVoiceAdvisorUI();
    initSpeechSynthesis();
    initSpeechRecognition();
  });

})();
