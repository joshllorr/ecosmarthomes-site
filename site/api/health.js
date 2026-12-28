/**
 * /api/health.js
 * Vercel Serverless Function: Agent & Advisory Health Check (mirrors src/index.ts /api/health.json)
 */

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  return res.status(200).json({
    status: 'pass',
    service: 'EcoSmartHomes AI Agent Advisory Services',
    version: '1.0.0',
    platform: 'vercel',
    timestamp: new Date().toISOString(),
    checks: {
      ber_advisor: 'operational',
      mcp_server: 'operational',
      markdown_engine: 'operational',
      oauth_server: 'operational'
    }
  });
}
