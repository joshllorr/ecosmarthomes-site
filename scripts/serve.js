const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function resolveCandidate(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }

  const trimmed = decoded.replace(/^\/+/, '');
  const basePath = path.resolve(ROOT, trimmed);

  // Prevent directory traversal outside repo root
  if (basePath !== ROOT && !basePath.startsWith(ROOT + path.sep)) {
    return null;
  }

  const candidates = trimmed === ''
    ? [path.join(ROOT, 'index.html')]
    : [basePath, path.join(basePath, 'index.html'), `${basePath}.html`];

  for (const candidate of candidates) {
    if (candidate !== ROOT && !candidate.startsWith(ROOT + path.sep)) {
      continue;
    }
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile()) {
        return candidate;
      }
    } catch {
      // Candidate does not exist; try next
    }
  }

  return null;
}

let eircodeHandlerPromise = null;
function getEircodeHandler() {
  if (!eircodeHandlerPromise) {
    const handlerPath = path.join(ROOT, 'api', 'eircode-lookup.js');
    eircodeHandlerPromise = import(pathToFileURL(handlerPath).href).then(m => m.default);
  }
  return eircodeHandlerPromise;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  if (reqUrl.pathname === '/api/eircode-lookup') {
    try {
      const handler = await getEircodeHandler();
      const query = Object.fromEntries(reqUrl.searchParams.entries());
      const vercelReq = { method: req.method, query, headers: req.headers, url: req.url };
      let statusCode = 200;
      const vercelRes = {
        setHeader(k, v) { res.setHeader(k, v); return vercelRes; },
        status(code) { statusCode = code; return vercelRes; },
        json(obj) {
          if (!res.headersSent) res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(obj));
          return vercelRes;
        },
        end(body) {
          if (!res.headersSent) res.writeHead(statusCode);
          res.end(body);
          return vercelRes;
        }
      };
      await handler(vercelReq, vercelRes);
    } catch (err) {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, errorCode: 'LOCAL_API_ERROR', message: String(err && err.message || err) }));
    }
    return;
  }

  const filePath = resolveCandidate(req.url || '/');
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, { 'Content-Type': contentType });
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('500 Internal Server Error');
  });
  stream.pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`EcoSmartHome local preview running at http://${HOST}:${PORT}`);
});
