import http from 'node:http';
import crypto from 'node:crypto';
import { handleTtsHttpRequest, warmTtsWorker } from './ttsEngine.mjs';

const PORT = Number(process.env.PORT || 8080);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const VIETQR_WEBHOOK_SECRET = process.env.VIETQR_WEBHOOK_SECRET || '';

const VALID_KEYS = new Set([
  'CHESSTUTOR-PRO-2027',
  'CHESSTUTOR-TUTOR-2027',
  'DUCKCHESS-VIP-2027',
]);

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Signature',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
      }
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

async function handleCoachExplain(req, res) {
  const body = await readJsonBody(req);
  const { fenBefore, playedSan, bestSan, fallbackSpeech } = body;
  if (!fenBefore || !playedSan) {
    return sendJson(res, 400, { error: 'Missing fenBefore or playedSan' });
  }

  if (!GEMINI_API_KEY) {
    return sendJson(res, 200, {
      source: 'local-fallback',
      speechVi: fallbackSpeech || `Nước ${playedSan} đã được ghi nhận. Nước tối ưu gợi ý: ${bestSan || playedSan}.`,
    });
  }

  try {
    const prompt = `Bạn là gia sư cờ vua thân thiện dạy người mới bằng tiếng Việt.
Thế cờ FEN: ${fenBefore}
Nước học viên đi: ${playedSan}
Nước máy gợi ý tốt nhất: ${bestSan}
Hãy giải thích ngắn gọn (2-3 câu) vì sao đi nước đó lại tốt hoặc chưa tốt, dùng ngôn ngữ dễ hiểu cho người mới.`;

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
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return sendJson(res, 200, {
      source: 'gemini-cloud-run',
      speechVi: text || fallbackSpeech,
    });
  } catch {
    return sendJson(res, 200, { source: 'local-fallback', speechVi: fallbackSpeech });
  }
}

async function handleLicenseVerify(req, res) {
  const body = await readJsonBody(req);
  const key = String(body.licenseKey || '').trim().toUpperCase();
  const valid = VALID_KEYS.has(key);
  return sendJson(res, valid ? 200 : 400, {
    valid,
    tier: valid ? 'pro' : 'free',
    messageVi: valid ? 'Key hợp lệ' : 'Key không hợp lệ',
  });
}

async function handleVietQrWebhook(req, res) {
  const body = await readJsonBody(req);
  if (VIETQR_WEBHOOK_SECRET) {
    const sig = String(req.headers['x-signature'] || '');
    const expected = crypto
      .createHmac('sha256', VIETQR_WEBHOOK_SECRET)
      .update(JSON.stringify(body))
      .digest('hex');
    if (sig !== expected) {
      return sendJson(res, 401, { error: 'Invalid webhook signature' });
    }
  }
  const issuedKey = `CT-${crypto.randomBytes(3).toString('hex').toUpperCase()}-2027`;
  return sendJson(res, 200, {
    received: true,
    issuedKey,
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Signature',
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
    if (req.method === 'GET' && url === '/api/tts') {
      return await handleTtsHttpRequest(req, res);
    }
    if (req.method === 'POST' && url === '/api/coach/explain') {
      return await handleCoachExplain(req, res);
    }
    if (req.method === 'POST' && url === '/api/license/verify') {
      return await handleLicenseVerify(req, res);
    }
    if (req.method === 'POST' && url === '/api/payment/vietqr-webhook') {
      return await handleVietQrWebhook(req, res);
    }
    return sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  warmTtsWorker();
  console.log(`ChessTutor backend listening on port ${PORT}`);
});
