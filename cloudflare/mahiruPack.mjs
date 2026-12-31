/**
 * Protected Multi-Voice Internal Pack Handler ('mahiru', 'dopamine', 'aatrox').
 *
 * Security invariants:
 * - Zero plaintext codes stored in source code (salted SHA-256 verification only).
 * - High-entropy 16-character alphanumeric invite codes (`duckchess-<voice>-[a-z0-9]{16}`, ~82.7 bits entropy).
 * - Dedicated `VOICE_GRANT_HMAC_SECRET` (>= 32 chars, strictly separate from `*_CODE_HASHES`).
 * - Short-lived expiring HMAC-SHA256 grants (`v3.<voiceId>.<userId>.<expUnixSec>.<sig32>`, default 4h, max 24h)
 *   that MUST match the authenticated caller's active session `userId` and are NEVER accepted via URL `?key=...`.
 */

import { parseCookieHeader, VOICE_GRANT_COOKIE_PREFIX } from './securityGuard.mjs';
import { generateRandomAlnum16 } from './sepayHelper.mjs';

export const VOICE_GRANT_DEFAULT_TTL_SEC = 4 * 3600; // 4 hours
export const VOICE_GRANT_MAX_TTL_SEC = 24 * 3600;    // 24 hours max

export const INTERNAL_VOICE_PACKS = {
  mahiru: {
    id: 'mahiru',
    packDirName: '_mahiru_pack',
    salt: 'duckchess-mahiru-internal-v1:',
    codeRe: /^duckchess-mahiru-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-mahiru-grant-v3:',
    secretEnvKey: 'MAHIRU_CODE_HASHES',
    assets: ['mahiru.png', 'mahiru-avatar.png'],
  },
  dopamine: {
    id: 'dopamine',
    packDirName: '_dopamine_pack',
    salt: 'duckchess-dopamine-internal-v1:',
    codeRe: /^duckchess-dopamine-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-dopamine-grant-v3:',
    secretEnvKey: 'DOPAMINE_CODE_HASHES',
    assets: ['dopamine.png', 'dopamine-avatar.png'],
  },
  aatrox: {
    id: 'aatrox',
    packDirName: '_aatrox_pack',
    salt: 'duckchess-aatrox-internal-v1:',
    codeRe: /^duckchess-aatrox-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-aatrox-grant-v3:',
    secretEnvKey: 'AATROX_CODE_HASHES',
    assets: ['aatrox.png', 'aatrox-avatar.png'],
  },
  rem: {
    id: 'rem',
    packDirName: '_rem_pack',
    salt: 'duckchess-rem-internal-v1:',
    codeRe: /^duckchess-rem-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-rem-grant-v3:',
    secretEnvKey: 'REM_CODE_HASHES',
    assets: ['rem.png', 'rem-avatar.png'],
  },
  luffy: {
    id: 'luffy',
    packDirName: '_luffy_pack',
    salt: 'duckchess-luffy-internal-v1:',
    codeRe: /^duckchess-luffy-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-luffy-grant-v3:',
    secretEnvKey: 'LUFFY_CODE_HASHES',
    assets: ['luffy.png', 'luffy-avatar.png'],
  },
  doraemon: {
    id: 'doraemon',
    packDirName: '_doraemon_pack',
    salt: 'duckchess-doraemon-internal-v1:',
    codeRe: /^duckchess-doraemon-[a-z0-9]{16}$/,
    grantPrefix: 'duckchess-doraemon-grant-v3:',
    secretEnvKey: 'DORAEMON_CODE_HASHES',
    assets: ['doraemon.png', 'doraemon-avatar.png'],
  },
};

const ASSET_TO_VOICE_ID = {
  'mahiru.png': 'mahiru',
  'mahiru-avatar.png': 'mahiru',
  'dopamine.png': 'dopamine',
  'dopamine-avatar.png': 'dopamine',
  'aatrox.png': 'aatrox',
  'aatrox-avatar.png': 'aatrox',
  'rem.png': 'rem',
  'rem-avatar.png': 'rem',
  'luffy.png': 'luffy',
  'luffy-avatar.png': 'luffy',
  'doraemon.png': 'doraemon',
  'doraemon-avatar.png': 'doraemon',
};

const SPOKEN_FILE_TO_LETTER = {
  a: 'a',
  'bê': 'b',
  'xê': 'c',
  'đê': 'd',
  e: 'e',
  'ép': 'f',
  'gờ': 'g',
  'hát': 'h',
};

const SPOKEN_RANK_TO_DIGIT = {
  'một': '1',
  'hai': '2',
  'ba': '3',
  'bốn': '4',
  'năm': '5',
  'sáu': '6',
  'bảy': '7',
  'tám': '8',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
};

const SPOKEN_SQUARE_RE =
  /(?<![\p{L}\p{N}])(a|bê|xê|đê|e|ép|gờ|hát)\s+(một|hai|ba|bốn|năm|sáu|bảy|tám|[1-8])(?![\p{L}\p{N}])/giu;

const ELO_EXPLANATION_PREFIXES = [
  ['chính xác!', 'pre_chinh_xac'],
  ['đã nắm được ý tưởng!', 'pre_nam_y_tuong'],
  ['không sao cả!', 'pre_khong_sao'],
  ['chưa tối ưu!', 'pre_chua_toi_uu'],
];

export function isInternalVoiceId(v) {
  return (
    v === 'mahiru' ||
    v === 'dopamine' ||
    v === 'aatrox' ||
    v === 'rem' ||
    v === 'luffy' ||
    v === 'doraemon'
  );
}

export function resolveVoiceIdForAssetFile(fileName) {
  return ASSET_TO_VOICE_ID[String(fileName || '')] || null;
}

export function sanitizeMahiruServerText(raw) {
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

async function digestHex(algo, input) {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(input));
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function exactHash20(cleanText) {
  const full = await digestHex('SHA-1', `mahiru_exact_v1|${cleanText}`);
  return full.slice(0, 20);
}

export function normalizeInviteCode(rawCode) {
  return String(rawCode || '').trim().toLowerCase();
}

export function detectInviteCodeVoiceId(rawCode) {
  const normalized = normalizeInviteCode(rawCode);
  if (INTERNAL_VOICE_PACKS.mahiru.codeRe.test(normalized)) return 'mahiru';
  if (INTERNAL_VOICE_PACKS.dopamine.codeRe.test(normalized)) return 'dopamine';
  if (INTERNAL_VOICE_PACKS.aatrox.codeRe.test(normalized)) return 'aatrox';
  if (INTERNAL_VOICE_PACKS.rem.codeRe.test(normalized)) return 'rem';
  if (INTERNAL_VOICE_PACKS.luffy.codeRe.test(normalized)) return 'luffy';
  if (INTERNAL_VOICE_PACKS.doraemon.codeRe.test(normalized)) return 'doraemon';
  return null;
}

export async function computeInviteCodeCandidateInfo(rawCode) {
  const normalized = normalizeInviteCode(rawCode);
  const voiceId = detectInviteCodeVoiceId(normalized);
  if (!voiceId) return null;
  const pack = INTERNAL_VOICE_PACKS[voiceId];
  const codeHash = await digestHex('SHA-256', `${pack.salt}${normalized}`);
  return { voiceId, normalizedCode: normalized, codeHash };
}

export async function generateDynamicVoiceGiftCode(voiceId) {
  const pack = INTERNAL_VOICE_PACKS[String(voiceId || '').trim()];
  if (!pack) {
    throw new Error('Gói giọng đọc không hợp lệ để tạo mã quà tặng.');
  }
  const suffix16 = generateRandomAlnum16();
  const giftCode = `duckchess-${pack.id}-${suffix16}`;
  const codeHash = await digestHex('SHA-256', `${pack.salt}${giftCode}`);
  return { voiceId: pack.id, giftCode, codeHash };
}

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hexStr) {
  const clean = String(hexStr || '').trim().toLowerCase();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export const MIN_GIFT_VAULT_SECRET_LENGTH = 32;

async function deriveGiftCodeAesKey(rawSecret) {
  const baseSecret = String(rawSecret || '').trim();
  if (baseSecret.length < MIN_GIFT_VAULT_SECRET_LENGTH) {
    const err = new Error(
      'Hệ thống mã hóa Gift Code tạm ngưng do chưa cấu hình khóa bảo mật VOICE_GRANT_HMAC_SECRET (>= 32 ký tự).',
    );
    err.statusCode = 503;
    throw err;
  }
  const hashBuf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`duckchess-gift-code-aes-gcm-v1:${baseSecret}`),
  );
  return crypto.subtle.importKey('raw', hashBuf, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptGiftCodeForStorage(plainCode, rawSecret) {
  const text = String(plainCode || '').trim();
  if (!text) return null;
  const aesKey = await deriveGiftCodeAesKey(rawSecret);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(text),
  );
  return `enc:v1:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
}

export async function decryptStoredGiftCode(storedValue, rawSecret) {
  if (!storedValue) return null;
  const raw = String(storedValue).trim();
  if (!raw) return null;
  if (!raw.startsWith('enc:v1:')) {
    // Legacy plaintext fallback for rows created prior to encryption upgrade
    return raw;
  }
  const parts = raw.split(':');
  if (parts.length !== 4) return null;
  const iv = hexToBytes(parts[2]);
  const cipher = hexToBytes(parts[3]);
  if (!iv || iv.length !== 12 || !cipher || cipher.length < 17) return null;
  try {
    const aesKey = await deriveGiftCodeAesKey(rawSecret);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}

export function maskRedeemedGiftCode(plainCode) {
  const s = String(plainCode || '').trim();
  if (!s) return null;
  const lastDash = s.lastIndexOf('-');
  if (lastDash !== -1 && s.length - lastDash - 1 >= 10) {
    const prefix = s.slice(0, lastDash + 1);
    const tail = s.slice(lastDash + 1);
    return `${prefix}${tail.slice(0, 4)}********${tail.slice(-4)}`;
  }
  if (s.length <= 8) return '********';
  return `${s.slice(0, 4)}********${s.slice(-4)}`;
}

export async function getVerifiedInternalCodeInfo(rawCode, secretsByVoice) {
  const normalized = normalizeInviteCode(rawCode);
  const voiceId = detectInviteCodeVoiceId(normalized);
  if (!voiceId) return null;

  const pack = INTERNAL_VOICE_PACKS[voiceId];
  const csv = String(secretsByVoice?.[voiceId] || '').trim();
  if (!csv) return null;

  const validHashes = new Set(
    csv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length === 64),
  );
  if (validHashes.size === 0) return null;

  const candidateHash = await digestHex('SHA-256', `${pack.salt}${normalized}`);
  if (!validHashes.has(candidateHash)) return null;
  return { voiceId, codeHash: candidateHash };
}

export async function getVerifiedMahiruCodeHash(rawCode, hashesCsv, voiceId = 'mahiru') {
  const info = await getVerifiedInternalCodeInfo(rawCode, { [voiceId]: hashesCsv });
  return info ? info.codeHash : null;
}

export async function verifyMahiruInviteCode(rawCode, hashesCsv, voiceId = 'mahiru') {
  const matchedHash = await getVerifiedMahiruCodeHash(rawCode, hashesCsv, voiceId);
  return Boolean(matchedHash);
}

function isValidDedicatedGrantSecret(rawSecret) {
  const s = String(rawSecret || '').trim();
  // Must be at least 32 chars and MUST NOT be a comma-separated `*_CODE_HASHES` list!
  if (s.length < 32 || s.includes(',')) return false;
  return true;
}

async function computeVoiceGrantSignature32(voiceId, userId, expSec, grantHmacSecret) {
  const pack = INTERNAL_VOICE_PACKS[voiceId];
  const secret = String(grantHmacSecret || '').trim();
  if (!pack || !isValidDedicatedGrantSecret(secret) || !userId || !Number.isFinite(expSec)) {
    return null;
  }
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    enc.encode(`${pack.grantPrefix}${userId}:${expSec}`),
  );
  const bytes = new Uint8Array(sigBuf);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.slice(0, 32);
}

export async function issueInternalVoiceGrant(
  voiceId,
  userId,
  grantHmacSecret,
  options = {},
) {
  if (!isInternalVoiceId(voiceId)) throw new Error('Invalid voiceId for grant');
  const uid = String(userId || '').trim();
  if (!uid) throw new Error('Missing userId for voice grant');
  if (!isValidDedicatedGrantSecret(grantHmacSecret)) {
    throw new Error('Dedicated VOICE_GRANT_HMAC_SECRET not configured');
  }
  const nowSec = Math.floor((Number(options?.nowMs) || Date.now()) / 1000);
  const ttlSec = Math.max(
    60,
    Math.min(VOICE_GRANT_MAX_TTL_SEC, Number(options?.ttlSec) || VOICE_GRANT_DEFAULT_TTL_SEC),
  );
  const expSec = nowSec + ttlSec;
  const sig32 = await computeVoiceGrantSignature32(voiceId, uid, expSec, grantHmacSecret);
  if (!sig32) throw new Error('Voice grant signing failed');
  return `v3.${voiceId}.${encodeURIComponent(uid)}.${expSec}.${sig32}`;
}

export async function verifyInternalVoiceGrant(
  rawGrant,
  expectedVoiceId,
  grantHmacSecret,
  options = {},
) {
  if (!isInternalVoiceId(expectedVoiceId) || !isValidDedicatedGrantSecret(grantHmacSecret)) {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }
  const token = String(rawGrant || '').trim();
  const parts = token.split('.');
  // Strictly requires v3 expiring format (`v2` permanent grants are rejected)
  if (parts.length !== 5 || parts[0] !== 'v3' || parts[1] !== expectedVoiceId) {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }
  let userId = '';
  try {
    userId = decodeURIComponent(parts[2]).trim();
  } catch {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }
  const expSec = Number.parseInt(parts[3], 10);
  const submittedSig = parts[4].trim().toLowerCase();
  if (!userId || !Number.isFinite(expSec) || !/^[0-9a-f]{32}$/.test(submittedSig)) {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }

  const nowSec = Math.floor((Number(options?.nowMs) || Date.now()) / 1000);
  if (expSec <= nowSec || expSec > nowSec + VOICE_GRANT_MAX_TTL_SEC + 120) {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }

  if (options?.expectedUserId !== undefined) {
    const expectedUid = String(options.expectedUserId || '').trim();
    if (!expectedUid || userId !== expectedUid) {
      return { valid: false, userId: null, voiceId: null, expSec: null };
    }
  }

  const expectedSig = await computeVoiceGrantSignature32(
    expectedVoiceId,
    userId,
    expSec,
    grantHmacSecret,
  );
  if (!expectedSig || expectedSig.length !== submittedSig.length) {
    return { valid: false, userId: null, voiceId: null, expSec: null };
  }
  let diff = 0;
  for (let i = 0; i < expectedSig.length; i += 1) {
    diff |= expectedSig.charCodeAt(i) ^ submittedSig.charCodeAt(i);
  }
  return diff === 0
    ? { valid: true, userId, voiceId: expectedVoiceId, expSec }
    : { valid: false, userId: null, voiceId: null, expSec: null };
}

export async function issueMahiruUserGrant(userId, grantHmacSecret, options = {}) {
  return issueInternalVoiceGrant('mahiru', userId, grantHmacSecret, options);
}

export async function verifyMahiruUserGrant(rawGrant, grantHmacSecret, options = {}) {
  const res = await verifyInternalVoiceGrant(rawGrant, 'mahiru', grantHmacSecret, options);
  return { valid: res.valid, userId: res.userId, expSec: res.expSec };
}

/**
 * Extracts voice grant strictly from HTTP headers (`X-Voice-Grant` / `X-Mahiru-Key`)
 * or HttpOnly `dc_vg_<voiceId>` cookie — NEVER from URL query parameters (`?key=...`)!
 */
export function extractSubmittedVoiceKey(headersGetFn, targetVoiceId = 'mahiru') {
  const fromGrantHeader = headersGetFn('x-voice-grant') || headersGetFn('x-mahiru-key') || '';
  if (fromGrantHeader.trim()) return fromGrantHeader.trim();
  const cookies = parseCookieHeader(headersGetFn('cookie') || '');
  const fromCookie = cookies[`${VOICE_GRANT_COOKIE_PREFIX}${targetVoiceId}`] || '';
  return String(fromCookie).trim();
}

function extractSpokenSquares(textLower) {
  const squares = [];
  SPOKEN_SQUARE_RE.lastIndex = 0;
  let m;
  while ((m = SPOKEN_SQUARE_RE.exec(textLower)) !== null) {
    const f = SPOKEN_FILE_TO_LETTER[m[1].toLowerCase()];
    const r = SPOKEN_RANK_TO_DIGIT[m[2].toLowerCase()];
    if (f && r) squares.push(`${f}${r}`);
  }
  return squares;
}

function parseRecommendedBestMoveSlugs(tailLower) {
  if (!tailLower) return [];
  if (tailLower.includes('nhập thành cánh hậu')) return ['best_ooo'];
  if (tailLower.includes('nhập thành cánh vua') || tailLower.includes('nhập thành')) {
    return ['best_oo'];
  }

  let pieceCode = 'p';
  if (/(?<![\p{L}\p{N}])hậu(?![\p{L}\p{N}])/iu.test(tailLower)) pieceCode = 'q';
  else if (/(?<![\p{L}\p{N}])xe(?![\p{L}\p{N}])/iu.test(tailLower)) pieceCode = 'r';
  else if (/(?<![\p{L}\p{N}])tượng(?![\p{L}\p{N}])/iu.test(tailLower)) pieceCode = 'b';
  else if (/(?<![\p{L}\p{N}])mã(?![\p{L}\p{N}])/iu.test(tailLower)) pieceCode = 'n';
  else if (/(?<![\p{L}\p{N}])vua(?![\p{L}\p{N}])/iu.test(tailLower)) pieceCode = 'k';

  const sqs = extractSpokenSquares(tailLower);
  if (sqs.length === 0) return [];
  const destSq = sqs[sqs.length - 1];
  return [`best_piece_${pieceCode}`, `dest_${destSq}`];
}

export function composeDynamicChessPhraseSlugs(cleanText) {
  const lower = cleanText.toLowerCase();
  const allSquares = extractSpokenSquares(lower);

  let mainPart = lower;
  let recTail = '';
  const recMarkers = [
    'nước an toàn hơn là',
    'nước tốt hơn là',
    'nên cân nhắc',
    'bạn nên đi',
    'nên đi ',
    'nước tối ưu là',
    'bỏ lỡ cơ hội tung đòn',
  ];
  for (const marker of recMarkers) {
    const idx = lower.indexOf(marker);
    if (idx !== -1) {
      mainPart = lower.slice(0, idx);
      recTail = lower.slice(idx + marker.length);
      break;
    }
  }

  const mainSquares = extractSpokenSquares(mainPart);
  const bestRec = parseRecommendedBestMoveSlugs(recTail);

  // STRICT TEMPLATE MATCHING ONLY:
  // Only genuine dynamic move-commentary sentences matching the recorded templates may compose
  // phrase clips. Unscripted UI / Practice Arena / Tricky lines MUST return `[]` (stay silent)
  // rather than playing unrelated canned clips.
  if (/^tuyệt đỉnh![^]*chiếu hết/iu.test(lower)) {
    return ['op_checkmate'];
  }
  if (/^(?:nước đi thiên tài|nước thí quân thiên tài)(?![\p{L}\p{N}])/iu.test(lower)) {
    const sacSq = mainSquares[0] || allSquares[0];
    return sacSq ? ['op_brilliant', `sac_${sacSq}`] : ['op_brilliant', 'm_pressure'];
  }
  if (/^nước đi tuyệt vời!/iu.test(lower)) {
    return ['op_great'];
  }
  if (/^sai lầm nghiêm trọng!/iu.test(lower)) {
    const hangSq =
      lower.includes('bỏ không') && mainSquares.length > 0
        ? mainSquares[mainSquares.length - 1]
        : null;
    return [
      'op_blunder',
      hangSq ? `hang_${hangSq}` : 'm_blunder_drop',
      ...bestRec,
    ];
  }
  if (/^sai lầm!/iu.test(lower)) {
    const hangSq =
      (lower.includes('không ai bảo vệ') || lower.includes('bỏ không')) && mainSquares.length > 0
        ? mainSquares[mainSquares.length - 1]
        : null;
    return [
      'op_mistake',
      hangSq ? `hang_${hangSq}` : 'm_mistake_drop',
      ...bestRec,
    ];
  }
  if (/^đáng tiếc![^]*bỏ lỡ/iu.test(lower)) {
    return ['op_miss', 'm_miss_tactic', ...bestRec];
  }
  if (
    /^nước\s+.+\s+hơi chậm nhịp[,;]/iu.test(lower) ||
    /^nước đi tại\s+.+\s+làm giảm ưu thế[,;]/iu.test(lower)
  ) {
    return ['op_inaccuracy', ...bestRec];
  }
  if (/^đúng bài khai cuộc(?![\p{L}\p{N}])/iu.test(lower)) {
    const sq = mainSquares[mainSquares.length - 1];
    return sq ? ['op_book', `pos_${sq}`] : ['op_book'];
  }
  if (
    /^rất tốt!\s+.+\s+nhập thành/iu.test(lower) ||
    /^nhập thành đưa vua về(?![\p{L}\p{N}])/iu.test(lower)
  ) {
    return lower.includes('nhập thành cánh hậu') ? ['op_castle_q'] : ['op_castle_k'];
  }
  if (/^chính xác!\s+.+\s+ăn hơn quân và gia tăng ưu thế/iu.test(lower)) {
    return ['op_capture_gain'];
  }
  if (/^lưu ý[,:]?\s+.+\s+đưa hậu ra (?:quá )?sớm/iu.test(lower)) {
    return ['op_early_queen'];
  }
  if (/^(?:đòn tấn công kép!|chính xác!\s+đòn chĩa đôi(?![\p{L}\p{N}]))/iu.test(lower)) {
    const sq = mainSquares[0];
    return sq ? ['m_fork', `pos_${sq}`] : ['m_fork'];
  }
  if (/^(?:vua|hậu|xe|tượng|mã|tốt)\s+ở\s+.+\s+ghim\s+/iu.test(lower)) {
    return ['m_pin'];
  }
  if (/^(?:vua|hậu|xe|tượng|mã|tốt)\s+ở\s+.+\s+tạo đòn xiên(?![\p{L}\p{N}])/iu.test(lower)) {
    return ['m_skewer'];
  }
  if (/^khi rời ô\s+.+\s+mở đường cho(?![\p{L}\p{N}])/iu.test(lower)) {
    return ['m_discovered'];
  }
  if (/^nước chiếu\s+.+\s+buộc vua đối phương phải đỡ/iu.test(lower)) {
    return ['op_check'];
  }
  if (/^(?:vua|hậu|xe|tượng|mã|tốt)\s+tại\s+.+\s+gia tăng sức ép trực tiếp/iu.test(lower)) {
    const sq = mainSquares[0];
    return sq ? ['m_pressure', `pos_${sq}`] : ['m_pressure'];
  }
  if (/^bước ngoặt lớn!\s+.+\s+phong cấp thành\s+/iu.test(lower)) {
    return ['op_capture_gain'];
  }
  if (
    /^nước\s+.+\s+rất chắc chắn,\s+giúp\s+.+\s+đặt\s+.+\s+ở vị trí đẹp/iu.test(lower) ||
    /^(?:vua|hậu|xe|tượng|mã|tốt)\s+phát triển lên\s+.+\s+giúp củng cố cấu trúc quân/iu.test(lower) ||
    /^(?:xử lý bình tĩnh|phòng thủ chuẩn xác|trao đổi quân hợp lý|đổi quân gọn gàng|kỹ thuật tàn cuộc chuẩn|kích hoạt vua cờ tàn|đẩy tốt thông nguy hiểm|kiểm soát trung tâm|củng cố trục trung tâm|phát triển quân nhẹ chuẩn mực|triển khai lực lượng nhịp nhàng|đột nhập hàng ngang xung yếu|chiếm tuyến cột dọc|tái bố trí quân nặng|gia cố phòng tuyến|chiếm tiền đồn chiến lược|cải thiện tầm hoạt động|phối hợp hậu linh hoạt|điều chuyển hậu chuẩn xác|nước cờ phòng ngừa tinh tế|củng cố cấu trúc tốt|mở rộng không gian|củng cố an toàn vua|điều quân có chiều sâu|nước cờ vị trí chắc chắn|tái cơ cấu lực lượng)[,:]\s+/iu.test(
      lower,
    )
  ) {
    const destSq = mainSquares[mainSquares.length - 1] || allSquares[0];
    return destSq ? ['op_good_solid', `pos_${destSq}`] : ['op_good_solid'];
  }

  // Unscripted sentence -> return empty so caller stays strictly silent!
  return [];
}

export function concatMp3Buffers(arrays) {
  let total = 0;
  for (const a of arrays) total += a.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

export async function resolveMahiruPackAudioBytes(rawText, readPackAsset) {
  const cleanText = sanitizeMahiruServerText(rawText);
  if (!cleanText) return null;

  const exactCandidates = [cleanText];
  const tightPunct = cleanText.replace(/\s+([,!.?])/g, '$1');
  if (tightPunct !== cleanText) exactCandidates.push(tightPunct);

  for (const cand of exactCandidates) {
    const h20 = await exactHash20(cand);
    const exactBytes = await readPackAsset(`audio/exact/${h20}.mp3`);
    if (exactBytes && exactBytes.byteLength > 256) {
      return exactBytes;
    }
  }

  const lower = cleanText.toLowerCase();
  for (const [prefixStr, prefixSlug] of ELO_EXPLANATION_PREFIXES) {
    if (lower.startsWith(prefixStr)) {
      const rest = sanitizeMahiruServerText(cleanText.slice(prefixStr.length));
      if (rest) {
        const restHash = await exactHash20(rest);
        const [preBytes, restBytes] = await Promise.all([
          readPackAsset(`audio/phrases/${prefixSlug}.mp3`),
          readPackAsset(`audio/exact/${restHash}.mp3`),
        ]);
        if (preBytes && restBytes && restBytes.byteLength > 256) {
          return concatMp3Buffers([preBytes, restBytes]);
        }
      }
    }
  }

  const slugs = composeDynamicChessPhraseSlugs(cleanText);
  if (slugs.length === 0) return null;

  const buffers = await Promise.all(
    slugs.map((slug) => readPackAsset(`audio/phrases/${slug}.mp3`)),
  );
  // Require EVERY requested phrase segment to exist so partial/broken sentences never play
  if (buffers.some((b) => !b || b.byteLength <= 256)) return null;
  return concatMp3Buffers(buffers);
}
