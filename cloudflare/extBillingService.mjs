/**
 * DuckChess Universal Extension & iOS Safari Userscript Backend Service (Cloudflare Workers + D1).
 *
 * Features:
 * 1. Google OAuth 2.0 Sign-In (Authorization Code flow + GIS ID Token verification) + DuckChess Account Sync
 * 2. Cross-Browser / iOS Safari IP-Bound PKCE One-Time Auth Handoff Polling (`POST /api/ext/auth/poll`)
 * 3. Daily 5-Game Free Quota (`00:00 UTC+7` reset, idempotent per `(user_id, date_vn, game_hash)` with 45m idle TTL, 3h cap & monotonic ply)
 * 4. Automatic `20.000đ / 30 ngày` VietQR Generator + Fail-Closed Atomic Constant-Time SePay Webhook (`/api/ext/webhook/sepay`)
 */

import { createCloudflareD1Service } from './d1Service.mjs';
import {
  ALLOWED_POSTMESSAGE_ORIGINS,
  EXT_AUTH_POPUP_JS,
  renderExtAuthPopupHtml,
  renderExtAuthSuccessHtml,
  renderExtPolarReturnHtml,
  resolveExtAuthLang,
  sanitizeOpenerOrigin,
} from './extAuthHtml.mjs';
import {
  enforceMemoryRateLimit,
  extractSessionTokenFromHeaders,
  hashClientIdentifier,
  isHttpsRequest,
  parseCookieHeader,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from './securityGuard.mjs';
import {
  extractApkVipPayCodeFromSepay,
  handleApkVipApiRequest,
  handleApkVipSepayTransfer,
} from './apkVipService.mjs';
import { hasConflictingDualSepayMemos } from './sepayHelper.mjs';

export const FREE_DAILY_GAME_LIMIT = 5;
export const CONSUME_MIN_PLY = 4;
export const MAX_DAILY_PREVIEW_HITS = 60;
export const MAX_SAME_HASH_PREVIEW_REPEATS = 8;
export const SAME_HASH_PREVIEW_TTL_MS = 3 * 60_000; // 3 minutes anti-replay window per static preview gameHash
export const GAME_HASH_IDLE_TTL_MS = 45 * 60_000; // 45 minutes idle timeout since last activity
export const GAME_HASH_TTL_MS = GAME_HASH_IDLE_TTL_MS;
export const GAME_HASH_MAX_LIFETIME_MS = 3 * 3600_000; // 3 hours absolute ceiling per gameHash
export const DEFAULT_VIP_PRICE_VND = 20_000;
export const POLAR_VIP_PRICE_CENTS = 399;
export const POLAR_VIP_PRICE_DISPLAY = '$3.99';
export const VIP_DAYS_PER_MONTH = 30;
const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;
const HANDOFF_TTL_MS = 3 * 60_000; // 3 minutes
const OAUTH_NONCE_COOKIE = 'dc_ext_oauth';
export const HANDOFF_INIT_COOKIE = 'dc_ext_hinit';
export const HANDOFF_CHALLENGE_RE = /^[0-9a-f]{64}$/i;
const GAME_HASH_RE = /^[a-zA-Z0-9_:-]{8,80}$/;

export const ALLOWED_HANDOFF_REFERER_ORIGINS = new Set([
  'https://www.chess.com',
  'https://chess.com',
  'https://lichess.org',
  'https://duckchess.chesstutor.workers.dev',
  'https://accounts.google.com',
]);

const extTablesBooted = new WeakSet();

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function randomHex(byteLen = 16) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function sha256Hex(input) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(input ?? '')),
  );
  return bytesToHex(new Uint8Array(digest));
}

function base64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(b64url) {
  const padded = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function constantTimeSecretEquals(a, b) {
  const strA = String(a ?? '');
  const strB = String(b ?? '');
  if (!strA || !strB) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(strA)),
    crypto.subtle.digest('SHA-256', enc.encode(strB)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = strA.length === strB.length ? 0 : 1;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Derives a dedicated HMAC-SHA256 CryptoKey for OAuth state signing.
 * Prefers `env.OAUTH_STATE_HMAC_SECRET` (>= 16 chars), or derives a domain-separated key via
 * HKDF-SHA256 (`salt: 'duckchess-oauth-v1'`, `info: 'ext-google-oauth-state'`) from
 * `env.VOICE_GRANT_HMAC_SECRET` / `env.GOOGLE_CLIENT_SECRET` (>= 16 chars).
 * Fails closed with HTTP 503 if no sufficient secret is configured (zero hardcoded fallback).
 */
export async function deriveOAuthStateHmacKey(env) {
  const enc = new TextEncoder();
  const dedicated = String(env?.OAUTH_STATE_HMAC_SECRET || '').trim();
  if (dedicated.length >= 16) {
    return crypto.subtle.importKey(
      'raw',
      enc.encode(dedicated),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
  }

  const baseSecret =
    [env?.VOICE_GRANT_HMAC_SECRET, env?.GOOGLE_CLIENT_SECRET]
      .map((v) => String(v || '').trim())
      .find((s) => s.length >= 16) || '';

  if (!baseSecret) {
    const err = new Error('Máy chủ chưa cấu hình khóa ký bảo mật OAuth State.');
    err.statusCode = 503;
    throw err;
  }

  const ikm = await crypto.subtle.importKey('raw', enc.encode(baseSecret), 'HKDF', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: enc.encode('duckchess-oauth-v1'),
      info: enc.encode('ext-google-oauth-state'),
    },
    ikm,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign'],
  );
}

async function signOAuthStateHex(message, env) {
  const hmacKey = await deriveOAuthStateHmacKey(env);
  const sig = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Mitigates Link-Click Handoff Fixation:
 * Strips `?handoff=<challenge>` to `''` if `Referer` is present and its origin is not an allowed
 * chess/DuckChess/Google OAuth origin (or localhost during local testing).
 */
export function sanitizeHandoffChallengeForRequest(rawHandoff, request) {
  const clean = String(rawHandoff || '').trim().toLowerCase();
  if (!HANDOFF_CHALLENGE_RE.test(clean)) return '';
  const referer = String(request?.headers?.get?.('referer') || '').trim();
  if (referer) {
    let refOrigin = '';
    try {
      refOrigin = new URL(referer).origin;
    } catch {
      return '';
    }
    const isLocalhost = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(refOrigin);
    if (!ALLOWED_HANDOFF_REFERER_ORIGINS.has(refOrigin) && !isLocalhost) {
      return '';
    }
  }
  return clean;
}

export function getVietnamDayWindow(nowMs = Date.now()) {
  const shifted = nowMs + VN_OFFSET_MS;
  const dateVn = new Date(shifted).toISOString().slice(0, 10);
  const nextVnMidnightUtcMs = (Math.floor(shifted / DAY_MS) + 1) * DAY_MS - VN_OFFSET_MS;
  return { dateVn, nextResetAtMs: nextVnMidnightUtcMs };
}

export async function ensureExtensionTables(d1) {
  if (!d1 || extTablesBooted.has(d1)) return;
  await d1.batch([
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS google_identities (
         google_sub TEXT PRIMARY KEY,
         user_id TEXT NOT NULL UNIQUE,
         email TEXT NOT NULL COLLATE NOCASE,
         picture_url TEXT,
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL,
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS ext_auth_handoffs (
         handoff_id TEXT PRIMARY KEY,
         session_token TEXT NOT NULL,
         user_id TEXT NOT NULL,
         ip_hash TEXT NOT NULL DEFAULT '',
         expires_at_ms INTEGER NOT NULL,
         created_at_ms INTEGER NOT NULL,
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS vip_subscriptions (
         user_id TEXT PRIMARY KEY,
         vip_until_ms INTEGER NOT NULL DEFAULT 0,
         plan_code TEXT NOT NULL DEFAULT 'monthly_20k',
         total_paid_vnd INTEGER NOT NULL DEFAULT 0,
         updated_at TEXT NOT NULL,
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS ext_daily_games (
         user_id TEXT NOT NULL,
         date_vn TEXT NOT NULL,
         game_hash TEXT NOT NULL,
         site TEXT NOT NULL,
         ply_at_consume INTEGER NOT NULL DEFAULT 4,
         last_ply INTEGER NOT NULL DEFAULT 4,
         ip_hash TEXT NOT NULL DEFAULT '',
         created_at_ms INTEGER NOT NULL,
         updated_at_ms INTEGER NOT NULL DEFAULT 0,
         PRIMARY KEY (user_id, date_vn, game_hash),
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS ext_daily_previews (
         user_id TEXT NOT NULL,
         date_vn TEXT NOT NULL,
         preview_hits INTEGER NOT NULL DEFAULT 0,
         last_game_hash TEXT NOT NULL DEFAULT '',
         same_hash_hits INTEGER NOT NULL DEFAULT 1,
         updated_at_ms INTEGER NOT NULL,
         PRIMARY KEY (user_id, date_vn),
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS ext_daily_ip_previews (
         ip_hash TEXT NOT NULL,
         date_vn TEXT NOT NULL,
         preview_hits INTEGER NOT NULL DEFAULT 0,
         last_game_hash TEXT NOT NULL DEFAULT '',
         same_hash_hits INTEGER NOT NULL DEFAULT 1,
         updated_at_ms INTEGER NOT NULL,
         PRIMARY KEY (ip_hash, date_vn)
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS sepay_transactions (
         sepay_id TEXT PRIMARY KEY,
         user_id TEXT,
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
      `CREATE TABLE IF NOT EXISTS sepay_processed_tx (
         sepay_tx_id TEXT PRIMARY KEY,
         channel TEXT NOT NULL,
         created_at_ms INTEGER NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS polar_transactions (
         polar_order_id TEXT PRIMARY KEY,
         polar_subscription_id TEXT,
         polar_checkout_id TEXT,
         user_id TEXT,
         amount_cents INTEGER NOT NULL,
         currency TEXT NOT NULL DEFAULT 'usd',
         days_granted INTEGER NOT NULL DEFAULT 0,
         status TEXT NOT NULL,
         created_at_ms INTEGER NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_polar_tx_user ON polar_transactions(user_id, created_at_ms)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_ext_daily_games_user_date ON ext_daily_games(user_id, date_vn)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_ext_daily_games_created ON ext_daily_games(created_at_ms)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_ext_daily_previews_updated ON ext_daily_previews(updated_at_ms)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_ext_daily_ip_previews_updated ON ext_daily_ip_previews(updated_at_ms)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS idx_ext_auth_handoffs_exp ON ext_auth_handoffs(expires_at_ms)`,
    ),
  ]);

  // Safe column inspection & upgrade if tables pre-existed from earlier migrations
  try {
    const gameInfo = await d1.prepare('PRAGMA table_info(ext_daily_games)').all();
    const gameCols = new Set(
      (gameInfo?.results || []).map((c) => String(c?.name || '').toLowerCase()),
    );
    if (!gameCols.has('last_ply')) {
      await d1
        .prepare('ALTER TABLE ext_daily_games ADD COLUMN last_ply INTEGER NOT NULL DEFAULT 4')
        .run();
    }
    if (!gameCols.has('updated_at_ms')) {
      await d1
        .prepare('ALTER TABLE ext_daily_games ADD COLUMN updated_at_ms INTEGER NOT NULL DEFAULT 0')
        .run();
    }
    if (!gameCols.has('ip_hash')) {
      await d1
        .prepare("ALTER TABLE ext_daily_games ADD COLUMN ip_hash TEXT NOT NULL DEFAULT ''")
        .run();
    }
    await d1
      .prepare(
        'CREATE INDEX IF NOT EXISTS idx_ext_daily_games_ip_date ON ext_daily_games(ip_hash, date_vn)',
      )
      .run();
  } catch {
    // Already up-to-date
  }

  try {
    const handoffInfo = await d1.prepare('PRAGMA table_info(ext_auth_handoffs)').all();
    const handoffCols = new Set(
      (handoffInfo?.results || []).map((c) => String(c?.name || '').toLowerCase()),
    );
    if (!handoffCols.has('ip_hash')) {
      await d1
        .prepare("ALTER TABLE ext_auth_handoffs ADD COLUMN ip_hash TEXT NOT NULL DEFAULT ''")
        .run();
    }
  } catch {
    // Already up-to-date
  }

  try {
    const previewInfo = await d1.prepare('PRAGMA table_info(ext_daily_previews)').all();
    const previewCols = new Set(
      (previewInfo?.results || []).map((c) => String(c?.name || '').toLowerCase()),
    );
    if (!previewCols.has('last_game_hash')) {
      await d1
        .prepare(
          "ALTER TABLE ext_daily_previews ADD COLUMN last_game_hash TEXT NOT NULL DEFAULT ''",
        )
        .run()
        .catch(() => {});
    }
    if (!previewCols.has('same_hash_hits')) {
      await d1
        .prepare(
          'ALTER TABLE ext_daily_previews ADD COLUMN same_hash_hits INTEGER NOT NULL DEFAULT 1',
        )
        .run()
        .catch(() => {});
    }
  } catch {
    // Already up-to-date
  }

  extTablesBooted.add(d1);
}

export function buildExtCorsHeaders(request) {
  const origin = String(request.headers.get('origin') || '').trim();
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

function extJsonResponse(request, payload, status = 200, extraHeaders = {}) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  for (const [k, v] of Object.entries(buildExtCorsHeaders(request))) {
    headers.set(k, v);
  }
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (v !== undefined && v !== null) headers.set(k, String(v));
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function extHtmlResponse(html, status = 200, setCookies = [], options = {}) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  // Strict no-referrer on OAuth popup & callback HTML so `?handoff=` / `?code=&state=` never leak
  headers.set('Referrer-Policy', 'no-referrer');
  // Allow window.opener.postMessage back to the opening Chess.com / Lichess tab
  headers.set('Cross-Origin-Opener-Policy', 'unsafe-none');
  headers.set(
    'Content-Security-Policy',
    options?.strictSelfOnlyCsp
      ? "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; form-action 'self'"
      : "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' https://accounts.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://accounts.google.com; frame-src https://accounts.google.com; form-action 'self' https://accounts.google.com",
  );
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const c of setCookies) {
    if (c) headers.append('Set-Cookie', c);
  }
  return new Response(html, { status, headers });
}

async function readExtJson(request, maxBytes = 16_384) {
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
      throw new Error('Root must be object');
    }
    return parsed;
  } catch {
    const err = new Error('Dữ liệu JSON không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
}

export function assertVerifiedExtensionUser(user) {
  if (!user || (user.provider !== 'google' && user.provider !== 'password')) {
    const err = new Error(
      'Tài khoản khách không áp dụng trên Extension. Vui lòng đăng nhập Google hoặc tài khoản DuckChess có mật khẩu.',
    );
    err.statusCode = 403;
    throw err;
  }
}

/**
 * Extracts Bearer token ONLY (ignores cookies on cross-origin `/api/ext/*` mutations to prevent CSRF)
 * and enforces verified (`google` | `password`) account provider.
 */
async function requireBearerExtUser(request, db) {
  const extracted = extractSessionTokenFromHeaders((h) =>
    h.toLowerCase() === 'cookie' ? null : request.headers.get(h),
  );
  const user = extracted.token ? await db.getUserBySessionToken(extracted.token) : null;
  if (!user) {
    const err = new Error('Vui lòng đăng nhập tài khoản để sử dụng gợi ý nước đi.');
    err.statusCode = 401;
    throw err;
  }
  assertVerifiedExtensionUser(user);
  return { token: extracted.token, user };
}

export function formatUserTransferCode(publicCode) {
  const raw = String(publicCode || '').trim().toUpperCase();
  const digitsMatch = /(\d{5,8})/.exec(raw);
  if (digitsMatch) {
    return `DUCK${digitsMatch[1]}`;
  }
  const clean = raw.replace(/[^A-Z0-9]/g, '').slice(0, 14);
  return clean.startsWith('DUCK') ? clean : `DUCK${clean}`;
}

export function resolveVipPriceVnd(env) {
  const n = Number(env?.VIP_PRICE_VND || DEFAULT_VIP_PRICE_VND);
  return Number.isFinite(n) && n >= 2000 ? Math.round(n) : DEFAULT_VIP_PRICE_VND;
}

export function buildVietQrInfo(user, env) {
  const bankId = String(env?.VIETQR_BANK_ID || '').trim();
  const accountNo = String(env?.VIETQR_ACCOUNT_NO || '').trim();
  const accountName = String(env?.VIETQR_ACCOUNT_NAME || '').trim();
  const amountVnd = resolveVipPriceVnd(env);
  const transferContent = formatUserTransferCode(user.publicCode);
  const configured = Boolean(bankId && accountNo);

  const qrImageUrl = configured
    ? `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?amount=${amountVnd}&addInfo=${encodeURIComponent(transferContent)}${accountName ? `&accountName=${encodeURIComponent(accountName)}` : ''}`
    : null;

  return {
    configured,
    amountVnd,
    durationDays: VIP_DAYS_PER_MONTH,
    bankId: bankId || null,
    accountNo: accountNo || null,
    accountName: accountName || null,
    transferContent,
    qrImageUrl,
  };
}

export function resolvePolarVipMinCents(env) {
  if (String(env?.POLAR_ALLOW_ZERO_ORDER || '').trim().toLowerCase() === 'true') {
    return 0;
  }
  const rawMin = String(env?.POLAR_MIN_PRICE_CENTS ?? '').trim();
  if (rawMin !== '') {
    const parsed = Number(rawMin);
    if (Number.isInteger(parsed) && parsed >= 100) {
      return parsed;
    }
  }
  return POLAR_VIP_PRICE_CENTS;
}

export function isAllowedPolarCheckoutUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  return host === 'polar.sh' || host.endsWith('.polar.sh');
}

export function buildPolarPaymentInfo(env) {
  const productId = String(env?.POLAR_PRODUCT_ID || '').trim();
  const accessToken = String(env?.POLAR_ACCESS_TOKEN || '').trim();

  return {
    configured: Boolean(productId && accessToken),
    provider: 'polar',
    productId: productId || null,
    priceCents: POLAR_VIP_PRICE_CENTS,
    priceDisplay: POLAR_VIP_PRICE_DISPLAY,
    currency: 'USD',
    interval: 'month',
    durationDays: VIP_DAYS_PER_MONTH,
    checkoutPath: '/api/ext/billing/polar/checkout',
    verifyPath: '/api/ext/billing/polar/verify',
    fallbackCheckoutUrl: null,
  };
}

export function extractRequestGeoHint(request) {
  return {
    country: String(request?.cf?.country || request?.headers?.get?.('cf-ipcountry') || '')
      .trim()
      .toUpperCase(),
    acceptLang: String(request?.headers?.get?.('accept-language') || ''),
  };
}

export function resolveRecommendedPaymentProvider(intlPayment, geoHint = null) {
  const country = String(geoHint?.country || '').trim().toUpperCase();
  const acceptLang = String(geoHint?.acceptLang || '').trim().toLowerCase();
  if (country === 'VN' || (!country && acceptLang.startsWith('vi'))) {
    return 'vietqr';
  }
  if (intlPayment?.configured) {
    return 'polar';
  }
  return 'vietqr';
}

async function resolveQuotaIpHash(clientIp) {
  const raw = String(clientIp || '').trim();
  if (!raw || raw === '0.0.0.0') return '';
  return hashClientIdentifier(raw);
}

export async function getQuotaStatusForUser(
  d1,
  user,
  env,
  nowMs = Date.now(),
  clientIp = '',
  geoHint = null,
) {
  assertVerifiedExtensionUser(user);
  await ensureExtensionTables(d1);
  const { dateVn, nextResetAtMs } = getVietnamDayWindow(nowMs);
  const ipHash = await resolveQuotaIpHash(clientIp);

  const stmts = [
    d1
      .prepare('SELECT vip_until_ms, plan_code FROM vip_subscriptions WHERE user_id = ? LIMIT 1')
      .bind(user.id),
    d1
      .prepare('SELECT email, picture_url FROM google_identities WHERE user_id = ? LIMIT 1')
      .bind(user.id),
    d1
      .prepare(
        'SELECT COUNT(*) AS cnt FROM ext_daily_games WHERE user_id = ? AND date_vn = ?',
      )
      .bind(user.id, dateVn),
  ];
  if (ipHash) {
    stmts.push(
      d1
        .prepare(
          'SELECT COUNT(*) AS cnt FROM ext_daily_games WHERE ip_hash = ? AND date_vn = ?',
        )
        .bind(ipHash, dateVn),
    );
  }

  const [vipRow, googleRow, usedRow, ipUsedRow] = await d1.batch(stmts);

  const vipData = vipRow?.results?.[0] || null;
  const gData = googleRow?.results?.[0] || null;
  const uData = usedRow?.results?.[0] || null;
  const ipData = ipUsedRow?.results?.[0] || null;

  const vipUntilMs = Number(vipData?.vip_until_ms || 0);
  const isVip = vipUntilMs > nowMs;
  const vipDaysLeft = isVip ? Math.max(1, Math.ceil((vipUntilMs - nowMs) / DAY_MS)) : 0;
  const userGamesUsedToday = Number(uData?.cnt || 0);
  const ipGamesUsedToday = ipHash ? Number(ipData?.cnt || 0) : 0;
  const gamesUsedToday = isVip
    ? userGamesUsedToday
    : Math.min(FREE_DAILY_GAME_LIMIT, Math.max(userGamesUsedToday, ipGamesUsedToday));
  const gamesLeftToday = isVip ? 9999 : Math.max(0, FREE_DAILY_GAME_LIMIT - gamesUsedToday);

  const intlPayment = buildPolarPaymentInfo(env);
  const recommendedPaymentProvider = resolveRecommendedPaymentProvider(intlPayment, geoHint);

  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      publicCode: user.publicCode,
      provider: user.provider,
      email: user.email || gData?.email || null,
      pictureUrl: user.pictureUrl || gData?.picture_url || null,
    },
    isVip,
    vipUntilMs,
    vipDaysLeft,
    dailyLimit: FREE_DAILY_GAME_LIMIT,
    gamesUsedToday,
    gamesLeftToday,
    dateVn,
    nextResetAtMs,
    payment: buildVietQrInfo(user, env),
    intlPayment,
    recommendedPaymentProvider,
  };
}

export async function consumeDailyGameForUser(
  d1,
  user,
  payload,
  env,
  nowMs = Date.now(),
  clientIp = '',
  geoHint = null,
) {
  assertVerifiedExtensionUser(user);
  await ensureExtensionTables(d1);
  const gameHash = String(payload?.gameHash || '').trim();
  if (!GAME_HASH_RE.test(gameHash)) {
    const err = new Error('Mã định danh ván cờ (gameHash) không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  const site = payload?.site === 'lichess' ? 'lichess' : 'chesscom';
  const ply = Math.max(0, Math.min(600, Math.floor(Number(payload?.ply ?? 0) || 0)));
  const ipHash = await resolveQuotaIpHash(clientIp);

  const preStatus = await getQuotaStatusForUser(d1, user, env, nowMs, clientIp, geoHint);
  if (preStatus.isVip) {
    return {
      ok: true,
      allowed: true,
      code: 'ALLOWED',
      alreadyCounted: false,
      ...preStatus,
    };
  }

  const { dateVn } = preStatus;
  const existingGame = await d1
    .prepare(
      'SELECT created_at_ms, updated_at_ms, last_ply FROM ext_daily_games WHERE user_id = ? AND date_vn = ? AND game_hash = ? LIMIT 1',
    )
    .bind(user.id, dateVn, gameHash)
    .first();

  if (existingGame) {
    const createdAtMs = Number(existingGame.created_at_ms || 0);
    const lastActiveMs = Math.max(createdAtMs, Number(existingGame.updated_at_ms || 0));
    const lastPly = Number(existingGame.last_ply || CONSUME_MIN_PLY);
    if (
      nowMs - lastActiveMs > GAME_HASH_IDLE_TTL_MS ||
      nowMs - createdAtMs > GAME_HASH_MAX_LIFETIME_MS ||
      ply < CONSUME_MIN_PLY ||
      (lastPly >= CONSUME_MIN_PLY && ply < lastPly - 2)
    ) {
      return {
        ok: false,
        httpStatus: 409,
        code: 'STALE_GAME_HASH',
        error: 'Phiên ván cờ cũ đã kết thúc, cần tạo mã ván mới.',
      };
    }

    await d1
      .prepare(
        `UPDATE ext_daily_games
         SET last_ply = CASE WHEN ? > last_ply THEN ? ELSE last_ply END,
             ip_hash = CASE WHEN ip_hash = '' AND ? != '' THEN ? ELSE ip_hash END,
             updated_at_ms = ?
         WHERE user_id = ? AND date_vn = ? AND game_hash = ?`,
      )
      .bind(ply, ply, ipHash, ipHash, nowMs, user.id, dateVn, gameHash)
      .run();

    return {
      ok: true,
      allowed: true,
      code: 'ALLOWED',
      alreadyCounted: true,
      ...preStatus,
    };
  }

  if (ply < CONSUME_MIN_PLY) {
    if (preStatus.gamesUsedToday >= FREE_DAILY_GAME_LIMIT) {
      return {
        ok: true,
        allowed: false,
        code: 'DAILY_LIMIT_REACHED',
        ...preStatus,
      };
    }

    // Anti-replay per-gameHash + per-IP daily preview cap (including `ply === 0`):
    // Up to MAX_SAME_HASH_PREVIEW_REPEATS (8) evaluations within SAME_HASH_PREVIEW_TTL_MS (3m) on the same
    // `gameHash` (e.g. changing Elo slider on plies 0..3) share 1 preview hit; exceeding 8 repeats, 3m TTL,
    // or rotating distinct hashes increments `preview_hits`, capped at MAX_DAILY_PREVIEW_HITS (60) per user AND per IP.
    const previewStmts = [
      d1
        .prepare(
          `INSERT INTO ext_daily_previews (
             user_id, date_vn, preview_hits, last_game_hash, same_hash_hits, updated_at_ms
           )
           VALUES (?, ?, 1, ?, 1, ?)
           ON CONFLICT(user_id, date_vn) DO UPDATE SET
             preview_hits = CASE
               WHEN ext_daily_previews.last_game_hash = excluded.last_game_hash
                 AND ext_daily_previews.same_hash_hits < ?
                 AND excluded.updated_at_ms >= ext_daily_previews.updated_at_ms
                 AND (excluded.updated_at_ms - ext_daily_previews.updated_at_ms) <= ?
               THEN ext_daily_previews.preview_hits
               ELSE ext_daily_previews.preview_hits + 1
             END,
             same_hash_hits = CASE
               WHEN ext_daily_previews.last_game_hash = excluded.last_game_hash
                 AND ext_daily_previews.same_hash_hits < ?
                 AND excluded.updated_at_ms >= ext_daily_previews.updated_at_ms
                 AND (excluded.updated_at_ms - ext_daily_previews.updated_at_ms) <= ?
               THEN ext_daily_previews.same_hash_hits + 1
               ELSE 1
             END,
             updated_at_ms = CASE
               WHEN ext_daily_previews.last_game_hash = excluded.last_game_hash
                 AND ext_daily_previews.same_hash_hits < ?
                 AND excluded.updated_at_ms >= ext_daily_previews.updated_at_ms
                 AND (excluded.updated_at_ms - ext_daily_previews.updated_at_ms) <= ?
               THEN ext_daily_previews.updated_at_ms
               ELSE excluded.updated_at_ms
             END,
             last_game_hash = excluded.last_game_hash`,
        )
        .bind(
          user.id,
          dateVn,
          gameHash,
          nowMs,
          MAX_SAME_HASH_PREVIEW_REPEATS,
          SAME_HASH_PREVIEW_TTL_MS,
          MAX_SAME_HASH_PREVIEW_REPEATS,
          SAME_HASH_PREVIEW_TTL_MS,
          MAX_SAME_HASH_PREVIEW_REPEATS,
          SAME_HASH_PREVIEW_TTL_MS,
        ),
      d1
        .prepare(
          'SELECT preview_hits FROM ext_daily_previews WHERE user_id = ? AND date_vn = ? LIMIT 1',
        )
        .bind(user.id, dateVn),
    ];

    if (ipHash) {
      previewStmts.push(
        d1
          .prepare(
            `INSERT INTO ext_daily_ip_previews (
               ip_hash, date_vn, preview_hits, last_game_hash, same_hash_hits, updated_at_ms
             )
             VALUES (?, ?, 1, ?, 1, ?)
             ON CONFLICT(ip_hash, date_vn) DO UPDATE SET
               preview_hits = CASE
                 WHEN ext_daily_ip_previews.last_game_hash = excluded.last_game_hash
                   AND ext_daily_ip_previews.same_hash_hits < ?
                   AND excluded.updated_at_ms >= ext_daily_ip_previews.updated_at_ms
                   AND (excluded.updated_at_ms - ext_daily_ip_previews.updated_at_ms) <= ?
                 THEN ext_daily_ip_previews.preview_hits
                 ELSE ext_daily_ip_previews.preview_hits + 1
               END,
               same_hash_hits = CASE
                 WHEN ext_daily_ip_previews.last_game_hash = excluded.last_game_hash
                   AND ext_daily_ip_previews.same_hash_hits < ?
                   AND excluded.updated_at_ms >= ext_daily_ip_previews.updated_at_ms
                   AND (excluded.updated_at_ms - ext_daily_ip_previews.updated_at_ms) <= ?
                 THEN ext_daily_ip_previews.same_hash_hits + 1
                 ELSE 1
               END,
               updated_at_ms = CASE
                 WHEN ext_daily_ip_previews.last_game_hash = excluded.last_game_hash
                   AND ext_daily_ip_previews.same_hash_hits < ?
                   AND excluded.updated_at_ms >= ext_daily_ip_previews.updated_at_ms
                   AND (excluded.updated_at_ms - ext_daily_ip_previews.updated_at_ms) <= ?
                 THEN ext_daily_ip_previews.updated_at_ms
                 ELSE excluded.updated_at_ms
               END,
               last_game_hash = excluded.last_game_hash`,
          )
          .bind(
            ipHash,
            dateVn,
            gameHash,
            nowMs,
            MAX_SAME_HASH_PREVIEW_REPEATS,
            SAME_HASH_PREVIEW_TTL_MS,
            MAX_SAME_HASH_PREVIEW_REPEATS,
            SAME_HASH_PREVIEW_TTL_MS,
            MAX_SAME_HASH_PREVIEW_REPEATS,
            SAME_HASH_PREVIEW_TTL_MS,
          ),
        d1
          .prepare(
            'SELECT preview_hits FROM ext_daily_ip_previews WHERE ip_hash = ? AND date_vn = ? LIMIT 1',
          )
          .bind(ipHash, dateVn),
      );
    }

    const previewBatchRes = await d1.batch(previewStmts);
    const userPreviewHits = Number(previewBatchRes?.[1]?.results?.[0]?.preview_hits || 1);
    const ipPreviewHits = ipHash
      ? Number(previewBatchRes?.[3]?.results?.[0]?.preview_hits || 1)
      : 0;
    const previewHits = Math.max(userPreviewHits, ipPreviewHits);
    if (
      userPreviewHits > MAX_DAILY_PREVIEW_HITS ||
      ipPreviewHits > MAX_DAILY_PREVIEW_HITS
    ) {
      return {
        ok: true,
        allowed: false,
        code: 'PREVIEW_LIMIT_REACHED',
        previewOnly: true,
        previewHitsToday: previewHits,
        maxDailyPreviewHits: MAX_DAILY_PREVIEW_HITS,
        ...preStatus,
      };
    }

    return {
      ok: true,
      allowed: true,
      code: 'ALLOWED',
      previewOnly: true,
      previewHitsToday: previewHits,
      maxDailyPreviewHits: MAX_DAILY_PREVIEW_HITS,
      ...preStatus,
    };
  }

  // Atomic conditional insert: never exceeds FREE_DAILY_GAME_LIMIT per user OR per IP/subnet even under concurrent requests
  await d1
    .prepare(
      `INSERT OR IGNORE INTO ext_daily_games (
         user_id, date_vn, game_hash, site, ply_at_consume, last_ply, ip_hash, created_at_ms, updated_at_ms
       )
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE (SELECT COUNT(*) FROM ext_daily_games WHERE user_id = ? AND date_vn = ?) < ?
         AND (? = '' OR (SELECT COUNT(*) FROM ext_daily_games WHERE ip_hash = ? AND date_vn = ?) < ?)`,
    )
    .bind(
      user.id,
      dateVn,
      gameHash,
      site,
      ply,
      ply,
      ipHash,
      nowMs,
      nowMs,
      user.id,
      dateVn,
      FREE_DAILY_GAME_LIMIT,
      ipHash,
      ipHash,
      dateVn,
      FREE_DAILY_GAME_LIMIT,
    )
    .run();

  const inserted = await d1
    .prepare(
      'SELECT 1 AS ok FROM ext_daily_games WHERE user_id = ? AND date_vn = ? AND game_hash = ? LIMIT 1',
    )
    .bind(user.id, dateVn, gameHash)
    .first();

  const postStatus = await getQuotaStatusForUser(d1, user, env, nowMs, clientIp, geoHint);
  if (!inserted) {
    return {
      ok: true,
      allowed: false,
      code: 'DAILY_LIMIT_REACHED',
      ...postStatus,
    };
  }

  return {
    ok: true,
    allowed: true,
    code: 'ALLOWED',
    consumedNow: true,
    ...postStatus,
  };
}

export async function storeAuthHandoff(
  d1,
  handoffChallenge,
  sessionToken,
  userId,
  clientIp = '0.0.0.0',
  nowMs = Date.now(),
) {
  const cleanChallenge = String(handoffChallenge || '').trim().toLowerCase();
  if (!HANDOFF_CHALLENGE_RE.test(cleanChallenge)) return;
  const ipHash = await hashClientIdentifier(clientIp || '0.0.0.0');
  await ensureExtensionTables(d1);
  await d1.batch([
    d1.prepare('DELETE FROM ext_auth_handoffs WHERE expires_at_ms <= ?').bind(nowMs),
    d1
      .prepare(
        `INSERT OR REPLACE INTO ext_auth_handoffs (
           handoff_id, session_token, user_id, ip_hash, expires_at_ms, created_at_ms
         )
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(cleanChallenge, sessionToken, userId, ipHash, nowMs + HANDOFF_TTL_MS, nowMs),
  ]);
}

/**
 * PKCE + Client-IP Bound Atomic One-Time Handoff Consumer:
 * Verifies `SHA256_hex(pollVerifier.toLowerCase()) === handoff_id` AND `ip_hash === hashClientIdentifier(clientIp)`,
 * atomically deleting + returning the session in a SINGLE SQL statement (`DELETE ... RETURNING`).
 */
export async function consumeAuthHandoff(
  d1,
  pollVerifier,
  clientIp = '0.0.0.0',
  nowMs = Date.now(),
) {
  const cleanVerifier = String(pollVerifier || '').trim().toLowerCase();
  if (!HANDOFF_CHALLENGE_RE.test(cleanVerifier)) return null;
  const [challengeHex, ipHash] = await Promise.all([
    sha256Hex(cleanVerifier),
    hashClientIdentifier(clientIp || '0.0.0.0'),
  ]);
  await ensureExtensionTables(d1);
  const row = await d1
    .prepare(
      'DELETE FROM ext_auth_handoffs WHERE handoff_id = ? AND expires_at_ms > ? AND ip_hash = ? RETURNING session_token, user_id',
    )
    .bind(challengeHex, nowMs, ipHash)
    .first();
  if (!row || !row.session_token) return null;
  return { token: String(row.session_token), userId: String(row.user_id) };
}

export function extractPublicCodeCandidateFromTransfer(rawContent) {
  if (hasConflictingDualSepayMemos(rawContent)) return null;
  const normalized = String(rawContent || '').toUpperCase();
  // Match standalone DUCK123456, DUCK 123456, DUCK-123456, DC-123456, DC123456 (strict leading \b)
  const digitMatch = /\b(?:DUCK|DC)[\s._-]*(\d{5,8})\b/.exec(normalized);
  if (digitMatch) {
    return { digits: digitMatch[1], dashedCode: `DC-${digitMatch[1]}` };
  }
  const alnumMatch = /\bDUCK[\s._-]*([A-Z0-9]{4,16})\b/.exec(normalized);
  if (alnumMatch) {
    return { digits: null, rawToken: alnumMatch[1] };
  }
  return null;
}

function normalizeBankAccountNumber(raw) {
  return String(raw ?? '')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase();
}

export async function handleSepayWebhookRequest(request, d1, env, nowMs = Date.now()) {
  const expectedSecret = String(
    env?.SEPAY_WEBHOOK_SECRET || env?.VIETQR_WEBHOOK_SECRET || '',
  ).trim();
  if (!expectedSecret || expectedSecret.length < 12) {
    return extJsonResponse(
      request,
      { ok: false, error: 'Webhook secret has not been configured on server.' },
      503,
    );
  }

  // Fail-closed 503 if beneficiary bank account VIETQR_ACCOUNT_NO is not configured (>= 6 alnum chars)
  const expectedAccountRaw = String(env?.VIETQR_ACCOUNT_NO || '').trim();
  const normExpected = normalizeBankAccountNumber(expectedAccountRaw);
  if (!normExpected || normExpected.length < 6) {
    return extJsonResponse(
      request,
      {
        ok: false,
        error: 'Beneficiary bank account VIETQR_ACCOUNT_NO is not configured on server.',
      },
      503,
    );
  }

  const authHdr = String(request.headers.get('authorization') || '').trim();
  const apiKeyHdr = String(request.headers.get('x-api-key') || '').trim();
  let submittedSecret = apiKeyHdr;
  if (!submittedSecret && authHdr) {
    const m = /^(?:Apikey|Bearer)\s+(.+)$/i.exec(authHdr);
    if (m) submittedSecret = m[1].trim();
  }

  if (!(await constantTimeSecretEquals(submittedSecret, expectedSecret))) {
    return extJsonResponse(request, { ok: false, error: 'Unauthorized webhook signature.' }, 401);
  }

  await ensureExtensionTables(d1);
  const body = await readExtJson(request, 32_768);

  const transferType = String(body.transferType || 'in').trim().toLowerCase();
  if (transferType && transferType !== 'in') {
    return extJsonResponse(request, { ok: true, success: true, ignored: true, reason: 'not_incoming_transfer' });
  }

  const normAcct = normalizeBankAccountNumber(body.accountNumber);
  const normSubAcct = normalizeBankAccountNumber(body.subAccount);
  if (normAcct !== normExpected && normSubAcct !== normExpected) {
    return extJsonResponse(request, {
      ok: true,
      success: true,
      granted: false,
      reason: 'account_mismatch',
    });
  }

  // Distinct namespaced transaction identifier (`id:...` vs `ref:<GATEWAY>:...`)
  const rawBodyId =
    body.id !== undefined && body.id !== null ? String(body.id).trim() : '';
  const rawRefCode =
    body.referenceCode !== undefined && body.referenceCode !== null
      ? String(body.referenceCode).trim()
      : '';
  let sepayId = '';
  if (rawBodyId) {
    sepayId = `id:${rawBodyId.slice(0, 64)}`;
  } else if (rawRefCode) {
    const gwNorm = String(body.gateway || 'unk').trim().toUpperCase().slice(0, 24) || 'UNK';
    sepayId = `ref:${gwNorm}:${rawRefCode.slice(0, 64)}`;
  }
  if (!sepayId) {
    return extJsonResponse(request, { ok: false, error: 'Missing transaction id.' }, 400);
  }

  const amountVnd = Math.floor(Number(body.transferAmount ?? body.amount ?? 0) || 0);
  const combinedContent = [body.code, body.content, body.description]
    .filter(Boolean)
    .join(' ')
    .trim()
    .slice(0, 320);
  const referenceCode = rawRefCode ? rawRefCode.slice(0, 80) : null;
  const gateway = body.gateway ? String(body.gateway).trim().slice(0, 48) : null;

  if (hasConflictingDualSepayMemos(combinedContent)) {
    return extJsonResponse(request, {
      ok: true,
      success: true,
      granted: false,
      reason: 'ambiguous_dual_memo',
    });
  }

  const apkPayCode = extractApkVipPayCodeFromSepay(combinedContent);
  if (apkPayCode) {
    const apkOutcome = await handleApkVipSepayTransfer(
      d1,
      {
        sepayId,
        amountVnd,
        combinedContent,
        referenceCode,
        gateway,
        payCode: apkPayCode,
      },
      env,
      nowMs,
    );
    return extJsonResponse(request, apkOutcome);
  }

  const crossLock = await d1
    .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
    .bind(sepayId)
    .first();
  if (crossLock && crossLock.channel !== 'ext_vip') {
    return extJsonResponse(request, {
      ok: true,
      success: true,
      duplicate: true,
      granted: false,
      reason: 'already_credited_other_channel',
    });
  }

  const existingTx = await d1
    .prepare('SELECT status, user_id, days_granted FROM sepay_transactions WHERE sepay_id = ? LIMIT 1')
    .bind(sepayId)
    .first();
  if (existingTx && existingTx.status !== 'unmatched_user') {
    return extJsonResponse(request, {
      ok: true,
      success: true,
      duplicate: true,
      status: existingTx.status,
      userId: existingTx.user_id,
      daysGranted: Number(existingTx.days_granted || 0),
    });
  }

  const candidate = extractPublicCodeCandidateFromTransfer(combinedContent);
  let targetUser = null;
  if (candidate?.dashedCode) {
    targetUser = await d1
      .prepare('SELECT id, username, public_code FROM users WHERE public_code = ? COLLATE NOCASE LIMIT 1')
      .bind(candidate.dashedCode)
      .first();
  }
  if (!targetUser && candidate?.rawToken) {
    targetUser = await d1
      .prepare(
        "SELECT id, username, public_code FROM users WHERE REPLACE(UPPER(public_code), '-', '') = ? LIMIT 1",
      )
      .bind(candidate.rawToken.toUpperCase())
      .first();
  }

  const priceVnd = resolveVipPriceVnd(env);
  if (!targetUser) {
    await d1
      .prepare(
        `INSERT INTO sepay_transactions (
           sepay_id, user_id, amount_vnd, days_granted, transfer_content, reference_code, gateway, status, created_at_ms
         )
         VALUES (?, NULL, ?, 0, ?, ?, ?, 'unmatched_user', ?)
         ON CONFLICT(sepay_id) DO UPDATE SET
           amount_vnd = excluded.amount_vnd,
           transfer_content = excluded.transfer_content,
           reference_code = excluded.reference_code,
           gateway = excluded.gateway,
           created_at_ms = excluded.created_at_ms
         WHERE sepay_transactions.status = 'unmatched_user'`,
      )
      .bind(sepayId, amountVnd, combinedContent, referenceCode, gateway, nowMs)
      .run();
    return extJsonResponse(request, { ok: true, success: true, granted: false, reason: 'unmatched_user' });
  }

  if (amountVnd < priceVnd) {
    await d1
      .prepare(
        `INSERT INTO sepay_transactions (
           sepay_id, user_id, amount_vnd, days_granted, transfer_content, reference_code, gateway, status, created_at_ms
         )
         VALUES (?, ?, ?, 0, ?, ?, ?, 'underpaid', ?)
         ON CONFLICT(sepay_id) DO UPDATE SET
           user_id = excluded.user_id,
           amount_vnd = excluded.amount_vnd,
           days_granted = 0,
           transfer_content = excluded.transfer_content,
           reference_code = excluded.reference_code,
           gateway = excluded.gateway,
           status = 'underpaid',
           created_at_ms = excluded.created_at_ms
         WHERE sepay_transactions.status = 'unmatched_user'`,
      )
      .bind(sepayId, targetUser.id, amountVnd, combinedContent, referenceCode, gateway, nowMs)
      .run();
    return extJsonResponse(request, { ok: true, success: true, granted: false, reason: 'underpaid' });
  }

  const months = Math.max(1, Math.min(12, Math.floor(amountVnd / priceVnd)));
  const daysGranted = months * VIP_DAYS_PER_MONTH;
  const addedMs = daysGranted * DAY_MS;
  const nowIso = new Date(nowMs).toISOString();

  // Atomic d1.batch: credits VIP subscription ONLY IF `sepay_transactions` inserted or transitioned from `unmatched_user`
  const txStmt = d1
    .prepare(
      `INSERT INTO sepay_transactions (
         sepay_id, user_id, amount_vnd, days_granted, transfer_content, reference_code, gateway, status, created_at_ms
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'credited', ?)
       ON CONFLICT(sepay_id) DO UPDATE SET
         user_id = excluded.user_id,
         amount_vnd = excluded.amount_vnd,
         days_granted = excluded.days_granted,
         transfer_content = excluded.transfer_content,
         reference_code = excluded.reference_code,
         gateway = excluded.gateway,
         status = 'credited',
         created_at_ms = excluded.created_at_ms
       WHERE sepay_transactions.status = 'unmatched_user'`,
    )
    .bind(
      sepayId,
      targetUser.id,
      amountVnd,
      daysGranted,
      combinedContent,
      referenceCode,
      gateway,
      nowMs,
    );

  const vipStmt = d1
    .prepare(
      `INSERT INTO vip_subscriptions (user_id, vip_until_ms, plan_code, total_paid_vnd, updated_at)
       SELECT ?, ?, 'monthly_20k', ?, ?
       WHERE changes() > 0
       ON CONFLICT(user_id) DO UPDATE SET
         vip_until_ms = MAX(vip_subscriptions.vip_until_ms, ?) + ?,
         total_paid_vnd = vip_subscriptions.total_paid_vnd + ?,
         updated_at = ?`,
    )
    .bind(
      targetUser.id,
      nowMs + addedMs,
      amountVnd,
      nowIso,
      nowMs,
      addedMs,
      amountVnd,
      nowIso,
    );

  const lockStmt = d1
    .prepare(
      `INSERT INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms)
       VALUES (?, 'ext_vip', ?)`,
    )
    .bind(sepayId, nowMs);

  let batchRes;
  try {
    batchRes = await d1.batch([txStmt, vipStmt, lockStmt]);
  } catch (batchErr) {
    if (String(batchErr?.message || batchErr).toUpperCase().includes('UNIQUE')) {
      return extJsonResponse(request, {
        ok: true,
        success: true,
        duplicate: true,
        granted: false,
        reason: 'already_credited_other_channel',
      });
    }
    throw batchErr;
  }
  const txChanges = Number(batchRes?.[0]?.meta?.changes ?? 0);
  if (txChanges === 0) {
    const latestTx = await d1
      .prepare('SELECT status, user_id, days_granted FROM sepay_transactions WHERE sepay_id = ? LIMIT 1')
      .bind(sepayId)
      .first();
    return extJsonResponse(request, {
      ok: true,
      success: true,
      duplicate: true,
      status: latestTx?.status || 'credited',
      userId: latestTx?.user_id || targetUser.id,
      daysGranted: Number(latestTx?.days_granted || 0),
    });
  }

  const updatedVip = await d1
    .prepare('SELECT vip_until_ms FROM vip_subscriptions WHERE user_id = ? LIMIT 1')
    .bind(targetUser.id)
    .first();

  return extJsonResponse(request, {
    ok: true,
    success: true,
    granted: true,
    userId: targetUser.id,
    publicCode: targetUser.public_code,
    daysGranted,
    vipUntilMs: Number(updatedVip?.vip_until_ms || nowMs + addedMs),
  });
}

function readHeaderValueCaseInsensitive(headers, targetName) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(targetName) ?? '');
  }
  if (typeof headers === 'object') {
    const lowerTarget = String(targetName || '').toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (String(k).toLowerCase() === lowerTarget) {
        return String(v ?? '');
      }
    }
  }
  return '';
}

/**
 * Verifies RFC Standard Webhooks HMAC-SHA256 signature (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 * - Fails closed `503` if `secret` is missing (`< 12` chars).
 * - Fails `401` if any required header is missing, timestamp is non-integer or outside `+-300s`,
 *   or no `v1,<base64>` signature matches in constant time.
 */
export async function verifyPolarStandardWebhook(
  rawBodyText,
  headers,
  secret,
  nowMs = Date.now(),
) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret || cleanSecret.length < 12) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Polar webhook secret has not been configured on server.',
    };
  }

  const webhookId = readHeaderValueCaseInsensitive(headers, 'webhook-id').trim();
  const webhookTimestamp = readHeaderValueCaseInsensitive(headers, 'webhook-timestamp').trim();
  const webhookSignature = readHeaderValueCaseInsensitive(headers, 'webhook-signature').trim();
  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Missing Standard Webhooks signature headers.',
    };
  }

  if (!/^-?\d+$/.test(webhookTimestamp)) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid webhook-timestamp header.',
    };
  }
  const tsSec = Number(webhookTimestamp);
  if (!Number.isInteger(tsSec) || Math.abs(Math.floor(nowMs / 1000) - tsSec) > 300) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Webhook timestamp outside 5-minute replay window.',
    };
  }

  // Polar (@polar-sh/sdk) signs Standard Webhooks using raw UTF-8 bytes of the full secret string
  // INCLUDING the `polar_whs_` prefix (`Buffer.from(secret, 'utf-8').toString('base64')`).
  // Always verify against raw UTF-8 bytes of `cleanSecret`; ONLY when `cleanSecret.startsWith('whsec_')`
  // (pure Svix Base64 secret format), also accept decoded Base64 bytes if valid and >= 16 bytes.
  const candidateKeyBytesList = [new TextEncoder().encode(cleanSecret)];
  if (cleanSecret.startsWith('whsec_')) {
    const rawB64 = cleanSecret.slice('whsec_'.length);
    if (rawB64 && !/[^A-Za-z0-9+/=_-]/.test(rawB64)) {
      const stdB64 = rawB64.replace(/-/g, '+').replace(/_/g, '/');
      if (stdB64.length % 4 !== 1) {
        const paddedB64 = stdB64 + '='.repeat((4 - (stdB64.length % 4)) % 4);
        try {
          const binary = atob(paddedB64);
          if (binary.length >= 16) {
            const svixBytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) {
              svixBytes[i] = binary.charCodeAt(i);
            }
            candidateKeyBytesList.push(svixBytes);
          }
        } catch {
          // Ignore invalid base64; raw UTF-8 key check remains active
        }
      }
    }
  }

  const signedMessageBytes = new TextEncoder().encode(
    `${webhookId}.${webhookTimestamp}.${String(rawBodyText ?? '')}`,
  );
  const expectedSignaturesB64 = [];
  for (const keyBytes of candidateKeyBytesList) {
    if (!keyBytes || keyBytes.length === 0) continue;
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', hmacKey, signedMessageBytes);
    const sigBytes = new Uint8Array(sigBuf);
    let binStr = '';
    for (let i = 0; i < sigBytes.length; i += 1) {
      binStr += String.fromCharCode(sigBytes[i]);
    }
    expectedSignaturesB64.push(btoa(binStr));
  }

  if (expectedSignaturesB64.length === 0) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Empty webhook signing key.',
    };
  }

  const entries = webhookSignature.split(/\s+/).filter(Boolean).slice(0, 16);
  let matched = false;
  for (const entry of entries) {
    const commaIdx = entry.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = entry.slice(0, commaIdx).trim();
    const candidateB64 = entry.slice(commaIdx + 1).trim();
    if (version !== 'v1' || !candidateB64) continue;
    for (const expectedB64 of expectedSignaturesB64) {
      if (await constantTimeSecretEquals(candidateB64, expectedB64)) {
        matched = true;
      }
    }
  }

  if (!matched) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Unauthorized Standard Webhooks signature.',
    };
  }

  return {
    ok: true,
    statusCode: 200,
    webhookId,
    timestampSec: tsSec,
  };
}

export async function resolvePolarOrderTargetUser(d1, orderData) {
  const data = orderData && typeof orderData === 'object' ? orderData : {};
  const metaUserId = String(data?.metadata?.dc_user_id || '').trim();
  if (metaUserId) {
    const row = await d1
      .prepare('SELECT id, username, public_code FROM users WHERE id = ? LIMIT 1')
      .bind(metaUserId)
      .first();
    if (row) return row;
  }

  const extCustomerId = String(
    data?.customer?.external_id || data?.customer_external_id || '',
  ).trim();
  if (extCustomerId) {
    const row = await d1
      .prepare('SELECT id, username, public_code FROM users WHERE id = ? LIMIT 1')
      .bind(extCustomerId)
      .first();
    if (row) return row;
  }

  const metaPublicCode = String(data?.metadata?.dc_public_code || '').trim();
  if (metaPublicCode) {
    const row = await d1
      .prepare(
        'SELECT id, username, public_code FROM users WHERE UPPER(public_code) = UPPER(?) LIMIT 1',
      )
      .bind(metaPublicCode)
      .first();
    if (row) return row;
  }

  const customerEmail = String(data?.customer?.email || data?.customer_email || '').trim();
  if (customerEmail) {
    const row = await d1
      .prepare(
        `SELECT u.id, u.username, u.public_code
         FROM google_identities gi
         JOIN users u ON u.id = gi.user_id
         WHERE LOWER(gi.email) = LOWER(?)
         LIMIT 1`,
      )
      .bind(customerEmail)
      .first();
    if (row) return row;
  }

  return null;
}

/**
 * Atomically credits 30 days of VIP for a Polar order with 100% idempotency across
 * webhook deliveries and manual `/api/ext/billing/polar/verify` checks.
 */
export async function creditPolarOrderAtomically(
  d1,
  {
    orderId,
    subscriptionId = null,
    checkoutId = null,
    userId,
    amountCents = POLAR_VIP_PRICE_CENTS,
    currency = 'usd',
    periodEndIso = null,
    nowMs = Date.now(),
  } = {},
) {
  const cleanOrderId = String(orderId || '').trim().slice(0, 128);
  const cleanUserId = String(userId || '').trim();
  if (!cleanOrderId || !cleanUserId) {
    const err = new Error('Missing Polar orderId or userId.');
    err.statusCode = 400;
    throw err;
  }

  await ensureExtensionTables(d1);
  void periodEndIso;

  const lockKey = `polar:${cleanOrderId}`;
  const crossLock = await d1
    .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
    .bind(lockKey)
    .first();
  if (crossLock) {
    const [existingTx, existingVip] = await Promise.all([
      d1
        .prepare('SELECT status, user_id, days_granted FROM polar_transactions WHERE polar_order_id = ? LIMIT 1')
        .bind(cleanOrderId)
        .first(),
      d1
        .prepare('SELECT vip_until_ms FROM vip_subscriptions WHERE user_id = ? LIMIT 1')
        .bind(cleanUserId)
        .first(),
    ]);
    return {
      ok: true,
      duplicate: true,
      granted: false,
      status: existingTx?.status || 'credited',
      orderId: cleanOrderId,
      userId: existingTx?.user_id || cleanUserId,
      daysGranted: Number(existingTx?.days_granted || VIP_DAYS_PER_MONTH),
      vipUntilMs: Number(existingVip?.vip_until_ms || 0),
    };
  }

  const existingTx = await d1
    .prepare('SELECT status, user_id, days_granted FROM polar_transactions WHERE polar_order_id = ? LIMIT 1')
    .bind(cleanOrderId)
    .first();
  if (existingTx && existingTx.status !== 'unmatched_user') {
    const existingVip = await d1
      .prepare('SELECT vip_until_ms FROM vip_subscriptions WHERE user_id = ? LIMIT 1')
      .bind(existingTx.user_id || cleanUserId)
      .first();
    return {
      ok: true,
      duplicate: true,
      granted: false,
      status: existingTx.status,
      orderId: cleanOrderId,
      userId: existingTx.user_id || cleanUserId,
      daysGranted: Number(existingTx.days_granted || 0),
      vipUntilMs: Number(existingVip?.vip_until_ms || 0),
    };
  }

  const daysGranted = VIP_DAYS_PER_MONTH;
  const addedMs = daysGranted * DAY_MS;
  const nowIso = new Date(nowMs).toISOString();
  const cleanSubId = subscriptionId ? String(subscriptionId).trim().slice(0, 128) : null;
  const cleanCheckoutId = checkoutId ? String(checkoutId).trim().slice(0, 128) : null;
  const cleanCurrency = String(currency || 'usd').trim().toLowerCase().slice(0, 12) || 'usd';
  const safeAmountCents = Math.max(0, Math.floor(Number(amountCents) || 0));

  const txStmt = d1
    .prepare(
      `INSERT INTO polar_transactions (
         polar_order_id, polar_subscription_id, polar_checkout_id, user_id,
         amount_cents, currency, days_granted, status, created_at_ms
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'credited', ?)
       ON CONFLICT(polar_order_id) DO UPDATE SET
         polar_subscription_id = COALESCE(excluded.polar_subscription_id, polar_transactions.polar_subscription_id),
         polar_checkout_id = COALESCE(excluded.polar_checkout_id, polar_transactions.polar_checkout_id),
         user_id = excluded.user_id,
         amount_cents = excluded.amount_cents,
         currency = excluded.currency,
         days_granted = excluded.days_granted,
         status = 'credited',
         created_at_ms = excluded.created_at_ms
       WHERE polar_transactions.status = 'unmatched_user'`,
    )
    .bind(
      cleanOrderId,
      cleanSubId,
      cleanCheckoutId,
      cleanUserId,
      safeAmountCents,
      cleanCurrency,
      daysGranted,
      nowMs,
    );

  const vipStmt = d1
    .prepare(
      `INSERT INTO vip_subscriptions (user_id, vip_until_ms, plan_code, total_paid_vnd, updated_at)
       SELECT ?, ?, 'polar_monthly_399', 0, ?
       WHERE changes() > 0
       ON CONFLICT(user_id) DO UPDATE SET
         vip_until_ms = MAX(vip_subscriptions.vip_until_ms, ?) + ?,
         plan_code = 'polar_monthly_399',
         updated_at = ?`,
    )
    .bind(cleanUserId, nowMs + addedMs, nowIso, nowMs, addedMs, nowIso);

  const lockStmt = d1
    .prepare(
      `INSERT INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms)
       VALUES (?, 'ext_vip_polar', ?)`,
    )
    .bind(lockKey, nowMs);

  let batchRes;
  try {
    batchRes = await d1.batch([txStmt, vipStmt, lockStmt]);
  } catch (batchErr) {
    if (String(batchErr?.message || batchErr).toUpperCase().includes('UNIQUE')) {
      return {
        ok: true,
        duplicate: true,
        granted: false,
        orderId: cleanOrderId,
        userId: cleanUserId,
        daysGranted,
      };
    }
    throw batchErr;
  }

  const txChanges = Number(batchRes?.[0]?.meta?.changes ?? 0);
  if (txChanges === 0) {
    return {
      ok: true,
      duplicate: true,
      granted: false,
      orderId: cleanOrderId,
      userId: cleanUserId,
      daysGranted,
    };
  }

  const updatedVip = await d1
    .prepare('SELECT vip_until_ms FROM vip_subscriptions WHERE user_id = ? LIMIT 1')
    .bind(cleanUserId)
    .first();

  return {
    ok: true,
    duplicate: false,
    granted: true,
    orderId: cleanOrderId,
    userId: cleanUserId,
    daysGranted,
    vipUntilMs: Number(updatedVip?.vip_until_ms || nowMs + addedMs),
  };
}

const POLAR_ACKNOWLEDGED_SUBSCRIPTION_EVENTS = new Set([
  'subscription.created',
  'subscription.active',
  'subscription.updated',
  'subscription.canceled',
  'subscription.uncanceled',
]);

const POLAR_REVOKE_EVENTS = new Set([
  'order.refunded',
  'subscription.revoked',
  'benefit_grant.revoked',
]);

export async function handlePolarWebhookRequest(request, d1, env, nowMs = Date.now()) {
  const secret = String(env?.POLAR_WEBHOOK_SECRET || '').trim();
  if (!secret || secret.length < 12) {
    return extJsonResponse(
      request,
      { ok: false, error: 'Polar webhook secret has not been configured on server.' },
      503,
    );
  }

  const rawBodyText = await request.text();
  if (rawBodyText.length > 65_536) {
    return extJsonResponse(request, { ok: false, error: 'Webhook payload too large.' }, 413);
  }

  const verified = await verifyPolarStandardWebhook(rawBodyText, request.headers, secret, nowMs);
  if (!verified.ok) {
    return extJsonResponse(request, { ok: false, error: verified.error }, verified.statusCode);
  }

  let event = null;
  try {
    event = rawBodyText ? JSON.parse(rawBodyText) : null;
  } catch {
    event = null;
  }
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return extJsonResponse(request, { ok: false, error: 'Invalid webhook JSON payload.' }, 400);
  }

  const type = String(event.type || '').trim();
  if (POLAR_ACKNOWLEDGED_SUBSCRIPTION_EVENTS.has(type)) {
    return extJsonResponse(request, { ok: true, acknowledged: true, type });
  }

  if (POLAR_REVOKE_EVENTS.has(type)) {
    await ensureExtensionTables(d1);
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    const candidateOrderId = String(
      (type === 'order.refunded'
        ? data.id || data.order_id
        : data.order_id || data.order?.id || data.properties?.order_id) || '',
    )
      .trim()
      .slice(0, 128);
    const candidateSubId = String(
      (type === 'subscription.revoked'
        ? data.id || data.subscription_id
        : data.subscription_id || data.subscription?.id || data.properties?.subscription_id) || '',
    )
      .trim()
      .slice(0, 128);

    let txRow = null;
    if (candidateOrderId) {
      const byOrderRow = await d1
        .prepare('SELECT * FROM polar_transactions WHERE polar_order_id = ? LIMIT 1')
        .bind(candidateOrderId)
        .first();
      if (byOrderRow) {
        if (byOrderRow.status !== 'credited') {
          return extJsonResponse(request, {
            ok: true,
            revoked: false,
            alreadyProcessed: true,
            type,
          });
        }
        txRow = byOrderRow;
      } else if (type === 'order.refunded') {
        return extJsonResponse(request, {
          ok: true,
          revoked: false,
          alreadyProcessed: true,
          type,
        });
      }
    }
    if (!txRow && type !== 'order.refunded' && candidateSubId) {
      txRow = await d1
        .prepare(
          "SELECT * FROM polar_transactions WHERE polar_subscription_id = ? AND status = 'credited' ORDER BY created_at_ms DESC LIMIT 1",
        )
        .bind(candidateSubId)
        .first();
    }

    if (!txRow || !txRow.polar_order_id) {
      return extJsonResponse(request, {
        ok: true,
        revoked: false,
        alreadyProcessed: true,
        type,
      });
    }

    const daysRevoked = Math.max(1, Math.floor(Number(txRow.days_granted || VIP_DAYS_PER_MONTH) || VIP_DAYS_PER_MONTH));
    const deductMs = daysRevoked * DAY_MS;
    const nowIso = new Date(nowMs).toISOString();

    const batchRes = await d1.batch([
      d1
        .prepare(
          "UPDATE polar_transactions SET status = 'refunded' WHERE polar_order_id = ? AND status = 'credited'",
        )
        .bind(String(txRow.polar_order_id)),
      d1
        .prepare(
          'UPDATE vip_subscriptions SET vip_until_ms = MAX(0, vip_subscriptions.vip_until_ms - ?), updated_at = ? WHERE user_id = ? AND changes() > 0',
        )
        .bind(deductMs, nowIso, String(txRow.user_id || '')),
    ]);

    const txChanges = Number(batchRes?.[0]?.meta?.changes ?? 0);
    if (txChanges === 0) {
      return extJsonResponse(request, {
        ok: true,
        revoked: false,
        alreadyProcessed: true,
        type,
      });
    }

    return extJsonResponse(request, {
      ok: true,
      revoked: true,
      type,
      orderId: String(txRow.polar_order_id),
      daysRevoked,
    });
  }

  if (type !== 'order.paid') {
    return extJsonResponse(request, { ok: true, ignored: true, type });
  }

  const expectedProductId = String(env?.POLAR_PRODUCT_ID || '').trim();
  if (!expectedProductId) {
    return extJsonResponse(
      request,
      { ok: false, error: 'Polar product ID has not been configured on server.' },
      503,
    );
  }

  await ensureExtensionTables(d1);
  const data = event.data && typeof event.data === 'object' ? event.data : {};
  const orderId = String(data.id || '').trim().slice(0, 128);
  if (!orderId) {
    return extJsonResponse(request, { ok: false, error: 'Missing Polar order id.' }, 400);
  }

  if (data.paid === false) {
    return extJsonResponse(request, { ok: true, granted: false, reason: 'order_not_paid' });
  }

  const orderProductId = String(
    data.product_id || data.product?.id || data.items?.[0]?.product_id || '',
  ).trim();
  if (orderProductId !== expectedProductId) {
    return extJsonResponse(request, {
      ok: true,
      granted: false,
      reason: 'product_mismatch',
    });
  }

  const grossCents = Math.floor(
    Number(data.total_amount ?? data.subtotal_amount ?? data.amount ?? 0) || 0,
  );
  const refundedCents = Math.max(0, Math.floor(Number(data.refunded_amount ?? 0) || 0));
  const amountCents = data.refunded === true ? 0 : Math.max(0, grossCents - refundedCents);
  const minRequiredCents = resolvePolarVipMinCents(env);
  if (amountCents < minRequiredCents) {
    return extJsonResponse(request, {
      ok: true,
      granted: false,
      reason: 'underpaid',
      amountCents,
    });
  }

  const rawCurrency = String(data.currency || '').trim().toLowerCase();
  if (rawCurrency !== 'usd') {
    return extJsonResponse(request, {
      ok: true,
      granted: false,
      reason: 'currency_mismatch',
      currency: rawCurrency || null,
    });
  }

  const subscriptionId = data.subscription_id
    ? String(data.subscription_id).trim().slice(0, 128)
    : data.subscription?.id
      ? String(data.subscription.id).trim().slice(0, 128)
      : null;
  const checkoutId = data.checkout_id ? String(data.checkout_id).trim().slice(0, 128) : null;
  const currency = 'usd';

  const targetUser = await resolvePolarOrderTargetUser(d1, data);
  if (!targetUser) {
    await d1
      .prepare(
        `INSERT INTO polar_transactions (
           polar_order_id, polar_subscription_id, polar_checkout_id, user_id,
           amount_cents, currency, days_granted, status, created_at_ms
         )
         VALUES (?, ?, ?, NULL, ?, ?, 0, 'unmatched_user', ?)
         ON CONFLICT(polar_order_id) DO UPDATE SET
           polar_subscription_id = COALESCE(excluded.polar_subscription_id, polar_transactions.polar_subscription_id),
           polar_checkout_id = COALESCE(excluded.polar_checkout_id, polar_transactions.polar_checkout_id),
           amount_cents = excluded.amount_cents,
           currency = excluded.currency,
           created_at_ms = excluded.created_at_ms
         WHERE polar_transactions.status = 'unmatched_user'`,
      )
      .bind(orderId, subscriptionId, checkoutId, amountCents, currency, nowMs)
      .run();
    return extJsonResponse(request, {
      ok: true,
      granted: false,
      reason: 'unmatched_user',
      orderId,
    });
  }

  const creditResult = await creditPolarOrderAtomically(d1, {
    orderId,
    subscriptionId,
    checkoutId,
    userId: targetUser.id,
    amountCents,
    currency,
    periodEndIso: data.subscription?.current_period_end || null,
    nowMs,
  });

  return extJsonResponse(request, {
    ...creditResult,
    publicCode: targetUser.public_code,
  });
}

function resolvePolarApiBase(env) {
  return String(env?.POLAR_API_BASE || 'https://api.polar.sh')
    .trim()
    .replace(/\/+$/, '');
}

function resolveGoogleAuthMode(env) {
  const clientId = String(env?.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env?.GOOGLE_CLIENT_SECRET || '').trim();
  if (clientId && clientSecret) return { mode: 'oauth_code', clientId, clientSecret };
  if (clientId) return { mode: 'gis_token', clientId, clientSecret: '' };
  return { mode: 'none', clientId: '', clientSecret: '' };
}

export async function handleExtensionApiRequest(request, env, url, clientIp) {
  if (url.pathname === '/api/ext/apk-vip' || url.pathname.startsWith('/api/ext/apk-vip/')) {
    return handleApkVipApiRequest(request, env, url, clientIp);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...SECURITY_HEADERS,
        ...buildExtCorsHeaders(request),
      },
    });
  }

  const d1 = env?.DB || env?.duckchess_db || null;
  if (!d1) {
    return extJsonResponse(request, { ok: false, error: 'Database unavailable.' }, 503);
  }

  const db = createCloudflareD1Service(d1);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const isSecure = isHttpsRequest(request.url, (h) => request.headers.get(h));
  const geoHint = extractRequestGeoHint(request);

  try {
    // 1. Static external JS for Auth Popup (strict CSP, zero inline JS)
    if (method === 'GET' && pathname === '/api/ext/auth/popup.js') {
      return new Response(EXT_AUTH_POPUP_JS, {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    // 2. Auth Popup HTML (`/api/ext/auth/popup` or `/ext-auth`)
    if (method === 'GET' && (pathname === '/api/ext/auth/popup' || pathname === '/ext-auth')) {
      const handoffId = sanitizeHandoffChallengeForRequest(
        url.searchParams.get('handoff') || '',
        request,
      );
      const openerOrigin = sanitizeOpenerOrigin(url.searchParams.get('origin') || '');
      const lang = resolveExtAuthLang(
        url.searchParams.get('lang') || '',
        request.headers.get('accept-language') || '',
      );
      const { mode, clientId } = resolveGoogleAuthMode(env);
      const setCookies = handoffId
        ? [
            `${HANDOFF_INIT_COOKIE}=${handoffId}; Path=/api/ext/auth; HttpOnly; SameSite=Lax; Max-Age=300${isSecure ? '; Secure' : ''}`,
          ]
        : [];
      return extHtmlResponse(
        renderExtAuthPopupHtml({
          handoffId,
          openerOrigin,
          googleMode: mode,
          googleClientId: clientId,
          lang,
        }),
        200,
        setCookies,
      );
    }

    // 3. Google OAuth 2.0 Redirect Start (`GET /api/ext/auth/google/start`)
    if (method === 'GET' && pathname === '/api/ext/auth/google/start') {
      enforceMemoryRateLimit(`ext_gstart:${clientIp}`, 15, 60_000);
      const { mode, clientId } = resolveGoogleAuthMode(env);
      const candidateHandoff = sanitizeHandoffChallengeForRequest(
        url.searchParams.get('handoff') || '',
        request,
      );
      const openerOrigin = sanitizeOpenerOrigin(url.searchParams.get('origin') || '');
      const lang = resolveExtAuthLang(
        url.searchParams.get('lang') || '',
        request.headers.get('accept-language') || '',
      );

      // Enforce ALL 3 anti-phishing checks before binding `handoffId` into Google OAuth `state.h`:
      // (a) Sec-Fetch-Site === 'same-origin'
      // (b) Referer origin === url.origin
      // (c) HttpOnly cookie `dc_ext_hinit` constant-time matches `candidateHandoff`
      let handoffId = '';
      if (candidateHandoff) {
        const secFetchSite = String(request.headers.get('sec-fetch-site') || '')
          .trim()
          .toLowerCase();
        const refererHdr = String(request.headers.get('referer') || '').trim();
        let refererSameOrigin = false;
        if (refererHdr) {
          try {
            refererSameOrigin = new URL(refererHdr).origin === url.origin;
          } catch {
            refererSameOrigin = false;
          }
        }
        const cookies = parseCookieHeader(request.headers.get('cookie') || '');
        const cookieHinit = String(cookies[HANDOFF_INIT_COOKIE] || '')
          .trim()
          .toLowerCase();
        const cookieMatched =
          HANDOFF_CHALLENGE_RE.test(cookieHinit) &&
          (await constantTimeSecretEquals(cookieHinit, candidateHandoff));

        if (secFetchSite === 'same-origin' && refererSameOrigin && cookieMatched) {
          handoffId = candidateHandoff;
        }
      }

      const cookieAttr = isSecure ? '; Secure' : '';
      const clearHinitCookie = `${HANDOFF_INIT_COOKIE}=; Path=/api/ext/auth; HttpOnly; SameSite=Lax; Max-Age=0${cookieAttr}`;

      if (mode !== 'oauth_code') {
        return extHtmlResponse(
          renderExtAuthPopupHtml({
            handoffId,
            openerOrigin,
            googleMode: mode,
            googleClientId: clientId,
            lang,
            errorText:
              lang === 'en'
                ? 'Google Sign-In is not configured on this server. Please sign in with your DuckChess account below.'
                : 'Máy chủ chưa gắn GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET. Vui lòng đăng nhập bằng tài khoản DuckChess bên dưới.',
          }),
          400,
          [clearHinitCookie],
        );
      }

      const nonce = randomHex(16);
      const stateBody = base64UrlEncode(
        JSON.stringify({
          n: nonce,
          h: handoffId,
          o: openerOrigin,
          l: lang,
          t: Date.now(),
        }),
      );
      const sig = await signOAuthStateHex(stateBody, env);
      const signedState = `${stateBody}.${sig}`;

      const redirectUri = `${url.origin}/api/ext/auth/google/callback`;
      const googleUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleUrl.searchParams.set('client_id', clientId);
      googleUrl.searchParams.set('redirect_uri', redirectUri);
      googleUrl.searchParams.set('response_type', 'code');
      googleUrl.searchParams.set('scope', 'openid email profile');
      googleUrl.searchParams.set('prompt', 'select_account');
      googleUrl.searchParams.set('state', signedState);

      const nonceCookie = `${OAUTH_NONCE_COOKIE}=${nonce}; Path=/api/ext/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${cookieAttr}`;
      const redirectHeaders = new Headers();
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        redirectHeaders.set(k, v);
      }
      redirectHeaders.set('Referrer-Policy', 'no-referrer');
      redirectHeaders.set('Location', googleUrl.toString());
      redirectHeaders.set('Cache-Control', 'no-store');
      redirectHeaders.append('Set-Cookie', nonceCookie);
      redirectHeaders.append('Set-Cookie', clearHinitCookie);

      return new Response(null, {
        status: 302,
        headers: redirectHeaders,
      });
    }

    // 4. Google OAuth 2.0 Callback (`GET /api/ext/auth/google/callback`)
    if (method === 'GET' && pathname === '/api/ext/auth/google/callback') {
      enforceMemoryRateLimit(`ext_gcb:${clientIp}`, 15, 60_000);
      const { mode, clientId, clientSecret } = resolveGoogleAuthMode(env);
      const fallbackLang = resolveExtAuthLang(
        url.searchParams.get('lang') || '',
        request.headers.get('accept-language') || '',
      );
      const cookieAttr = isSecure ? '; Secure' : '';
      const clearNonceCookie = `${OAUTH_NONCE_COOKIE}=; Path=/api/ext/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${cookieAttr}`;
      const clearHinitCookie = `${HANDOFF_INIT_COOKIE}=; Path=/api/ext/auth; HttpOnly; SameSite=Lax; Max-Age=0${cookieAttr}`;
      const clearCookies = [clearNonceCookie, clearHinitCookie];

      const rawState = String(url.searchParams.get('state') || '');
      const code = String(url.searchParams.get('code') || '').trim();
      const [stateBody, stateSig] = rawState.split('.');
      if (!code || !stateBody || !stateSig || mode !== 'oauth_code') {
        return extHtmlResponse(
          renderExtAuthPopupHtml({
            googleMode: mode,
            googleClientId: clientId,
            lang: fallbackLang,
            errorText:
              fallbackLang === 'en'
                ? 'Google Sign-In was cancelled or invalid.'
                : 'Phiên đăng nhập Google đã bị hủy hoặc không hợp lệ.',
          }),
          400,
          clearCookies,
        );
      }

      const expectedSig = await signOAuthStateHex(stateBody, env);
      if (!(await constantTimeSecretEquals(stateSig, expectedSig))) {
        return extHtmlResponse(
          renderExtAuthPopupHtml({
            googleMode: mode,
            googleClientId: clientId,
            lang: fallbackLang,
            errorText:
              fallbackLang === 'en'
                ? 'OAuth State security signature mismatch.'
                : 'Chữ ký bảo mật OAuth State không khớp.',
          }),
          403,
          clearCookies,
        );
      }

      let parsedState = null;
      try {
        parsedState = JSON.parse(base64UrlDecode(stateBody));
      } catch {
        parsedState = null;
      }

      const stateLang =
        parsedState?.l === 'en' || parsedState?.l === 'vi' ? parsedState.l : fallbackLang;
      const stateHandoff = HANDOFF_CHALLENGE_RE.test(String(parsedState?.h || ''))
        ? String(parsedState.h).toLowerCase()
        : '';

      const cookies = parseCookieHeader(request.headers.get('cookie') || '');
      const cookieNonce = String(cookies[OAUTH_NONCE_COOKIE] || '');
      if (
        !parsedState ||
        !cookieNonce ||
        !(await constantTimeSecretEquals(cookieNonce, parsedState.n)) ||
        Date.now() - Number(parsedState.t || 0) > 10 * 60_000
      ) {
        return extHtmlResponse(
          renderExtAuthPopupHtml({
            handoffId: stateHandoff,
            openerOrigin: sanitizeOpenerOrigin(parsedState?.o || ''),
            googleMode: mode,
            googleClientId: clientId,
            lang: stateLang,
            errorText:
              stateLang === 'en'
                ? 'Google Sign-In session expired (over 10 minutes). Please try again.'
                : 'Phiên xác thực Google đã hết hạn (quá 10 phút). Vui lòng bấm thử lại.',
          }),
          403,
          clearCookies,
        );
      }

      const redirectUri = `${url.origin}/api/ext/auth/google/callback`;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        return extHtmlResponse(
          renderExtAuthPopupHtml({
            handoffId: stateHandoff,
            openerOrigin: sanitizeOpenerOrigin(parsedState.o || ''),
            googleMode: mode,
            googleClientId: clientId,
            lang: stateLang,
            errorText:
              stateLang === 'en'
                ? 'Could not exchange authorization code with Google. Please try again.'
                : 'Không thể đổi mã xác thực với Google. Vui lòng thử lại.',
          }),
          502,
          clearCookies,
        );
      }
      const tokenJson = await tokenRes.json();
      const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!infoRes.ok) {
        throw new Error('Không đọc được thông tin tài khoản Google.');
      }
      const profile = await infoRes.json();
      if (!profile?.sub || !profile?.email || profile.email_verified !== true) {
        throw new Error('Email Google của bạn chưa được xác minh.');
      }

      const googleIpHash = await resolveQuotaIpHash(clientIp);
      const { token, user } = await db.loginOrCreateVerifiedGoogleUser({
        sub: profile.sub,
        email: profile.email,
        displayName: profile.name,
        pictureUrl: profile.picture,
        ipHash: googleIpHash,
      });

      if (stateHandoff) {
        await storeAuthHandoff(d1, stateHandoff, token, user.id, clientIp);
      }
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extHtmlResponse(
        renderExtAuthSuccessHtml({
          token,
          user: quota.user,
          quota,
          openerOrigin: sanitizeOpenerOrigin(parsedState.o || ''),
          lang: stateLang,
        }),
        200,
        clearCookies,
      );
    }

    // 5. Google Identity Services ID-Token Verification (`POST /api/ext/auth/google/token`)
    if (method === 'POST' && pathname === '/api/ext/auth/google/token') {
      enforceMemoryRateLimit(`ext_gtok:${clientIp}`, 12, 60_000);
      if (!request.headers.get('x-duckchess-client')) {
        return extJsonResponse(request, { ok: false, error: 'Missing client security header.' }, 403);
      }
      const { clientId } = resolveGoogleAuthMode(env);
      if (!clientId) {
        return extJsonResponse(request, { ok: false, error: 'GOOGLE_CLIENT_ID chưa được cấu hình.' }, 503);
      }
      const body = await readExtJson(request, 16_384);
      const idToken = String(body.idToken || '').trim();
      if (!idToken || idToken.length < 40) {
        return extJsonResponse(request, { ok: false, error: 'Thiếu Google ID Token.' }, 400);
      }
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      );
      if (!verifyRes.ok) {
        return extJsonResponse(request, { ok: false, error: 'Google ID Token không hợp lệ.' }, 401);
      }
      const claims = await verifyRes.json();
      const validIssuer =
        claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
      if (
        !validIssuer ||
        claims.aud !== clientId ||
        String(claims.email_verified) !== 'true' ||
        !claims.sub ||
        !claims.email
      ) {
        return extJsonResponse(request, { ok: false, error: 'Xác thực Google không khớp ứng dụng.' }, 401);
      }

      const googleIpHash = await resolveQuotaIpHash(clientIp);
      const { token, user } = await db.loginOrCreateVerifiedGoogleUser({
        sub: claims.sub,
        email: claims.email,
        displayName: claims.name,
        pictureUrl: claims.picture,
        ipHash: googleIpHash,
      });
      if (body.handoffId) {
        await storeAuthHandoff(d1, body.handoffId, token, user.id, clientIp);
      }
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, { ok: true, token, user: quota.user, quota });
    }

    // 6. DuckChess Account Login from Extension Popup (`POST /api/ext/auth/account/login`)
    if (method === 'POST' && pathname === '/api/ext/auth/account/login') {
      enforceMemoryRateLimit(`ext_login:${clientIp}`, 10, 60_000);
      if (!request.headers.get('x-duckchess-client')) {
        return extJsonResponse(request, { ok: false, error: 'Missing client header.' }, 403);
      }
      const body = await readExtJson(request, 4096);
      const acctKey = String(body?.identifier || '')
        .trim()
        .replace(/^[@#]+/, '')
        .trim()
        .toLowerCase()
        .slice(0, 48);
      if (acctKey) {
        enforceMemoryRateLimit(`auth_login_acct:${acctKey}`, 6, 60_000);
      }
      const ipHash = await hashClientIdentifier(clientIp);
      await db.checkDistributedRateLimit(`auth_login_ip:${ipHash}`, 15, 15 * 60_000);
      if (acctKey) {
        const acctHash = await hashClientIdentifier(acctKey);
        await db.checkDistributedRateLimit(`auth_login_acct:${acctHash}`, 10, 15 * 60_000);
      }
      const { token, user } = await db.loginAccount(body);
      if (body.handoffId) {
        await storeAuthHandoff(d1, body.handoffId, token, user.id, clientIp);
      }
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, { ok: true, token, user: quota.user, quota });
    }

    // 7. DuckChess Account Register from Extension Popup (`POST /api/ext/auth/account/register`)
    if (method === 'POST' && pathname === '/api/ext/auth/account/register') {
      enforceMemoryRateLimit(`ext_reg:${clientIp}`, 10, 10 * 60_000);
      if (!request.headers.get('x-duckchess-client')) {
        return extJsonResponse(request, { ok: false, error: 'Missing client header.' }, 403);
      }
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readExtJson(request, 8192);
      const { token, user } = await db.enforceDailyPasswordAccountQuota(ipHash, () =>
        db.registerAccount(body),
      );
      if (body.handoffId) {
        await storeAuthHandoff(d1, body.handoffId, token, user.id, clientIp);
      }
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, { ok: true, token, user: quota.user, quota });
    }

    // 8. Cross-Browser / iOS Safari IP-Bound PKCE One-Time Auth Handoff Poll (`POST /api/ext/auth/poll`)
    if (pathname === '/api/ext/auth/poll') {
      if (method !== 'POST') {
        return extJsonResponse(
          request,
          { ok: false, error: 'Method Not Allowed. Use POST /api/ext/auth/poll.' },
          405,
          { Allow: 'POST, OPTIONS' },
        );
      }
      enforceMemoryRateLimit(`ext_poll:${clientIp}`, 60, 60_000);
      const body = await readExtJson(request, 2048);
      const pollVerifier = String(body?.pollVerifier || '').trim().toLowerCase();
      if (!HANDOFF_CHALLENGE_RE.test(pollVerifier)) {
        return extJsonResponse(request, { ok: false, error: 'Invalid pollVerifier.' }, 400);
      }
      const claimed = await consumeAuthHandoff(d1, pollVerifier, clientIp);
      if (!claimed) {
        return extJsonResponse(request, { ok: true, ready: false });
      }
      const user = await db.getUserBySessionToken(claimed.token);
      if (!user || (user.provider !== 'google' && user.provider !== 'password')) {
        return extJsonResponse(request, { ok: true, ready: false });
      }
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, {
        ok: true,
        ready: true,
        token: claimed.token,
        user: quota.user,
        quota,
      });
    }

    // 9. Logout Extension Session (`POST /api/ext/auth/logout`)
    if (method === 'POST' && pathname === '/api/ext/auth/logout') {
      enforceMemoryRateLimit(`ext_logout:${clientIp}`, 30, 60_000);
      const extracted = extractSessionTokenFromHeaders((h) =>
        h.toLowerCase() === 'cookie' ? null : request.headers.get(h),
      );
      if (extracted.token) {
        await db.logoutSession(extracted.token);
      }
      return extJsonResponse(request, { ok: true });
    }

    // 10. Quota & VIP Status (`GET /api/ext/quota/status`)
    if (method === 'GET' && pathname === '/api/ext/quota/status') {
      enforceMemoryRateLimit(`ext_qstat:${clientIp}`, 80, 60_000);
      const { user } = await requireBearerExtUser(request, db);
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, { ok: true, ...quota });
    }

    // 11. Consume 1 Daily Game (`POST /api/ext/quota/consume`)
    if (method === 'POST' && pathname === '/api/ext/quota/consume') {
      enforceMemoryRateLimit(`ext_quse:${clientIp}`, 60, 60_000);
      const { user } = await requireBearerExtUser(request, db);
      const body = await readExtJson(request, 4096);
      const result = await consumeDailyGameForUser(
        d1,
        user,
        body,
        env,
        Date.now(),
        clientIp,
        geoHint,
      );
      if (result && typeof result.httpStatus === 'number') {
        const { httpStatus, ...payload } = result;
        return extJsonResponse(request, payload, httpStatus);
      }
      return extJsonResponse(request, result);
    }

    // 12. VietQR Info (`GET /api/ext/billing/qr`)
    if (method === 'GET' && pathname === '/api/ext/billing/qr') {
      enforceMemoryRateLimit(`ext_qr:${clientIp}`, 30, 60_000);
      const { user } = await requireBearerExtUser(request, db);
      const quota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, {
        ok: true,
        isVip: quota.isVip,
        vipUntilMs: quota.vipUntilMs,
        vipDaysLeft: quota.vipDaysLeft,
        payment: quota.payment,
        intlPayment: quota.intlPayment,
        recommendedPaymentProvider: quota.recommendedPaymentProvider,
      });
    }

    // 13. SePay Automatic Bank Transfer Webhook (`POST /api/ext/webhook/sepay`)
    if (method === 'POST' && pathname === '/api/ext/webhook/sepay') {
      enforceMemoryRateLimit(`ext_sepay:${clientIp}`, 60, 60_000);
      return await handleSepayWebhookRequest(request, d1, env);
    }

    // 14. Polar International Checkout Session (`POST /api/ext/billing/polar/checkout`)
    if (method === 'POST' && pathname === '/api/ext/billing/polar/checkout') {
      enforceMemoryRateLimit(`ext_polar_co:${clientIp}`, 20, 60_000);
      if (!request.headers.get('x-duckchess-client')) {
        return extJsonResponse(
          request,
          { ok: false, error: 'Missing client security header.' },
          403,
        );
      }
      const { user } = await requireBearerExtUser(request, db);
      const body = await readExtJson(request, 4096);
      const lang = body?.lang === 'vi' ? 'vi' : 'en';

      const productId = String(env?.POLAR_PRODUCT_ID || '').trim();
      const accessToken = String(env?.POLAR_ACCESS_TOKEN || '').trim();
      if (!productId || !accessToken) {
        return extJsonResponse(
          request,
          { ok: false, error: 'Polar international checkout is not configured on server.' },
          503,
        );
      }

      await ensureExtensionTables(d1);
      let userEmail = String(user.email || '').trim();
      if (!userEmail) {
        const gRow = await d1
          .prepare('SELECT email FROM google_identities WHERE user_id = ? LIMIT 1')
          .bind(user.id)
          .first();
        userEmail = String(gRow?.email || '').trim();
      }
      if (userEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
        userEmail = '';
      }

      const polarApiBase = resolvePolarApiBase(env);
      const checkoutRes = await fetch(`${polarApiBase}/v1/checkouts/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          products: [productId],
          success_url: `${url.origin}/api/ext/billing/polar/return?checkout_id={CHECKOUT_ID}&lang=${lang}`,
          external_customer_id: user.id,
          ...(userEmail ? { customer_email: userEmail } : {}),
          metadata: {
            dc_user_id: user.id,
            dc_public_code: String(user.publicCode || ''),
            dc_username: String(user.username || ''),
            dc_channel: 'ext_vip',
          },
        }),
      });

      let checkoutJson = null;
      try {
        checkoutJson = await checkoutRes.json();
      } catch {
        checkoutJson = null;
      }

      const checkoutId = String(checkoutJson?.id || '').trim();
      const checkoutUrl = String(checkoutJson?.url || '').trim();
      if (
        (checkoutRes.status !== 200 && checkoutRes.status !== 201) ||
        !checkoutId ||
        !isAllowedPolarCheckoutUrl(checkoutUrl)
      ) {
        return extJsonResponse(
          request,
          { ok: false, error: 'Unable to create Polar checkout session.' },
          502,
        );
      }

      return extJsonResponse(request, {
        ok: true,
        checkoutId,
        checkoutUrl,
        priceDisplay: POLAR_VIP_PRICE_DISPLAY,
        interval: 'month',
      });
    }

    // 15. Polar Manual Order Verify Fallback (`POST /api/ext/billing/polar/verify`)
    if (method === 'POST' && pathname === '/api/ext/billing/polar/verify') {
      enforceMemoryRateLimit(`ext_polar_vf:${clientIp}`, 20, 60_000);
      const { user } = await requireBearerExtUser(request, db);
      const body = await readExtJson(request, 4096);
      const rawCheckoutId = String(body?.checkoutId || '').trim();
      if (rawCheckoutId && !/^[a-zA-Z0-9_-]{3,128}$/.test(rawCheckoutId)) {
        return extJsonResponse(request, { ok: false, error: 'Invalid checkoutId.' }, 400);
      }

      const accessToken = String(env?.POLAR_ACCESS_TOKEN || '').trim();
      const expectedProductId = String(env?.POLAR_PRODUCT_ID || '').trim();
      if (!accessToken || !expectedProductId) {
        return extJsonResponse(
          request,
          { ok: false, error: 'Polar order verification is not configured on server.' },
          503,
        );
      }

      const polarApiBase = resolvePolarApiBase(env);
      const ordersQueryUrl = rawCheckoutId
        ? `${polarApiBase}/v1/orders/?checkout_id=${encodeURIComponent(rawCheckoutId)}`
        : `${polarApiBase}/v1/orders/?external_customer_id=${encodeURIComponent(user.id)}&limit=5`;

      const ordersRes = await fetch(ordersQueryUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      if (!ordersRes.ok) {
        return extJsonResponse(
          request,
          { ok: false, error: 'Unable to query Polar orders.' },
          502,
        );
      }

      let ordersJson = null;
      try {
        ordersJson = await ordersRes.json();
      } catch {
        ordersJson = null;
      }

      const items = Array.isArray(ordersJson?.items)
        ? ordersJson.items
        : Array.isArray(ordersJson?.result?.items)
          ? ordersJson.result.items
          : [];
      const minRequiredCents = resolvePolarVipMinCents(env);

      for (const ord of items) {
        if (!ord || typeof ord !== 'object') continue;
        const ordId = String(ord.id || '').trim();
        if (!ordId) continue;
        const isPaid =
          ord.paid !== false &&
          (!ord.status || String(ord.status).trim().toLowerCase() === 'paid');
        if (!isPaid) continue;

        const ordProductId = String(
          ord.product_id || ord.product?.id || ord.items?.[0]?.product_id || '',
        ).trim();
        if (ordProductId !== expectedProductId) continue;

        const grossCents = Math.floor(
          Number(ord.total_amount ?? ord.subtotal_amount ?? ord.amount ?? 0) || 0,
        );
        const refundedCents = Math.max(0, Math.floor(Number(ord.refunded_amount ?? 0) || 0));
        const amountCents = ord.refunded === true ? 0 : Math.max(0, grossCents - refundedCents);
        if (amountCents < minRequiredCents) continue;

        const ordCurrency = String(ord.currency || '').trim().toLowerCase();
        if (ordCurrency !== 'usd') continue;

        const belongsToCaller =
          String(ord.metadata?.dc_user_id || '').trim() === user.id ||
          String(ord.customer?.external_id || ord.customer_external_id || '').trim() === user.id;
        if (!belongsToCaller) continue;

        await creditPolarOrderAtomically(d1, {
          orderId: ordId,
          subscriptionId: ord.subscription_id || ord.subscription?.id || null,
          checkoutId: ord.checkout_id || rawCheckoutId || null,
          userId: user.id,
          amountCents,
          currency: 'usd',
          periodEndIso: ord.subscription?.current_period_end || null,
          nowMs: Date.now(),
        });
      }

      const latestQuota = await getQuotaStatusForUser(d1, user, env, Date.now(), clientIp, geoHint);
      return extJsonResponse(request, { ok: true, ...latestQuota });
    }

    // 16. Polar Checkout Return Page (`GET /api/ext/billing/polar/return`)
    if (method === 'GET' && pathname === '/api/ext/billing/polar/return') {
      const returnLang = url.searchParams.get('lang') === 'vi' ? 'vi' : 'en';
      const checkoutId = String(url.searchParams.get('checkout_id') || '').trim();
      return extHtmlResponse(
        renderExtPolarReturnHtml({ checkoutId, lang: returnLang }),
        200,
        [],
        { strictSelfOnlyCsp: true },
      );
    }

    // 17. Polar Standard Webhooks Receiver (`POST /api/ext/webhook/polar`)
    if (method === 'POST' && pathname === '/api/ext/webhook/polar') {
      enforceMemoryRateLimit(`ext_polar_wh:${clientIp}`, 60, 60_000);
      return await handlePolarWebhookRequest(request, d1, env);
    }

    return extJsonResponse(request, { ok: false, error: 'Endpoint không tồn tại.' }, 404);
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
    return extJsonResponse(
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
