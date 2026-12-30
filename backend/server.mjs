import http from 'node:http';
import crypto from 'node:crypto';
import {
  enforceMemoryRateLimit,
  extractClientIp,
  extractSessionTokenFromHeaders,
  sanitizePlainText,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from '../cloudflare/securityGuard.mjs';
import {
  handleDbApiHttpRequest,
  handleNodeSepayWebhookHttpRequest,
} from './dbHttpHandler.mjs';
import { getDefaultDatabase } from './duckchessDb.mjs';
import {
  handleProtectedVoiceHttpRequest,
  handleTtsHttpRequest,
  warmTtsWorker,
} from './ttsEngine.mjs';

const PORT = Number(process.env.PORT || 8080);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const VIETQR_WEBHOOK_SECRET = process.env.VIETQR_WEBHOOK_SECRET || '';

// Strict chess FEN & SAN validators to prevent LLM prompt injection via `/api/coach/explain`
const STRICT_FEN_RE =
  /^[rnbqkpRNBQKP1-8/]{15,90}\s+[wb]\s+(?:K?Q?k?q?|-)\s+(?:[a-h][36]|-)\s+\d{1,3}\s+\d{1,4}$/;
const STRICT_SAN_RE =
  /^(?:O-O(?:-O)?|0-0(?:-0)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;

function loadConfiguredLicenseKeys() {
  const raw = String(process.env.PRO_LICENSE_KEYS || '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length >= 12),
  );
}

function getHeader(req, name) {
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

function resolveSocketIp(req) {
  return extractClientIp(
    (h) => getHeader(req, h),
    req.socket?.remoteAddress || '127.0.0.1',
    { trustProxy: process.env.TRUST_PROXY === '1' },
  );
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...extraHeaders,
  });
  res.end(body);
}

function readRawBodyBuffer(req, maxBytes = 32_768) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      total += buf.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
        err.statusCode = 413;
        reject(err);
        try {
          req.destroy();
        } catch {
          // ignore
        }
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

async function readJsonBody(req, maxBytes = 16_384) {
  const rawBuf = await readRawBodyBuffer(req, maxBytes);
  const raw = rawBuf.toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Root must be JSON object');
    }
    return parsed;
  } catch {
    const err = new Error('Dữ liệu JSON không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
}

async function handleCoachExplain(req, res, customDb) {
  const clientIp = resolveSocketIp(req);
  enforceMemoryRateLimit(`coach_explain_ip:${clientIp}`, 10, 60_000);

  const db = customDb || getDefaultDatabase();
  const { token } = extractSessionTokenFromHeaders((h) => getHeader(req, h));
  const authUser = token ? db.getUserBySessionToken(token) : null;
  if (!authUser) {
    return sendJson(res, 401, {
      ok: false,
      error: 'Vui lòng đăng nhập tài khoản để sử dụng giải thích AI.',
    });
  }
  enforceMemoryRateLimit(`coach_explain_u:${authUser.id}`, 10, 60_000);

  const body = await readJsonBody(req, 4096);
  const fenBefore = String(body.fenBefore || '').trim();
  const playedSan = String(body.playedSan || '').trim();
  const bestSan = String(body.bestSan || '').trim();
  const fallbackSpeech = sanitizePlainText(body.fallbackSpeech, 260);

  if (!STRICT_FEN_RE.test(fenBefore) || !STRICT_SAN_RE.test(playedSan)) {
    return sendJson(res, 400, { ok: false, error: 'Dữ liệu thế cờ FEN hoặc nước đi SAN không hợp lệ.' });
  }
  if (bestSan && !STRICT_SAN_RE.test(bestSan)) {
    return sendJson(res, 400, { ok: false, error: 'Nước gợi ý SAN không hợp lệ.' });
  }

  if (!GEMINI_API_KEY) {
    return sendJson(res, 200, {
      source: 'local-fallback',
      speechVi:
        fallbackSpeech ||
        `Nước ${playedSan} đã được ghi nhận. Nước tối ưu gợi ý: ${bestSan || playedSan}.`,
    });
  }

  try {
    const prompt = `Bạn là gia sư cờ vua thân thiện dạy người mới bằng tiếng Việt.\nThế cờ FEN: ${fenBefore}\nNước học viên đi: ${playedSan}\nNước máy gợi ý tốt nhất: ${bestSan || playedSan}\nHãy giải thích ngắn gọn (2-3 câu) vì sao đi nước đó lại tốt hoặc chưa tốt, dùng ngôn ngữ dễ hiểu cho người mới.`;

    const apiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 180, temperature: 0.4 },
        }),
      },
    );

    if (!apiRes.ok) {
      return sendJson(res, 200, { source: 'local-fallback', speechVi: fallbackSpeech });
    }
    const json = await apiRes.json();
    const text = sanitizePlainText(json?.candidates?.[0]?.content?.parts?.[0]?.text, 360);
    return sendJson(res, 200, {
      source: 'gemini-cloud-run',
      speechVi: text || fallbackSpeech,
    });
  } catch {
    return sendJson(res, 200, { source: 'local-fallback', speechVi: fallbackSpeech });
  }
}

async function handleLicenseVerify(req, res) {
  const clientIp = resolveSocketIp(req);
  enforceMemoryRateLimit(`license_verify:${clientIp}`, 5, 10 * 60_000);
  const validKeys = loadConfiguredLicenseKeys();
  const body = await readJsonBody(req, 2048);
  const key = String(body.licenseKey || '').trim().toUpperCase();
  const valid = key.length >= 12 && validKeys.has(key);
  return sendJson(res, valid ? 200 : 400, {
    valid,
    tier: valid ? 'pro' : 'free',
    messageVi: valid ? 'Key hợp lệ' : 'Key không hợp lệ',
  });
}

export async function handleVietQrWebhook(req, res, secretOverride) {
  const secret = String(secretOverride ?? VIETQR_WEBHOOK_SECRET ?? '').trim();
  // Fail-closed whenever VIETQR_WEBHOOK_SECRET is unset or too short!
  if (!secret || secret.length < 16) {
    return sendJson(res, 503, {
      ok: false,
      error: 'Webhook secret is not configured on this server.',
    });
  }

  const rawBodyBuf = await readRawBodyBuffer(req, 32_768);
  const sigHeader = getHeader(req, 'x-signature').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sigHeader)) {
    return sendJson(res, 401, { ok: false, error: 'Invalid webhook signature' });
  }

  const expectedBuf = crypto.createHmac('sha256', secret).update(rawBodyBuf).digest();
  const providedBuf = Buffer.from(sigHeader, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return sendJson(res, 401, { ok: false, error: 'Invalid webhook signature' });
  }

  // 128-bit cryptographically random key (16 bytes = 32 hex chars)
  const issuedKey = `CT-${crypto.randomBytes(16).toString('hex').toUpperCase()}-2027`;
  return sendJson(res, 200, {
    received: true,
    issuedKey,
  });
}

export function createCloudRunBackendServer(customDb) {
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Signature, X-DuckChess-Client',
        ...SECURITY_HEADERS,
      });
      return res.end();
    }

    const url = (req.url || '').split('?')[0];
    try {
      if (req.method === 'GET' && url === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'chesstutor-cloudrun-backend',
          geminiConfigured: Boolean(GEMINI_API_KEY),
        });
      }
      if (req.method === 'POST' && url.replace(/\/+$/, '') === '/api/sepay/webhook') {
        return await handleNodeSepayWebhookHttpRequest(req, res, customDb);
      }
      if (url.startsWith('/api/db/')) {
        return await handleDbApiHttpRequest(req, res, customDb);
      }
      if (url.startsWith('/api/voice/')) {
        return await handleProtectedVoiceHttpRequest(req, res, customDb);
      }
      if (req.method === 'GET' && (url === '/api/tts' || url === '/api/tts/status')) {
        return await handleTtsHttpRequest(req, res);
      }
      if (req.method === 'POST' && url === '/api/coach/explain') {
        return await handleCoachExplain(req, res, customDb);
      }
      if (req.method === 'POST' && url === '/api/license/verify') {
        return await handleLicenseVerify(req, res);
      }
      if (req.method === 'POST' && url === '/api/payment/vietqr-webhook') {
        return await handleVietQrWebhook(req, res);
      }
      return sendJson(res, 404, { error: 'Not Found' });
    } catch (err) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      const extra =
        status === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
      return sendJson(
        res,
        status,
        { ok: false, error: toSafePublicErrorMessage(err, 'Không thể xử lý yêu cầu lúc này.') },
        extra,
      );
    }
  });
}

if (process.argv[1] && process.argv[1].endsWith('backend/server.mjs')) {
  const server = createCloudRunBackendServer();
  server.listen(PORT, () => {
    warmTtsWorker();
    // eslint-disable-next-line no-console
    console.log(`ChessTutor backend listening on port ${PORT}`);
  });
}
