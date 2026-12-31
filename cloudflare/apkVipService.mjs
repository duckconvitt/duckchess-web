/**
 * DuckChess Android APK (`com.duckchess.live`) Zero-Login 10.000đ/month Video VIP Service.
 *
 * Implements the immutable wire & cryptographic contract defined in `ApkVipContract.kt`:
 * - Canonical Lease (`dc-apk-vip-v1|<deviceIdHash>|<payCode>|<vipUntilMs>|<serverNowMs>|<leaseExpMs>`)
 *   signed with `APK_VIP_ECDSA_PRIV_JWK` (`ECDSA P-256` + `SHA-256`) encoded as ASN.1 DER Base64 (`leaseSigDerB64`).
 * - Deterministic unambiguous Base32 4-char recovery code (`DCV-XXXXXX-YYYY`) via `HMAC-SHA256`.
 * - `POST /api/ext/apk-vip/init`, `GET /api/ext/apk-vip/qr.png`, `POST /api/ext/apk-vip/recover`.
 * - Atomic idempotent SePay `DCV\d{6}` incoming bank transfer crediting (`10.000đ` = `30` days, up to `24` months/tx).
 */

import { ALLOWED_POSTMESSAGE_ORIGINS } from './extAuthHtml.mjs';
import {
  enforceMemoryRateLimit,
  hashClientIdentifier,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from './securityGuard.mjs';
import {
  buildCanonicalSepayTxKey,
  hasConflictingDualSepayMemos,
  normalizeSepayBankAccount,
  timingSafeEqualText,
} from './sepayHelper.mjs';

export const APK_VIP_PRICE_VND = 10_000;
export const APK_VIP_DAYS_PER_UNIT = 30;
export const APK_VIP_MAX_MONTHS_PER_TX = 24;
export const APK_VIP_LEASE_VERSION_PREFIX = 'dc-apk-vip-v1';
export const APK_VIP_MAX_LEASE_TTL_MS = 7 * 86_400_000; // 7 days offline grace lease
export const APK_RECOVER_MAX_FAILS = 5;
export const APK_RECOVER_WINDOW_MS = 30 * 60_000; // 30 minutes
export const APK_REBIND_MAX_PER_WINDOW = 2;
export const APK_REBIND_WINDOW_MS = 30 * 86_400_000; // 30 days

const DAY_MS = 86_400_000;
const HEX_64_LOWER_RE = /^[0-9a-f]{64}$/;
const PAY_CODE_STRICT_RE = /^DCV\d{6}$/i;
const APK_SEPAY_MEMO_RE = /(?<![A-Z0-9])DCV[\s._-]*(\d{6})(?!\d)/i;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 unambiguous chars
const RECOVERY_CODE_NORMALIZED_RE = /^DCV(\d{6})([A-Z2-9]{4})$/;

const BANK_DISPLAY_NAMES = {
  MB: 'MBBank',
  MBBANK: 'MBBank',
  VCB: 'Vietcombank',
  VIETCOMBANK: 'Vietcombank',
  TCB: 'Techcombank',
  TECHCOMBANK: 'Techcombank',
  ACB: 'ACB',
  BIDV: 'BIDV',
  ICB: 'VietinBank',
  CTG: 'VietinBank',
  VIETINBANK: 'VietinBank',
  VPB: 'VPBank',
  VPBANK: 'VPBank',
  TPB: 'TPBank',
  TPBANK: 'TPBank',
  STB: 'Sacombank',
  VBA: 'Agribank',
};

const apkTablesBooted = new WeakSet();
const importedEcdsaKeys = new Map();

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(input ?? '')),
  );
  return bytesToHex(new Uint8Array(digest));
}

function buildApkCorsHeaders(request) {
  const origin = String(request?.headers?.get?.('origin') || '').trim();
  let allowedOrigin = '';
  if (origin) {
    if (
      ALLOWED_POSTMESSAGE_ORIGINS.has(origin) ||
      /^(?:chrome-extension|moz-extension|safari-web-extension):\/\//i.test(origin) ||
      /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin)
    ) {
      allowedOrigin = origin;
    }
  }
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-DuckChess-Client',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

function apkJsonResponse(request, payload, status = 200, extraHeaders = {}) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (request) {
    for (const [k, v] of Object.entries(buildApkCorsHeaders(request))) {
      headers.set(k, v);
    }
  }
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (v !== undefined && v !== null) {
      headers.set(k, String(v));
    }
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readApkJson(request, maxBytes = 8192) {
  const contentLen = Number(request.headers.get('content-length') || 0);
  if (contentLen > maxBytes) {
    const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
    err.statusCode = 413;
    throw err;
  }
  const raw = (await request.text()).trim();
  if (!raw) return {};
  if (raw.length > maxBytes) {
    const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
    err.statusCode = 413;
    throw err;
  }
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

/**
 * Ensures APK VIP tables exist on D1 / SQLite (safe no-op after first check per DB binding).
 */
export async function ensureApkVipSchema(d1) {
  if (!d1 || apkTablesBooted.has(d1)) return;
  await d1.batch([
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS apk_vip_subscriptions (
         sub_id TEXT PRIMARY KEY,
         pay_code TEXT NOT NULL UNIQUE,
         active_device_hash TEXT NOT NULL UNIQUE,
         device_token_hash TEXT NOT NULL,
         pin_epoch INTEGER NOT NULL DEFAULT 1,
         vip_until_ms INTEGER NOT NULL DEFAULT 0,
         total_paid_vnd INTEGER NOT NULL DEFAULT 0,
         rebind_count_30d INTEGER NOT NULL DEFAULT 0,
         rebind_window_start_ms INTEGER NOT NULL DEFAULT 0,
         created_at_ms INTEGER NOT NULL,
         updated_at_ms INTEGER NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS apk_sepay_transactions (
         sepay_id TEXT PRIMARY KEY,
         sub_id TEXT,
         pay_code TEXT,
         amount_vnd INTEGER NOT NULL,
         days_granted INTEGER NOT NULL DEFAULT 0,
         transfer_content TEXT NOT NULL,
         reference_code TEXT,
         gateway TEXT,
         status TEXT NOT NULL,
         created_at_ms INTEGER NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_apk_sepay_tx_sub
         ON apk_sepay_transactions(sub_id, created_at_ms)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_apk_sepay_tx_pay_code
         ON apk_sepay_transactions(pay_code, created_at_ms)`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS apk_recover_attempts (
         bucket_key TEXT PRIMARY KEY,
         fail_count INTEGER NOT NULL DEFAULT 0,
         window_start_ms INTEGER NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_apk_recover_attempts_window
         ON apk_recover_attempts(window_start_ms)`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS sepay_processed_tx (
         sepay_tx_id TEXT PRIMARY KEY,
         channel TEXT NOT NULL,
         created_at_ms INTEGER NOT NULL
       )`,
    ),
  ]);
  apkTablesBooted.add(d1);
}

/**
 * Encodes an unsigned big-endian integer byte slice as a positive ASN.1 DER INTEGER (`0x02 <len> <bytes>`).
 * Strips leading `0x00` bytes (keeping at least 1 byte) and prepends a single `0x00` iff the high bit >= `0x80`.
 */
function encodeAsn1DerPositiveInteger(uintBytes) {
  let start = 0;
  while (start < uintBytes.length - 1 && uintBytes[start] === 0x00) {
    start += 1;
  }
  const trimmed = uintBytes.subarray(start);
  const needsLeadingZero = (trimmed[0] & 0x80) !== 0;
  const contentLen = trimmed.length + (needsLeadingZero ? 1 : 0);
  const out = new Uint8Array(2 + contentLen);
  out[0] = 0x02; // INTEGER
  out[1] = contentLen;
  if (needsLeadingZero) {
    out[2] = 0x00;
    out.set(trimmed, 3);
  } else {
    out.set(trimmed, 2);
  }
  return out;
}

/**
 * Converts a 64-byte WebCrypto IEEE P1363 `(r || s)` ECDSA P-256 signature into standard
 * ASN.1 DER `SEQUENCE { INTEGER r, INTEGER s }` bytes compatible with Android `SHA256withECDSA`.
 */
export function ecdsaP1363ToAsn1Der(p1363Bytes) {
  const raw = p1363Bytes instanceof Uint8Array ? p1363Bytes : new Uint8Array(p1363Bytes);
  if (raw.length !== 64) {
    throw new Error(`Expected 64-byte P-256 P1363 signature, got ${raw.length} bytes.`);
  }
  const derR = encodeAsn1DerPositiveInteger(raw.subarray(0, 32));
  const derS = encodeAsn1DerPositiveInteger(raw.subarray(32, 64));
  const seqContentLen = derR.length + derS.length;

  if (seqContentLen < 128) {
    const derSeq = new Uint8Array(2 + seqContentLen);
    derSeq[0] = 0x30; // SEQUENCE
    derSeq[1] = seqContentLen;
    derSeq.set(derR, 2);
    derSeq.set(derS, 2 + derR.length);
    return derSeq;
  }

  const derSeq = new Uint8Array(3 + seqContentLen);
  derSeq[0] = 0x30;
  derSeq[1] = 0x81;
  derSeq[2] = seqContentLen;
  derSeq.set(derR, 3);
  derSeq.set(derS, 3 + derR.length);
  return derSeq;
}

async function resolveApkEcdsaPrivateKey(env) {
  const rawJwk = env?.APK_VIP_ECDSA_PRIV_JWK;
  if (!rawJwk) {
    const err = new Error('Máy chủ chưa cấu hình khóa ký APK VIP (APK_VIP_ECDSA_PRIV_JWK).');
    err.statusCode = 503;
    throw err;
  }

  const cacheKey = typeof rawJwk === 'string' ? rawJwk.trim() : JSON.stringify(rawJwk);
  if (!cacheKey) {
    const err = new Error('Máy chủ chưa cấu hình khóa ký APK VIP (APK_VIP_ECDSA_PRIV_JWK).');
    err.statusCode = 503;
    throw err;
  }
  const cached = importedEcdsaKeys.get(cacheKey);
  if (cached) return cached;

  let parsed;
  try {
    parsed = typeof rawJwk === 'string' ? JSON.parse(cacheKey) : rawJwk;
  } catch {
    const err = new Error('Cấu hình khóa APK_VIP_ECDSA_PRIV_JWK không đúng định dạng JSON.');
    err.statusCode = 503;
    throw err;
  }

  if (!parsed || parsed.kty !== 'EC' || parsed.crv !== 'P-256' || !parsed.d) {
    const err = new Error('Khóa APK_VIP_ECDSA_PRIV_JWK không phải khóa riêng ECDSA P-256.');
    err.statusCode = 503;
    throw err;
  }

  const { key_ops: _ignoredOps, ...cleanJwk } = parsed;
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    cleanJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  if (importedEcdsaKeys.size >= 4) {
    const oldest = importedEcdsaKeys.keys().next().value;
    if (oldest !== undefined) importedEcdsaKeys.delete(oldest);
  }
  importedEcdsaKeys.set(cacheKey, cryptoKey);
  return cryptoKey;
}

export function computeApkLeaseExpMs(vipUntilMs, serverNowMs) {
  const until = Math.max(0, Math.floor(Number(vipUntilMs) || 0));
  const now = Math.floor(Number(serverNowMs) || 0);
  if (until > now) {
    return Math.min(until, now + APK_VIP_MAX_LEASE_TTL_MS);
  }
  return now;
}

export function buildCanonicalApkVipLeaseString({
  deviceIdHash,
  payCode,
  vipUntilMs,
  serverNowMs,
  leaseExpMs,
}) {
  return `${APK_VIP_LEASE_VERSION_PREFIX}|${deviceIdHash}|${payCode}|${vipUntilMs}|${serverNowMs}|${leaseExpMs}`;
}

export async function signApkVipLeaseDerB64(canonicalLeaseMsg, env) {
  const privKey = await resolveApkEcdsaPrivateKey(env);
  const msgBytes = new TextEncoder().encode(String(canonicalLeaseMsg));
  const p1363Buf = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privKey, msgBytes);
  const derBytes = ecdsaP1363ToAsn1Der(new Uint8Array(p1363Buf));
  return bytesToBase64(derBytes);
}

function resolveApkPinSecret(env) {
  const secret = [
    env?.APK_VIP_PIN_SECRET,
    env?.VOICE_GRANT_HMAC_SECRET,
    env?.SEPAY_WEBHOOK_SECRET,
    env?.SEPAY_WEBHOOK_API_KEY,
  ]
    .map((v) => String(v || '').trim())
    .find((s) => s.length >= 12);

  if (!secret) {
    const err = new Error('Máy chủ chưa cấu hình khóa bảo mật mã khôi phục APK VIP.');
    err.statusCode = 503;
    throw err;
  }
  return secret;
}

export async function deriveApkRecoverySuffix(subId, pinEpoch, env) {
  const secret = resolveApkPinSecret(env);
  const enc = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const macBuf = await crypto.subtle.sign(
    'HMAC',
    hmacKey,
    enc.encode(`${String(subId)}:${Number(pinEpoch || 1)}`),
  );
  const macBytes = new Uint8Array(macBuf);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += RECOVERY_ALPHABET[macBytes[i] & 31];
  }
  return suffix;
}

export async function formatApkRecoveryCode(subId, payCode, pinEpoch, env) {
  const digits6 = String(payCode || '')
    .toUpperCase()
    .replace(/^DCV/, '');
  const suffix = await deriveApkRecoverySuffix(subId, pinEpoch, env);
  return `DCV-${digits6}-${suffix}`;
}

export function parseNormalizedApkRecoveryCode(rawInput) {
  const normalized = String(rawInput || '')
    .replace(/[\s-]+/g, '')
    .toUpperCase();
  const match = RECOVERY_CODE_NORMALIZED_RE.exec(normalized);
  if (!match) return null;
  return {
    digits6: match[1],
    payCode: `DCV${match[1]}`,
    suffix: match[2],
  };
}

function generateRandomApkPayCode() {
  const buf = new Uint32Array(1);
  // Rejection sampling for unbiased [100000, 999999] (span = 900000)
  const span = 900_000;
  const limit = Math.floor(0x100000000 / span) * span;
  let val = limit;
  while (val >= limit) {
    crypto.getRandomValues(buf);
    val = buf[0];
  }
  const digits6 = String(100_000 + (val % span));
  return `DCV${digits6}`;
}

export function buildApkVipBankInfo(payCode, origin, env) {
  const rawBankId = String(env?.VIETQR_BANK_ID || env?.SEPAY_BANK_CODE || 'MB').trim() || 'MB';
  const upperBank = rawBankId.toUpperCase();
  const bankId = upperBank === 'MBBANK' ? 'MB' : rawBankId;
  const bankName =
    String(env?.VIETQR_BANK_NAME || '').trim() || BANK_DISPLAY_NAMES[upperBank] || rawBankId;
  const accountNo = String(env?.VIETQR_ACCOUNT_NO || env?.SEPAY_ACCOUNT_NUMBER || '').trim();
  const accountName =
    String(env?.VIETQR_ACCOUNT_NAME || env?.SEPAY_ACCOUNT_HOLDER || 'HOANG ANH DUC').trim() ||
    'HOANG ANH DUC';
  const cleanOrigin = String(origin || 'https://duckchess.chesstutor.workers.dev').replace(
    /\/+$/,
    '',
  );

  return {
    bankId,
    bankName,
    accountNo,
    accountName,
    transferContent: payCode,
    amountVnd: APK_VIP_PRICE_VND,
    qrUrl: `${cleanOrigin}/api/ext/apk-vip/qr.png?code=${encodeURIComponent(payCode)}`,
  };
}

export function buildVietQrUpstreamPngUrl(bankInfo, payCode) {
  if (!bankInfo?.bankId || !bankInfo?.accountNo) return '';
  return `https://qr.sepay.vn/img?acc=${encodeURIComponent(bankInfo.accountNo)}&bank=${encodeURIComponent(bankInfo.bankId)}&amount=${APK_VIP_PRICE_VND}&des=${encodeURIComponent(payCode)}&template=compact`;
}

function isRasterPngOrJpegBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 32) return false;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return isPng || isJpeg;
}

async function fetchVietQrPngBytesWithTimeout(vietQrUrl, timeoutMs = 3500) {
  if (!vietQrUrl) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(vietQrUrl, {
      method: 'GET',
      headers: { Accept: 'image/png,image/jpeg;q=0.9' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (ct && (!ct.startsWith('image/') || ct.includes('svg'))) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 32 || bytes.byteLength > 524_288) return null;
    if (!isRasterPngOrJpegBytes(bytes)) return null;
    return bytes;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function buildSignedApkVipResponsePayload({
  row,
  deviceIdHash,
  origin,
  env,
  nowMs,
  includeQr = false,
}) {
  const payCode = String(row.pay_code).toUpperCase();
  const vipUntilMs = Math.max(0, Math.floor(Number(row.vip_until_ms || 0)));
  const serverNowMs = Math.floor(nowMs);
  const isVip = vipUntilMs > serverNowMs;
  const leaseExpMs = computeApkLeaseExpMs(vipUntilMs, serverNowMs);

  const canonicalMsg = buildCanonicalApkVipLeaseString({
    deviceIdHash,
    payCode,
    vipUntilMs,
    serverNowMs,
    leaseExpMs,
  });

  const [leaseSigDerB64, recoveryCode] = await Promise.all([
    signApkVipLeaseDerB64(canonicalMsg, env),
    formatApkRecoveryCode(row.sub_id, payCode, row.pin_epoch, env),
  ]);

  const bank = buildApkVipBankInfo(payCode, origin, env);
  let qrPngBase64;
  if (includeQr === true && !isVip && bank.accountNo) {
    const upstreamUrl = buildVietQrUpstreamPngUrl(bank, payCode);
    const pngBytes = await fetchVietQrPngBytesWithTimeout(upstreamUrl, 3500);
    if (pngBytes) {
      qrPngBase64 = bytesToBase64(pngBytes);
    }
  }

  return {
    ok: true,
    isVip,
    deviceIdHash,
    payCode,
    recoveryCode,
    priceVnd: APK_VIP_PRICE_VND,
    daysPerUnit: APK_VIP_DAYS_PER_UNIT,
    vipUntilMs,
    serverNowMs,
    leaseExpMs,
    leaseSigDerB64,
    bank,
    ...(qrPngBase64 ? { qrPngBase64 } : {}),
  };
}

function validateDeviceCredentials(body) {
  const deviceIdHash = String(body?.deviceIdHash ?? '');
  const deviceToken = String(body?.deviceToken ?? '');
  if (!HEX_64_LOWER_RE.test(deviceIdHash) || !HEX_64_LOWER_RE.test(deviceToken)) {
    const err = new Error(
      'deviceIdHash và deviceToken bắt buộc là chuỗi hex chữ thường dài 64 ký tự.',
    );
    err.statusCode = 400;
    throw err;
  }
  return { deviceIdHash, deviceToken };
}

async function allocateNewApkSubscription(d1, deviceIdHash, deviceTokenHash, nowMs) {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const payCode = generateRandomApkPayCode();
    const subId = `apk_${crypto.randomUUID()}`;
    try {
      await d1
        .prepare(
          `INSERT INTO apk_vip_subscriptions (
             sub_id, pay_code, active_device_hash, device_token_hash, pin_epoch,
             vip_until_ms, total_paid_vnd, rebind_count_30d, rebind_window_start_ms,
             created_at_ms, updated_at_ms
           )
           VALUES (?, ?, ?, ?, 1, 0, 0, 0, 0, ?, ?)`,
        )
        .bind(subId, payCode, deviceIdHash, deviceTokenHash, nowMs, nowMs)
        .run();

      const created = await d1
        .prepare('SELECT * FROM apk_vip_subscriptions WHERE sub_id = ? LIMIT 1')
        .bind(subId)
        .first();
      if (created) return { row: created, concurrentExisting: false };
    } catch (insertErr) {
      const msg = String(insertErr?.message || insertErr);
      if (!/UNIQUE/i.test(msg)) {
        throw insertErr;
      }
      // Check if another concurrent request just created a row for this same `deviceIdHash`
      const existingByDevice = await d1
        .prepare('SELECT * FROM apk_vip_subscriptions WHERE active_device_hash = ? LIMIT 1')
        .bind(deviceIdHash)
        .first();
      if (existingByDevice) {
        return { row: existingByDevice, concurrentExisting: true };
      }
      // Otherwise `pay_code` collided -> loop and try a fresh random 6-digit `DCV` code
    }
  }
  const err = new Error('Không thể cấp phát mã thanh toán mới lúc này. Vui lòng thử lại.');
  err.statusCode = 503;
  throw err;
}

async function checkRecoverBruteForceBucket(d1, bucketKey, nowMs) {
  const existing = await d1
    .prepare(
      'SELECT fail_count, window_start_ms FROM apk_recover_attempts WHERE bucket_key = ? LIMIT 1',
    )
    .bind(bucketKey)
    .first();

  if (!existing) return;
  const failCount = Number(existing.fail_count || 0);
  const windowStartMs = Number(existing.window_start_ms || 0);
  const elapsedMs = nowMs - windowStartMs;
  if (failCount >= APK_RECOVER_MAX_FAILS && elapsedMs < APK_RECOVER_WINDOW_MS) {
    const retryAfterSec = Math.max(1, Math.ceil((APK_RECOVER_WINDOW_MS - elapsedMs) / 1000));
    const err = new Error(
      'Bạn đã nhập sai mã khôi phục quá 5 lần. Vui lòng đợi 30 phút rồi thử lại.',
    );
    err.statusCode = 429;
    err.code = 'RECOVER_RATE_LIMITED';
    err.retryAfterSec = retryAfterSec;
    throw err;
  }
}

async function recordRecoverAttemptFailure(d1, bucketKey, nowMs) {
  const cutoffMs = nowMs - APK_RECOVER_WINDOW_MS;
  await d1
    .prepare(
      `INSERT INTO apk_recover_attempts (bucket_key, fail_count, window_start_ms)
       VALUES (?, 1, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         fail_count = CASE
           WHEN apk_recover_attempts.window_start_ms <= ? THEN 1
           ELSE apk_recover_attempts.fail_count + 1
         END,
         window_start_ms = CASE
           WHEN apk_recover_attempts.window_start_ms <= ? THEN excluded.window_start_ms
           ELSE apk_recover_attempts.window_start_ms
         END`,
    )
    .bind(bucketKey, nowMs, cutoffMs, cutoffMs)
    .run();
}

/**
 * Extracts normalized `DCV\d{6}` payCode from SePay webhook payload or transfer content text.
 * Returns `null` if no `DCV\d{6}` token is present or if conflicting dual memos are detected.
 */
export function extractApkVipPayCodeFromSepay(payloadOrText) {
  if (hasConflictingDualSepayMemos(payloadOrText)) return null;
  const combined =
    typeof payloadOrText === 'string'
      ? payloadOrText
      : [payloadOrText?.code, payloadOrText?.content, payloadOrText?.description]
          .filter(Boolean)
          .map((v) => String(v))
          .join(' ');
  const match = APK_SEPAY_MEMO_RE.exec(combined);
  if (!match) return null;
  return `DCV${match[1]}`;
}

/**
 * Credits or logs an already-authenticated & account-verified incoming `DCV\d{6}` SePay transfer.
 * Shared by `POST /api/ext/webhook/sepay` (`extBillingService.mjs`) and `POST /api/sepay/webhook` (`worker.mjs`).
 */
export async function handleApkVipSepayTransfer(
  d1,
  { sepayId, amountVnd, combinedContent, referenceCode = null, gateway = null, payCode },
  _env,
  nowMs = Date.now(),
) {
  await ensureApkVipSchema(d1);
  const normPayCode = String(payCode || '').trim().toUpperCase();
  const safeAmount = Math.max(0, Math.floor(Number(amountVnd) || 0));
  const safeContent = String(combinedContent || '').trim().slice(0, 320);

  const crossLock = await d1
    .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
    .bind(sepayId)
    .first();
  if (crossLock && crossLock.channel !== 'apk_vip') {
    return {
      ok: true,
      success: true,
      duplicate: true,
      granted: false,
      status: 'already_credited_other_channel',
      reason: 'already_credited_other_channel',
    };
  }

  const existingTx = await d1
    .prepare(
      'SELECT status, sub_id, pay_code, days_granted FROM apk_sepay_transactions WHERE sepay_id = ? LIMIT 1',
    )
    .bind(sepayId)
    .first();
  if (existingTx && existingTx.status !== 'unmatched_pay_code') {
    let currentVipUntilMs = 0;
    if (existingTx.sub_id) {
      const subRow = await d1
        .prepare('SELECT vip_until_ms FROM apk_vip_subscriptions WHERE sub_id = ? LIMIT 1')
        .bind(existingTx.sub_id)
        .first();
      currentVipUntilMs = Number(subRow?.vip_until_ms || 0);
    }
    return {
      ok: true,
      success: true,
      duplicate: true,
      granted: false,
      channel: 'apk_vip',
      status: existingTx.status,
      subId: existingTx.sub_id || null,
      payCode: existingTx.pay_code || normPayCode,
      daysGranted: Number(existingTx.days_granted || 0),
      vipUntilMs: currentVipUntilMs,
    };
  }

  const targetSub = await d1
    .prepare(
      'SELECT sub_id, pay_code, vip_until_ms, total_paid_vnd FROM apk_vip_subscriptions WHERE pay_code = ? LIMIT 1',
    )
    .bind(normPayCode)
    .first();

  if (!targetSub) {
    await d1
      .prepare(
        `INSERT INTO apk_sepay_transactions (
           sepay_id, sub_id, pay_code, amount_vnd, days_granted, transfer_content,
           reference_code, gateway, status, created_at_ms
         )
         VALUES (?, NULL, ?, ?, 0, ?, ?, ?, 'unmatched_pay_code', ?)
         ON CONFLICT(sepay_id) DO UPDATE SET
           pay_code = excluded.pay_code,
           amount_vnd = excluded.amount_vnd,
           transfer_content = excluded.transfer_content,
           reference_code = excluded.reference_code,
           gateway = excluded.gateway,
           created_at_ms = excluded.created_at_ms
         WHERE apk_sepay_transactions.status = 'unmatched_pay_code'`,
      )
      .bind(sepayId, normPayCode, safeAmount, safeContent, referenceCode, gateway, nowMs)
      .run();

    return {
      ok: true,
      success: true,
      duplicate: false,
      granted: false,
      channel: 'apk_vip',
      status: 'unmatched_pay_code',
      reason: 'unmatched_pay_code',
      payCode: normPayCode,
      daysGranted: 0,
    };
  }

  if (safeAmount < APK_VIP_PRICE_VND) {
    await d1.batch([
      d1
        .prepare(
          `INSERT INTO apk_sepay_transactions (
             sepay_id, sub_id, pay_code, amount_vnd, days_granted, transfer_content,
             reference_code, gateway, status, created_at_ms
           )
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'underpaid', ?)
           ON CONFLICT(sepay_id) DO UPDATE SET
             sub_id = excluded.sub_id,
             pay_code = excluded.pay_code,
             amount_vnd = excluded.amount_vnd,
             days_granted = 0,
             transfer_content = excluded.transfer_content,
             reference_code = excluded.reference_code,
             gateway = excluded.gateway,
             status = 'underpaid',
             created_at_ms = excluded.created_at_ms
           WHERE apk_sepay_transactions.status = 'unmatched_pay_code'`,
        )
        .bind(
          sepayId,
          targetSub.sub_id,
          targetSub.pay_code,
          safeAmount,
          safeContent,
          referenceCode,
          gateway,
          nowMs,
        ),
      d1
        .prepare(
          `INSERT OR IGNORE INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms)
           VALUES (?, 'apk_vip', ?)`,
        )
        .bind(sepayId, nowMs),
    ]);

    return {
      ok: true,
      success: true,
      duplicate: false,
      granted: false,
      channel: 'apk_vip',
      status: 'underpaid',
      reason: 'underpaid',
      subId: targetSub.sub_id,
      payCode: targetSub.pay_code,
      daysGranted: 0,
    };
  }

  const months = Math.min(APK_VIP_MAX_MONTHS_PER_TX, Math.floor(safeAmount / APK_VIP_PRICE_VND));
  const daysGranted = months * APK_VIP_DAYS_PER_UNIT;
  const addedMs = daysGranted * DAY_MS;

  const txStmt = d1
    .prepare(
      `INSERT INTO apk_sepay_transactions (
         sepay_id, sub_id, pay_code, amount_vnd, days_granted, transfer_content,
         reference_code, gateway, status, created_at_ms
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'credited', ?)
       ON CONFLICT(sepay_id) DO UPDATE SET
         sub_id = excluded.sub_id,
         pay_code = excluded.pay_code,
         amount_vnd = excluded.amount_vnd,
         days_granted = excluded.days_granted,
         transfer_content = excluded.transfer_content,
         reference_code = excluded.reference_code,
         gateway = excluded.gateway,
         status = 'credited',
         created_at_ms = excluded.created_at_ms
       WHERE apk_sepay_transactions.status = 'unmatched_pay_code'`,
    )
    .bind(
      sepayId,
      targetSub.sub_id,
      targetSub.pay_code,
      safeAmount,
      daysGranted,
      safeContent,
      referenceCode,
      gateway,
      nowMs,
    );

  const vipStmt = d1
    .prepare(
      `UPDATE apk_vip_subscriptions
       SET vip_until_ms = MAX(vip_until_ms, ?) + ?,
           total_paid_vnd = total_paid_vnd + ?,
           updated_at_ms = ?
       WHERE sub_id = ? AND changes() > 0`,
    )
    .bind(nowMs, addedMs, safeAmount, nowMs, targetSub.sub_id);

  const lockStmt = d1
    .prepare(
      `INSERT INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms)
       VALUES (?, 'apk_vip', ?)`,
    )
    .bind(sepayId, nowMs);

  let batchRes;
  try {
    batchRes = await d1.batch([txStmt, vipStmt, lockStmt]);
  } catch (batchErr) {
    if (/UNIQUE/i.test(String(batchErr?.message || batchErr))) {
      const latestSub = await d1
        .prepare('SELECT vip_until_ms FROM apk_vip_subscriptions WHERE sub_id = ? LIMIT 1')
        .bind(targetSub.sub_id)
        .first();
      return {
        ok: true,
        success: true,
        duplicate: true,
        granted: false,
        channel: 'apk_vip',
        status: 'credited',
        subId: targetSub.sub_id,
        payCode: targetSub.pay_code,
        daysGranted,
        vipUntilMs: Number(latestSub?.vip_until_ms || 0),
      };
    }
    throw batchErr;
  }

  const txChanges = Number(batchRes?.[0]?.meta?.changes ?? 0);
  const updatedSub = await d1
    .prepare('SELECT vip_until_ms FROM apk_vip_subscriptions WHERE sub_id = ? LIMIT 1')
    .bind(targetSub.sub_id)
    .first();
  const finalVipUntilMs = Number(
    updatedSub?.vip_until_ms || Math.max(Number(targetSub.vip_until_ms || 0), nowMs) + addedMs,
  );

  if (txChanges === 0) {
    return {
      ok: true,
      success: true,
      duplicate: true,
      granted: false,
      channel: 'apk_vip',
      status: 'credited',
      subId: targetSub.sub_id,
      payCode: targetSub.pay_code,
      daysGranted,
      vipUntilMs: finalVipUntilMs,
    };
  }

  return {
    ok: true,
    success: true,
    duplicate: false,
    granted: true,
    channel: 'apk_vip',
    status: 'credited',
    subId: targetSub.sub_id,
    payCode: targetSub.pay_code,
    daysGranted,
    vipUntilMs: finalVipUntilMs,
  };
}

/**
 * Fallback SePay webhook processor used by `POST /api/sepay/webhook` (`worker.mjs`)
 * when an incoming transfer carries an Android APK VIP `DCV\d{6}` code.
 */
export async function processApkVipSepayWebhookPayload(d1, payload, env, nowMs = Date.now()) {
  const allowedAccounts = [env?.VIETQR_ACCOUNT_NO, env?.SEPAY_ACCOUNT_NUMBER]
    .map((v) => normalizeSepayBankAccount(v))
    .filter((a) => a.length >= 6);

  if (allowedAccounts.length === 0) {
    const err = new Error('Beneficiary bank account is not configured on server.');
    err.statusCode = 503;
    throw err;
  }

  const sepayId = buildCanonicalSepayTxKey(payload);
  if (!sepayId) {
    const err = new Error('Missing or invalid SePay transaction id.');
    err.statusCode = 400;
    throw err;
  }

  const transferType = String(payload?.transferType || 'in').trim().toLowerCase();
  if (transferType && transferType !== 'in') {
    return {
      ok: true,
      success: true,
      ignored: true,
      status: 'ignored_out',
      reason: 'not_incoming_transfer',
    };
  }

  const normAcct = normalizeSepayBankAccount(payload?.accountNumber);
  const normSubAcct = normalizeSepayBankAccount(payload?.subAccount);
  if (!allowedAccounts.includes(normAcct) && !allowedAccounts.includes(normSubAcct)) {
    return {
      ok: true,
      success: true,
      granted: false,
      status: 'account_mismatch',
      reason: 'account_mismatch',
    };
  }

  if (hasConflictingDualSepayMemos(payload)) {
    return {
      ok: true,
      success: true,
      granted: false,
      status: 'ambiguous_dual_memo',
      reason: 'ambiguous_dual_memo',
    };
  }

  const payCode = extractApkVipPayCodeFromSepay(payload);
  if (!payCode) {
    return {
      ok: true,
      success: true,
      granted: false,
      status: 'unmatched_pay_code',
      reason: 'unmatched_pay_code',
    };
  }

  const amountVnd = Math.floor(Number(payload?.transferAmount ?? payload?.amount ?? 0) || 0);
  const combinedContent = [payload?.code, payload?.content, payload?.description]
    .filter(Boolean)
    .map((v) => String(v))
    .join(' ')
    .trim()
    .slice(0, 320);
  const rawRefCode =
    payload?.referenceCode !== undefined && payload?.referenceCode !== null
      ? String(payload.referenceCode).trim()
      : '';
  const referenceCode = rawRefCode ? rawRefCode.slice(0, 80) : null;
  const gateway = payload?.gateway ? String(payload.gateway).trim().slice(0, 48) : null;

  return handleApkVipSepayTransfer(
    d1,
    { sepayId, amountVnd, combinedContent, referenceCode, gateway, payCode },
    env,
    nowMs,
  );
}

/**
 * HTTP Router for `/api/ext/apk-vip/*` endpoints (`init`, `qr.png`, `recover`).
 */
export async function handleApkVipApiRequest(
  request,
  env,
  url,
  clientIp = '0.0.0.0',
  nowMs = Date.now(),
) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...SECURITY_HEADERS,
        ...buildApkCorsHeaders(request),
      },
    });
  }

  const d1 = env?.DB || env?.duckchess_db || null;
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  try {
    // 1. GET /api/ext/apk-vip/qr.png?code=DCV123456
    if (pathname === '/api/ext/apk-vip/qr.png') {
      if (method !== 'GET') {
        return apkJsonResponse(request, { ok: false, error: 'Method Not Allowed' }, 405, {
          Allow: 'GET, OPTIONS',
        });
      }
      enforceMemoryRateLimit(`apk_qr:${clientIp}`, 45, 60_000);
      const rawCode = String(url.searchParams.get('code') || '').trim();
      if (!PAY_CODE_STRICT_RE.test(rawCode)) {
        return apkJsonResponse(
          request,
          { ok: false, error: 'Mã thanh toán không hợp lệ (cần định dạng DCV123456).' },
          400,
        );
      }
      const payCode = rawCode.toUpperCase();
      const bank = buildApkVipBankInfo(payCode, url.origin, env);
      if (!bank.accountNo) {
        return apkJsonResponse(
          request,
          { ok: false, error: 'Máy chủ chưa cấu hình tài khoản nhận VietQR.' },
          503,
        );
      }
      const upstreamUrl = buildVietQrUpstreamPngUrl(bank, payCode);
      const pngBytes = await fetchVietQrPngBytesWithTimeout(upstreamUrl, 6000);
      if (!pngBytes) {
        return apkJsonResponse(
          request,
          { ok: false, error: 'Không thể tải ảnh VietQR lúc này. Vui lòng chuyển khoản thủ công theo mã.' },
          502,
        );
      }

      const headers = new Headers();
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        headers.set(k, v);
      }
      for (const [k, v] of Object.entries(buildApkCorsHeaders(request))) {
        headers.set(k, v);
      }
      headers.set('Content-Type', 'image/png');
      headers.set('Content-Length', String(pngBytes.byteLength));
      headers.set('Cache-Control', 'public, max-age=86400');
      return new Response(pngBytes, { status: 200, headers });
    }

    if (!d1) {
      return apkJsonResponse(request, { ok: false, error: 'Database unavailable.' }, 503);
    }

    // 2. POST /api/ext/apk-vip/init
    if (pathname === '/api/ext/apk-vip/init') {
      if (method !== 'POST') {
        return apkJsonResponse(request, { ok: false, error: 'Method Not Allowed' }, 405, {
          Allow: 'POST, OPTIONS',
        });
      }
      enforceMemoryRateLimit(`apk_init:${clientIp}`, 60, 60_000);
      const body = await readApkJson(request, 4096);
      const { deviceIdHash, deviceToken } = validateDeviceCredentials(body);
      const includeQr = body?.includeQr === true;

      await ensureApkVipSchema(d1);
      const deviceTokenHash = await sha256Hex(deviceToken);

      let row = await d1
        .prepare('SELECT * FROM apk_vip_subscriptions WHERE active_device_hash = ? LIMIT 1')
        .bind(deviceIdHash)
        .first();

      if (row) {
        if (!timingSafeEqualText(deviceTokenHash, String(row.device_token_hash || ''))) {
          return apkJsonResponse(
            request,
            {
              ok: false,
              code: 'DEVICE_TOKEN_MISMATCH',
              error:
                'Khóa xác thực thiết bị không khớp. Nếu bạn vừa cài lại ứng dụng, hãy nhập Mã Khôi Phục VIP.',
            },
            403,
          );
        }
      } else {
        const allocated = await allocateNewApkSubscription(
          d1,
          deviceIdHash,
          deviceTokenHash,
          nowMs,
        );
        row = allocated.row;
        if (
          allocated.concurrentExisting &&
          !timingSafeEqualText(deviceTokenHash, String(row.device_token_hash || ''))
        ) {
          return apkJsonResponse(
            request,
            {
              ok: false,
              code: 'DEVICE_TOKEN_MISMATCH',
              error: 'Khóa xác thực thiết bị không khớp.',
            },
            403,
          );
        }
      }

      const responsePayload = await buildSignedApkVipResponsePayload({
        row,
        deviceIdHash,
        origin: url.origin,
        env,
        nowMs,
        includeQr,
      });
      return apkJsonResponse(request, responsePayload, 200);
    }

    // 3. POST /api/ext/apk-vip/recover
    if (pathname === '/api/ext/apk-vip/recover') {
      if (method !== 'POST') {
        return apkJsonResponse(request, { ok: false, error: 'Method Not Allowed' }, 405, {
          Allow: 'POST, OPTIONS',
        });
      }
      enforceMemoryRateLimit(`apk_recover:${clientIp}`, 25, 60_000);
      const body = await readApkJson(request, 4096);
      const { deviceIdHash, deviceToken } = validateDeviceCredentials(body);
      const parsedCode = parseNormalizedApkRecoveryCode(body?.recoveryCode);
      if (!parsedCode) {
        return apkJsonResponse(
          request,
          {
            ok: false,
            code: 'INVALID_RECOVERY_FORMAT',
            error: 'Mã khôi phục VIP không đúng định dạng (ví dụ: DCV-123456-ABCD).',
          },
          400,
        );
      }

      await ensureApkVipSchema(d1);
      const ipHash = await hashClientIdentifier(clientIp || '0.0.0.0');
      const bucketKey = `ip_code:${ipHash}:${parsedCode.payCode}`;

      // Fail-closed 429 check before verifying recovery code
      await checkRecoverBruteForceBucket(d1, bucketKey, nowMs);

      const targetRow = await d1
        .prepare('SELECT * FROM apk_vip_subscriptions WHERE pay_code = ? LIMIT 1')
        .bind(parsedCode.payCode)
        .first();

      if (!targetRow) {
        // Dummy HMAC derivation to keep constant response timing against payCode enumeration
        await deriveApkRecoverySuffix('apk_nonexistent_probe', 1, env);
        await recordRecoverAttemptFailure(d1, bucketKey, nowMs);
        return apkJsonResponse(
          request,
          {
            ok: false,
            code: 'INVALID_RECOVERY_CODE',
            error: 'Mã khôi phục VIP không chính xác.',
          },
          403,
        );
      }

      const expectedSuffix = await deriveApkRecoverySuffix(
        targetRow.sub_id,
        targetRow.pin_epoch,
        env,
      );
      if (!timingSafeEqualText(parsedCode.suffix, expectedSuffix)) {
        await recordRecoverAttemptFailure(d1, bucketKey, nowMs);
        return apkJsonResponse(
          request,
          {
            ok: false,
            code: 'INVALID_RECOVERY_CODE',
            error: 'Mã khôi phục VIP không chính xác.',
          },
          403,
        );
      }

      const newDeviceTokenHash = await sha256Hex(deviceToken);
      let updatedRow = targetRow;

      if (String(targetRow.active_device_hash) === deviceIdHash) {
        // Same physical Android device (e.g. app reinstall wiped local deviceToken): refresh token without consuming a device transfer slot
        await d1.batch([
          d1
            .prepare(
              `UPDATE apk_vip_subscriptions
               SET device_token_hash = ?, updated_at_ms = ?
               WHERE sub_id = ?`,
            )
            .bind(newDeviceTokenHash, nowMs, targetRow.sub_id),
          d1.prepare('DELETE FROM apk_recover_attempts WHERE bucket_key = ?').bind(bucketKey),
        ]);
        updatedRow = {
          ...targetRow,
          device_token_hash: newDeviceTokenHash,
          updated_at_ms: nowMs,
        };
      } else {
        // Cross-device transfer: enforce rolling 30-day max 2 devices limit
        const prevWindowStart = Number(targetRow.rebind_window_start_ms || 0);
        const withinWindow =
          prevWindowStart > 0 && nowMs - prevWindowStart < APK_REBIND_WINDOW_MS;
        const currentRebinds = withinWindow ? Number(targetRow.rebind_count_30d || 0) : 0;

        if (currentRebinds >= APK_REBIND_MAX_PER_WINDOW) {
          return apkJsonResponse(
            request,
            {
              ok: false,
              code: 'REBIND_LIMIT_EXCEEDED',
              error: 'Mã VIP đã chuyển tối đa 2 thiết bị trong 30 ngày',
            },
            429,
          );
        }

        const nextWindowStart = withinWindow ? prevWindowStart : nowMs;
        const nextRebindCount = currentRebinds + 1;

        // Check if target `deviceIdHash` already owns an unpaid shell (or another active subscription)
        const existingOnTargetDevice = await d1
          .prepare(
            'SELECT * FROM apk_vip_subscriptions WHERE active_device_hash = ? AND sub_id != ? LIMIT 1',
          )
          .bind(deviceIdHash, targetRow.sub_id)
          .first();

        const mergedVipUntilMs = Math.max(
          Number(targetRow.vip_until_ms || 0),
          Number(existingOnTargetDevice?.vip_until_ms || 0),
        );
        const mergedTotalPaidVnd =
          Number(targetRow.total_paid_vnd || 0) +
          Number(existingOnTargetDevice?.total_paid_vnd || 0);

        const stmts = [];
        if (existingOnTargetDevice) {
          stmts.push(
            d1
              .prepare('DELETE FROM apk_vip_subscriptions WHERE sub_id = ?')
              .bind(existingOnTargetDevice.sub_id),
          );
        }
        stmts.push(
          d1
            .prepare(
              `UPDATE apk_vip_subscriptions
               SET active_device_hash = ?,
                   device_token_hash = ?,
                   vip_until_ms = ?,
                   total_paid_vnd = ?,
                   rebind_count_30d = ?,
                   rebind_window_start_ms = ?,
                   updated_at_ms = ?
               WHERE sub_id = ?`,
            )
            .bind(
              deviceIdHash,
              newDeviceTokenHash,
              mergedVipUntilMs,
              mergedTotalPaidVnd,
              nextRebindCount,
              nextWindowStart,
              nowMs,
              targetRow.sub_id,
            ),
          d1.prepare('DELETE FROM apk_recover_attempts WHERE bucket_key = ?').bind(bucketKey),
        );

        await d1.batch(stmts);
        updatedRow = {
          ...targetRow,
          active_device_hash: deviceIdHash,
          device_token_hash: newDeviceTokenHash,
          vip_until_ms: mergedVipUntilMs,
          total_paid_vnd: mergedTotalPaidVnd,
          rebind_count_30d: nextRebindCount,
          rebind_window_start_ms: nextWindowStart,
          updated_at_ms: nowMs,
        };
      }

      const responsePayload = await buildSignedApkVipResponsePayload({
        row: updatedRow,
        deviceIdHash,
        origin: url.origin,
        env,
        nowMs,
        includeQr: false,
      });
      return apkJsonResponse(request, responsePayload, 200);
    }

    return apkJsonResponse(request, { ok: false, error: 'Endpoint không tồn tại.' }, 404);
  } catch (err) {
    const isInternalDbErr = /\b(?:D1_ERROR|D1_EXEC_ERROR|SQLITE_[A-Z_]+)\b/i.test(
      String(err?.message || ''),
    );
    const status =
      Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : isInternalDbErr
          ? 500
          : 400;
    const extraHeaders = err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
    return apkJsonResponse(
      request,
      {
        ok: false,
        ...(err?.code ? { code: String(err.code) } : {}),
        error: toSafePublicErrorMessage(err, 'Yêu cầu không hợp lệ.'),
      },
      status,
      extraHeaders,
    );
  }
}
