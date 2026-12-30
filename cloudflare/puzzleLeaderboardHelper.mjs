/**
 * Server-Side Puzzle Leaderboard Verifier, Vietnam Timezone (UTC+7) Period Helper,
 * and Daily / Monthly Reward Specification.
 * Pure Web Standard Runtime (zero node:* imports) — shared identically between
 * Cloudflare Workers/D1 and Node.js SQLite Backend.
 */

import { PUZZLE_SOLUTIONS_CATALOG } from './puzzleSolutionsCatalog.mjs';
import { getVietnamDateYmd } from './sepayHelper.mjs';

export const VALID_PUZZLE_LB_PERIODS = new Set(['day', 'month', 'total']);
export const VALID_PUZZLE_LB_METRICS = new Set(['blitz_3m', 'survival_3']);
export const VALID_PUZZLE_RUN_MODES = new Set(['blitz_3m', 'survival_3', 'themed']);

export const MAX_CATALOG_PUZZLES = Object.keys(PUZZLE_SOLUTIONS_CATALOG).length;
export const PUZZLE_NONCE_RETENTION_MS = 60 * 60_000; // 1 hour anti-replay retention (> max token TTL)

/**
 * Monthly Leaderboard rewards officially start from January 2027 ('2027-01').
 * December 2026 ('2026-12') is warm-up only (no monthly payout).
 */
export const MONTHLY_REWARD_START_KEY = '2027-01';

export const PUZZLE_VOICE_CHOICE_CATALOG = [
  {
    voiceId: 'doraemon',
    nameVi: 'Mèo Ú Doraemon',
    colorHex: '#38BDF8',
    thumbSrc: '/assets/chest/voices/doraemon.png',
  },
  {
    voiceId: 'dopamine',
    nameVi: 'Full Thanh Đôpamine',
    colorHex: '#A855F7',
    thumbSrc: '/assets/chest/voices/dopamine.png',
  },
  {
    voiceId: 'rem',
    nameVi: 'Hầu Gái Rem',
    colorHex: '#EC4899',
    thumbSrc: '/assets/chest/voices/rem.png',
  },
  {
    voiceId: 'aatrox',
    nameVi: 'Quỷ Kiếm Darking',
    colorHex: '#EF4444',
    thumbSrc: '/assets/chest/voices/aatrox.png',
  },
  {
    voiceId: 'luffy',
    nameVi: 'Thuyền Trưởng Luffy',
    colorHex: '#F59E0B',
    thumbSrc: '/assets/chest/voices/luffy.png',
  },
  {
    voiceId: 'mahiru',
    nameVi: 'Trợ Lý Mahiru',
    colorHex: '#F472B6',
    thumbSrc: '/assets/chest/voices/mahiru.png',
  },
];

const VALID_REWARD_VOICE_IDS = new Set(PUZZLE_VOICE_CHOICE_CATALOG.map((v) => v.voiceId));

export function isValidPuzzleRewardVoiceId(voiceId) {
  return VALID_REWARD_VOICE_IDS.has(String(voiceId || '').trim());
}

export function getPuzzleVoiceChoiceMeta(voiceId) {
  const clean = String(voiceId || '').trim();
  return PUZZLE_VOICE_CHOICE_CATALOG.find((v) => v.voiceId === clean) || null;
}

/**
 * Returns the canonical reward rule for a given leaderboard period & 1-based rank:
 * - Daily ('day'):
 *   - Top 1, 2, 3 -> +1 Gem each
 * - Monthly ('month'):
 *   - Active starting from `MONTHLY_REWARD_START_KEY` ('2027-01'; '2026-12' is warm-up)
 *   - Top 1 -> Choose 1 Voice of choice (`voice_choice`)
 *   - Top 2, 3 -> +10 Gems each
 *   - Top 4..10 -> +5 Gems each
 * - All-Time ('total'):
 *   - Hall of Fame prestige (`null`)
 */
export function getPuzzleRankRewardSpec(periodType, periodKey, rank) {
  const r = Number(rank);
  if (!Number.isInteger(r) || r < 1) return null;

  if (periodType === 'day') {
    if (r >= 1 && r <= 3) {
      return {
        rewardKind: 'gems',
        gemAmount: 1,
        labelVi: '+1 Gem',
        activeForPeriod: true,
      };
    }
    return null;
  }

  if (periodType === 'month') {
    const activeForPeriod = String(periodKey || '') >= MONTHLY_REWARD_START_KEY;
    if (r === 1) {
      return {
        rewardKind: 'voice_choice',
        gemAmount: 0,
        labelVi: 'Chọn 1 Voice',
        activeForPeriod,
      };
    }
    if (r === 2 || r === 3) {
      return {
        rewardKind: 'gems',
        gemAmount: 10,
        labelVi: '+10 Gems',
        activeForPeriod,
      };
    }
    if (r >= 4 && r <= 10) {
      return {
        rewardKind: 'gems',
        gemAmount: 5,
        labelVi: '+5 Gems',
        activeForPeriod,
      };
    }
    return null;
  }

  return null;
}

export function formatPeriodDisplayVi(periodType, periodKey) {
  const key = String(periodKey || '');
  if (periodType === 'day') {
    const [y, m, d] = key.split('-');
    return d && m && y ? `${d}/${m}/${y}` : key;
  }
  if (periodType === 'month') {
    const [y, m] = key.split('-');
    return m && y ? `${m}/${y}` : key;
  }
  return 'Toàn thời gian';
}

export function formatPuzzleRewardTxNoteVi({ periodType, periodKey, metric, rank, gemAmount }) {
  const fmt = formatPeriodDisplayVi(periodType, periodKey);
  const unit = Number(gemAmount) === 1 ? 'Gem' : 'Gems';
  const modeVi = metric === 'survival_3' ? 'Sinh Tồn' : 'Blitz 3p';
  if (periodType === 'day') {
    return `Thưởng Top #${rank} BXH Puzzle (${modeVi}) Ngày ${fmt} (+${gemAmount} ${unit})`;
  }
  return `Thưởng Top #${rank} BXH Puzzle (${modeVi}) Tháng ${fmt} (+${gemAmount} ${unit})`;
}

const UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const NONCE_HEX_RE = /^[0-9a-f]{16,32}$/;
const SIG_HEX_RE = /^[0-9a-f]{32}$/;

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex16() {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function resolvePuzzleRunHmacSecret(envLike = {}) {
  const explicit = String(
    envLike?.VOICE_GRANT_HMAC_SECRET || envLike?.SESSION_HMAC_SECRET || '',
  ).trim();
  const base = explicit.length >= 16 ? explicit : 'duckchess-local-dev-puzzle-run-hmac-fallback-v1';
  return `duckchess-puzzle-run-hmac-v1:${base}`;
}

async function computeHmacHex32(secretMaterial, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretMaterial),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return bytesToHex(new Uint8Array(sig)).slice(0, 32);
}

/**
 * Computes canonical Vietnam (`UTC+7`, reset at 00:00 ICT) leaderboard period keys.
 */
export function getVietnamLeaderboardPeriods(nowMs = Date.now()) {
  const dayKey = getVietnamDateYmd(nowMs); // 'YYYY-MM-DD' in UTC+7
  const monthKey = dayKey.slice(0, 7); // 'YYYY-MM' in UTC+7
  return {
    dayKey,
    monthKey,
    totalKey: 'all',
  };
}

export function resolvePeriodKeyForType(periodType, nowMs = Date.now()) {
  const periods = getVietnamLeaderboardPeriods(nowMs);
  if (periodType === 'day') return periods.dayKey;
  if (periodType === 'month') return periods.monthKey;
  return periods.totalKey;
}

export function normalizeLeaderboardQuery(raw = {}) {
  const rawPeriod = String(raw?.period || 'day').trim().toLowerCase();
  const rawMetric = String(raw?.metric || 'blitz_3m').trim().toLowerCase();
  const period = VALID_PUZZLE_LB_PERIODS.has(rawPeriod) ? rawPeriod : 'day';
  const metric = VALID_PUZZLE_LB_METRICS.has(rawMetric) ? rawMetric : 'blitz_3m';
  const rawLimit = Number(raw?.limit);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
    : 50;
  return { period, metric, limit };
}

/**
 * Issues a stateless HMAC-SHA256 signed puzzle run ticket (`pzl1.<mode>.<issuedAtMs>.<nonce>.<sig32>`).
 * Costs 0 D1 writes on run start.
 */
export async function createPuzzleRunToken({
  userId,
  mode,
  secret,
  nowMs = Date.now(),
}) {
  const uid = String(userId || '').trim();
  const cleanMode = String(mode || '').trim();
  if (!uid) {
    const err = new Error('Thiếu thông tin người dùng cho lượt giải bài.');
    err.statusCode = 401;
    throw err;
  }
  if (!VALID_PUZZLE_RUN_MODES.has(cleanMode)) {
    const err = new Error('Chế độ giải bài không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  const secretKey =
    typeof secret === 'string' && secret.startsWith('duckchess-puzzle-run-hmac-v1:')
      ? secret
      : resolvePuzzleRunHmacSecret({ VOICE_GRANT_HMAC_SECRET: secret });

  const ts = Math.floor(Number(nowMs) || Date.now());
  const nonce = randomHex16();
  const msg = `${uid}|${cleanMode}|${ts}|${nonce}`;
  const sig = await computeHmacHex32(secretKey, msg);
  return {
    runToken: `pzl1.${cleanMode}.${ts}.${nonce}.${sig}`,
    mode: cleanMode,
    issuedAtMs: ts,
    nonce,
  };
}

/**
 * Verifies a single puzzle's submitted UCI move sequence against the canonical 84-puzzle catalog.
 */
export function verifySinglePuzzleSolution(puzzleId, movesUci) {
  const id = String(puzzleId || '').trim();
  if (!id || !Object.prototype.hasOwnProperty.call(PUZZLE_SOLUTIONS_CATALOG, id)) {
    return false;
  }
  const expectedSteps = PUZZLE_SOLUTIONS_CATALOG[id];
  if (!Array.isArray(expectedSteps) || expectedSteps.length === 0) {
    return false;
  }
  if (!Array.isArray(movesUci) || movesUci.length !== expectedSteps.length) {
    return false;
  }

  for (let stepIdx = 0; stepIdx < expectedSteps.length; stepIdx += 1) {
    const submitted = String(movesUci[stepIdx] || '').trim().toLowerCase();
    if (!UCI_MOVE_RE.test(submitted)) {
      return false;
    }
    const candidates = expectedSteps[stepIdx];
    const matched = candidates.some((sol) => {
      const cleanSol = String(sol || '').trim().toLowerCase();
      return (
        cleanSol === submitted ||
        (cleanSol.length === 4 && cleanSol === submitted.slice(0, 4))
      );
    });
    if (!matched) {
      return false;
    }
  }
  return true;
}

/**
 * Verifies a puzzle run submission (HMAC runToken + expiry + plausible elapsed time + canonical UCI move proofs).
 */
export async function verifyPuzzleSubmission({
  userId,
  mode,
  runToken,
  solves,
  secret,
  nowMs = Date.now(),
  skipMinElapsedCheck = false,
}) {
  const uid = String(userId || '').trim();
  const cleanMode = String(mode || '').trim();
  if (!uid) {
    const err = new Error('Phiên người dùng không hợp lệ.');
    err.statusCode = 401;
    throw err;
  }
  if (!VALID_PUZZLE_RUN_MODES.has(cleanMode)) {
    const err = new Error('Chế độ giải bài không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const rawToken = String(runToken || '').trim();
  const parts = rawToken.split('.');
  if (parts.length !== 5 || parts[0] !== 'pzl1') {
    const err = new Error('Mã phiên giải bài không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  const [, tokenMode, tsStr, nonce, sig] = parts;
  const issuedAtMs = Number(tsStr);
  if (
    tokenMode !== cleanMode ||
    !Number.isInteger(issuedAtMs) ||
    issuedAtMs <= 0 ||
    !NONCE_HEX_RE.test(nonce) ||
    !SIG_HEX_RE.test(sig)
  ) {
    const err = new Error('Mã phiên giải bài không hợp lệ hoặc bị sai chế độ.');
    err.statusCode = 400;
    throw err;
  }

  const secretKey =
    typeof secret === 'string' && secret.startsWith('duckchess-puzzle-run-hmac-v1:')
      ? secret
      : resolvePuzzleRunHmacSecret({ VOICE_GRANT_HMAC_SECRET: secret });

  const expectedSig = await computeHmacHex32(
    secretKey,
    `${uid}|${cleanMode}|${issuedAtMs}|${nonce}`,
  );
  if (!timingSafeHexEqual(sig, expectedSig)) {
    const err = new Error('Chữ ký phiên giải bài không hợp lệ.');
    err.statusCode = 403;
    throw err;
  }

  const currentMs = Math.floor(Number(nowMs) || Date.now());
  if (issuedAtMs > currentMs + 5_000) {
    const err = new Error('Thời gian khởi tạo phiên giải bài không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const elapsedMs = Math.max(0, currentMs - issuedAtMs);
  const maxTtlMs = cleanMode === 'blitz_3m' ? 5 * 60_000 : 45 * 60_000;
  if (elapsedMs > maxTtlMs) {
    const err = new Error('Phiên giải bài đã hết hạn. Vui lòng bắt đầu lượt mới.');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(solves)) {
    const err = new Error('Danh sách lời giải gửi lên không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  if (solves.length > MAX_CATALOG_PUZZLES + 16) {
    const err = new Error('Số lượng lời giải vượt quá giới hạn cho phép.');
    err.statusCode = 400;
    throw err;
  }

  const seenIds = new Set();
  const verifiedIds = [];

  for (const item of solves) {
    if (!item || typeof item !== 'object') {
      const err = new Error('Dữ liệu nước đi giải bài không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }
    const pid = String(item.puzzleId || '').trim();
    if (!pid || seenIds.has(pid)) {
      continue;
    }
    if (!verifySinglePuzzleSolution(pid, item.movesUci)) {
      const err = new Error('Phát hiện lời giải không khớp đáp án chuẩn của thế cờ.');
      err.statusCode = 400;
      throw err;
    }
    seenIds.add(pid);
    verifiedIds.push(pid);
    if (verifiedIds.length >= MAX_CATALOG_PUZZLES) {
      break;
    }
  }

  const verifiedCount = cleanMode === 'themed' ? Math.min(1, verifiedIds.length) : verifiedIds.length;

  if (!skipMinElapsedCheck && verifiedCount > 0) {
    const minRequiredMs =
      cleanMode === 'themed'
        ? 250
        : Math.min(verifiedCount * 450, 165_000);
    if (elapsedMs < minRequiredMs) {
      const err = new Error('Tốc độ gửi lời giải bất thường. Vui lòng giải trực tiếp trên bàn cờ.');
      err.statusCode = 400;
      throw err;
    }
  }

  return {
    nonce,
    mode: cleanMode,
    issuedAtMs,
    elapsedMs,
    verifiedCount,
    verifiedPuzzleIds: verifiedIds.slice(0, verifiedCount),
    blitzScore: cleanMode === 'blitz_3m' ? verifiedCount : 0,
    survivalScore: cleanMode === 'survival_3' ? verifiedCount : 0,
  };
}
