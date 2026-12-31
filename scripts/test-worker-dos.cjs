#!/usr/bin/env node
/**
 * scripts/test-worker-dos.cjs
 * Regression test for Worker-first homepage DoS, unauthenticated publish endpoints,
 * raw KV key overwrites, and malformed articles.json handling across root and site/ mirrors.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

function resolveRepoRoot() {
  const parent = path.resolve(__dirname, '..');
  if (
    path.basename(parent) === 'site' &&
    fs.existsSync(path.resolve(parent, '..', 'src', 'index.ts')) &&
    fs.existsSync(path.resolve(parent, '..', 'site', 'src', 'index.ts'))
  ) {
    return path.resolve(parent, '..');
  }
  return parent;
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function createKvMock(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  const writes = [];
  return {
    store,
    writes,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      writes.push({ key, value: String(value) });
      store.set(key, String(value));
    }
  };
}

function createR2Mock() {
  const writes = [];
  return {
    writes,
    async put(key, value) {
      writes.push({ key, value: String(value) });
    },
    async index() {}
  };
}

function createAssetsMock() {
  return {
    async fetch(req) {
      const u = new URL(typeof req === 'string' ? req : req.url);
      if (u.pathname === '/' || u.pathname === '/index.html') {
        return new Response('<html><body><!--LATEST_ARTICLES--></body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
      return new Response('Not Found', { status: 404 });
    }
  };
}

function createResMock() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    end() { this.ended = true; return this; }
  };
}

async function testWorkerVariant(name, workerPath) {
  const mod = await import(pathToFileURL(workerPath).href);
  const worker = mod.default;
  assert.ok(worker && typeof worker.fetch === 'function', `[${name}] worker default export must have fetch()`);

  const SECRET = 'test-publish-secret-xyz';
  const ctx = { waitUntil() {} };

  // 1. POST /api/publish fails closed (503) when no secret is configured
  {
    const kv = createKvMock();
    const r2 = createR2Mock();
    const env = { ARTICLES: kv, ARTICLES_FEED: kv, MY_SEARCH: r2, ASSETS: createAssetsMock() };
    const req = new Request('https://ecosmarthomes.ie/api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'articles.json', content: 'pwn' })
    });
    const res = await worker.fetch(req, env, ctx);
    assert.strictEqual(res.status, 503, `[${name}] /api/publish without secret must return 503`);
    assert.strictEqual(kv.writes.length, 0, `[${name}] /api/publish without secret must not write KV`);
  }

  // 2. POST /api/publish returns 401 when token is missing or wrong
  for (const badAuth of [null, 'Bearer wrong-token']) {
    const kv = createKvMock();
    const r2 = createR2Mock();
    const env = { PUBLISH_API_KEY: SECRET, ARTICLES: kv, ARTICLES_FEED: kv, MY_SEARCH: r2, ASSETS: createAssetsMock() };
    const headers = { 'Content-Type': 'application/json' };
    if (badAuth) headers.Authorization = badAuth;
    const req = new Request('https://ecosmarthomes.ie/api/publish', {
      method: 'POST',
      headers,
      body: JSON.stringify({ slug: 'articles.json', content: 'pwn' })
    });
    const res = await worker.fetch(req, env, ctx);
    assert.strictEqual(res.status, 401, `[${name}] /api/publish with bad/missing auth must return 401`);
    assert.strictEqual(kv.writes.length, 0, `[${name}] /api/publish with bad auth must not write KV`);
  }

  // 3. POST /ui/publish returns 503 without secret and 401 with bad auth
  {
    const r2 = createR2Mock();
    const form = new FormData();
    form.set('id', 'test-slug');
    form.set('content', 'hello');
    const res503 = await worker.fetch(
      new Request('https://ecosmarthomes.ie/ui/publish', { method: 'POST', body: form }),
      { MY_SEARCH: r2, ASSETS: createAssetsMock() },
      ctx
    );
    assert.strictEqual(res503.status, 503, `[${name}] /ui/publish without secret must return 503`);
    assert.strictEqual(r2.writes.length, 0, `[${name}] /ui/publish without secret must not write R2`);

    const form2 = new FormData();
    form2.set('id', 'test-slug');
    form2.set('content', 'hello');
    const res401 = await worker.fetch(
      new Request('https://ecosmarthomes.ie/ui/publish', {
        method: 'POST',
        headers: { Authorization: 'Bearer nope' },
        body: form2
      }),
      { PUBLISH_API_KEY: SECRET, MY_SEARCH: r2, ASSETS: createAssetsMock() },
      ctx
    );
    assert.strictEqual(res401.status, 401, `[${name}] /ui/publish with wrong token must return 401`);
    assert.strictEqual(r2.writes.length, 0, `[${name}] /ui/publish with wrong token must not write R2`);
  }

  // 4. Authenticated POST /api/publish rejects reserved/invalid slugs
  for (const badSlug of ['articles.json', 'articles_feed_index', '../escape']) {
    const kv = createKvMock({ 'articles.json': '[]' });
    const r2 = createR2Mock();
    const env = { PUBLISH_API_KEY: SECRET, ARTICLES: kv, ARTICLES_FEED: kv, MY_SEARCH: r2, ASSETS: createAssetsMock() };
    const req = new Request('https://ecosmarthomes.ie/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SECRET}`
      },
      body: JSON.stringify({ slug: badSlug, content: 'attempt overwrite' })
    });
    const res = await worker.fetch(req, env, ctx);
    assert.strictEqual(res.status, 400, `[${name}] reserved/invalid slug "${badSlug}" must return 400`);
    assert.strictEqual(kv.writes.length, 0, `[${name}] reserved/invalid slug "${badSlug}" must not write KV`);
    assert.strictEqual(kv.store.get('articles.json'), '[]', `[${name}] articles.json must remain untouched`);
  }

  // 5. Authenticated POST /api/publish with valid slug writes under article: prefix only
  {
    const kv = createKvMock({ 'articles.json': '[]' });
    const r2 = createR2Mock();
    const env = { PUBLISH_API_KEY: SECRET, ARTICLES: kv, ARTICLES_FEED: kv, MY_SEARCH: r2, ASSETS: createAssetsMock() };
    const req = new Request('https://ecosmarthomes.ie/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SECRET}`
      },
      body: JSON.stringify({
        slug: 'heat-pump-2026',
        title: 'Heat Pump 2026',
        content: '<p>Guide</p>'
      })
    });
    const res = await worker.fetch(req, env, ctx);
    assert.strictEqual(res.status, 200, `[${name}] valid authenticated publish must return 200`);
    const writtenKeys = kv.writes.map((w) => w.key);
    assert.ok(writtenKeys.includes('article:heat-pump-2026'), `[${name}] must write article:heat-pump-2026`);
    assert.ok(writtenKeys.includes('articles_feed_index'), `[${name}] must update articles_feed_index`);
    assert.ok(!writtenKeys.includes('heat-pump-2026'), `[${name}] must NOT write raw slug key`);
    assert.ok(!writtenKeys.includes('articles.json'), `[${name}] must NOT overwrite articles.json`);
  }

  // 6. Poisoned KV articles.json (object, invalid JSON, primitive) never crashes homepage or feed endpoints
  for (const poisoned of ['{"title":"pwned"}', '{broken', '42']) {
    const kv = createKvMock({ 'articles.json': poisoned });
    const env = { ARTICLES: kv, ARTICLES_FEED: kv, ASSETS: createAssetsMock() };

    for (const homePath of ['/', '/index.html']) {
      const homeRes = await worker.fetch(new Request(`https://ecosmarthomes.ie${homePath}`), env, ctx);
      assert.strictEqual(homeRes.status, 200, `[${name}] GET ${homePath} must return 200 for poisoned=${poisoned}`);
      const html = await homeRes.text();
      assert.ok(html.includes('Raising BER from G to A'), `[${name}] GET ${homePath} must render fallback articles`);
    }

    const suggestRes = await worker.fetch(
      new Request('https://ecosmarthomes.ie/api/articles-suggest?q=ber'),
      env,
      ctx
    );
    assert.strictEqual(suggestRes.status, 200, `[${name}] articles-suggest must return 200 for poisoned=${poisoned}`);

    const semanticRes = await worker.fetch(
      new Request('https://ecosmarthomes.ie/api/articles-semantic?q=ber'),
      env,
      ctx
    );
    assert.strictEqual(semanticRes.status, 200, `[${name}] articles-semantic must return 200 for poisoned=${poisoned}`);

    const tagRes = await worker.fetch(
      new Request('https://ecosmarthomes.ie/articles/tag/BER%20Rating'),
      env,
      ctx
    );
    assert.strictEqual(tagRes.status, 200, `[${name}] /articles/tag must return 200 for poisoned=${poisoned}`);

    // 7. GET /articles/articles.json must NOT serve raw KV articles.json as an article
    const rawRes = await worker.fetch(
      new Request('https://ecosmarthomes.ie/articles/articles.json'),
      env,
      ctx
    );
    const rawBody = await rawRes.text();
    assert.ok(!rawBody.includes('"pwned"') && !rawBody.includes('{broken'), `[${name}] /articles/articles.json must not serve raw KV key`);
  }
}

async function testVercelPublishVariant(name, publishPath) {
  const mod = await import(pathToFileURL(publishPath).href);
  const handler = mod.default;
  assert.strictEqual(typeof handler, 'function', `[${name}] handler must be a function`);

  const origPublish = process.env.PUBLISH_API_KEY;
  const origAdmin = process.env.ADMIN_API_KEY;
  const origCron = process.env.CRON_SECRET;

  try {
    delete process.env.PUBLISH_API_KEY;
    delete process.env.ADMIN_API_KEY;
    delete process.env.CRON_SECRET;

    // 1. 503 when unset
    const r503 = createResMock();
    await handler(
      { method: 'POST', headers: {}, body: { slug: 'articles.json', content: 'x' } },
      r503
    );
    assert.strictEqual(r503.statusCode, 503, `[${name}] must return 503 when secret unset`);

    // 2. 401 on bad token
    process.env.PUBLISH_API_KEY = 'vercel-secret-123';
    const r401 = createResMock();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer wrong' },
        body: { slug: 'valid-slug', content: 'x' }
      },
      r401
    );
    assert.strictEqual(r401.statusCode, 401, `[${name}] must return 401 on bad token`);

    // 3. 400 on reserved slug with valid token
    const r400 = createResMock();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer vercel-secret-123' },
        body: { slug: 'articles.json', content: 'x' }
      },
      r400
    );
    assert.strictEqual(r400.statusCode, 400, `[${name}] must return 400 on reserved slug`);

    // 4. 200 on valid slug with valid Bearer token
    const r200 = createResMock();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer vercel-secret-123' },
        body: { slug: 'valid-article-slug', title: 'Test', content: '<p>ok</p>' }
      },
      r200
    );
    assert.strictEqual(r200.statusCode, 200, `[${name}] must return 200 on valid authenticated publish`);
    assert.strictEqual(r200.body && r200.body.ok, true, `[${name}] response body.ok must be true`);
  } finally {
    if (origPublish === undefined) delete process.env.PUBLISH_API_KEY;
    else process.env.PUBLISH_API_KEY = origPublish;
    if (origAdmin === undefined) delete process.env.ADMIN_API_KEY;
    else process.env.ADMIN_API_KEY = origAdmin;
    if (origCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCron;
  }
}

async function main() {
  const repoRoot = resolveRepoRoot();
  const rootWrangler = path.join(repoRoot, 'wrangler.jsonc');
  const siteWrangler = path.join(repoRoot, 'site', 'wrangler.jsonc');
  const rootApiPublish = path.join(repoRoot, 'api', 'publish.js');
  const siteApiPublish = path.join(repoRoot, 'site', 'api', 'publish.js');
  const rootWorker = path.join(repoRoot, 'src', 'index.ts');
  const siteWorker = path.join(repoRoot, 'site', 'src', 'index.ts');

  // 1. wrangler.jsonc parity and safe run_worker_first routing
  assert.strictEqual(
    sha256(rootWrangler),
    sha256(siteWrangler),
    'wrangler.jsonc and site/wrangler.jsonc must be byte-for-byte identical'
  );
  const wranglerCfg = JSON.parse(fs.readFileSync(rootWrangler, 'utf8'));
  const rwf = wranglerCfg && wranglerCfg.assets && wranglerCfg.assets.run_worker_first;
  assert.notStrictEqual(rwf, true, 'run_worker_first must not be true');
  assert.ok(Array.isArray(rwf), 'assets.run_worker_first must be an array');
  assert.ok(rwf.includes('/api/*'), 'assets.run_worker_first must include /api/*');
  for (const forbidden of ['/', '/index.html', '/*']) {
    assert.ok(!rwf.includes(forbidden), `assets.run_worker_first must not include "${forbidden}"`);
  }

  // 2. api/publish.js parity
  assert.strictEqual(
    sha256(rootApiPublish),
    sha256(siteApiPublish),
    'api/publish.js and site/api/publish.js must be byte-for-byte identical'
  );

  // 3. Test both Worker mirrors
  await testWorkerVariant('root-worker', rootWorker);
  await testWorkerVariant('site-worker', siteWorker);

  // 4. Test both Vercel publish mirrors
  await testVercelPublishVariant('root-api-publish', rootApiPublish);
  await testVercelPublishVariant('site-api-publish', siteApiPublish);

  console.log('PASS: Worker DoS, publish auth, slug prefix, and feed validation suite passed for root and site/ mirrors');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
