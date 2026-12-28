#!/usr/bin/env node
/**
 * scripts/ping-indexnow.js
 * Submits all URLs in sitemap.xml to IndexNow (Bing, Yandex, Naver, Seznam, Yep).
 * Automatically locates the 32-hex IndexNow verification key file in the repo root.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const HOST = 'www.ecosmarthomes.ie';
const BASE_URL = `https://${HOST}`;
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');

function findIndexNowKey() {
  const candidates = fs.readdirSync(ROOT).filter(name => /^[a-f0-9]{32}\.txt$/.test(name));
  if (candidates.length === 0) {
    throw new Error('No 32-hex IndexNow key file (*.txt) found in repository root.');
  }
  const keyFile = candidates.sort()[0];
  const key = fs.readFileSync(path.join(ROOT, keyFile), 'utf8').trim();
  const expected = keyFile.replace(/\.txt$/, '');
  if (key !== expected) {
    throw new Error(`Key file ${keyFile} contents do not match filename.`);
  }
  return { key, keyFile, keyLocation: `${BASE_URL}/${keyFile}` };
}

function readSitemapUrls() {
  const xml = fs.readFileSync(SITEMAP_PATH, 'utf8');
  const urls = [];
  const re = /<loc>\s*(https:\/\/[^<\s]+)\s*<\/loc>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    urls.push(m[1]);
  }
  return Array.from(new Set(urls));
}

async function main() {
  const { key, keyLocation } = findIndexNowKey();
  const urlList = readSitemapUrls();
  console.log(`Found IndexNow key: ${key}`);
  console.log(`Key location: ${keyLocation}`);
  console.log(`Sitemap URLs to submit: ${urlList.length}`);

  // 1. Verify live key file is reachable and matches
  const keyRes = await fetch(keyLocation);
  const liveKey = (await keyRes.text()).trim();
  if (!keyRes.ok || liveKey !== key) {
    throw new Error(
      `Live key verification failed: HTTP ${keyRes.status} (body length ${liveKey.length}). Ensure ${keyLocation} is deployed first.`
    );
  }
  console.log(`Verified live key file: HTTP ${keyRes.status} OK`);

  // 2. Submit URL list to IndexNow API
  const payload = {
    host: HOST,
    key,
    keyLocation,
    urlList,
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const bodyText = await res.text();
  console.log(`IndexNow response: HTTP ${res.status}${bodyText ? ` - ${bodyText}` : ''}`);
  if (res.status !== 200 && res.status !== 202) {
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error(`IndexNow submission failed: ${err.message}`);
  process.exit(1);
});
