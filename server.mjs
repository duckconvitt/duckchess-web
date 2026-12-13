import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { handleChessImportHttpRequest } from './backend/chessImport.mjs';
import { handleDbApiHttpRequest } from './backend/dbHttpHandler.mjs';
import { getDefaultDatabase } from './backend/duckchessDb.mjs';
import {
  handleTtsHttpRequest,
  shutdownTtsWorker,
  warmTtsWorker,
} from './backend/ttsEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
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
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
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

warmTtsWorker();
// Touch default SQLite database early to fail fast if disk path is invalid
getDefaultDatabase();

const server = http.createServer((req, res) => {
  setSecurityHeaders(res);
  const urlStr = req.url || '/';

  if (urlStr === '/healthz' || urlStr.startsWith('/healthz?')) {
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

  if (urlStr.startsWith('/api/db/')) {
    void handleDbApiHttpRequest(req, res);
    return;
  }

  if (req.method === 'GET' && urlStr.startsWith('/api/tts')) {
    void handleTtsHttpRequest(req, res);
    return;
  }

  if ((req.method === 'GET' || req.method === 'POST') && urlStr.startsWith('/api/chess/import')) {
    void handleChessImportHttpRequest(req, res);
    return;
  }

  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(urlStr, 'http://localhost').pathname);
  } catch {
    pathname = '/';
  }

  const candidatePath = path.resolve(DIST_DIR, `.${pathname}`);
  // Prevent directory traversal outside DIST_DIR
  if (candidatePath.startsWith(DIST_DIR) && serveStaticFile(req, res, candidatePath, false)) {
    return;
  }

  // SPA fallback to dist/index.html for non-asset navigation routes
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (path.extname(pathname) === '' && serveStaticFile(req, res, indexHtml, true)) {
    return;
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
});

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
