import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_PATH = path.resolve(__dirname, 'ttsWorker.py');
const CACHE_DIR = process.env.TTS_CACHE_DIR?.trim()
  ? path.resolve(process.env.TTS_CACHE_DIR.trim())
  : path.resolve(__dirname, '..', '.tts_cache');
const PYTHON_EXECUTABLE =
  process.env.PYTHON_BIN?.trim() || (process.platform === 'win32' ? 'python' : 'python3');
const MAX_MEM_CACHE = 240;

const memCache = new Map();
const inFlightEdge = new Map();

let workerProc = null;
let workerRl = null;
let workerReqSeq = 0;
const pendingWorkerReqs = new Map();

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/[()[\]{}]/g, ', ')
    .replace(/[:;—–]+/g, ', ')
    .replace(/[#*`~_]+/g, ' ')
    .replace(/!{2,}/g, '!')
    .replace(/\?{2,}/g, '?')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 520);
}

function setMemCache(key, buf) {
  if (memCache.size >= MAX_MEM_CACHE) {
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
  memCache.set(key, buf);
}

function ensureWorker() {
  if (workerProc && !workerProc.killed && workerProc.exitCode === null) {
    return workerProc;
  }

  const child = spawn(PYTHON_EXECUTABLE, ['-X', 'utf8', '-u', WORKER_PATH], {
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUNBUFFERED: '1',
    },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  // Never block Node from exiting (e.g. vitest / vite build)
  child.unref();
  workerProc = child;

  const rl = readline.createInterface({ input: child.stdout });
  workerRl = rl;
  rl.on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (!msg || !msg.id) return;
    const entry = pendingWorkerReqs.get(msg.id);
    if (!entry) return;

    if (msg.chunk) {
      entry.chunks.push(Buffer.from(msg.chunk, 'base64'));
      return;
    }
    if (msg.done) {
      clearTimeout(entry.timer);
      pendingWorkerReqs.delete(msg.id);
      entry.resolve(Buffer.concat(entry.chunks));
      return;
    }
    if (msg.error) {
      clearTimeout(entry.timer);
      pendingWorkerReqs.delete(msg.id);
      entry.reject(new Error(msg.error));
    }
  });

  const cleanupOnClose = (err) => {
    if (workerProc === child) {
      workerProc = null;
      workerRl = null;
    }
    for (const [id, entry] of pendingWorkerReqs.entries()) {
      clearTimeout(entry.timer);
      entry.reject(err);
      pendingWorkerReqs.delete(id);
    }
  };

  child.on('exit', () => cleanupOnClose(new Error('TTS worker exited')));
  child.on('error', (err) => cleanupOnClose(err));

  return child;
}

/** Call ONLY inside dev server or Cloud Run server startup (NEVER at top-level import!). */
export function warmTtsWorker() {
  try {
    ensureWorker();
  } catch {
    // Lazy retry on demand
  }
}

export function shutdownTtsWorker() {
  try {
    if (workerRl) {
      workerRl.close();
      workerRl = null;
    }
    if (workerProc && !workerProc.killed) {
      workerProc.kill();
      workerProc = null;
    }
  } catch {
    // ignore
  }
}

function buildCacheMeta({ text, gender = 'female' }) {
  const cleanText = sanitizeText(text);
  if (!cleanText) {
    throw new Error('Missing text');
  }
  const normalizedGender = gender === 'male' ? 'male' : 'female';
  const voice =
    normalizedGender === 'male' ? 'vi-VN-NamMinhNeural' : 'vi-VN-HoaiMyNeural';
  // Synthesize base audio at +0%; client HTMLAudioElement handles 1.0x/1.15x/1.3x/1.5x instantaneously with preservesPitch!
  const hash = crypto
    .createHash('sha1')
    .update(`${voice}|base|${cleanText}`)
    .digest('hex');

  return { cleanText, normalizedGender, voice, hash };
}

function getCachedBuffer(hash) {
  const cachedMem = memCache.get(hash);
  if (cachedMem) return cachedMem;

  ensureCacheDir();
  const filePath = path.join(CACHE_DIR, `${hash}.mp3`);
  if (fs.existsSync(filePath)) {
    const stat = fs.statSync(filePath);
    if (stat.size > 512) {
      const buf = fs.readFileSync(filePath);
      setMemCache(hash, buf);
      return buf;
    }
  }
  return null;
}

function persistBuffer(hash, buf) {
  if (!buf || buf.length < 256) return;
  setMemCache(hash, buf);
  try {
    ensureCacheDir();
    const filePath = path.join(CACHE_DIR, `${hash}.mp3`);
    const tmpPath = path.join(CACHE_DIR, `${hash}.${Date.now()}.tmp.mp3`);
    fs.writeFileSync(tmpPath, buf);
    try {
      fs.renameSync(tmpPath, filePath);
    } catch {
      fs.copyFileSync(tmpPath, filePath);
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore disk cache write errors
  }
}

function splitIntoShortClauses(text, maxLen = 95) {
  const hasToken = (s) => /[A-Za-zÀ-ỹ0-9]/.test(s);
  if (!hasToken(text)) return [];
  if (text.length <= maxLen) return [text];
  const parts = [];
  const rawSentences = text.split(/(?<=[.!?,;\u2026])\s+/);
  let current = '';
  for (const seg of rawSentences) {
    const trimmed = seg.trim();
    if (!trimmed || !hasToken(trimmed)) continue;
    if ((current + ' ' + trimmed).trim().length <= maxLen) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current && hasToken(current)) parts.push(current);
      if (trimmed.length <= maxLen) {
        current = trimmed;
      } else {
        const words = trimmed.split(' ');
        let chunk = '';
        for (const w of words) {
          if (!w) continue;
          if ((chunk + ' ' + w).trim().length <= maxLen) {
            chunk = (chunk + ' ' + w).trim();
          } else {
            if (chunk && hasToken(chunk)) parts.push(chunk);
            chunk = w.slice(0, maxLen);
          }
        }
        current = chunk;
      }
    }
  }
  if (current && hasToken(current)) parts.push(current);
  return parts.filter(hasToken);
}

/** Ultra-fast (~300–450ms from Vietnam) Vietnamese MP3 synthesizer via Google Edge POP. */
async function fetchFastGtxMp3(cleanText) {
  const clauses = splitIntoShortClauses(cleanText, 95);
  const buffers = await Promise.all(
    clauses.map(async (clause) => {
      const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=vi&q=${encodeURIComponent(clause)}`;
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`GTX HTTP ${res.status}`);
        const ab = await res.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length < 128) throw new Error('Empty GTX audio');
        return buf;
      } finally {
        clearTimeout(t);
      }
    }),
  );
  return Buffer.concat(buffers);
}

/** Runs Edge Neural (HoaiMyNeural / NamMinhNeural) via warm Python worker and caches to disk. */
function synthesizeEdgeNeural(meta) {
  if (inFlightEdge.has(meta.hash)) {
    return inFlightEdge.get(meta.hash);
  }

  const task = new Promise((resolve, reject) => {
    const reqId = `tts_${++workerReqSeq}`;
    const child = ensureWorker();
    const timer = setTimeout(() => {
      pendingWorkerReqs.delete(reqId);
      reject(new Error('Edge TTS timeout'));
    }, 14000);

    pendingWorkerReqs.set(reqId, {
      timer,
      chunks: [],
      resolve: (buf) => {
        persistBuffer(meta.hash, buf);
        resolve(buf);
      },
      reject,
    });

    try {
      child.stdin.write(
        `${JSON.stringify({
          id: reqId,
          text: meta.cleanText,
          voice: meta.voice,
          rate: '+0%',
        })}\n`,
      );
    } catch (err) {
      clearTimeout(timer);
      pendingWorkerReqs.delete(reqId);
      reject(err);
    }
  }).finally(() => {
    inFlightEdge.delete(meta.hash);
  });

  inFlightEdge.set(meta.hash, task);
  return task;
}

export async function synthesizeVietnameseTts({ text, gender = 'female' }) {
  const meta = buildCacheMeta({ text, gender });
  const cached = getCachedBuffer(meta.hash);
  if (cached) return cached;

  // Kick off background Edge Neural caching (so future plays get HoaiMy/NamMinh in <15ms!)
  const edgePromise = synthesizeEdgeNeural(meta);
  edgePromise.catch(() => {});

  // For instant response (<450ms instead of 4-6s Bing wait):
  // - Female: return Google GTX immediately (~380ms) while Edge HoaiMy caches in background!
  // - Male: wait up to 900ms for NamMinhNeural; if slow, serve fast GTX immediately while NamMinh finishes caching!
  if (meta.normalizedGender === 'female') {
    try {
      const gtxBuf = await fetchFastGtxMp3(meta.cleanText);
      setMemCache(meta.hash, gtxBuf);
      return gtxBuf;
    } catch {
      return await edgePromise;
    }
  }

  const fastFallback = new Promise((resolve, reject) => {
    const timer = setTimeout(async () => {
      try {
        const gtxBuf = await fetchFastGtxMp3(meta.cleanText);
        setMemCache(meta.hash, gtxBuf);
        resolve(gtxBuf);
      } catch (err) {
        reject(err);
      }
    }, 850);
    edgePromise.then(
      () => clearTimeout(timer),
      () => clearTimeout(timer),
    );
  });

  try {
    return await Promise.race([edgePromise, fastFallback]);
  } catch {
    return await fetchFastGtxMp3(meta.cleanText);
  }
}

function sendAudioBufferWithRange(req, res, audioBuffer) {
  const total = audioBuffer.length;
  const rangeHeader = req.headers?.range;
  const baseHeaders = {
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=86400',
    'Access-Control-Allow-Origin': '*',
  };

  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
    const end = rawEnd ? Math.min(total - 1, Number.parseInt(rawEnd, 10)) : total - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
      const slice = audioBuffer.subarray(start, end + 1);
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': String(slice.length),
      });
      res.end(slice);
      return;
    }
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': String(total),
  });
  res.end(audioBuffer);
}

export async function handleTtsHttpRequest(req, res) {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const text = parsed.searchParams.get('text') || '';
    const gender = parsed.searchParams.get('gender') || 'female';
    const prefetchOnly = parsed.searchParams.get('prefetch') === '1';

    if (!text.trim()) {
      res.writeHead(400, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ error: 'Missing text parameter' }));
      return;
    }

    const meta = buildCacheMeta({ text, gender });
    const cached = getCachedBuffer(meta.hash);
    if (cached) {
      sendAudioBufferWithRange(req, res, cached);
      return;
    }

    if (prefetchOnly) {
      // Background prefetch warms authentic Edge Neural (HoaiMy / NamMinh) directly into .tts_cache/
      synthesizeEdgeNeural(meta).catch(() => {});
      res.writeHead(202, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ queued: true }));
      return;
    }

    const audioBuffer = await synthesizeVietnameseTts({ text, gender });
    sendAudioBufferWithRange(req, res, audioBuffer);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(
        JSON.stringify({
          error: 'TTS synthesis unavailable',
          detail: err?.message || 'Unknown error',
        }),
      );
    }
  }
}
