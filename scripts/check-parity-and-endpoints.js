#!/usr/bin/env node
/**
 * Read-only checker for EcoSmartHomes Ireland:
 * 1) Compares SHA-256 hashes between root files and site/ mirrors.
 * 2) Flags missing site/ mirrors across key web directories.
 * 3) Validates vercel.json parity and sitemap.xml <loc> counts.
 * 4) Probes live production vs Cloudflare Worker health/status endpoints.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SITE_DIR = path.join(ROOT, 'site');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  '.wrangler',
  '.wrangler-home',
  'dist',
  'site',
]);

const KNOWN_DIVERGENT = new Set(['src/index.ts']);

const KEY_WEB_DIRS = [
  'api',
  'articles',
  'data',
  'green-mortgage',
  'js',
  'locations',
  'solar',
  'warmer-homes',
  'support',
  'pricing',
  'roadmap',
  'ber-advisor',
  'ber-matrix',
  'carbon-tax',
  'battery-arbitrage',
  'apply-seai-grants',
  'whatsapp',
];

const KEY_ROOT_FILES = ['index.html', 'llms.txt', 'sitemap.xml', 'vercel.json'];
const KEY_WEB_EXTS = new Set(['.html', '.js', '.json', '.css', '.txt']);

const ENDPOINTS = [
  { name: 'prod_health', url: 'https://www.ecosmarthomes.ie/api/health.json' },
  { name: 'prod_status', url: 'https://www.ecosmarthomes.ie/status' },
  { name: 'worker_joehr_status', url: 'https://ecosmarthomes-site.joehr4838.workers.dev/status' },
  { name: 'worker_joshllorr_status', url: 'https://ecosmarthomes-site.joshllorr.workers.dev/status' },
];

function toPosix(rel) {
  return rel.split(path.sep).join('/');
}

function sha256(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkFiles(baseDir, currentDir = baseDir, results = []) {
  if (!fs.existsSync(currentDir)) return results;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    const rel = toPosix(path.relative(baseDir, full));
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      walkFiles(baseDir, full, results);
    } else if (entry.isFile()) {
      results.push(rel);
    }
  }
  return results;
}

function checkParity() {
  const siteFiles = walkFiles(SITE_DIR);
  let comparedPairs = 0;
  const mismatched = [];
  const knownDivergent = [];
  const siteOnly = [];

  for (const rel of siteFiles) {
    const sitePath = path.join(SITE_DIR, rel);
    const rootPath = path.join(ROOT, rel);
    if (!fs.existsSync(rootPath)) {
      siteOnly.push(rel);
      continue;
    }
    comparedPairs++;
    const hRoot = sha256(rootPath);
    const hSite = sha256(sitePath);
    if (hRoot !== hSite) {
      if (KNOWN_DIVERGENT.has(rel)) {
        knownDivergent.push(rel);
      } else {
        mismatched.push(rel);
      }
    }
  }

  const missingInSite = [];
  for (const rel of KEY_ROOT_FILES) {
    if (fs.existsSync(path.join(ROOT, rel)) && !fs.existsSync(path.join(SITE_DIR, rel))) {
      missingInSite.push(rel);
    }
  }
  for (const dir of KEY_WEB_DIRS) {
    const fullDir = path.join(ROOT, dir);
    if (!fs.existsSync(fullDir)) continue;
    for (const relInDir of walkFiles(fullDir)) {
      const ext = path.extname(relInDir).toLowerCase();
      if (!KEY_WEB_EXTS.has(ext)) continue;
      const rel = `${dir}/${relInDir}`;
      if (!fs.existsSync(path.join(SITE_DIR, rel))) {
        missingInSite.push(rel);
      }
    }
  }

  return {
    comparedPairs,
    mismatchedCount: mismatched.length,
    mismatched: mismatched.sort(),
    knownDivergent: knownDivergent.sort(),
    missingInSiteCount: missingInSite.length,
    missingInSite: missingInSite.sort(),
    siteOnlyCount: siteOnly.length,
    siteOnly: siteOnly.sort().slice(0, 50),
  };
}

function checkConfigs() {
  const result = {
    vercelJsonValidRoot: false,
    vercelJsonValidSite: false,
    vercelJsonMatch: false,
    sitemapLocCountRoot: 0,
    sitemapLocCountSite: 0,
    sitemapCountMatch: false,
  };

  try {
    const rText = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
    const rObj = JSON.parse(rText);
    result.vercelJsonValidRoot = true;
    const sText = fs.readFileSync(path.join(SITE_DIR, 'vercel.json'), 'utf8');
    const sObj = JSON.parse(sText);
    result.vercelJsonValidSite = true;
    result.vercelJsonMatch = JSON.stringify(rObj) === JSON.stringify(sObj);
  } catch (err) {
    result.vercelError = err.message;
  }

  try {
    const rXml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const sXml = fs.readFileSync(path.join(SITE_DIR, 'sitemap.xml'), 'utf8');
    result.sitemapLocCountRoot = (rXml.match(/<loc>/g) || []).length;
    result.sitemapLocCountSite = (sXml.match(/<loc>/g) || []).length;
    result.sitemapCountMatch = result.sitemapLocCountRoot === result.sitemapLocCountSite;
  } catch (err) {
    result.sitemapError = err.message;
  }

  return result;
}

async function fetchEndpoint(target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(target.url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON payload
    }
    return {
      name: target.name,
      url: target.url,
      ok: res.ok,
      status: res.status,
      isJson: json !== null,
      healthPass: target.name === 'prod_health' ? Boolean(json && json.status === 'pass') : null,
      rawLength: text.length,
      bodyHash: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12),
    };
  } catch (err) {
    return {
      name: target.name,
      url: target.url,
      ok: false,
      status: null,
      error: err.name === 'AbortError' ? 'timeout (8s)' : err.message,
      isJson: false,
      healthPass: target.name === 'prod_health' ? false : null,
      rawLength: 0,
      bodyHash: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const parity = checkParity();
  const configs = checkConfigs();
  const endpointResults = await Promise.all(ENDPOINTS.map(fetchEndpoint));

  const prodStatus = endpointResults.find(e => e.name === 'prod_status');
  const reachableWorker = endpointResults.find(
    e => (e.name === 'worker_joehr_status' || e.name === 'worker_joshllorr_status') && e.ok
  );

  const statusSync = {
    prodReachable: Boolean(prodStatus && prodStatus.ok),
    workerReachable: Boolean(reachableWorker),
    workerUrl: reachableWorker ? reachableWorker.url : null,
    payloadsMatch:
      prodStatus && prodStatus.ok && reachableWorker
        ? prodStatus.bodyHash === reachableWorker.bodyHash
        : null,
  };

  const report = {
    checkedAt: new Date().toISOString(),
    parity,
    configs,
    endpoints: endpointResults,
    statusSync,
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch(err => {
  console.error(JSON.stringify({ fatal: err.message }));
  process.exit(0);
});
