/**
 * Server-Side Puzzle Leaderboard Verifier, Vietnam Timezone (UTC+7) Period Helper,
 * and Daily / Monthly Reward Specification.
 * Pure Web Standard Runtime (zero node:* imports) — shared identically between
 * Cloudflare Workers/D1 and Node.js SQLite Backend.
 */

import {
  buildAuthoritativeProgressiveWaveDeck,
  getAuthoritativePuzzleById,
  PUZZLE_AUTHORITATIVE_BANK,
  toPublicServerPuzzlePrompt,
} from './puzzleAuthoritativeBank.mjs';
import { PUZZLE_SOLUTIONS_CATALOG } from './puzzleSolutionsCatalog.mjs';
import { getVietnamDateYmd } from './sepayHelper.mjs';

export {
  buildAuthoritativeProgressiveWaveDeck,
  getAuthoritativePuzzleById,
  PUZZLE_AUTHORITATIVE_BANK,
  toPublicServerPuzzlePrompt,
};

export const VALID_PUZZLE_LB_PERIODS = new Set(['month']);
export const VALID_PUZZLE_LB_METRICS = new Set(['blitz_3m', 'survival_3']);
export const VALID_PUZZLE_RUN_MODES = new Set(['blitz_3m', 'survival_3', 'themed']);

export const MAX_CATALOG_PUZZLES = Object.keys(PUZZLE_SOLUTIONS_CATALOG).length;
export const PUZZLE_NONCE_RETENTION_MS = 60 * 60_000; // 1 hour anti-replay retention (> max token TTL)
export const MIN_PUZZLE_HMAC_SECRET_LENGTH = 32;
export const BLITZ_3M_PLAY_WINDOW_MS = 180_000; // 3 minutes competitive timer
export const BLITZ_3M_MAX_RUN_TTL_MS = 195_000; // 180s play window + 15s network grace ([HIGH-09])
export const SURVIVAL_3_MAX_RUN_TTL_MS = 45 * 60_000;
export const MIN_HUMAN_PUZZLE_SOLVE_STEP_MS = 180;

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
 * Returns the canonical reward rule for the Monthly leaderboard & 1-based rank:
 * - Monthly ('month'):
 *   - Active starting from `MONTHLY_REWARD_START_KEY` ('2027-01'; '2026-12' is warm-up)
 *   - Top 1 -> Choose 1 Voice of choice (`voice_choice`)
 *   - Top 2, 3 -> +10 Gems each
 *   - Top 4..10 -> +5 Gems each
 */
export function getPuzzleRankRewardSpec(periodType, periodKey, rank) {
  const r = Number(rank);
  if (!Number.isInteger(r) || r < 1) return null;

  if (periodType === 'month') {
    const activeForPeriod = String(periodKey || '') >= MONTHLY_REWARD_START_KEY;
    if (r === 1) {
      return {
        rewardKind: 'voice_choice',
        gemAmount: 0,
        labelVi: 'Rương Tự Chọn Voice',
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
  if (explicit.length < MIN_PUZZLE_HMAC_SECRET_LENGTH) {
    const err = new Error(
      'Hệ thống Bảng Xếp Hạng Puzzle tạm ngưng do chưa cấu hình khóa bảo mật VOICE_GRANT_HMAC_SECRET (>= 32 ký tự).',
    );
    err.statusCode = 503;
    throw err;
  }
  return `duckchess-puzzle-run-hmac-v1:${explicit}`;
}

function normalizeValidatedRunSecretKey(secret) {
  if (typeof secret === 'string' && secret.startsWith('duckchess-puzzle-run-hmac-v1:')) {
    const rawPart = secret.slice('duckchess-puzzle-run-hmac-v1:'.length).trim();
    if (rawPart.length < MIN_PUZZLE_HMAC_SECRET_LENGTH) {
      const err = new Error(
        'Khóa ký phiên Bảng Xếp Hạng Puzzle không đủ độ dài tối thiểu (>= 32 ký tự).',
      );
      err.statusCode = 503;
      throw err;
    }
    return `duckchess-puzzle-run-hmac-v1:${rawPart}`;
  }
  return resolvePuzzleRunHmacSecret({ VOICE_GRANT_HMAC_SECRET: secret });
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

export function resolvePeriodKeyForType(_periodType, nowMs = Date.now()) {
  const periods = getVietnamLeaderboardPeriods(nowMs);
  return periods.monthKey;
}

export function normalizeLeaderboardQuery(raw = {}) {
  const rawPeriod = String(raw?.period || 'month').trim().toLowerCase();
  const rawMetric = String(raw?.metric || 'blitz_3m').trim().toLowerCase();
  const period = VALID_PUZZLE_LB_PERIODS.has(rawPeriod) ? rawPeriod : 'month';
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
  const secretKey = normalizeValidatedRunSecretKey(secret);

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

  const secretKey = normalizeValidatedRunSecretKey(secret);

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
  const maxTtlMs =
    cleanMode === 'blitz_3m' ? BLITZ_3M_MAX_RUN_TTL_MS : SURVIVAL_3_MAX_RUN_TTL_MS;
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

/**
 * Grades a single UCI move against step `stepIdx` (`1` or `2`) of an authoritative server puzzle.
 */
export function matchAuthoritativePuzzleStepMove(puzzle, stepIdx, rawMoveUci) {
  if (!puzzle) return { validFormat: false, matched: false };
  const submitted = String(rawMoveUci || '').trim().toLowerCase();
  if (!UCI_MOVE_RE.test(submitted)) {
    return { validFormat: false, matched: false };
  }
  const candidates =
    stepIdx === 2 && Array.isArray(puzzle.secondSolutionUci)
      ? puzzle.secondSolutionUci
      : puzzle.solutionUci;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { validFormat: true, matched: false };
  }
  const matched = candidates.some((sol) => {
    const cleanSol = String(sol || '').trim().toLowerCase();
    return (
      cleanSol === submitted ||
      (cleanSol.length === 4 && cleanSol === submitted.slice(0, 4))
    );
  });
  return { validFormat: true, matched };
}

/**
 * Evaluates an unranked `themed` training move or solution reveal request on the server
 * so client bundles never need to ship `solutionUci` or `secondSolutionUci`.
 */
export function evaluatePracticePuzzleStep({
  puzzleId,
  stepIdx = 1,
  moveUci = '',
  revealSolution = false,
} = {}) {
  const puzzle = getAuthoritativePuzzleById(puzzleId);
  if (!puzzle) {
    const err = new Error('Không tìm thấy thế cờ luyện tập.');
    err.statusCode = 404;
    throw err;
  }
  const cleanStep = Number(stepIdx) === 2 && puzzle.totalSteps === 2 ? 2 : 1;
  const activeSolution =
    cleanStep === 2 && Array.isArray(puzzle.secondSolutionUci)
      ? puzzle.secondSolutionUci
      : puzzle.solutionUci;

  if (revealSolution) {
    return {
      correct: false,
      completedPuzzle: false,
      nextStepIdx: cleanStep,
      opponentReplyUci: cleanStep === 1 ? puzzle.opponentReplyUci || null : null,
      solutionUci: activeSolution,
      explanationVi: puzzle.explanationVi || null,
    };
  }

  const check = matchAuthoritativePuzzleStepMove(puzzle, cleanStep, moveUci);
  if (!check.validFormat) {
    const err = new Error('Định dạng nước đi UCI không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  if (!check.matched) {
    return {
      correct: false,
      completedPuzzle: false,
      nextStepIdx: cleanStep,
      opponentReplyUci: null,
      solutionUci: null,
      explanationVi: null,
    };
  }

  if (cleanStep === 1 && puzzle.totalSteps === 2 && puzzle.opponentReplyUci) {
    return {
      correct: true,
      completedPuzzle: false,
      nextStepIdx: 2,
      opponentReplyUci: puzzle.opponentReplyUci,
      solutionUci: null,
      explanationVi: null,
    };
  }

  return {
    correct: true,
    completedPuzzle: true,
    nextStepIdx: cleanStep,
    opponentReplyUci: null,
    solutionUci: activeSolution,
    explanationVi: puzzle.explanationVi || null,
  };
}
