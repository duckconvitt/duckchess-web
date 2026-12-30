/**
 * Zero-Trust Security Guard, CSP/Cookie Session Shield, Server-Authoritative Progression,
 * and Dual-Layer Rate Limiter for DuckChess (Cloudflare Workers + Node.js).
 */

export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://qr.sepay.vn; media-src 'self' blob: data:; connect-src 'self' https://api.chess.com https://lichess.org";

export const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
};

export const SESSION_COOKIE_NAME = 'dc_session';
export const VOICE_GRANT_COOKIE_PREFIX = 'dc_vg_';
export const SESSION_TOKEN_RE = /^[0-9a-f]{64}$/;
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;
export const MAX_SESSIONS_PER_USER = 5;

const VALID_VOICE_GENDERS = new Set([
  'female',
  'male',
  'mahiru',
  'dopamine',
  'aatrox',
  'rem',
  'luffy',
  'doraemon',
]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const OFFICIAL_LESSON_RE = /^s([0-7])-l([1-7])$/;
const OFFICIAL_STAGE_RE = /^stage-([0-7])$/;
const QUESTION_ID_RE = /^[a-z0-9_-]{2,32}$/i;
const VALID_MATCH_MODES = new Set(['sparring', 'boss', 'review']);
const VALID_MATCH_OUTCOMES = new Set(['win', 'loss', 'draw']);
const VALID_MATCH_RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '½-½', '*']);
const MAX_PGN_BYTES = 24_576; // 24 KB

// Layer 1: In-isolate zero-D1-cost sliding window buckets
const memoryBuckets = new Map();
const MAX_MEMORY_BUCKETS = 5000;

let rateLimiterBypassForTests = false;
export function __setRateLimitBypassForTests(bypass) {
  rateLimiterBypassForTests = Boolean(bypass);
  if (bypass) {
    memoryBuckets.clear();
  }
}

export function __resetMemoryRateLimits() {
  memoryBuckets.clear();
}

function pruneMemoryBuckets(nowMs) {
  if (memoryBuckets.size <= MAX_MEMORY_BUCKETS) return;
  for (const [k, entry] of memoryBuckets.entries()) {
    if (entry.resetAt <= nowMs) {
      memoryBuckets.delete(k);
    }
    if (memoryBuckets.size <= MAX_MEMORY_BUCKETS * 0.75) break;
  }
  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    let toDelete = memoryBuckets.size - Math.floor(MAX_MEMORY_BUCKETS * 0.75);
    for (const k of memoryBuckets.keys()) {
      memoryBuckets.delete(k);
      toDelete -= 1;
      if (toDelete <= 0) break;
    }
  }
}

/**
 * Normalizes and checks whether a raw URL pathname attempts to access any private `/_*_pack` directory
 * (defending against `%5f`, double slashes `//`, or dot-segment tricks).
 */
export function isProtectedVoicePackPath(rawPathname) {
  const raw = String(rawPathname || '');
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Malformed percent-encoding touching `_pack` is treated as blocked
    if (/pack/i.test(raw)) return true;
  }
  const collapsed = decoded.replace(/\\/g, '/').replace(/\/+/g, '/');
  if (/^\/_[a-z0-9_-]*_pack(?:\/|$)/i.test(collapsed)) return true;
  const segments = collapsed.split('/').filter(Boolean);
  return segments.some((seg) => /^_[a-z0-9_-]*_pack$/i.test(seg));
}

/**
 * Extracts client IP safely according to runtime trust boundary:
 * - On Cloudflare Edge (`trustCloudflareHeaders: true`), reads ONLY `CF-Connecting-IP`
 *   (which Cloudflare Edge overwrites from the TCP socket, never spoofable by clients).
 * - On Node.js / Docker (`trustCloudflareHeaders: false` default), NEVER trusts client-supplied
 *   `CF-Connecting-IP` or `X-Forwarded-For` unless `trustProxy: true` (`TRUST_PROXY=1`) is explicitly enabled.
 */
export function extractClientIp(headersGetFn, fallbackIp = '127.0.0.1', options = {}) {
  if (options && options.trustCloudflareHeaders === true) {
    const cfIp = String(headersGetFn('cf-connecting-ip') || '').trim();
    if (cfIp) return cfIp.slice(0, 64);
    return String(fallbackIp || '0.0.0.0').slice(0, 64);
  }
  if (options && options.trustProxy === true) {
    const xff = String(headersGetFn('x-forwarded-for') || '')
      .split(',')[0]
      ?.trim();
    if (xff) return xff.slice(0, 64);
    const realIp = String(headersGetFn('x-real-ip') || '').trim();
    if (realIp) return realIp.slice(0, 64);
  }
  return String(fallbackIp || '127.0.0.1').trim().slice(0, 64) || '127.0.0.1';
}

function parseIpv4Octets(str) {
  const parts = String(str || '').split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (let i = 0; i < 4; i += 1) {
    if (!/^\d{1,3}$/.test(parts[i])) return null;
    const n = Number(parts[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

/**
 * Normalizes client identifiers before hashing:
 * - Strips IPv6 brackets `[...]` and zone index `%...`
 * - Unwraps IPv4-mapped IPv6 (`::ffff:a.b.c.d` or `0:0:0:0:0:ffff:xxxx:yyyy`) to canonical IPv4 `a.b.c.d`
 * - Expands compressed IPv6 `::` to 8 full 16-bit hextets and truncates to `/64` network prefix (`h0:h1:h2:h3::/64`)
 *   so rotating 64-bit interface IDs within the same ISP `/64` subnet cannot bypass IP rate/quota limits
 * - Leaves non-IP identifiers (e.g. account usernames) normalized in lowercase.
 */
export function normalizeClientIdentifierForHash(rawValue) {
  const raw = String(rawValue || 'anon').trim().toLowerCase();
  if (!raw) return 'anon';

  let candidate = raw;
  if (candidate.startsWith('[') && candidate.includes(']')) {
    candidate = candidate.slice(1, candidate.indexOf(']'));
  }
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx > 0 && candidate.includes(':')) {
    candidate = candidate.slice(0, zoneIdx);
  }

  const v4Direct = parseIpv4Octets(candidate);
  if (v4Direct) {
    return `${v4Direct[0]}.${v4Direct[1]}.${v4Direct[2]}.${v4Direct[3]}`;
  }

  if (!candidate.includes(':')) {
    return raw;
  }

  let working = candidate;
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.indexOf('.', lastColon) !== -1) {
    const tailV4 = parseIpv4Octets(working.slice(lastColon + 1));
    if (!tailV4) return raw;
    const hi = ((tailV4[0] << 8) | tailV4[1]).toString(16);
    const lo = ((tailV4[2] << 8) | tailV4[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const doubleColonParts = working.split('::');
  if (doubleColonParts.length > 2) return raw;

  const leftGroups = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
  const rightGroups =
    doubleColonParts.length === 2 && doubleColonParts[1] ? doubleColonParts[1].split(':') : [];

  if (doubleColonParts.length === 1 && leftGroups.length !== 8) return raw;
  if (doubleColonParts.length === 2 && leftGroups.length + rightGroups.length > 7) return raw;

  const missingCount = doubleColonParts.length === 2 ? 8 - (leftGroups.length + rightGroups.length) : 0;
  const fullGroups = [...leftGroups, ...Array(missingCount).fill('0'), ...rightGroups];
  if (fullGroups.length !== 8) return raw;

  const hextets = [];
  for (let i = 0; i < 8; i += 1) {
    const g = fullGroups[i];
    if (!/^[0-9a-f]{1,4}$/.test(g)) return raw;
    hextets.push(parseInt(g, 16));
  }

  // IPv4-mapped IPv6 `::ffff:a.b.c.d` -> canonical dotted IPv4
  if (
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0xffff
  ) {
    const b0 = (hextets[6] >> 8) & 0xff;
    const b1 = hextets[6] & 0xff;
    const b2 = (hextets[7] >> 8) & 0xff;
    const b3 = hextets[7] & 0xff;
    return `${b0}.${b1}.${b2}.${b3}`;
  }

  // Loopback `::1` stays distinct from `::` unspecified
  if (
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0 &&
    hextets[6] === 0 &&
    hextets[7] === 1
  ) {
    return '::1';
  }

  const p0 = hextets[0].toString(16).padStart(4, '0');
  const p1 = hextets[1].toString(16).padStart(4, '0');
  const p2 = hextets[2].toString(16).padStart(4, '0');
  const p3 = hextets[3].toString(16).padStart(4, '0');
  return `${p0}:${p1}:${p2}:${p3}::/64`;
}

/**
 * Privacy-preserving salted SHA-256 hash of normalized client IP (/32 IPv4 or /64 IPv6 subnet).
 */
export async function hashClientIdentifier(rawValue) {
  const normalized = normalizeClientIdentifierForHash(rawValue);
  const input = `duckchess-rl-v1:${normalized}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 16; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Layer 1 In-Memory Rate Limiter (0 D1 reads, 0 D1 writes).
 */
export function enforceMemoryRateLimit(bucketKey, maxRequests, windowMs) {
  if (rateLimiterBypassForTests) return;
  const now = Date.now();
  pruneMemoryBuckets(now);

  let entry = memoryBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + windowMs };
    memoryBuckets.set(bucketKey, entry);
    return;
  }

  entry.count += 1;
  if (entry.count > maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    const err = new Error(
      `Bạn thao tác quá nhanh. Vui lòng đợi ${retryAfterSec} giây rồi thử lại.`,
    );
    err.statusCode = 429;
    err.retryAfterSec = retryAfterSec;
    throw err;
  }
}

export function isValidSessionTokenFormat(token) {
  return typeof token === 'string' && SESSION_TOKEN_RE.test(token.trim());
}

export function parseCookieHeader(rawCookieHeader) {
  const out = {};
  if (!rawCookieHeader || typeof rawCookieHeader !== 'string') return out;
  for (const part of rawCookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Extracts session token from HttpOnly `dc_session` cookie (preferred) or `Authorization: Bearer <token>`.
 */
export function extractSessionTokenFromHeaders(headersGetFn) {
  const auth = String(headersGetFn('authorization') || '').trim();
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(auth);
  if (bearerMatch) {
    const candidate = bearerMatch[1].trim();
    if (isValidSessionTokenFormat(candidate)) return { token: candidate, source: 'bearer' };
  }
  const cookies = parseCookieHeader(headersGetFn('cookie') || '');
  const cookieToken = String(cookies[SESSION_COOKIE_NAME] || '').trim();
  if (isValidSessionTokenFormat(cookieToken)) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export function isHttpsRequest(urlStr, headersGetFn) {
  try {
    if (String(urlStr || '').startsWith('https://')) return true;
  } catch {
    // ignore
  }
  const proto = String(headersGetFn?.('x-forwarded-proto') || '').toLowerCase();
  return proto === 'https';
}

export function buildSessionSetCookieHeader(token, isSecure = true) {
  const secureAttr = isSecure ? '; Secure' : '';
  if (!token) {
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`;
  }
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SEC}${secureAttr}`;
}

export function buildVoiceGrantSetCookieHeader(voiceId, grantToken, isSecure = true, maxAgeSec = 14400) {
  const secureAttr = isSecure ? '; Secure' : '';
  const name = `${VOICE_GRANT_COOKIE_PREFIX}${voiceId}`;
  if (!grantToken) {
    return `${name}=; Path=/api/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`;
  }
  return `${name}=${encodeURIComponent(grantToken)}; Path=/api/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(60, Math.floor(maxAgeSec))}${secureAttr}`;
}

export function buildClearAllVoiceGrantCookies(isSecure = true) {
  return ['mahiru', 'dopamine', 'aatrox', 'rem', 'luffy', 'doraemon'].map((vid) =>
    buildVoiceGrantSetCookieHeader(vid, null, isSecure, 0),
  );
}

/**
 * Protects cookie-authenticated state-changing requests (`POST`, `PUT`, `DELETE`, `PATCH`) against CSRF.
 */
export function assertCsrfSafeMutation(method, requestUrlStr, headersGetFn) {
  const upper = String(method || 'GET').toUpperCase();
  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') return;

  const auth = String(headersGetFn('authorization') || '').trim();
  if (/^Bearer\s+/i.test(auth)) return; // Explicit Authorization header is immune to CSRF

  const cookies = parseCookieHeader(headersGetFn('cookie') || '');
  if (!cookies[SESSION_COOKIE_NAME]) return; // No session cookie attached

  const origin = String(headersGetFn('origin') || '').trim();
  if (origin) {
    let reqOrigin = '';
    let hdrOrigin = '';
    try {
      reqOrigin = new URL(requestUrlStr).origin;
      hdrOrigin = new URL(origin).origin;
    } catch {
      const err = new Error('Nguồn gốc yêu cầu (Origin) không hợp lệ.');
      err.statusCode = 403;
      throw err;
    }
    if (reqOrigin !== hdrOrigin) {
      const err = new Error('Từ chối yêu cầu liên trang (CSRF Origin mismatch).');
      err.statusCode = 403;
      throw err;
    }
    return;
  }

  // When Origin is omitted by privacy proxies, require custom client header (blocked cross-site by CORS)
  const clientHdr = String(headersGetFn('x-duckchess-client') || '').trim();
  if (!clientHdr) {
    const err = new Error('Thiếu xác thực nguồn gốc yêu cầu an toàn (CSRF Guard).');
    err.statusCode = 403;
    throw err;
  }
}

/**
 * Escapes SQLite `LIKE` wildcards (`%`, `_`, `\`).
 */
export function escapeSqlLikeLiteral(raw) {
  return String(raw || '').replace(/[\\%_]/g, '\\$&');
}

const INTERNAL_DB_ERR_RE =
  /\b(?:D1_ERROR|D1_EXEC_ERROR|SQLITE_[A-Z_]+|LIKE or GLOB pattern|syntax error|no such table|no such column|FOREIGN KEY constraint|UNIQUE constraint)\b/i;

export function toSafePublicErrorMessage(err, fallbackVi = 'Yêu cầu không hợp lệ.') {
  const raw = err instanceof Error ? String(err.message || '').trim() : '';
  if (/exceeded.*(?:daily|free tier).*write limit/i.test(raw)) {
    return 'Hệ thống đang tạm đạt hạn mức ghi dữ liệu miễn phí trong ngày (tự động mở lại lúc 07:00 sáng giờ VN). Bạn vẫn có thể học cờ, đấu Bot và phân tích ván đấu bình thường!';
  }
  if (!raw || INTERNAL_DB_ERR_RE.test(raw)) {
    return fallbackVi;
  }
  return raw.slice(0, 220);
}

export function sanitizePlainText(raw, maxLen = 120) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeScoreMap(rawObj, allowedKeys) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return undefined;
  const out = {};
  for (const key of allowedKeys) {
    const val = Number(rawObj[key]);
    out[key] = Number.isFinite(val) ? Math.max(0, Math.min(100, Math.round(val))) : 50;
  }
  return out;
}

/**
 * Whitelists ONLY safe cosmetic & audio preferences on `PUT /api/db/profile`.
 * NEVER accepts client-supplied `eloRating`, `xp`, `streak`, `isPro`, `licenseKey`, `publicCode`,
 * or curriculum unlock arrays (those are strictly controlled by server-side `computeServerProgressionPatch`).
 */
export function sanitizeAllowedProfilePatch(_cur, patch = {}) {
  const safe = {};

  if (patch.displayName !== undefined) {
    const cleanName = sanitizePlainText(patch.displayName, 32);
    if (cleanName.length >= 1) safe.displayName = cleanName;
  }

  if (patch.bio !== undefined) {
    safe.bio = sanitizePlainText(patch.bio, 200);
  }

  if (typeof patch.avatarColor === 'string' && HEX_COLOR_RE.test(patch.avatarColor.trim())) {
    safe.avatarColor = patch.avatarColor.trim().toLowerCase();
  }

  if (typeof patch.voiceEnabled === 'boolean') {
    safe.voiceEnabled = patch.voiceEnabled;
  }
  if (typeof patch.voiceMuted === 'boolean') {
    safe.voiceMuted = patch.voiceMuted;
  }
  if (Number.isFinite(patch.voiceVolume)) {
    safe.voiceVolume = Math.max(0, Math.min(1, Math.round(Number(patch.voiceVolume) * 100) / 100));
  }
  if (typeof patch.voiceGender === 'string' && VALID_VOICE_GENDERS.has(patch.voiceGender)) {
    safe.voiceGender = patch.voiceGender;
  }
  if (Number.isFinite(patch.voiceRate)) {
    safe.voiceRate = Math.max(0.8, Math.min(1.6, Math.round(Number(patch.voiceRate) * 100) / 100));
  }
  if (typeof patch.sfxMuted === 'boolean') {
    safe.sfxMuted = patch.sfxMuted;
  }

  return safe;
}

function tierForEloServer(elo) {
  if (elo < 480) return 'beginner';
  if (elo < 800) return 'novice';
  if (elo < 1150) return 'intermediate';
  if (elo < 1450) return 'club';
  return 'advanced';
}

function stageRecommendationsForEloServer(elo) {
  const thresholds = [450, 700, 950, 1150, 1350, 1500, 1650];
  let maxStage = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (elo >= thresholds[i]) maxStage = i + 1;
  }
  const unlockedStageIds = [];
  for (let s = 0; s <= maxStage; s += 1) {
    unlockedStageIds.push(`stage-${s}`);
  }
  return {
    recommendedStageId: `stage-${maxStage}`,
    unlockedStageIds,
  };
}

function computeUpdatedDailyStreak(cur, todayUtc) {
  const lastDay = typeof cur.lastProgressDateUtc === 'string' ? cur.lastProgressDateUtc : '';
  const curStreak = Math.max(1, Math.min(3650, Number(cur.streak) || 1));
  if (!lastDay) {
    return { streak: curStreak, lastProgressDateUtc: todayUtc };
  }
  if (lastDay === todayUtc) {
    return { streak: curStreak, lastProgressDateUtc: todayUtc };
  }
  const prevMs = Date.parse(`${lastDay}T00:00:00.000Z`);
  const todayMs = Date.parse(`${todayUtc}T00:00:00.000Z`);
  const diffDays = Number.isFinite(prevMs) ? Math.round((todayMs - prevMs) / 86_400_000) : 999;
  if (diffDays === 1) {
    return { streak: Math.min(3650, curStreak + 1), lastProgressDateUtc: todayUtc };
  }
  return { streak: 1, lastProgressDateUtc: todayUtc };
}

function normalizeDailyQuestProgress(cur, todayUtc) {
  const raw = cur && typeof cur.dailyQuestProgress === 'object' && cur.dailyQuestProgress
    ? cur.dailyQuestProgress
    : null;
  if (!raw || raw.dateUtc !== todayUtc) {
    return {
      dateUtc: todayUtc,
      puzzlesSolved: 0,
      gamesOrClinicsDone: 0,
      lessonsOrOpeningsDone: 0,
    };
  }
  return {
    dateUtc: todayUtc,
    puzzlesSolved: Math.max(0, Math.min(999, Math.round(Number(raw.puzzlesSolved) || 0))),
    gamesOrClinicsDone: Math.max(0, Math.min(999, Math.round(Number(raw.gamesOrClinicsDone) || 0))),
    lessonsOrOpeningsDone: Math.max(0, Math.min(999, Math.round(Number(raw.lessonsOrOpeningsDone) || 0))),
  };
}

function awardBoundedDailyPracticeXp(cur, todayUtc, requestedXp) {
  const DAILY_CAP = 350;
  const sameDay = cur && cur.dailyPracticeXpDateUtc === todayUtc;
  const alreadyEarned = sameDay
    ? Math.max(0, Math.min(DAILY_CAP, Math.round(Number(cur.dailyPracticeXpEarned) || 0)))
    : 0;
  const grant = Math.max(0, Math.min(requestedXp, DAILY_CAP - alreadyEarned));
  return {
    grant,
    dailyPracticeXpDateUtc: todayUtc,
    dailyPracticeXpEarned: alreadyEarned + grant,
  };
}

/**
 * Server-authoritative progression engine (`POST /api/db/progress`).
 * Computes `eloRating`, `tier`, `xp`, `streak`, `unlockedStageIds`, `completedLessonIds`,
 * and `completedBossStageIds` strictly on the server so clients cannot spoof 2800 Elo or farm XP.
 */
export function computeServerProgressionPatch(cur, actionPayload = {}) {
  const action = String(actionPayload?.action || '').trim();
  const todayUtc = new Date().toISOString().slice(0, 10);
  const curUnlocked = Array.isArray(cur.unlockedStageIds) && cur.unlockedStageIds.length > 0
    ? cur.unlockedStageIds.filter((s) => OFFICIAL_STAGE_RE.test(String(s)))
    : ['stage-0'];
  const curLessons = Array.isArray(cur.completedLessonIds)
    ? cur.completedLessonIds.filter((s) => OFFICIAL_LESSON_RE.test(String(s)))
    : [];
  const curBosses = Array.isArray(cur.completedBossStageIds)
    ? cur.completedBossStageIds.filter((s) => OFFICIAL_STAGE_RE.test(String(s)))
    : [];
  const curElo = Math.max(100, Math.min(1650, Number(cur.eloRating) || 400));
  const curXp = Math.max(0, Number(cur.xp) || 0);

  if (action === 'reset_onboarding') {
    return {
      onboardingCompleted: false,
    };
  }

  if (action === 'choose_zero_track') {
    const eloRating = cur.onboardingCompleted ? curElo : 400;
    return {
      onboardingCompleted: true,
      learnerTrack: 'zero',
      eloRating,
      tier: tierForEloServer(eloRating),
      recommendedStageId: 'stage-0',
      unlockedStageIds: Array.from(new Set(['stage-0', ...curUnlocked])),
    };
  }

  if (action === 'complete_elo_test') {
    const rawEstimated = Number(actionPayload?.estimatedElo);
    if (!Number.isFinite(rawEstimated)) {
      throw new Error('Kết quả định vị Elo gửi lên không hợp lệ.');
    }
    // Placement Elo is bounded strictly to curriculum calibration range [250..1650]
    const eloRating = Math.max(250, Math.min(1650, Math.round(rawEstimated)));
    const tier = tierForEloServer(eloRating);
    const rec = stageRecommendationsForEloServer(eloRating);
    const alreadyClaimed = Boolean(cur.eloTestRewardClaimed);
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);

    const skillScores = sanitizeScoreMap(actionPayload?.skillScores, [
      'tactics',
      'opening',
      'endgame',
      'defense',
    ]);
    const pillarScores = sanitizeScoreMap(actionPayload?.pillarScores, [
      'rulesSafety',
      'tactics',
      'opening',
      'strategy',
      'endgame',
    ]);
    const rd = Number.isFinite(actionPayload?.ratingDeviation)
      ? Math.max(40, Math.min(350, Math.round(Number(actionPayload.ratingDeviation))))
      : undefined;
    const recentIds = Array.isArray(actionPayload?.recentEloQuestionIds)
      ? Array.from(
          new Set(
            actionPayload.recentEloQuestionIds
              .filter((x) => typeof x === 'string' && QUESTION_ID_RE.test(x))
              .slice(-24),
          ),
        )
      : cur.recentEloQuestionIds;

    const result = {
      onboardingCompleted: true,
      learnerTrack: 'tested',
      eloRating,
      tier,
      xp: alreadyClaimed ? curXp : curXp + 60,
      eloTestRewardClaimed: true,
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      recommendedStageId: rec.recommendedStageId,
      unlockedStageIds: Array.from(new Set([...curUnlocked, ...rec.unlockedStageIds])),
    };
    if (skillScores) result.lastSkillScores = skillScores;
    if (pillarScores) result.lastPillarScores = pillarScores;
    if (rd !== undefined) result.lastRatingDeviation = rd;
    if (Array.isArray(recentIds)) result.recentEloQuestionIds = recentIds;
    return result;
  }

  if (action === 'complete_lesson') {
    const lessonId = String(actionPayload?.lessonId || '').trim();
    const match = OFFICIAL_LESSON_RE.exec(lessonId);
    if (!match) {
      throw new Error('Mã bài học không hợp lệ.');
    }
    const stageIdx = Number(match[1]);
    const lessonIdx = Number(match[2]);
    const stageId = `stage-${stageIdx}`;

    if (!curUnlocked.includes(stageId)) {
      const err = new Error('Chặng học này chưa được mở khóa.');
      err.statusCode = 403;
      throw err;
    }
    if (lessonIdx > 1) {
      const prereqId = `s${stageIdx}-l${lessonIdx - 1}`;
      if (!curLessons.includes(prereqId)) {
        const err = new Error('Bạn cần hoàn thành bài học trước đó theo đúng thứ tự vượt ải.');
        err.statusCode = 403;
        throw err;
      }
    }

    if (curLessons.includes(lessonId)) {
      return {}; // Idempotent: no duplicate XP or Elo
    }

    const fixedXpReward = stageIdx <= 2 ? 25 : stageIdx <= 5 ? 35 : 45;
    const nextElo = Math.min(1650, curElo + 15);
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);
    const quests = normalizeDailyQuestProgress(cur, todayUtc);
    return {
      completedLessonIds: [...curLessons, lessonId],
      unlockedStageIds: curUnlocked,
      xp: curXp + fixedXpReward,
      eloRating: nextElo,
      tier: tierForEloServer(nextElo),
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      dailyQuestProgress: {
        ...quests,
        lessonsOrOpeningsDone: Math.min(999, quests.lessonsOrOpeningsDone + 1),
      },
    };
  }

  if (action === 'complete_boss') {
    const stageId = String(actionPayload?.stageId || '').trim();
    const match = OFFICIAL_STAGE_RE.exec(stageId);
    if (!match) {
      throw new Error('Mã chặng Boss không hợp lệ.');
    }
    const stageIdx = Number(match[1]);
    for (let l = 1; l <= 7; l += 1) {
      if (!curLessons.includes(`s${stageIdx}-l${l}`)) {
        const err = new Error('Bạn cần hoàn thành đủ 7 bài học trong chặng trước khi khiêu chiến Trùm.');
        err.statusCode = 403;
        throw err;
      }
    }

    if (curBosses.includes(stageId)) {
      return {}; // Idempotent
    }

    const nextStageId = stageIdx < 7 ? `stage-${stageIdx + 1}` : stageId;
    const nextUnlocked = Array.from(new Set([...curUnlocked, stageId, nextStageId]));
    const nextElo = Math.min(1650, curElo + 30);
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);
    const quests = normalizeDailyQuestProgress(cur, todayUtc);
    return {
      completedBossStageIds: [...curBosses, stageId],
      unlockedStageIds: nextUnlocked,
      recommendedStageId: nextStageId,
      xp: curXp + 60,
      eloRating: nextElo,
      tier: tierForEloServer(nextElo),
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      dailyQuestProgress: {
        ...quests,
        gamesOrClinicsDone: Math.min(999, quests.gamesOrClinicsDone + 1),
      },
    };
  }

  if (action === 'record_practice_session') {
    const mode = String(actionPayload?.mode || '').trim();
    if (!['blitz_3m', 'survival_3', 'themed', 'coord_60s', 'endgame'].includes(mode)) {
      throw new Error('Chế độ luyện tập không hợp lệ.');
    }
    const rawScore = Math.max(0, Math.min(200, Math.round(Number(actionPayload?.score) || 0)));
    const rawSolved = Math.max(0, Math.min(100, Math.round(Number(actionPayload?.puzzlesSolved) || 0)));
    const quests = normalizeDailyQuestProgress(cur, todayUtc);
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);

    const requestedXp = rawScore > 0 ? Math.min(35, Math.max(5, rawScore * 3)) : 0;
    const xpGrant = awardBoundedDailyPracticeXp(cur, todayUtc, requestedXp);

    const patch = {
      xp: curXp + xpGrant.grant,
      dailyPracticeXpDateUtc: xpGrant.dailyPracticeXpDateUtc,
      dailyPracticeXpEarned: xpGrant.dailyPracticeXpEarned,
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      dailyQuestProgress: {
        ...quests,
        puzzlesSolved: Math.min(999, quests.puzzlesSolved + rawSolved),
        gamesOrClinicsDone:
          mode === 'endgame' && rawScore > 0
            ? Math.min(999, quests.gamesOrClinicsDone + 1)
            : quests.gamesOrClinicsDone,
      },
    };

    if (mode === 'blitz_3m') {
      const prevBest = Math.max(0, Number(cur.puzzleBestBlitz) || 0);
      if (rawScore > prevBest) patch.puzzleBestBlitz = rawScore;
    } else if (mode === 'survival_3') {
      const prevBest = Math.max(0, Number(cur.puzzleBestSurvival) || 0);
      if (rawScore > prevBest) patch.puzzleBestSurvival = rawScore;
    } else if (mode === 'coord_60s') {
      const prevBest = Math.max(0, Number(cur.coordBest60s) || 0);
      if (rawScore > prevBest) patch.coordBest60s = rawScore;
    } else if (mode === 'endgame' && rawScore > 0) {
      const endgameId = String(actionPayload?.endgameId || '').trim();
      if (/^eg-[a-z0-9_-]{2,32}$/.test(endgameId)) {
        const curEg = Array.isArray(cur.completedEndgameIds)
          ? cur.completedEndgameIds.filter((x) => /^eg-[a-z0-9_-]{2,32}$/.test(String(x)))
          : [];
        if (!curEg.includes(endgameId) && curEg.length < 32) {
          patch.completedEndgameIds = [...curEg, endgameId];
        }
      }
    }

    return patch;
  }

  if (action === 'complete_opening_drill') {
    const openingId = String(actionPayload?.openingId || '').trim();
    if (!/^[a-z0-9_-]{3,40}$/.test(openingId)) {
      throw new Error('Mã khai cuộc không hợp lệ.');
    }
    const curMastered = Array.isArray(cur.masteredOpeningIds)
      ? cur.masteredOpeningIds.filter((x) => /^[a-z0-9_-]{3,40}$/.test(String(x)))
      : [];
    const firstTime = !curMastered.includes(openingId);
    const nextMastered =
      firstTime && curMastered.length < 32 ? [...curMastered, openingId] : curMastered;
    const xpGrant = awardBoundedDailyPracticeXp(cur, todayUtc, firstTime ? 25 : 5);
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);
    const quests = normalizeDailyQuestProgress(cur, todayUtc);

    return {
      masteredOpeningIds: nextMastered,
      xp: curXp + xpGrant.grant,
      dailyPracticeXpDateUtc: xpGrant.dailyPracticeXpDateUtc,
      dailyPracticeXpEarned: xpGrant.dailyPracticeXpEarned,
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      dailyQuestProgress: {
        ...quests,
        lessonsOrOpeningsDone: Math.min(999, quests.lessonsOrOpeningsDone + 1),
      },
    };
  }

  if (action === 'complete_mistake_clinic') {
    const fixed = Math.max(1, Math.min(30, Math.round(Number(actionPayload?.mistakesFixed) || 1)));
    const xpGrant = awardBoundedDailyPracticeXp(cur, todayUtc, Math.min(30, 10 + fixed * 4));
    const streakUpdate = computeUpdatedDailyStreak(cur, todayUtc);
    const quests = normalizeDailyQuestProgress(cur, todayUtc);

    return {
      xp: curXp + xpGrant.grant,
      dailyPracticeXpDateUtc: xpGrant.dailyPracticeXpDateUtc,
      dailyPracticeXpEarned: xpGrant.dailyPracticeXpEarned,
      streak: streakUpdate.streak,
      lastProgressDateUtc: streakUpdate.lastProgressDateUtc,
      dailyQuestProgress: {
        ...quests,
        gamesOrClinicsDone: Math.min(999, quests.gamesOrClinicsDone + 1),
      },
    };
  }

  throw new Error('Hành động cập nhật tiến độ học không hợp lệ.');
}

/**
 * Validates and bounds incoming match history records.
 */
export function sanitizeIncomingMatchPayload(ownerUserId, payload = {}, fallbackRandomHex = '000000') {
  const rawId = typeof payload.id === 'string' ? payload.id.trim() : '';
  const id = /^[a-zA-Z0-9_-]{6,64}$/.test(rawId)
    ? rawId
    : `match_${Date.now()}_${fallbackRandomHex}`;

  const mode = VALID_MATCH_MODES.has(payload.mode) ? payload.mode : 'sparring';
  const defaultTimeLabel =
    mode === 'boss' ? 'Đấu Trùm' : mode === 'review' ? 'Phân tích' : 'Đấu Bot';
  const timeLabel = sanitizePlainText(payload.timeLabel, 40) || defaultTimeLabel;
  const whiteName = sanitizePlainText(payload.whiteName, 48) || 'Trắng';
  const blackName = sanitizePlainText(payload.blackName, 48) || 'Đen';

  const whiteElo = Number.isFinite(payload.whiteElo)
    ? Math.max(100, Math.min(3600, Math.round(Number(payload.whiteElo))))
    : null;
  const blackElo = Number.isFinite(payload.blackElo)
    ? Math.max(100, Math.min(3600, Math.round(Number(payload.blackElo))))
    : null;

  const playerSide = payload.playerSide === 'b' ? 'b' : 'w';
  const result = VALID_MATCH_RESULTS.has(String(payload.result || '').trim())
    ? String(payload.result).trim()
    : '1-0';
  const outcome = VALID_MATCH_OUTCOMES.has(payload.outcome) ? payload.outcome : 'win';
  const accuracy = Number.isFinite(payload.accuracy)
    ? Math.max(0, Math.min(100, Math.round(Number(payload.accuracy) * 10) / 10))
    : null;
  const movesCount = Math.max(0, Math.min(600, Math.round(Number(payload.movesCount) || 0)));

  const pgn = String(payload.pgn ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, MAX_PGN_BYTES);

  const nowMs = Date.now();
  const parsedPlayed =
    typeof payload.playedAt === 'string' ? Date.parse(payload.playedAt) : Number.NaN;
  const playedAt =
    Number.isFinite(parsedPlayed) &&
    parsedPlayed > 1_577_836_800_000 &&
    parsedPlayed <= nowMs + 5 * 60_000
      ? new Date(parsedPlayed).toISOString()
      : new Date(nowMs).toISOString();

  return {
    id,
    userId: ownerUserId,
    mode,
    timeLabel,
    whiteName,
    blackName,
    whiteElo,
    blackElo,
    playerSide,
    result,
    outcome,
    accuracy,
    movesCount,
    pgn,
    playedAt,
  };
}
