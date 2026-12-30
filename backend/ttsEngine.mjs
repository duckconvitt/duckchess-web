import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  computeInviteCodeCandidateInfo,
  extractSubmittedVoiceKey,
  getVerifiedInternalCodeInfo,
  INTERNAL_VOICE_PACKS,
  isInternalVoiceId,
  issueInternalVoiceGrant,
  resolveMahiruPackAudioBytes,
  resolveVoiceIdForAssetFile,
  verifyInternalVoiceGrant,
  VOICE_GRANT_DEFAULT_TTL_SEC,
} from '../cloudflare/mahiruPack.mjs';
import {
  assertCsrfSafeMutation,
  buildVoiceGrantSetCookieHeader,
  enforceMemoryRateLimit,
  extractClientIp,
  extractSessionTokenFromHeaders,
  isHttpsRequest,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from '../cloudflare/securityGuard.mjs';
import { syncGoogleFormVoiceRewards } from '../cloudflare/googleFormRewardSync.mjs';
import { getDefaultDatabase } from './duckchessDb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PACK_ROOT_DIR = path.resolve(PROJECT_ROOT, 'public', '_mahiru_pack');
const DEV_VARS_PATH = path.resolve(PROJECT_ROOT, '.dev.vars');
const MAX_DISK_CACHE_FILES = 400;
const MAX_DISK_CACHE_BYTES = 64 * 1024 * 1024; // 64 MB LRU cap

function loadLocalVoiceSecretsMap() {
  const out = {
    mahiru: process.env.MAHIRU_CODE_HASHES?.trim() || '',
    dopamine: process.env.DOPAMINE_CODE_HASHES?.trim() || '',
    aatrox: process.env.AATROX_CODE_HASHES?.trim() || '',
    rem: process.env.REM_CODE_HASHES?.trim() || '',
    luffy: process.env.LUFFY_CODE_HASHES?.trim() || '',
    doraemon: process.env.DORAEMON_CODE_HASHES?.trim() || '',
    grantSecret: process.env.VOICE_GRANT_HMAC_SECRET?.trim() || '',
    googleFormCsvUrl: process.env.GOOGLE_FORM_CSV_URL?.trim() || '',
  };
  if (fs.existsSync(DEV_VARS_PATH)) {
    try {
      const content = fs.readFileSync(DEV_VARS_PATH, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!out.mahiru && trimmed.startsWith('MAHIRU_CODE_HASHES=')) {
          out.mahiru = trimmed.slice('MAHIRU_CODE_HASHES='.length).trim().replace(/^["']|["']$/g, '');
        } else if (!out.dopamine && trimmed.startsWith('DOPAMINE_CODE_HASHES=')) {
          out.dopamine = trimmed
            .slice('DOPAMINE_CODE_HASHES='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.aatrox && trimmed.startsWith('AATROX_CODE_HASHES=')) {
          out.aatrox = trimmed
            .slice('AATROX_CODE_HASHES='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.rem && trimmed.startsWith('REM_CODE_HASHES=')) {
          out.rem = trimmed
            .slice('REM_CODE_HASHES='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.luffy && trimmed.startsWith('LUFFY_CODE_HASHES=')) {
          out.luffy = trimmed
            .slice('LUFFY_CODE_HASHES='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.doraemon && trimmed.startsWith('DORAEMON_CODE_HASHES=')) {
          out.doraemon = trimmed
            .slice('DORAEMON_CODE_HASHES='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.grantSecret && trimmed.startsWith('VOICE_GRANT_HMAC_SECRET=')) {
          out.grantSecret = trimmed
            .slice('VOICE_GRANT_HMAC_SECRET='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        } else if (!out.googleFormCsvUrl && trimmed.startsWith('GOOGLE_FORM_CSV_URL=')) {
          out.googleFormCsvUrl = trimmed
            .slice('GOOGLE_FORM_CSV_URL='.length)
            .trim()
            .replace(/^["']|["']$/g, '');
        }
      }
    } catch {
      // ignore
    }
  }
  return out;
}

function resolveLocalPacksParentDir() {
  if (process.env.VOICE_PACKS_DIR?.trim()) {
    return path.resolve(process.env.VOICE_PACKS_DIR.trim());
  }
  const externalPacks = path.resolve(PROJECT_ROOT, 'private_voice_packs');
  if (fs.existsSync(externalPacks)) return externalPacks;
  return path.resolve(PROJECT_ROOT, 'public');
}

async function readLocalPackAsset(voiceId, relPath) {
  const packDirName = INTERNAL_VOICE_PACKS[voiceId]?.packDirName;
  if (!packDirName) return null;
  const packRoot = path.resolve(resolveLocalPacksParentDir(), packDirName);
  const packRootWithSep = packRoot.endsWith(path.sep) ? packRoot : `${packRoot}${path.sep}`;
  const fullPath = path.resolve(packRoot, relPath);
  if (!fullPath.startsWith(packRootWithSep) || !fs.existsSync(fullPath)) return null;
  try {
    const buf = await fs.promises.readFile(fullPath);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } catch {
    return null;
  }
}
const EDGE_WORKER_PATH = path.resolve(__dirname, 'ttsWorker.py');
const MAHIRU_WORKER_PATH = path.resolve(__dirname, 'mahiruWorker.py');
const MAHIRU_CKPT_PATH = path.resolve(
  __dirname,
  'voices',
  'mahiru',
  'model',
  'model_last_6000h.pt',
);
const CACHE_DIR = process.env.TTS_CACHE_DIR?.trim()
  ? path.resolve(process.env.TTS_CACHE_DIR.trim())
  : path.resolve(__dirname, '..', '.tts_cache');

function resolvePythonBin() {
  if (process.env.PYTHON_BIN?.trim()) return process.env.PYTHON_BIN.trim();
  if (process.platform === 'win32' && fs.existsSync('C:\\Python312\\python.exe')) {
    return 'C:\\Python312\\python.exe';
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

const PYTHON_EXECUTABLE = resolvePythonBin();
const MAX_MEM_CACHE = 260;

const memCache = new Map();
const inFlightEdge = new Map();
const inFlightMahiru = new Map();

let workerProc = null;
let workerRl = null;
let workerReqSeq = 0;
const pendingWorkerReqs = new Map();

let mahiruProc = null;
let mahiruRl = null;
let mahiruReqSeq = 0;
const pendingMahiruReqs = new Map();
const mahiruLiveQueue = [];
const mahiruLowQueue = [];
let mahiruGpuBusy = false;
let prewarmStarted = false;

const COMMON_MAHIRU_PREWARM_CLAUSES = [
  'Chào mừng bạn đến với học viện cờ vua đắc chét,',
  'hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  'Nước đi thiên tài! Bạn táo bạo thí Xe ở ép hai',
  'để mở toang thế tấn công quyết định vào Vua đối phương.',
  'Hãy quan sát thật kỹ, Tượng bê năm đang ghim chặt Mã xê sáu',
  'vào Vua ở e tám phía sau, bạn sẽ đi đâu tiếp theo?',
  'Sai lầm nghiêm trọng! Sau nước Tượng ăn đê một,',
  'Hậu của bạn ở hát năm bị bỏ không mà không có quân nào bảo vệ.',
  'Quá xuất sắc! Đòn chĩa đôi bằng Mã ở xê bảy',
  'buộc đối thủ phải mất Hậu hoặc mất Xe ngay lập tức.',
  'Xuất sắc! Bạn vừa chiếu hết bót Gia Sư!',
];

let mahiruStatus = {
  mahiruReady: false,
  available: fs.existsSync(MAHIRU_CKPT_PATH),
  device: 'Đang nạp mô hình GPU...',
  modelName: 'F5-TTS Vietnamese Custom (Mahiru)',
  referenceClips: 4,
};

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

function detectAudioContentType(buf) {
  if (
    buf &&
    buf.length >= 12 &&
    buf[0] === 0x52 && // 'R'
    buf[1] === 0x49 && // 'I'
    buf[2] === 0x46 && // 'F'
    buf[3] === 0x46    // 'F'
  ) {
    return 'audio/wav';
  }
  return 'audio/mpeg';
}

function ensureEdgeWorker() {
  if (workerProc && !workerProc.killed && workerProc.exitCode === null) {
    return workerProc;
  }

  const child = spawn(PYTHON_EXECUTABLE, ['-X', 'utf8', '-u', EDGE_WORKER_PATH], {
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUNBUFFERED: '1',
    },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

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

function ensureMahiruWorker() {
  if (!fs.existsSync(MAHIRU_CKPT_PATH) || !fs.existsSync(MAHIRU_WORKER_PATH)) {
    mahiruStatus.available = false;
    return null;
  }
  if (mahiruProc && !mahiruProc.killed && mahiruProc.exitCode === null) {
    return mahiruProc;
  }

  const child = spawn(PYTHON_EXECUTABLE, ['-X', 'utf8', '-u', MAHIRU_WORKER_PATH], {
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUNBUFFERED: '1',
      HF_HUB_DISABLE_SYMLINKS_WARNING: '1',
    },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  child.unref();
  mahiruProc = child;

  const rl = readline.createInterface({ input: child.stdout });
  mahiruRl = rl;
  rl.on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (!msg) return;

    if (typeof msg.ready === 'boolean') {
      mahiruStatus = {
        mahiruReady: msg.ready,
        available: msg.ready,
        device: msg.device || 'CUDA GPU',
        modelName: msg.modelName || 'F5-TTS Vietnamese Turbo (Mahiru)',
        referenceClips: Number(msg.referenceClips || 4),
      };
      pumpMahiruQueue();
      return;
    }

    if (!msg.id) return;
    const entry = pendingMahiruReqs.get(msg.id);
    if (!entry) return;

    if (msg.chunk) {
      entry.chunks.push(Buffer.from(msg.chunk, 'base64'));
      return;
    }
    if (msg.done) {
      clearTimeout(entry.timer);
      pendingMahiruReqs.delete(msg.id);
      mahiruGpuBusy = false;
      entry.resolve(Buffer.concat(entry.chunks));
      pumpMahiruQueue();
      return;
    }
    if (msg.error) {
      clearTimeout(entry.timer);
      pendingMahiruReqs.delete(msg.id);
      mahiruGpuBusy = false;
      entry.reject(new Error(msg.error));
      pumpMahiruQueue();
    }
  });

  const cleanupMahiru = (err) => {
    if (mahiruProc === child) {
      mahiruProc = null;
      mahiruRl = null;
      mahiruStatus.mahiruReady = false;
      mahiruGpuBusy = false;
    }
    while (mahiruLiveQueue.length > 0) {
      mahiruLiveQueue.shift()?.reject(err);
    }
    while (mahiruLowQueue.length > 0) {
      mahiruLowQueue.shift()?.reject(err);
    }
    for (const [id, entry] of pendingMahiruReqs.entries()) {
      clearTimeout(entry.timer);
      entry.reject(err);
      pendingMahiruReqs.delete(id);
    }
  };

  child.on('exit', () => cleanupMahiru(new Error('Mahiru GPU worker exited')));
  child.on('error', (err) => cleanupMahiru(err));

  return child;
}

const PACK_META_PATH = path.resolve(PACK_ROOT_DIR, 'audio', 'pack_meta.json');

/** Call ONLY inside dev server or Cloud Run server startup (NEVER at top-level import!). */
export function warmTtsWorker() {
  try {
    ensureEdgeWorker();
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
  try {
    if (mahiruRl) {
      mahiruRl.close();
      mahiruRl = null;
    }
    if (mahiruProc && !mahiruProc.killed) {
      mahiruProc.kill();
      mahiruProc = null;
    }
  } catch {
    // ignore
  }
}

export function getTtsStatus() {
  if (fs.existsSync(PACK_META_PATH) || fs.existsSync(PACK_ROOT_DIR)) {
    return {
      mahiruReady: true,
      available: true,
      device: 'Static + Composable MP3 Pack (0% GPU Load)',
      modelName: 'F5-TTS Vietnamese Pack',
      referenceClips: 4,
    };
  }
  return { ...mahiruStatus };
}

const MAHIRU_OPENERS_DIR = path.resolve(__dirname, 'voices', 'mahiru', 'openers');
const mahiruOpenerByKey = new Map();
let mahiruOpenersMtimeMs = 0;

function normalizeOpenerLookupKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[.!?,;:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureMahiruOpenersLoaded() {
  const manifestFile = path.join(MAHIRU_OPENERS_DIR, 'openers_manifest.json');
  if (!fs.existsSync(manifestFile)) return;
  try {
    const stat = fs.statSync(manifestFile);
    if (mahiruOpenersMtimeMs === stat.mtimeMs && mahiruOpenerByKey.size > 0) return;
    const mapping = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    const fileBufs = new Map();
    for (const [alias, wavName] of Object.entries(mapping)) {
      const wavPath = path.join(MAHIRU_OPENERS_DIR, String(wavName));
      if (!fs.existsSync(wavPath)) continue;
      let buf = fileBufs.get(wavName);
      if (!buf) {
        buf = fs.readFileSync(wavPath);
        fileBufs.set(wavName, buf);
      }
      const normKey = normalizeOpenerLookupKey(alias);
      if (normKey && buf.length > 512) {
        mahiruOpenerByKey.set(normKey, buf);
      }
    }
    mahiruOpenersMtimeMs = stat.mtimeMs;
  } catch {
    // Retry lazily if manifest was still writing
  }
}

function buildCacheMeta({ text, gender = 'female', mood = 'happy' }) {
  const cleanText = sanitizeText(text);
  if (!cleanText) {
    throw new Error('Missing text');
  }
  const normalizedGender =
    gender === 'mahiru' ? 'mahiru' : gender === 'male' ? 'male' : 'female';
  const normalizedMood = ['celebrate', 'warning', 'thinking', 'happy'].includes(mood)
    ? mood
    : 'happy';
  const voice =
    normalizedGender === 'mahiru'
      ? 'mahiru-f5-v4'
      : normalizedGender === 'male'
        ? 'vi-VN-NamMinhNeural'
        : 'vi-VN-HoaiMyNeural';

  const ext = normalizedGender === 'mahiru' ? 'wav' : 'mp3';
  const hash = crypto
    .createHash('sha1')
    .update(`${voice}|base|${cleanText}`)
    .digest('hex');

  return { cleanText, normalizedGender, normalizedMood, voice, ext, hash };
}

function getCachedBuffer(hash, ext = 'mp3', cleanText = '', normalizedGender = '') {
  if (normalizedGender === 'mahiru' && cleanText) {
    ensureMahiruOpenersLoaded();
    const openerBuf = mahiruOpenerByKey.get(normalizeOpenerLookupKey(cleanText));
    if (openerBuf) return openerBuf;
  }

  const cachedMem = memCache.get(hash);
  if (cachedMem) return cachedMem;

  ensureCacheDir();
  for (const candidateExt of [ext, 'wav', 'mp3']) {
    const filePath = path.join(CACHE_DIR, `${hash}.${candidateExt}`);
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.size > 512) {
        const buf = fs.readFileSync(filePath);
        setMemCache(hash, buf);
        return buf;
      }
    }
  }
  return null;
}

let diskCacheWriteCounter = 0;

function pruneDiskCacheIfNeeded() {
  try {
    const names = fs.readdirSync(CACHE_DIR);
    if (names.length <= Math.floor(MAX_DISK_CACHE_FILES * 0.85) && diskCacheWriteCounter % 25 !== 0) {
      return;
    }
    const entries = [];
    let totalBytes = 0;
    for (const name of names) {
      const fp = path.join(CACHE_DIR, name);
      try {
        const st = fs.statSync(fp);
        if (st.isFile()) {
          entries.push({ fp, size: st.size, mtimeMs: st.mtimeMs });
          totalBytes += st.size;
        }
      } catch {
        // ignore transient file deletes
      }
    }
    if (entries.length <= MAX_DISK_CACHE_FILES && totalBytes <= MAX_DISK_CACHE_BYTES) return;
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    while (
      entries.length > 0 &&
      (entries.length > MAX_DISK_CACHE_FILES || totalBytes > MAX_DISK_CACHE_BYTES)
    ) {
      const victim = entries.shift();
      if (!victim) break;
      try {
        fs.unlinkSync(victim.fp);
        totalBytes -= victim.size;
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore disk cache pruning errors
  }
}

function persistBuffer(hash, buf, ext = 'mp3') {
  if (!buf || buf.length < 256 || buf.length > 4 * 1024 * 1024) return;
  setMemCache(hash, buf);
  try {
    ensureCacheDir();
    const actualExt = detectAudioContentType(buf) === 'audio/wav' ? 'wav' : ext;
    const filePath = path.join(CACHE_DIR, `${hash}.${actualExt}`);
    const tmpPath = path.join(CACHE_DIR, `${hash}.${Date.now()}.tmp.${actualExt}`);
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
    diskCacheWriteCounter += 1;
    pruneDiskCacheIfNeeded();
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
    const child = ensureEdgeWorker();
    const timer = setTimeout(() => {
      pendingWorkerReqs.delete(reqId);
      reject(new Error('Edge TTS timeout'));
    }, 14000);

    pendingWorkerReqs.set(reqId, {
      timer,
      chunks: [],
      resolve: (buf) => {
        persistBuffer(meta.hash, buf, 'mp3');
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

function pumpMahiruQueue() {
  if (mahiruGpuBusy) return;
  const child = ensureMahiruWorker();
  if (!child || !mahiruStatus.mahiruReady) return;

  // Always drain live user playback requests BEFORE any background prefetch/prewarm!
  while (mahiruLiveQueue.length > 0 || mahiruLowQueue.length > 0) {
    const job =
      mahiruLiveQueue.length > 0 ? mahiruLiveQueue.shift() : mahiruLowQueue.shift();
    if (!job) return;

    const alreadyCached = getCachedBuffer(job.meta.hash, job.meta.ext);
    if (alreadyCached) {
      job.resolve(alreadyCached);
      continue;
    }

    mahiruGpuBusy = true;
    const reqId = `mahiru_${++mahiruReqSeq}`;
    const timer = setTimeout(() => {
      pendingMahiruReqs.delete(reqId);
      mahiruGpuBusy = false;
      job.reject(new Error('Mahiru GPU TTS timeout'));
      pumpMahiruQueue();
    }, 18000);

    pendingMahiruReqs.set(reqId, {
      timer,
      chunks: [],
      resolve: (buf) => {
        persistBuffer(job.meta.hash, buf, 'wav');
        job.resolve(buf);
      },
      reject: job.reject,
    });

    try {
      child.stdin.write(
        `${JSON.stringify({
          id: reqId,
          text: job.meta.cleanText,
          mood: job.meta.normalizedMood,
        })}\n`,
      );
      return;
    } catch (err) {
      clearTimeout(timer);
      pendingMahiruReqs.delete(reqId);
      mahiruGpuBusy = false;
      job.reject(err);
    }
  }
}

/** Runs Local GPU F5-TTS Vietnamese Mahiru Custom Voice Clone with Live > Prefetch priority scheduling. */
function synthesizeMahiruGpu(meta, lowPriority = false) {
  if (inFlightMahiru.has(meta.hash)) {
    const existing = inFlightMahiru.get(meta.hash);
    // Upgrade queued low-priority job to live queue if user clicks play right now!
    if (!lowPriority && existing.jobRef && existing.jobRef.lowPriority) {
      const idx = mahiruLowQueue.indexOf(existing.jobRef);
      if (idx !== -1) {
        mahiruLowQueue.splice(idx, 1);
        existing.jobRef.lowPriority = false;
        mahiruLiveQueue.push(existing.jobRef);
      }
    }
    return existing.promise;
  }

  const child = ensureMahiruWorker();
  if (!child) {
    return Promise.reject(new Error('Mahiru GPU worker unavailable'));
  }

  let jobRef = null;
  const promise = new Promise((resolve, reject) => {
    jobRef = { meta, lowPriority, resolve, reject };
    if (lowPriority) {
      mahiruLowQueue.push(jobRef);
    } else {
      mahiruLiveQueue.push(jobRef);
    }
    pumpMahiruQueue();
  }).finally(() => {
    inFlightMahiru.delete(meta.hash);
  });

  inFlightMahiru.set(meta.hash, { promise, jobRef });
  return promise;
}

export async function synthesizeVietnameseTts({ text, gender = 'female', mood = 'happy' }) {
  const meta = buildCacheMeta({ text, gender, mood });
  const cached = getCachedBuffer(meta.hash, meta.ext, meta.cleanText, meta.normalizedGender);
  if (cached) return cached;

  if (meta.normalizedGender === 'mahiru') {
    try {
      return await synthesizeMahiruGpu(meta);
    } catch {
      // Fallback cleanly to female neural/GTX only if GPU worker failed
      return await fetchFastGtxMp3(meta.cleanText);
    }
  }

  // Kick off background Edge Neural caching (so future plays get HoaiMy/NamMinh in <15ms!)
  const edgePromise = synthesizeEdgeNeural(meta);
  edgePromise.catch(() => {});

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

function sendAudioBufferWithRange(req, res, audioBuffer, options = {}) {
  const total = audioBuffer.length;
  const rangeHeader = req.headers?.range;
  const contentType = detectAudioContentType(audioBuffer);
  const isPrivate = Boolean(options?.isPrivate);
  const cacheControl = options?.cacheControl || 'private, no-store';
  const baseHeaders = {
    ...(isPrivate ? SECURITY_HEADERS : {}),
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
    ...(isPrivate ? {} : { 'Access-Control-Allow-Origin': '*' }),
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

function readNodeJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getNodeHeader(req, name) {
  const headers = req.headers;
  if (!headers || typeof headers !== 'object') return '';
  const lower = name.toLowerCase();
  let val = headers[lower];
  if (val === undefined) {
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) {
        val = v;
        break;
      }
    }
  }
  if (Array.isArray(val)) return val.join('; ');
  return typeof val === 'string' ? val : '';
}

function extractNodeSessionToken(req) {
  return extractSessionTokenFromHeaders((h) => getNodeHeader(req, h)).token;
}

async function authorizeNodeInternalVoiceAccess(req, parsedUrl, targetVoiceId, db, voiceSecrets) {
  if (parsedUrl.searchParams.has('key')) {
    return { allowed: false, status: 403, setCookies: [] };
  }
  const token = extractNodeSessionToken(req);
  const authUser = token ? db.getUserBySessionToken(token) : null;
  if (!authUser) {
    return { allowed: false, status: 401, setCookies: [] };
  }
  const grantSecret = voiceSecrets.grantSecret;
  if (!grantSecret) {
    return { allowed: false, status: 403, setCookies: [] };
  }
  const submittedGrant = extractSubmittedVoiceKey((h) => getNodeHeader(req, h), targetVoiceId);
  if (submittedGrant) {
    const verified = await verifyInternalVoiceGrant(
      submittedGrant,
      targetVoiceId,
      grantSecret,
      { expectedUserId: authUser.id },
    );
    if (verified.valid && verified.userId === authUser.id) {
      return { allowed: true, status: 200, authUser, setCookies: [] };
    }
    const hasExplicitHeader = Boolean(
      (getNodeHeader(req, 'x-voice-grant') || getNodeHeader(req, 'x-mahiru-key')).trim(),
    );
    if (hasExplicitHeader) {
      return { allowed: false, status: 403, setCookies: [] };
    }
  }
  const unlocks = db.getVoiceUnlocksForUser(authUser.id);
  if (!unlocks.some((u) => u.voiceId === targetVoiceId)) {
    return { allowed: false, status: 403, setCookies: [] };
  }
  const isSecure = isHttpsRequest('', (h) => getNodeHeader(req, h));
  const freshGrant = await issueInternalVoiceGrant(targetVoiceId, authUser.id, grantSecret);
  return {
    allowed: true,
    status: 200,
    authUser,
    setCookies: [
      buildVoiceGrantSetCookieHeader(
        targetVoiceId,
        freshGrant,
        isSecure,
        VOICE_GRANT_DEFAULT_TTL_SEC,
      ),
    ],
  };
}

export async function handleProtectedVoiceHttpRequest(req, res, customDb) {
  const hostHdr = getNodeHeader(req, 'host') || 'localhost';
  const isSecure = isHttpsRequest('', (h) => getNodeHeader(req, h));
  const safeReqUrl = String(req.url || '/').replace(/^[\\/]+/, '/');
  const fullUrlStr = `${isSecure ? 'https' : 'http'}://${hostHdr}${safeReqUrl}`;
  const parsed = new URL(fullUrlStr);
  const voiceSecrets = loadLocalVoiceSecretsMap();
  const db = customDb || getDefaultDatabase();
  const clientIp = extractClientIp(
    (h) => getNodeHeader(req, h),
    req.socket?.remoteAddress || '127.0.0.1',
    { trustProxy: process.env.TRUST_PROXY === '1' },
  );

  if (req.method === 'GET' && parsed.pathname === '/api/voice/status') {
    try {
      enforceMemoryRateLimit(`node_voice_status:${clientIp}`, 60, 60_000);
      const token = extractNodeSessionToken(req);
      if (!token) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(JSON.stringify({ ok: true, unlocked: false, unlockedVoices: [], grants: {} }));
        return;
      }
      const authUser = db.getUserBySessionToken(token);
      if (!authUser) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(JSON.stringify({ ok: true, unlocked: false, unlockedVoices: [], grants: {} }));
        return;
      }
      let unlocks = db.getVoiceUnlocksForUser(authUser.id);
      let newlyGrantedFromReview = false;
      const requestedFormSync = parsed.searchParams.get('syncForm') === '1';
      if (
        voiceSecrets.googleFormCsvUrl &&
        (requestedFormSync || !unlocks.some((u) => u.voiceId === 'mahiru'))
      ) {
        const hadMahiruBefore = unlocks.some((u) => u.voiceId === 'mahiru');
        // Never allow client query `?syncForm=1` to bypass the 60s server-side cooldown
        const syncOutcome = await syncGoogleFormVoiceRewards({
          db,
          csvUrl: voiceSecrets.googleFormCsvUrl,
        });
        if (syncOutcome.grantedUserIds.length > 0) {
          unlocks = db.getVoiceUnlocksForUser(authUser.id);
          if (!hadMahiruBefore && unlocks.some((u) => u.voiceId === 'mahiru')) {
            newlyGrantedFromReview = true;
          }
        }
      }

      const grants = {};
      const unlockedVoices = [];
      const setCookies = [];
      for (const item of unlocks) {
        if (isInternalVoiceId(item.voiceId)) {
          unlockedVoices.push(item.voiceId);
          if (voiceSecrets.grantSecret) {
            const grant = await issueInternalVoiceGrant(
              item.voiceId,
              authUser.id,
              voiceSecrets.grantSecret,
            );
            grants[item.voiceId] = grant;
            setCookies.push(
              buildVoiceGrantSetCookieHeader(
                item.voiceId,
                grant,
                isSecure,
                VOICE_GRANT_DEFAULT_TTL_SEC,
              ),
            );
          }
        }
      }
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      });
      res.end(
        JSON.stringify({
          ok: true,
          unlocked: unlockedVoices.length > 0,
          newlyGrantedFromReview,
          userId: authUser.id,
          unlockedVoices,
          grants,
        }),
      );
      return;
    } catch (err) {
      if (err?.statusCode === 429) {
        res.writeHead(429, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          ...(err.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {}),
          ...SECURITY_HEADERS,
        });
        res.end(JSON.stringify({ ok: false, error: toSafePublicErrorMessage(err) }));
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ ok: true, unlocked: false, unlockedVoices: [], grants: {} }));
      return;
    }
  }

  if (req.method === 'POST' && parsed.pathname === '/api/voice/unlock') {
    try {
      assertCsrfSafeMutation('POST', fullUrlStr, (h) => getNodeHeader(req, h));
      const clientIp = extractClientIp(
        (h) => getNodeHeader(req, h),
        req.socket?.remoteAddress || '127.0.0.1',
        { trustProxy: process.env.TRUST_PROXY === '1' },
      );
      enforceMemoryRateLimit(`node_voice_unlock_ip:${clientIp}`, 5, 15 * 60_000);
      const token = extractNodeSessionToken(req);
      const authUser = token ? db.getUserBySessionToken(token) : null;
      if (!authUser) {
        res.writeHead(401, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(
          JSON.stringify({
            ok: false,
            error: 'Vui lòng đăng nhập tài khoản trước khi kích hoạt mã nội bộ.',
          }),
        );
        return;
      }
      enforceMemoryRateLimit(`node_voice_unlock_u:${authUser.id}`, 5, 15 * 60_000);
      if (
        !(
          authUser.provider === 'password' ||
          authUser.provider === 'google' ||
          Boolean(authUser.hasPassword)
        )
      ) {
        res.writeHead(403, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(
          JSON.stringify({
            ok: false,
            error:
              'Vui lòng đặt mật khẩu bảo vệ tài khoản hoặc đăng nhập Google trước khi kích hoạt mã nội bộ dùng 1 lần (để không mất mã khi đăng xuất hoặc đổi máy).',
          }),
        );
        return;
      }
      if (!voiceSecrets.grantSecret) {
        res.writeHead(503, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(
          JSON.stringify({
            ok: false,
            error: 'Máy chủ chưa cấu hình khóa bảo mật giọng đọc nội bộ.',
          }),
        );
        return;
      }

      const body = await readNodeJsonBody(req);
      const submitted = body?.code || '';

      let codeInfo = await getVerifiedInternalCodeInfo(submitted, voiceSecrets);
      if (!codeInfo) {
        const candidate = await computeInviteCodeCandidateInfo(submitted);
        if (candidate && db.isValidChestGiftCodeHash(candidate.codeHash, candidate.voiceId)) {
          codeInfo = { voiceId: candidate.voiceId, codeHash: candidate.codeHash };
        }
      }
      if (!codeInfo) {
        res.writeHead(403, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(
          JSON.stringify({ ok: false, error: 'Mã nội bộ không chính xác hoặc không tồn tại.' }),
        );
        return;
      }

      const redemption = db.redeemVoiceInviteCode(
        authUser.id,
        codeInfo.codeHash,
        codeInfo.voiceId,
      );
      const grant = await issueInternalVoiceGrant(
        codeInfo.voiceId,
        authUser.id,
        voiceSecrets.grantSecret,
      );
      res.setHeader('Set-Cookie', [
        buildVoiceGrantSetCookieHeader(
          codeInfo.voiceId,
          grant,
          isSecure,
          VOICE_GRANT_DEFAULT_TTL_SEC,
        ),
      ]);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      });
      res.end(
        JSON.stringify({
          ok: true,
          unlocked: true,
          voiceId: codeInfo.voiceId,
          userId: authUser.id,
          grant,
          status: redemption.status,
          messageVi: redemption.messageVi,
        }),
      );
      return;
    } catch (err) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 400;
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(
        JSON.stringify({ ok: false, error: toSafePublicErrorMessage(err, 'Yêu cầu không hợp lệ.') }),
      );
      return;
    }
  }

  if (req.method === 'GET' && parsed.pathname.startsWith('/api/voice/asset/')) {
    try {
      enforceMemoryRateLimit(`node_voice_asset:${clientIp}`, 60, 60_000);
    } catch (err) {
      res.writeHead(429, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...(err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {}),
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ ok: false, error: toSafePublicErrorMessage(err) }));
      return;
    }
    const fileName = parsed.pathname.slice('/api/voice/asset/'.length);
    const targetVoiceId = resolveVoiceIdForAssetFile(fileName);
    if (!targetVoiceId) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS });
      res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
      return;
    }
    const authCheck = await authorizeNodeInternalVoiceAccess(
      req,
      parsed,
      targetVoiceId,
      db,
      voiceSecrets,
    );
    if (!authCheck.allowed) {
      res.writeHead(authCheck.status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ ok: false, error: 'Forbidden' }));
      return;
    }
    const imgBytes = await readLocalPackAsset(targetVoiceId, `coaches/${fileName}`);
    if (!imgBytes) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS });
      res.end(JSON.stringify({ ok: false, error: 'Asset unavailable' }));
      return;
    }
    if (authCheck.setCookies.length > 0) {
      res.setHeader('Set-Cookie', authCheck.setCookies);
    }
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': String(imgBytes.byteLength),
      'Cache-Control': 'private, no-store',
      ...SECURITY_HEADERS,
    });
    res.end(Buffer.from(imgBytes));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS });
  res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
}

export async function handleTtsHttpRequest(req, res, customDb) {
  try {
    const safeReqUrl = String(req.url || '/').replace(/^[\\/]+/, '/');
    const parsed = new URL(safeReqUrl, 'http://localhost');
    if (parsed.pathname === '/api/tts/status') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify(getTtsStatus()));
      return;
    }

    const clientIp = extractClientIp(
      (h) => getNodeHeader(req, h),
      req.socket?.remoteAddress || '127.0.0.1',
      { trustProxy: process.env.TRUST_PROXY === '1' },
    );
    enforceMemoryRateLimit(`node_tts:${clientIp}`, 120, 60_000);

    const text = parsed.searchParams.get('text') || '';
    if (text.length > 520) {
      res.writeHead(400, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(
        JSON.stringify({ ok: false, error: 'Nội dung giọng đọc vượt quá độ dài tối đa 520 ký tự.' }),
      );
      return;
    }
    const gender = parsed.searchParams.get('gender') || 'female';
    const mood = parsed.searchParams.get('mood') || 'happy';
    const prefetchOnly = parsed.searchParams.get('prefetch') === '1';

    if (isInternalVoiceId(gender)) {
      const voiceSecrets = loadLocalVoiceSecretsMap();
      const db = customDb || getDefaultDatabase();
      const authCheck = await authorizeNodeInternalVoiceAccess(
        req,
        parsed,
        gender,
        db,
        voiceSecrets,
      );
      if (!authCheck.allowed) {
        res.writeHead(authCheck.status, {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        });
        res.end(
          JSON.stringify({
            ok: false,
            error: 'Cần đăng nhập tài khoản đã mở khóa Mã Nội Bộ để dùng giọng đọc này.',
          }),
        );
        return;
      }

      if (authCheck.setCookies.length > 0) {
        res.setHeader('Set-Cookie', authCheck.setCookies);
      }

      const packMp3 = await resolveMahiruPackAudioBytes(text, (rel) =>
        readLocalPackAsset(gender, rel),
      );
      if (packMp3 && packMp3.byteLength > 256) {
        if (prefetchOnly) {
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...SECURITY_HEADERS,
          });
          res.end(JSON.stringify({ ok: true, cached: true }));
          return;
        }
        sendAudioBufferWithRange(req, res, Buffer.from(packMp3), {
          cacheControl: 'private, no-store',
          isPrivate: true,
        });
        return;
      }
      // Unscripted phrase on an internal pre-recorded voice pack -> stay silent (NEVER fall back to Edge-TTS!)
      res.writeHead(204, {
        'Cache-Control': 'private, no-store',
        'X-Voice-Pack-Miss': '1',
        ...SECURITY_HEADERS,
      });
      res.end();
      return;
    }

    if (!text.trim()) {
      res.writeHead(400, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ error: 'Missing text parameter' }));
      return;
    }

    enforceMemoryRateLimit(`node_tts_synth:${clientIp}`, 45, 60_000);
    const meta = buildCacheMeta({ text, gender, mood });
    const cached = getCachedBuffer(meta.hash, meta.ext, meta.cleanText, meta.normalizedGender);
    if (cached) {
      sendAudioBufferWithRange(req, res, cached);
      return;
    }

    if (prefetchOnly) {
      if (meta.normalizedGender === 'mahiru') {
        synthesizeMahiruGpu(meta, true).catch(() => {});
      } else {
        synthesizeEdgeNeural(meta).catch(() => {});
      }
      res.writeHead(202, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      });
      res.end(JSON.stringify({ queued: true }));
      return;
    }

    const audioBuffer = await synthesizeVietnameseTts({ text, gender, mood });
    sendAudioBufferWithRange(req, res, audioBuffer);
  } catch (err) {
    if (!res.headersSent) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 502;
      const extra =
        status === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...SECURITY_HEADERS,
        ...extra,
      });
      res.end(
        JSON.stringify({
          ok: false,
          error:
            status === 429
              ? toSafePublicErrorMessage(err)
              : 'Dịch vụ tổng hợp giọng đọc tạm thời không khả dụng.',
        }),
      );
    }
  }
}
