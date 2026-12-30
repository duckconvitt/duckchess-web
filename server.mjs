import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { handleChessImportHttpRequest } from './backend/chessImport.mjs';
import {
  handleDbApiHttpRequest,
  handleNodeSepayWebhookHttpRequest,
} from './backend/dbHttpHandler.mjs';
import { getDefaultDatabase } from './backend/duckchessDb.mjs';
import {
  handleProtectedVoiceHttpRequest,
  handleTtsHttpRequest,
  shutdownTtsWorker,
  warmTtsWorker,
} from './backend/ttsEngine.mjs';
import { isProtectedVoicePackPath, SECURITY_HEADERS } from './cloudflare/securityGuard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
const DIST_ROOT_WITH_SEP = DIST_DIR.endsWith(path.sep) ? DIST_DIR : `${DIST_DIR}${path.sep}`;
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.wasm']);

function setSecurityHeaders(res) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(k, v);
  }
}

function serveStaticFile(req, res, filePath, isSpaFallback = false) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const relPosix = path.relative(DIST_DIR, filePath).replace(/\\/g, '/');

  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);

  if (
    !isSpaFallback &&
    ext !== '.html' &&
    (relPosix.startsWith('assets/') || relPosix.startsWith('stockfish/'))
  ) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (ext === '.html') {
    res.setHeader('Cache-Control', 'no-cache');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }

  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const canGzip = COMPRESSIBLE_EXTS.has(ext) && /\bgzip\b/i.test(acceptEncoding) && stat.size > 512;

  if (canGzip) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
  } else {
    res.setHeader('Content-Length', stat.size);
    fs.createReadStream(filePath).pipe(res);
  }
  return true;
}

export function createProductionServer() {
  return http.createServer((req, res) => {
    setSecurityHeaders(res);
    const urlStr = String(req.url || '/').replace(/^[\\/]+/, '/');

    let rawUrlPathname = '/';
    try {
      rawUrlPathname = new URL(urlStr, 'http://localhost').pathname;
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'Bad Request' }));
      return;
    }

    // Block all direct or URL-encoded access to `/_*_pack/*` before touching disk
    if (isProtectedVoicePackPath(rawUrlPathname)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ ok: false, error: 'Forbidden' }));
      return;
    }

    if (rawUrlPathname === '/healthz') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          ok: true,
          service: 'duckchess',
          uptimeSec: Math.round(process.uptime()),
        }),
      );
      return;
    }

    if (req.method === 'POST' && rawUrlPathname.replace(/\/+$/, '') === '/api/sepay/webhook') {
      void handleNodeSepayWebhookHttpRequest(req, res);
      return;
    }

    if (rawUrlPathname.startsWith('/api/voice/')) {
      void handleProtectedVoiceHttpRequest(req, res);
      return;
    }

    if (rawUrlPathname.startsWith('/api/db/')) {
      void handleDbApiHttpRequest(req, res);
      return;
    }

    if (req.method === 'GET' && rawUrlPathname.startsWith('/api/tts')) {
      void handleTtsHttpRequest(req, res);
      return;
    }

    if ((req.method === 'GET' || req.method === 'POST') && rawUrlPathname.startsWith('/api/chess/import')) {
      void handleChessImportHttpRequest(req, res);
      return;
    }

    let pathname = '/';
    try {
      pathname = decodeURIComponent(rawUrlPathname);
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'Bad Request' }));
      return;
    }

    // Double-check decoded pathname against protected voice packs and null bytes
    if (pathname.includes('\u0000') || isProtectedVoicePackPath(pathname)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'Forbidden' }));
      return;
    }

    const candidatePath = path.resolve(DIST_DIR, `.${pathname}`);
    // Strict trailing separator check prevents sibling-prefix traversal (`/..%2fdist-backup/...`)
    if (candidatePath.startsWith(DIST_ROOT_WITH_SEP) && serveStaticFile(req, res, candidatePath, false)) {
      return;
    }

    const indexHtml = path.join(DIST_DIR, 'index.html');
    if ((pathname === '/' || path.extname(pathname) === '') && serveStaticFile(req, res, indexHtml, true)) {
      return;
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
  });
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  warmTtsWorker();
  getDefaultDatabase();
  const server = createProductionServer();
  server.listen(PORT, HOST, () => {
    // eslint-disable-next-line no-console
    console.log(`[DuckChess] Production server listening on http://${HOST}:${PORT}`);
  });

  function gracefulShutdown() {
    shutdownTtsWorker();
    server.close(() => {
      try {
        getDefaultDatabase().close();
      } catch {
        // Ignore already closed DB
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  }

  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}
