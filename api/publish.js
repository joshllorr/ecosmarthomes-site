/**
 * /api/publish.js
 * Vercel Serverless Function: Webhook receiver for EcoSmartHomes SEO Hub articles
 */

import { timingSafeEqual } from 'crypto';
import { addDynamicArticle } from './_articles.js';

const PUBLISH_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;
const RESERVED_ARTICLE_SLUGS = new Set([
  'articles.json',
  'articles_feed_index',
  'sitemap.xml',
  'robots.txt'
]);

function verifyPublishSecret(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function normalizeAndValidateSlug(rawSlug) {
  const clean = String(rawSlug || '')
    .replace(/^\/articles\//, '')
    .replace(/\.html$/, '')
    .trim()
    .toLowerCase();
  if (!clean || !PUBLISH_SLUG_RE.test(clean) || RESERVED_ARTICLE_SLUGS.has(clean)) {
    return null;
  }
  return clean;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Agent-ID, X-Publish-Secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Send POST to publish.' });
  }

  const expectedSecret = String(
    process.env.PUBLISH_API_KEY || process.env.ADMIN_API_KEY || process.env.CRON_SECRET || ''
  ).trim();
  if (!expectedSecret) {
    return res.status(503).json({ error: 'Publishing disabled: PUBLISH_API_KEY is not configured' });
  }

  const authHeader = String(req.headers?.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = String(req.headers?.['x-publish-secret'] || '').trim();
  const providedToken = bearerToken || headerToken;
  if (!verifyPublishSecret(providedToken, expectedSecret)) {
    return res.status(401).json({ error: 'Unauthorized: valid publish token required' });
  }

  try {
    const body = req.body || {};
    const rawSlug = body.slug || '';
    const slug = normalizeAndValidateSlug(rawSlug);
    const content = body.content || body.html || '';
    const title = body.title || slug;
    const summary = body.summary || body.description || 'Independent home energy retrofit advisory article from EcoSmartHomes Ireland.';
    const tags = Array.isArray(body.tags) && body.tags.length > 0 ? body.tags : ['Retrofit', 'SEAI Grants', 'BER Rating'];
    const category = body.category || tags[0] || 'Retrofit';
    const hero = body.hero || '/imgs/logo.svg';
    const date = body.date || new Date().toLocaleDateString('en-IE', { month: 'long', day: 'numeric', year: 'numeric' });

    if (!rawSlug || !content) {
      return res.status(400).json({ error: 'Missing required fields: slug and content are required' });
    }

    if (!slug) {
      return res.status(400).json({ error: 'Invalid slug: must use lowercase letters, numbers, and hyphens only' });
    }

    const articleRecord = {
      slug: `articles/${slug}`,
      url: `/articles/${slug}.html`,
      title,
      summary,
      date,
      category,
      tags,
      hero,
      author: body.author || 'EcoSmartHomes Technical Advisory Desk'
    };

    // Store in active feed cache
    addDynamicArticle(articleRecord);

    return res.status(200).json({
      ok: true,
      success: true,
      slug: articleRecord.slug,
      url: `https://www.ecosmarthomes.ie/articles/${slug}.html`,
      message: `Article '${title}' published successfully!`,
      article: articleRecord
    });
  } catch (err) {
    console.error('Publish error:', err);
    return res.status(500).json({ error: err.message });
  }
}
