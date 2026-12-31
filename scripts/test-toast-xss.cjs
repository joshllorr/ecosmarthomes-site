#!/usr/bin/env node
/**
 * scripts/test-toast-xss.cjs
 * Regression test for DOM-based XSS in window.showEshToast and property-auditor flows.
 * Verifies byte-for-byte mirror parity and safe textContent rendering across both root and site/ copies.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const crypto = require('crypto');

function resolveRepoRoot() {
  const parent = path.resolve(__dirname, '..');
  if (
    path.basename(parent) === 'site' &&
    fs.existsSync(path.resolve(parent, '..', 'js', 'smart-nav.js')) &&
    fs.existsSync(path.resolve(parent, '..', 'site', 'js', 'smart-nav.js'))
  ) {
    return path.resolve(parent, '..');
  }
  return parent;
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function createStorageMock() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); }
  };
}

function createClassList() {
  const classes = new Set();
  return {
    add(...items) { items.forEach((c) => classes.add(c)); },
    remove(...items) { items.forEach((c) => classes.delete(c)); },
    contains(c) { return classes.has(c); },
    toggle(c, force) {
      if (force === undefined) {
        if (classes.has(c)) {
          classes.delete(c);
          return false;
        }
        classes.add(c);
        return true;
      }
      if (force) classes.add(c);
      else classes.delete(c);
      return Boolean(force);
    }
  };
}

function createElement(tag, id = '') {
  let _text = '';
  let _innerHTML = '';
  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    style: {},
    dataset: {},
    value: '',
    children: [],
    parentElement: null,
    classList: createClassList(),
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    select() {},
    scrollIntoView() {},
    contains() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild(child) {
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      return child;
    },
    get textContent() {
      return _text;
    },
    set textContent(v) {
      _text = String(v);
      if (_text === '') el.children = [];
    },
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(v) {
      _innerHTML = String(v);
    }
  };
  return el;
}

function guardToastInnerHTML(el) {
  Object.defineProperty(el, 'innerHTML', {
    configurable: true,
    enumerable: true,
    get() {
      throw new Error('innerHTML getter must not be accessed on #esh-global-toast');
    },
    set(v) {
      throw new Error(`innerHTML setter MUST NOT be called on #esh-global-toast: ${v}`);
    }
  });
}

function runSuiteForVariant(name, smartNavPath, propAuditorPath) {
  const elements = new Map();
  const body = createElement('body');
  const html = createElement('html');

  const resultsContainer = createElement('div', 'prop-audit-results');
  elements.set('prop-audit-results', resultsContainer);

  const origAppendChild = body.appendChild.bind(body);
  body.appendChild = (child) => {
    if (child && child.id) {
      if (child.id === 'esh-global-toast') {
        guardToastInnerHTML(child);
      }
      elements.set(child.id, child);
    }
    return origAppendChild(child);
  };

  const doc = {
    readyState: 'loading',
    documentElement: html,
    body,
    getElementById(id) { return elements.get(id) || null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return createElement(tag); },
    createTextNode(text) { return { nodeType: 3, textContent: String(text) }; },
    addEventListener() {}
  };

  const win = {
    document: doc,
    location: { pathname: '/', search: '', href: 'https://www.ecosmarthomes.ie/' },
    history: { pushState() {}, replaceState() {} },
    navigator: {},
    localStorage: createStorageMock(),
    sessionStorage: createStorageMock(),
    addEventListener() {},
    scrollTo() {}
  };

  const sandbox = {
    window: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    history: win.history,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    setTimeout: () => 1,
    clearTimeout: () => {},
    requestAnimationFrame: () => 1,
    performance: { now: () => 0 },
    URL,
    URLSearchParams,
    AbortController: global.AbortController,
    console
  };

  vm.runInNewContext(fs.readFileSync(smartNavPath, 'utf8'), sandbox, { filename: smartNavPath });
  vm.runInNewContext(fs.readFileSync(propAuditorPath, 'utf8'), sandbox, { filename: propAuditorPath });

  assert.strictEqual(typeof win.showEshToast, 'function', `[${name}] showEshToast must be defined`);
  assert.strictEqual(typeof win.loadEircodeDossier, 'function', `[${name}] loadEircodeDossier must be defined`);
  assert.strictEqual(typeof win.lockRefinedAddress, 'function', `[${name}] lockRefinedAddress must be defined`);
  assert.strictEqual(typeof win.recalibrateDossierArchetype, 'function', `[${name}] recalibrateDossierArchetype must be defined`);
  assert.strictEqual(typeof win.selectArchetypeFastPick, 'function', `[${name}] selectArchetypeFastPick must be defined`);

  // 1. Direct showEshToast XSS payloads
  const payloadMsg = 'Address locked: <img src=x onerror=alert(1)>';
  const payloadIcon = '<svg onload=alert(2)>';
  win.showEshToast(payloadMsg, payloadIcon);
  const toast = doc.getElementById('esh-global-toast');
  assert.ok(toast, `[${name}] #esh-global-toast must be created`);
  assert.strictEqual(toast.children.length, 2, `[${name}] toast must contain exactly 2 SPAN children`);
  assert.strictEqual(toast.children[0].tagName, 'SPAN', `[${name}] icon child must be SPAN`);
  assert.strictEqual(toast.children[1].tagName, 'SPAN', `[${name}] message child must be SPAN`);
  assert.strictEqual(toast.children[0].style.fontSize, '1.1rem', `[${name}] icon fontSize must be 1.1rem`);
  assert.strictEqual(toast.children[0].textContent, payloadIcon, `[${name}] icon must be literal text`);
  assert.strictEqual(toast.children[1].textContent, payloadMsg, `[${name}] message must be literal text`);
  assert.strictEqual(toast.classList.contains('show'), true, `[${name}] toast must have show class`);

  // 2. Address confirmation flow (lockRefinedAddress) with untrusted HTML-like address
  const poisonedAddr = '12 <img src=x onerror=alert(1)> Main St';
  win.loadEircodeDossier({
    eircode: '',
    routing: 'D02',
    address: 'Dublin 2',
    town: 'Dublin 2',
    county: 'Dublin',
    matchType: 'address',
    exactAddressFound: false,
    archetypeKey: 'semi',
    archetype: '1990s Semi-D',
    currentBer: 'D1',
    targetBer: 'A0 Net-Zero',
    berKwh: '240 kWh/m²/yr',
    grantCap: '€31,500',
    equitySurge: '+€38,000',
    hpSize: '7 kW',
    heatLoss: '6.2 kW',
    yearBuilt: '1994',
    floorArea: '120 m²',
    fuel: 'Gas'
  });

  win.lockRefinedAddress(poisonedAddr, 'Dublin', '');
  assert.strictEqual(toast.children.length, 2, `[${name}] confirmation toast must have 2 SPAN children`);
  assert.strictEqual(toast.children[0].textContent, '📍', `[${name}] confirmation toast icon`);
  assert.strictEqual(
    toast.children[1].textContent,
    `Address locked: ${poisonedAddr}`,
    `[${name}] confirmation toast message must preserve literal text`
  );
  assert.ok(
    resultsContainer.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'),
    `[${name}] prop-audit-results must HTML-escape poisoned address`
  );
  assert.ok(
    !resultsContainer.innerHTML.includes('<img src=x'),
    `[${name}] prop-audit-results must not contain raw <img src=x`
  );

  // 3. Archetype recalibration flow (recalibrateDossierArchetype) with poisoned address and empty eircode
  win.recalibrateDossierArchetype('bungalow');
  assert.strictEqual(toast.children.length, 2, `[${name}] recalibration toast must have 2 SPAN children`);
  assert.strictEqual(toast.children[0].textContent, '⚡', `[${name}] recalibration toast icon`);
  assert.ok(
    toast.children[1].textContent.startsWith(`Recalibrated ${poisonedAddr} · `),
    `[${name}] recalibration toast must preserve literal poisoned address`
  );

  // 4. Fast-pick recalibration flow (selectArchetypeFastPick) with poisoned town and empty eircode
  const poisonedTown = '<script>alert(3)</script> Town';
  win.loadEircodeDossier({
    eircode: '',
    routing: 'V94',
    address: 'Sample Street',
    town: poisonedTown,
    county: 'Limerick',
    matchType: 'address',
    exactAddressFound: true,
    archetypeKey: 'semi',
    archetype: '1990s Semi-D',
    currentBer: 'D1',
    targetBer: 'A0 Net-Zero',
    berKwh: '240 kWh/m²/yr',
    grantCap: '€31,500',
    equitySurge: '+€38,000',
    hpSize: '7 kW',
    heatLoss: '6.2 kW',
    yearBuilt: '1994',
    floorArea: '120 m²',
    fuel: 'Oil'
  });

  win.selectArchetypeFastPick('timber');
  assert.strictEqual(toast.children.length, 2, `[${name}] fast-pick toast must have 2 SPAN children`);
  assert.strictEqual(toast.children[0].textContent, '⚡', `[${name}] fast-pick toast icon`);
  assert.ok(
    toast.children[1].textContent.startsWith(`Calibrated ${poisonedTown}: `),
    `[${name}] fast-pick toast must preserve literal poisoned town`
  );

  // 5. Repeated calls & nullish inputs
  win.showEshToast('Second toast');
  assert.strictEqual(toast.children.length, 2, `[${name}] repeated toast must clear prior children`);
  assert.strictEqual(toast.children[0].textContent, '✅', `[${name}] default icon`);
  assert.strictEqual(toast.children[1].textContent, 'Second toast', `[${name}] second message`);

  win.showEshToast(null, undefined);
  assert.strictEqual(toast.children.length, 2, `[${name}] nullish toast must have 2 SPAN children`);
  assert.strictEqual(toast.children[0].textContent, '✅', `[${name}] undefined icon defaults to check`);
  assert.strictEqual(toast.children[1].textContent, '', `[${name}] null message coerces to empty string`);
}

function main() {
  const repoRoot = resolveRepoRoot();
  const rootSmartNav = path.join(repoRoot, 'js', 'smart-nav.js');
  const siteSmartNav = path.join(repoRoot, 'site', 'js', 'smart-nav.js');
  const rootPropAuditor = path.join(repoRoot, 'js', 'property-auditor.js');
  const sitePropAuditor = path.join(repoRoot, 'site', 'js', 'property-auditor.js');

  assert.strictEqual(
    sha256(rootSmartNav),
    sha256(siteSmartNav),
    'js/smart-nav.js and site/js/smart-nav.js must be byte-for-byte identical'
  );
  assert.strictEqual(
    sha256(rootPropAuditor),
    sha256(sitePropAuditor),
    'js/property-auditor.js and site/js/property-auditor.js must be byte-for-byte identical'
  );

  runSuiteForVariant('root', rootSmartNav, rootPropAuditor);
  runSuiteForVariant('site', siteSmartNav, sitePropAuditor);

  console.log('PASS: toast XSS regression & parity suite passed for root and site/ mirrors');
}

main();
