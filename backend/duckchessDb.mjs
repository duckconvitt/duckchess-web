import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeServerProgressionPatch,
  escapeSqlLikeLiteral,
  isValidSessionTokenFormat,
  MAX_SESSIONS_PER_USER,
  sanitizeAllowedProfilePatch,
  sanitizeIncomingMatchPayload,
  sanitizePlainText,
  SESSION_MAX_AGE_MS,
} from '../cloudflare/securityGuard.mjs';
import {
  buildLuffyBossStatusPayload,
  computeLuffyRaidTier,
  executeAuthoritativeLuffyTurn,
  formatLuffyCooldownVi,
  LUFFY_BOSS_ATTEMPT_TTL_MS,
  LUFFY_BOSS_COOLDOWN_MS,
  LUFFY_BOSS_PITY_MIN_PLIES,
  LUFFY_TIER_ELOS,
  verifyLuffyBossMatchPgn,
} from '../cloudflare/luffyBossValidator.mjs';
import { maskRedeemedGiftCode, MIN_GIFT_VAULT_SECRET_LENGTH } from '../cloudflare/mahiruPack.mjs';
import {
  BLITZ_3M_MAX_RUN_TTL_MS,
  buildAuthoritativeProgressiveWaveDeck,
  formatPeriodDisplayVi,
  formatPuzzleRewardTxNoteVi,
  getAuthoritativePuzzleById,
  getPuzzleRankRewardSpec,
  getPuzzleVoiceChoiceMeta,
  getVietnamLeaderboardPeriods,
  isValidPuzzleRewardVoiceId,
  matchAuthoritativePuzzleStepMove,
  MIN_HUMAN_PUZZLE_SOLVE_STEP_MS,
  MIN_PUZZLE_HMAC_SECRET_LENGTH,
  MONTHLY_REWARD_START_KEY,
  normalizeLeaderboardQuery,
  PUZZLE_NONCE_RETENTION_MS,
  PUZZLE_VOICE_CHOICE_CATALOG,
  resolvePeriodKeyForType,
  resolvePuzzleRunHmacSecret,
  SURVIVAL_3_MAX_RUN_TTL_MS,
  toPublicServerPuzzlePrompt,
  VALID_PUZZLE_RUN_MODES,
} from '../cloudflare/puzzleLeaderboardHelper.mjs';
import {
  buildCanonicalSepayTxKey,
  buildSepayDonateClientConfig,
  CAMPAIGN_FULL_REWARD_GEMS,
  computeDonateGemsFromVnd,
  DAILY_CHECKIN_REWARD_GEMS,
  diffYmdDays,
  evaluateCurriculumCompletion,
  extractPublicCodeFromSepayPayload,
  generateRandomAlnum16,
  getShopPieceThemeSpec,
  getVietnamDateYmd,
  hasConflictingDualSepayMemos,
  isExtensionVipOnlySepayPayload,
  LUFFY_WIN_REWARD_GEMS,
  mapVoiceChestHistoryRow,
  NEW_YEAR_2027_LIXI_DATE_VN,
  normalizeSepayBankAccount,
  pickRandomUnownedVoiceFromChest,
  pickRandomVoiceFromChest,
  rollNewYear2027LixiGems,
  SEPAY_MIN_DONATE_VND,
  VOICE_CHEST_COST_GEMS,
  VOICE_INVITE_CODE_SALTS,
} from '../cloudflare/sepayHelper.mjs';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

export const CONSENT_VERSION_VN = '2026.1-VN';
export const CONSENT_ERROR_VI =
  'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo vệ dữ liệu cá nhân theo quy định pháp luật Việt Nam.';

const AVATAR_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#a855f7', '#ec4899'];
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const VALID_TIERS = new Set(['beginner', 'novice', 'intermediate', 'club', 'advanced']);
const COMMUNITY_SEED_USERS = [
  { id: 'seed_minhquan', username: 'minhquan', publicCode: 'DC-100001', displayName: 'Minh Quân', bio: 'Yêu chiến thuật chĩa đôi & cờ nhanh 10 phút.', avatarColor: '#0ea5e9', eloRating: 860 },
  { id: 'seed_anhkhoa', username: 'anhkhoa', publicCode: 'DC-100002', displayName: 'Anh Khoa', bio: 'Thành viên CLB Cờ Vua DuckChess Hà Nội.', avatarColor: '#10b981', eloRating: 1240 },
  { id: 'seed_kientuongvit', username: 'kientuongvit', publicCode: 'DC-100003', displayName: 'Kiện Tướng Vịt', bio: 'Chuyên gia tàn cuộc Xe & huấn luyện viên cộng đồng.', avatarColor: '#a855f7', eloRating: 1620 },
  { id: 'seed_vitchamchi', username: 'vitchamchi', publicCode: 'DC-100004', displayName: 'Vịt Con Chăm Chỉ', bio: 'Đang luyện lộ trình nhập môn DuckChess mỗi tối!', avatarColor: '#f59e0b', eloRating: 520 },
];
const SEEDED_USER_IDS = new Set(COMMUNITY_SEED_USERS.map((u) => u.id));

function tierForElo(elo) {
  if (elo < 480) return 'beginner';
  if (elo < 800) return 'novice';
  if (elo < 1150) return 'intermediate';
  if (elo < 1450) return 'club';
  return 'advanced';
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const [salt, storedHex] = storedHash.split(':');
  if (!salt || !storedHex) return false;
  const derivedBuf = Buffer.from(crypto.scryptSync(password, salt, 64).toString('hex'), 'hex');
  const storedBuf = Buffer.from(storedHex, 'hex');
  return derivedBuf.length === storedBuf.length && crypto.timingSafeEqual(derivedBuf, storedBuf);
}

function normalizeAndValidateUsername(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^@+/, '');
  if (!USERNAME_RE.test(cleaned)) {
    throw new Error('Tên đăng nhập phải từ 3–24 ký tự (chỉ gồm chữ cái không dấu, chữ số và ký tự _ . -).');
  }
  return cleaned.toLowerCase();
}

function slugifyBaseUsername(displayName) {
  const base = String(displayName || 'kythu').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 15);
  return base.length >= 3 ? base : 'kythu';
}

function assertLegalConsent(payload) {
  if (payload?.acceptTerms !== true || payload?.acceptPrivacy !== true) throw new Error(CONSENT_ERROR_VI);
}

function buildBaseProfileJson(p) {
  return {
    id: p.id, username: p.username, publicCode: p.publicCode, bio: p.bio ?? '', displayName: p.displayName,
    provider: p.provider, avatarColor: p.avatarColor, onboardingCompleted: Boolean(p.onboardingCompleted),
    learnerTrack: p.learnerTrack ?? null, eloRating: p.eloRating, tier: p.tier, xp: p.xp ?? 0, streak: p.streak ?? 1,
    isPro: Boolean(p.isPro), licenseKey: p.licenseKey ?? null, voiceEnabled: true, voiceVolume: 0.85,
    voiceMuted: false, voiceGender: p.voiceGender ?? 'female', voiceRate: p.voiceRate ?? 1.3, recommendedStageId: 'stage-0', unlockedStageIds: ['stage-0'],
    completedLessonIds: [], completedBossStageIds: [], lastSkillScores: null, termsAcceptedAt: p.termsAcceptedAt ?? null,
    privacyAcceptedAt: p.privacyAcceptedAt ?? null, consentVersion: p.consentVersion ?? null, createdAt: p.createdAt,
  };
}

function rowToUserProfile(row) {
  let parsed = {};
  try { parsed = row.profile_json ? JSON.parse(row.profile_json) : {}; } catch { parsed = {}; }
  return {
    ...parsed, id: row.id, username: row.username, publicCode: row.public_code, bio: row.bio ?? '',
    displayName: row.display_name, provider: row.provider, hasPassword: Boolean(row.password_hash), avatarColor: row.avatar_color,
    onboardingCompleted: Boolean(row.onboarding_completed), learnerTrack: row.learner_track ?? null,
    eloRating: Number(row.elo_rating), tier: row.tier, xp: Number(row.xp), streak: Number(row.streak),
    isPro: Boolean(row.is_pro), licenseKey: row.license_key ?? null, termsAcceptedAt: row.terms_accepted_at ?? null,
    privacyAcceptedAt: row.privacy_accepted_at ?? null, consentVersion: row.consent_version ?? null, createdAt: row.created_at,
  };
}

function rowToMatchRecord(row) {
  const rec = {
    id: row.id, userId: row.user_id, mode: row.mode, timeLabel: row.time_label, whiteName: row.white_name,
    blackName: row.black_name, playerSide: row.player_side, result: row.result, outcome: row.outcome,
    accuracy: row.accuracy ?? null, movesCount: Number(row.moves_count), pgn: row.pgn, playedAt: row.played_at,
  };
  if (row.white_elo !== null && row.white_elo !== undefined) rec.whiteElo = Number(row.white_elo);
  if (row.black_elo !== null && row.black_elo !== undefined) rec.blackElo = Number(row.black_elo);
  return rec;
}

function deriveGiftCodeAesKeySync(rawSecret) {
  const baseSecret = String(rawSecret || '').trim();
  if (baseSecret.length < MIN_GIFT_VAULT_SECRET_LENGTH) {
    const err = new Error(
      'Hệ thống mã hóa Gift Code tạm ngưng do chưa cấu hình khóa bảo mật VOICE_GRANT_HMAC_SECRET (>= 32 ký tự).',
    );
    err.statusCode = 503;
    throw err;
  }
  return crypto
    .createHash('sha256')
    .update(`duckchess-gift-code-aes-gcm-v1:${baseSecret}`, 'utf8')
    .digest();
}

function encryptGiftCodeSync(plainCode, rawSecret) {
  const text = String(plainCode || '').trim();
  if (!text) return null;
  const key = deriveGiftCodeAesKeySync(rawSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return `enc:v1:${iv.toString('hex')}:${enc.toString('hex')}`;
}

function decryptGiftCodeSync(storedValue, rawSecret) {
  if (!storedValue) return null;
  const raw = String(storedValue).trim();
  if (!raw) return null;
  if (!raw.startsWith('enc:v1:')) return raw;
  const parts = raw.split(':');
  if (
    parts.length !== 4 ||
    !/^[0-9a-f]{24}$/i.test(parts[2]) ||
    parts[3].length < 34 ||
    parts[3].length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(parts[3])
  ) {
    return null;
  }
  try {
    const key = deriveGiftCodeAesKeySync(rawSecret);
    const iv = Buffer.from(parts[2], 'hex');
    const fullBuf = Buffer.from(parts[3], 'hex');
    const cipherBytes = fullBuf.subarray(0, fullBuf.length - 16);
    const authTag = fullBuf.subarray(fullBuf.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(cipherBytes), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function createDuckChessDatabase(dbFilePath = ':memory:') {
  if (dbFilePath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbFilePath)), { recursive: true });
  const db = new DatabaseSync(dbFilePath);
  const journalMode = ['DELETE', 'TRUNCATE', 'MEMORY', 'WAL'].includes(
    String(process.env.DUCKCHESS_SQLITE_JOURNAL || '').toUpperCase(),
  )
    ? String(process.env.DUCKCHESS_SQLITE_JOURNAL).toUpperCase()
    : 'WAL';
  db.exec(`
    PRAGMA journal_mode = ${journalMode}; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE, public_code TEXT UNIQUE NOT NULL COLLATE NOCASE, password_hash TEXT, display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', provider TEXT NOT NULL, avatar_color TEXT NOT NULL, elo_rating INTEGER NOT NULL DEFAULT 400, tier TEXT NOT NULL DEFAULT 'beginner', xp INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 1, is_pro INTEGER NOT NULL DEFAULT 0, license_key TEXT, onboarding_completed INTEGER NOT NULL DEFAULT 0, learner_track TEXT, profile_json TEXT NOT NULL, terms_accepted_at TEXT, privacy_accepted_at TEXT, consent_version TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, mode TEXT NOT NULL, time_label TEXT NOT NULL, white_name TEXT NOT NULL, black_name TEXT NOT NULL, white_elo INTEGER, black_elo INTEGER, player_side TEXT NOT NULL, result TEXT NOT NULL, outcome TEXT NOT NULL, accuracy REAL, moves_count INTEGER NOT NULL, pgn TEXT NOT NULL, played_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS friendships (id INTEGER PRIMARY KEY AUTOINCREMENT, requester_id TEXT NOT NULL, addressee_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(requester_id, addressee_id), FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS voice_code_redemptions (code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, redeemed_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS voice_pack_redemptions (code_hash TEXT PRIMARY KEY, voice_id TEXT NOT NULL, user_id TEXT NOT NULL, redeemed_at TEXT NOT NULL, UNIQUE(user_id, voice_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS boss_raid_progress (user_id TEXT NOT NULL, boss_id TEXT NOT NULL DEFAULT 'luffy', valid_fail_count INTEGER NOT NULL DEFAULT 0, total_attempts INTEGER NOT NULL DEFAULT 0, wins_count INTEGER NOT NULL DEFAULT 0, full_power_win INTEGER NOT NULL DEFAULT 0, best_win_ply INTEGER, active_attempt_id TEXT, active_tier INTEGER NOT NULL DEFAULT 1, active_started_at TEXT, active_moves_json TEXT, cooldown_until TEXT, first_won_at TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, boss_id));
    CREATE TABLE IF NOT EXISTS gem_wallets (user_id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), total_earned INTEGER NOT NULL DEFAULT 0, total_donated_vnd INTEGER NOT NULL DEFAULT 0, last_checkin_date_vn TEXT, checkin_streak INTEGER NOT NULL DEFAULT 0, total_checkins INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gem_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, delta_gems INTEGER NOT NULL, balance_after INTEGER NOT NULL, note_vi TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sepay_webhook_logs (sepay_tx_id TEXT PRIMARY KEY, gateway TEXT, transaction_date TEXT, account_number TEXT, transfer_type TEXT NOT NULL, transfer_amount INTEGER NOT NULL, reference_code TEXT, content TEXT, matched_user_id TEXT, matched_public_code TEXT, gems_awarded INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sepay_processed_tx (sepay_tx_id TEXT PRIMARY KEY, channel TEXT NOT NULL, created_at_ms INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rate_limit_buckets (bucket_key TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS voice_chest_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, voice_id TEXT NOT NULL, outcome_type TEXT NOT NULL, gift_code TEXT, code_hash TEXT UNIQUE, spent_gems INTEGER NOT NULL DEFAULT 10, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS puzzle_leaderboard_stats (user_id TEXT NOT NULL, period_type TEXT NOT NULL, period_key TEXT NOT NULL, solved_count INTEGER NOT NULL DEFAULT 0, best_blitz INTEGER NOT NULL DEFAULT 0, best_survival INTEGER NOT NULL DEFAULT 0, runs_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, best_blitz_at TEXT, best_survival_at TEXT, PRIMARY KEY (user_id, period_type, period_key));
    CREATE TABLE IF NOT EXISTS puzzle_active_runs (run_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, mode TEXT NOT NULL, nonce TEXT NOT NULL UNIQUE, started_at_ms INTEGER NOT NULL, last_action_at_ms INTEGER NOT NULL, deck_json TEXT NOT NULL, cursor_idx INTEGER NOT NULL DEFAULT 0, step_idx INTEGER NOT NULL DEFAULT 1, score INTEGER NOT NULL DEFAULT 0, lives_left INTEGER NOT NULL DEFAULT 3, skip_used INTEGER NOT NULL DEFAULT 0, wrong_count INTEGER NOT NULL DEFAULT 0, wave_num INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE IF NOT EXISTS puzzle_run_nonces (nonce TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at_ms INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS puzzle_daily_themed_solves (user_id TEXT NOT NULL, day_key TEXT NOT NULL, puzzle_id TEXT NOT NULL, PRIMARY KEY (user_id, day_key, puzzle_id));
    CREATE TABLE IF NOT EXISTS puzzle_period_settlements (period_type TEXT NOT NULL, period_key TEXT NOT NULL, metric TEXT NOT NULL DEFAULT 'blitz_3m', settled_at TEXT NOT NULL, winners_count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (period_type, period_key, metric));
    CREATE TABLE IF NOT EXISTS puzzle_reward_grants (id INTEGER PRIMARY KEY AUTOINCREMENT, period_type TEXT NOT NULL, period_key TEXT NOT NULL, metric TEXT NOT NULL DEFAULT 'blitz_3m', rank INTEGER NOT NULL, user_id TEXT NOT NULL, reward_kind TEXT NOT NULL, gem_amount INTEGER NOT NULL DEFAULT 0, chosen_voice_id TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL, claimed_at TEXT, UNIQUE(period_type, period_key, metric, user_id));
    CREATE TABLE IF NOT EXISTS user_owned_piece_themes (user_id TEXT NOT NULL, theme_id TEXT NOT NULL, spent_gems INTEGER NOT NULL DEFAULT 10, purchased_at TEXT NOT NULL, PRIMARY KEY (user_id, theme_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS idx_owned_piece_themes_user ON user_owned_piece_themes(user_id, purchased_at ASC);
    CREATE INDEX IF NOT EXISTS idx_matches_user_played ON matches(user_id, played_at DESC);
    CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id);
    CREATE INDEX IF NOT EXISTS idx_friendships_addr ON friendships(addressee_id);
    CREATE INDEX IF NOT EXISTS idx_voice_redemptions_user ON voice_code_redemptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_voice_pack_redemptions_user ON voice_pack_redemptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_gem_tx_user_created ON gem_transactions(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_voice_chest_history_user ON voice_chest_history(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_voice_chest_history_hash ON voice_chest_history(code_hash);
    CREATE INDEX IF NOT EXISTS idx_puzzle_lb_solved ON puzzle_leaderboard_stats(period_type, period_key, solved_count DESC, best_blitz DESC, updated_at ASC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, solved_count DESC, updated_at ASC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, solved_count DESC, updated_at ASC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_run_nonces_created ON puzzle_run_nonces(created_at_ms);
    CREATE INDEX IF NOT EXISTS idx_puzzle_daily_themed_day ON puzzle_daily_themed_solves(day_key);
    CREATE INDEX IF NOT EXISTS idx_puzzle_reward_grants_user ON puzzle_reward_grants(user_id, status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_user ON puzzle_active_runs(user_id, status, started_at_ms DESC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_started ON puzzle_active_runs(started_at_ms);
  `);
  try {
    db.exec('ALTER TABLE boss_raid_progress ADD COLUMN active_moves_json TEXT');
  } catch {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_blitz_at TEXT');
  } catch {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_survival_at TEXT');
  } catch {
    // Column already exists
  }
  db.exec(`
    UPDATE puzzle_leaderboard_stats SET best_blitz_at = updated_at WHERE best_blitz_at IS NULL AND best_blitz > 0;
    UPDATE puzzle_leaderboard_stats SET best_survival_at = updated_at WHERE best_survival_at IS NULL AND best_survival > 0;
    CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz_rank_v2 ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, best_survival DESC, solved_count DESC, best_blitz_at ASC);
    CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival_rank_v2 ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, best_blitz DESC, solved_count DESC, best_survival_at ASC);
  `);

  let settledCheckedForMonthKey = '';
  const publicLeaderboardCache = new Map();
  const PUBLIC_LB_CACHE_TTL_MS = 10_000;

  let txDepth = 0;
  function runAtomicTx(fn) {
    const sp = `sp_${txDepth}`;
    if (txDepth === 0) db.exec('BEGIN IMMEDIATE');
    else db.exec(`SAVEPOINT ${sp}`);
    txDepth += 1;
    try {
      const out = fn();
      txDepth -= 1;
      if (txDepth === 0) db.exec('COMMIT');
      else db.exec(`RELEASE SAVEPOINT ${sp}`);
      return out;
    } catch (err) {
      txDepth -= 1;
      try {
        if (txDepth === 0) db.exec('ROLLBACK');
        else {
          db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
          db.exec(`RELEASE SAVEPOINT ${sp}`);
        }
      } catch {
        // Ignore rollback cleanup errors
      }
      throw err;
    }
  }
  const insertUserStmt = db.prepare('INSERT INTO users (id, username, public_code, password_hash, display_name, bio, provider, avatar_color, elo_rating, tier, xp, streak, is_pro, license_key, onboarding_completed, learner_track, profile_json, terms_accepted_at, privacy_accepted_at, consent_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

  if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt ?? 0) === 0) {
    const seedIso = new Date().toISOString();
    for (const s of COMMUNITY_SEED_USERS) {
      const tier = tierForElo(s.eloRating);
      const profile = buildBaseProfileJson({ ...s, provider: 'password', tier, onboardingCompleted: true, learnerTrack: 'tested', termsAcceptedAt: seedIso, privacyAcceptedAt: seedIso, consentVersion: CONSENT_VERSION_VN, createdAt: seedIso });
      insertUserStmt.run(s.id, s.username, s.publicCode, null, s.displayName, s.bio, 'password', s.avatarColor, s.eloRating, tier, 150, 3, 0, null, 1, 'tested', JSON.stringify(profile), seedIso, seedIso, CONSENT_VERSION_VN, seedIso, seedIso);
    }
  }

  function generateUniquePublicCode() {
    for (let i = 0; i < 50; i += 1) {
      const code = `DC-${crypto.randomInt(100000, 1000000)}`;
      if (!db.prepare('SELECT 1 FROM users WHERE public_code = ?').get(code)) return code;
    }
    throw new Error('Không thể khởi tạo mã định danh kỳ thủ lúc này.');
  }

  function generateUniqueUsername(displayName) {
    const base = slugifyBaseUsername(displayName);
    for (let i = 0; i < 50; i += 1) {
      const candidate = `${base}_${crypto.randomInt(1000, 9999)}`;
      if (!db.prepare('SELECT 1 FROM users WHERE username = ?').get(candidate)) return candidate;
    }
    return `kythu_${crypto.randomBytes(3).toString('hex')}`;
  }

  function enforcePersistentRateLimit(bucketKey, maxHits, windowMs, nowMs = Date.now()) {
    const key = String(bucketKey || '').trim();
    if (!key) return;
    const now = Math.floor(Number(nowMs) || Date.now());
    const nextResetAt = now + windowMs;
    const row = db
      .prepare(
        `INSERT INTO rate_limit_buckets (bucket_key, hits, reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET
           hits = CASE WHEN rate_limit_buckets.reset_at <= ? THEN 1 ELSE rate_limit_buckets.hits + 1 END,
           reset_at = CASE WHEN rate_limit_buckets.reset_at <= ? THEN ? ELSE rate_limit_buckets.reset_at END
         RETURNING hits, reset_at`,
      )
      .get(key, nextResetAt, now, now, nextResetAt);
    const hits = Number(row?.hits || 1);
    const resetAt = Number(row?.reset_at || nextResetAt);
    if (hits > maxHits) {
      const retryAfterSec = Math.max(1, Math.ceil((resetAt - now) / 1000));
      const err = new Error(
        `Bạn đã vượt quá giới hạn thao tác an toàn. Vui lòng thử lại sau ${retryAfterSec} giây.`,
      );
      err.statusCode = 429;
      err.retryAfterSec = retryAfterSec;
      throw err;
    }
  }

  function enforceDailyPasswordAccountQuota(ipHash, createFn, nowMs = Date.now()) {
    const cleanIpHash = String(ipHash || '').trim();
    if (!cleanIpHash) {
      return createFn();
    }
    enforcePersistentRateLimit(`auth_reg_attempt:${cleanIpHash}`, 10, 10 * 60_000, nowMs);
    const dayBucketKey = `auth_create_day:${cleanIpHash}`;
    try {
      enforcePersistentRateLimit(dayBucketKey, 1, 24 * 60 * 60_000, nowMs);
    } catch (rlErr) {
      const err = new Error(
        'Thiết bị/mạng này đã tạo tài khoản mới trong 24 giờ qua. Vui lòng đăng nhập tài khoản đã tạo hoặc bấm "Tiếp tục bằng Google".',
      );
      err.statusCode = 429;
      if (rlErr?.retryAfterSec) err.retryAfterSec = rlErr.retryAfterSec;
      throw err;
    }

    try {
      return createFn();
    } catch (createErr) {
      try {
        db.prepare(
          `UPDATE rate_limit_buckets
           SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END
           WHERE bucket_key = ?`,
        ).run(dayBucketKey);
      } catch {
        // Ignore rollback cleanup failure; surface original validation error
      }
      throw createErr;
    }
  }

  function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, new Date().toISOString());
    db.prepare(
      `DELETE FROM sessions WHERE user_id = ? AND token NOT IN (
         SELECT token FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
       )`,
    ).run(userId, userId, MAX_SESSIONS_PER_USER);
    return token;
  }

  function insertNewUser({ id, username, passwordHash, displayName, provider, consentVersion }) {
    const nowIso = new Date().toISOString();
    const publicCode = generateUniquePublicCode();
    const avatarColor = AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)];
    const ver = consentVersion || CONSENT_VERSION_VN;
    const profile = buildBaseProfileJson({ id, username, publicCode, displayName, provider, avatarColor, eloRating: 400, tier: 'beginner', onboardingCompleted: false, learnerTrack: null, termsAcceptedAt: nowIso, privacyAcceptedAt: nowIso, consentVersion: ver, createdAt: nowIso });
    insertUserStmt.run(id, username, publicCode, passwordHash ?? null, displayName, '', provider, avatarColor, 400, 'beginner', 0, 1, 0, null, 0, null, JSON.stringify(profile), nowIso, nowIso, ver, nowIso, nowIso);
    return rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
  }

  function registerAccount(payload = {}) {
    assertLegalConsent(payload);
    const username = normalizeAndValidateUsername(payload.username);
    const password = String(payload.password ?? '');
    if (password.length < 6 || password.length > 128) throw new Error('Mật khẩu phải từ 6 đến 128 ký tự.');
    const displayName = sanitizePlainText(payload.displayName, 32) || username;
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new Error('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên đăng nhập khác.');
    const id = `user_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    const user = insertNewUser({ id, username, passwordHash: hashPassword(password), displayName, provider: 'password', consentVersion: payload.consentVersion });
    return { token: createSession(user.id), user };
  }

  function loginAccount(payload = {}) {
    const rawId = String(payload.identifier ?? '').trim().replace(/^[@#]+/, '').trim().slice(0, 48);
    const password = String(payload.password ?? '');
    if (!rawId || !password) throw new Error('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
    if (password.length > 128) {
      const err = new Error('Tài khoản hoặc mật khẩu không chính xác.');
      err.statusCode = 401;
      throw err;
    }
    const row = db.prepare('SELECT * FROM users WHERE username = ? OR public_code = ?').get(rawId, rawId);
    if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) {
      const err = new Error('Tài khoản hoặc mật khẩu không chính xác.');
      err.statusCode = 401;
      throw err;
    }
    return { token: createSession(row.id), user: rowToUserProfile(row) };
  }

  function oauthOrQuickLogin(payload = {}) {
    if (payload.existingUserId) {
      const err = new Error('Không được phép đăng nhập tài khoản hiện có mà không xác thực mật khẩu.');
      err.statusCode = 403;
      throw err;
    }
    if (payload.provider === 'google' || payload.provider === 'facebook') {
      const err = new Error(
        'Đăng nhập Google/Facebook chưa được kích hoạt. Vui lòng đăng nhập bằng Tài khoản & Mật khẩu hoặc Khách trải nghiệm.',
      );
      err.statusCode = 400;
      throw err;
    }
    const provider = payload.provider === 'guest' ? 'guest' : 'quick';
    assertLegalConsent(payload);
    const defaultName = provider === 'guest' ? 'Khách Trải Nghiệm' : 'Kỳ Thủ Mới';
    const displayName = sanitizePlainText(payload.displayName, 32) || defaultName;
    const id = `${provider}_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    const user = insertNewUser({ id, username: generateUniqueUsername(displayName), passwordHash: null, displayName, provider, consentVersion: payload.consentVersion });
    return { token: createSession(user.id), user };
  }

  function changePassword(userId, payload = {}) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId || ''));
    if (!row) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    if (SEEDED_USER_IDS.has(row.id)) {
      const err = new Error('Không thể đổi mật khẩu tài khoản mẫu hệ thống.');
      err.statusCode = 403;
      throw err;
    }
    if (row.provider === 'google' && !row.password_hash) {
      const err = new Error('Tài khoản liên kết Google không hỗ trợ đặt mật khẩu riêng.');
      err.statusCode = 403;
      throw err;
    }
    const newPassword = String(payload.newPassword ?? '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new Error('Mật khẩu mới phải từ 6 đến 128 ký tự.');
    }
    if (row.password_hash) {
      const currentPassword = String(payload.currentPassword ?? '');
      if (!currentPassword || currentPassword.length > 128 || !verifyPassword(currentPassword, row.password_hash)) {
        const err = new Error('Mật khẩu hiện tại không chính xác.');
        err.statusCode = 403;
        throw err;
      }
    }
    const nextHash = hashPassword(newPassword);
    const nowIso = new Date().toISOString();
    const upgradedProfile = { ...rowToUserProfile(row), provider: 'password' };
    db.prepare("UPDATE users SET password_hash = ?, provider = 'password', profile_json = ?, updated_at = ? WHERE id = ?").run(
      nextHash,
      JSON.stringify(upgradedProfile),
      nowIso,
      row.id,
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
    const freshToken = createSession(row.id);
    publicLeaderboardCache.clear();
    return {
      token: freshToken,
      user: rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(row.id)),
      revokedAllOldSessions: true,
    };
  }

  function upgradeGuestToPasswordAccount(userId, payload = {}) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId || ''));
    if (!row) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    if (SEEDED_USER_IDS.has(row.id)) {
      const err = new Error('Không thể nâng cấp tài khoản mẫu hệ thống.');
      err.statusCode = 403;
      throw err;
    }
    if (row.provider === 'google') {
      const err = new Error(
        'Tài khoản liên kết Google không thể chuyển đổi qua luồng nâng cấp tài khoản khách.',
      );
      err.statusCode = 403;
      throw err;
    }
    if (row.password_hash) {
      const err = new Error('Tài khoản này đã được bảo vệ bằng mật khẩu từ trước.');
      err.statusCode = 400;
      throw err;
    }
    const nextUsername = normalizeAndValidateUsername(payload.username);
    const newPassword = String(payload.newPassword ?? '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new Error('Mật khẩu phải từ 6 đến 128 ký tự.');
    }
    if (db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(nextUsername, row.id)) {
      throw new Error('Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác.');
    }
    const cleanDisplayName =
      payload.displayName !== undefined && String(payload.displayName).trim()
        ? sanitizePlainText(payload.displayName, 32) || row.display_name
        : row.display_name;
    const nextHash = hashPassword(newPassword);
    const nowIso = new Date().toISOString();
    const upgradedProfile = {
      ...rowToUserProfile(row),
      username: nextUsername,
      displayName: cleanDisplayName,
      provider: 'password',
      hasPassword: true,
    };
    db.prepare(
      "UPDATE users SET username = ?, display_name = ?, password_hash = ?, provider = 'password', profile_json = ?, updated_at = ? WHERE id = ?",
    ).run(nextUsername, cleanDisplayName, nextHash, JSON.stringify(upgradedProfile), nowIso, row.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
    const freshToken = createSession(row.id);
    publicLeaderboardCache.clear();
    return {
      token: freshToken,
      user: rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(row.id)),
    };
  }

  function revokeAllSessions(userId, options = {}) {
    const uid = String(userId || '').trim();
    if (!uid) throw new Error('Thiếu định danh tài khoản.');
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
    if (options?.rotateCurrent === true) {
      return { ok: true, token: createSession(uid) };
    }
    return { ok: true, token: null };
  }

  function logoutSession(token) {
    if (isValidSessionTokenFormat(token)) db.prepare('DELETE FROM sessions WHERE token = ?').run(token.trim());
    return { ok: true };
  }

  function getUserBySessionToken(token) {
    if (!isValidSessionTokenFormat(token)) return null;
    const cleanToken = token.trim();
    const row = db
      .prepare('SELECT u.*, s.created_at AS session_created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')
      .get(cleanToken);
    if (!row) return null;
    const createdMs = Date.parse(String(row.session_created_at || ''));
    if (Number.isFinite(createdMs) && Date.now() - createdMs > SESSION_MAX_AGE_MS) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(cleanToken);
      return null;
    }
    return rowToUserProfile(row);
  }

  function getUserById(userId) {
    if (!userId) return null;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId));
    return row ? rowToUserProfile(row) : null;
  }

  function syncLocalUser(rawProfile = {}, authenticatedUserId = null) {
    const requestedId = String(rawProfile?.id ?? '').trim().slice(0, 64);

    if (requestedId) {
      const existingRow = db.prepare('SELECT * FROM users WHERE id = ?').get(requestedId);
      if (existingRow) {
        if (!authenticatedUserId || authenticatedUserId !== existingRow.id) {
          const err = new Error('Không có quyền đồng bộ tài khoản hiện có mà không xác thực phiên.');
          err.statusCode = 403;
          throw err;
        }
        const updated = updateUserProfile(existingRow.id, rawProfile);
        return { token: null, user: updated };
      }
    }

    if (authenticatedUserId) {
      const ownRow = db.prepare('SELECT * FROM users WHERE id = ?').get(authenticatedUserId);
      if (ownRow) {
        const updated = updateUserProfile(ownRow.id, rawProfile);
        return { token: null, user: updated };
      }
    }

    const provider = rawProfile?.provider === 'guest' ? 'guest' : 'quick';
    const id = `quick_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const displayName = sanitizePlainText(rawProfile.displayName, 32) || 'Kỳ Thủ DuckChess';
    const username = generateUniqueUsername(displayName);
    const publicCode = generateUniquePublicCode();

    const avatarColor =
      typeof rawProfile.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawProfile.avatarColor.trim())
        ? rawProfile.avatarColor.trim().toLowerCase()
        : AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)];
    const eloRating = 400;
    const tier = 'beginner';
    const xp = 0;
    const streak = 1;
    const isPro = true;
    const licenseKey = null;
    const onboardingCompleted = false;
    const learnerTrack = null;
    const bio = sanitizePlainText(rawProfile.bio, 200);
    const createdAt = nowIso;
    const termsAcceptedAt = nowIso;
    const privacyAcceptedAt = nowIso;
    const consentVersion = CONSENT_VERSION_VN;

    const baseJson = buildBaseProfileJson({
      id,
      username,
      publicCode,
      bio,
      displayName,
      provider,
      avatarColor,
      eloRating,
      tier,
      xp,
      streak,
      isPro,
      licenseKey,
      onboardingCompleted,
      learnerTrack,
      termsAcceptedAt,
      privacyAcceptedAt,
      consentVersion,
      createdAt,
    });
    const safeExtra = sanitizeAllowedProfilePatch(baseJson, rawProfile);
    const fullProfile = {
      ...baseJson,
      ...safeExtra,
      id,
      username,
      publicCode,
      bio,
      displayName,
      provider,
      avatarColor,
      eloRating,
      tier,
      xp,
      streak,
      isPro,
      licenseKey,
      onboardingCompleted,
      learnerTrack,
      termsAcceptedAt,
      privacyAcceptedAt,
      consentVersion,
      createdAt,
    };

    insertUserStmt.run(
      id,
      username,
      publicCode,
      null,
      displayName,
      bio,
      provider,
      avatarColor,
      eloRating,
      tier,
      xp,
      streak,
      isPro ? 1 : 0,
      licenseKey,
      onboardingCompleted ? 1 : 0,
      learnerTrack,
      JSON.stringify(fullProfile),
      termsAcceptedAt,
      privacyAcceptedAt,
      consentVersion,
      createdAt,
      nowIso,
    );

    const inserted = rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    return { token: createSession(id), user: inserted };
  }

  function updateUserProfile(userId, patch = {}) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId));
    if (!row) throw new Error('Không tìm thấy hồ sơ người dùng.');
    const cur = rowToUserProfile(row);
    const safePatch = sanitizeAllowedProfilePatch(cur, patch);
    let nextUsername = cur.username;
    if (patch.username !== undefined && String(patch.username).trim() !== '') {
      const cand = normalizeAndValidateUsername(patch.username);
      if (cand !== cur.username.toLowerCase()) {
        if (row.password_hash) {
          const curPwd = String(patch.currentPassword ?? '');
          if (!curPwd || curPwd.length > 128 || !verifyPassword(curPwd, row.password_hash)) {
            const err = new Error('Vui lòng nhập đúng mật khẩu hiện tại để xác nhận đổi tên đăng nhập (@username).');
            err.statusCode = 403;
            throw err;
          }
        }
        if (db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(cand, row.id)) throw new Error('Tên đăng nhập này đã có người sử dụng.');
        nextUsername = cand;
      }
    }
    const nextDisplayName = safePatch.displayName ?? cur.displayName;
    const nextBio = safePatch.bio !== undefined ? safePatch.bio : cur.bio;
    // Server-authoritative stats: NEVER overwritten by PUT /api/db/profile!
    const nextElo = cur.eloRating;
    const nextTier = tierForElo(nextElo);
    const nextXp = cur.xp;
    const nextStreak = cur.streak;
    const nextIsPro = true;
    const nextLicenseKey = cur.licenseKey;
    const nextOnboarding = cur.onboardingCompleted;
    const nextTrack = cur.learnerTrack;
    const nextColor = safePatch.avatarColor ?? cur.avatarColor;
    const merged = {
      ...cur, ...safePatch, id: row.id, username: nextUsername, publicCode: row.public_code, displayName: nextDisplayName,
      bio: nextBio, provider: row.provider, avatarColor: nextColor, eloRating: nextElo, tier: nextTier,
      xp: nextXp, streak: nextStreak, isPro: nextIsPro, licenseKey: nextLicenseKey, onboardingCompleted: nextOnboarding,
      learnerTrack: nextTrack, termsAcceptedAt: row.terms_accepted_at ?? null, privacyAcceptedAt: row.privacy_accepted_at ?? null,
      consentVersion: row.consent_version ?? null, createdAt: row.created_at,
    };
    db.prepare(`
      UPDATE users SET username = ?, display_name = ?, bio = ?, avatar_color = ?, elo_rating = ?, tier = ?,
        xp = ?, streak = ?, is_pro = ?, license_key = ?, onboarding_completed = ?, learner_track = ?,
        profile_json = ?, updated_at = ? WHERE id = ?
    `).run(nextUsername, nextDisplayName, nextBio, nextColor, nextElo, nextTier, nextXp, nextStreak, nextIsPro ? 1 : 0, nextLicenseKey, nextOnboarding ? 1 : 0, nextTrack, JSON.stringify(merged), new Date().toISOString(), row.id);
    publicLeaderboardCache.clear();
    return rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(row.id));
  }

  function applyProgressAction(userId, actionPayload = {}) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId));
    if (!row) throw new Error('Không tìm thấy hồ sơ người dùng.');
    const cur = rowToUserProfile(row);
    const progPatch = computeServerProgressionPatch(cur, actionPayload);
    if (!progPatch || Object.keys(progPatch).length === 0) return cur;

    const nextElo = progPatch.eloRating ?? cur.eloRating;
    const nextTier = progPatch.tier ?? tierForElo(nextElo);
    const nextXp = progPatch.xp ?? cur.xp;
    const nextStreak = progPatch.streak ?? cur.streak;
    const nextOnboarding =
      progPatch.onboardingCompleted !== undefined
        ? progPatch.onboardingCompleted
        : cur.onboardingCompleted;
    const nextTrack =
      progPatch.learnerTrack !== undefined ? progPatch.learnerTrack : cur.learnerTrack;

    const merged = {
      ...cur,
      ...progPatch,
      id: row.id,
      username: row.username,
      publicCode: row.public_code,
      displayName: row.display_name,
      bio: row.bio ?? '',
      provider: row.provider,
      avatarColor: row.avatar_color,
      eloRating: nextElo,
      tier: nextTier,
      xp: nextXp,
      streak: nextStreak,
      isPro: true,
      licenseKey: row.license_key ?? null,
      onboardingCompleted: nextOnboarding,
      learnerTrack: nextTrack,
      termsAcceptedAt: row.terms_accepted_at ?? null,
      privacyAcceptedAt: row.privacy_accepted_at ?? null,
      consentVersion: row.consent_version ?? null,
      createdAt: row.created_at,
    };
    db.prepare(
      'UPDATE users SET elo_rating = ?, tier = ?, xp = ?, streak = ?, onboarding_completed = ?, learner_track = ?, profile_json = ?, updated_at = ? WHERE id = ?',
    ).run(
      nextElo,
      nextTier,
      nextXp,
      nextStreak,
      nextOnboarding ? 1 : 0,
      nextTrack,
      JSON.stringify(merged),
      new Date().toISOString(),
      row.id,
    );
    const nextProfile = rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(row.id));
    const isAccountSecured = Boolean(
      row.password_hash || row.provider === 'password' || row.provider === 'google',
    );
    if (isAccountSecured && evaluateCurriculumCompletion(nextProfile).isFullCompleted) {
      awardGemsIdempotent({
        userId: row.id,
        idempotencyKey: `milestone:campaign_full:${row.id}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
      });
    }
    return nextProfile;
  }

  function getRelation(currentUserId, otherUserId) {
    if (!currentUserId) return { relationStatus: 'none' };
    if (currentUserId === otherUserId) return { relationStatus: 'self' };
    const rows = db.prepare('SELECT id, requester_id, addressee_id, status FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)').all(currentUserId, otherUserId, otherUserId, currentUserId);
    const accepted = rows.find((r) => r.status === 'accepted');
    if (accepted) return { relationStatus: 'friends', friendshipId: Number(accepted.id) };
    const outgoing = rows.find((r) => r.requester_id === currentUserId && r.status === 'pending');
    if (outgoing) return { relationStatus: 'outgoing_pending', friendshipId: Number(outgoing.id) };
    const incoming = rows.find((r) => r.addressee_id === currentUserId && r.status === 'pending');
    if (incoming) return { relationStatus: 'incoming_pending', friendshipId: Number(incoming.id) };
    return { relationStatus: 'none' };
  }

  function toFriendSummary(row, currentUserId, overrideRel) {
    const rel = overrideRel ?? getRelation(currentUserId, row.id);
    const summary = {
      id: row.public_code, username: row.username, publicCode: row.public_code, displayName: row.display_name,
      avatarColor: row.avatar_color, eloRating: Number(row.elo_rating), tier: row.tier, bio: row.bio || '',
      createdAt: row.created_at, relationStatus: rel.relationStatus,
    };
    if (rel.friendshipId !== undefined) summary.friendshipId = rel.friendshipId;
    return summary;
  }

  function searchUsers(currentUserId, rawQuery) {
    const rawTrimmed = String(rawQuery ?? '').trim().replace(/^[@#]+/, '').trim();
    if (rawTrimmed.length > 32) {
      const err = new Error('Yêu cầu không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }
    const q = rawTrimmed;
    const alnumCount = (q.match(/[a-zA-Z0-9]/g) || []).length;
    if (q.length < 2 || alnumCount < 2) return [];
    const escapedPrefix = `${escapeSqlLikeLiteral(q)}%`;
    const rows = db
      .prepare("SELECT * FROM users WHERE public_code = ? OR username LIKE ? ESCAPE '\\' ORDER BY CASE WHEN public_code = ? OR username = ? THEN 0 ELSE 1 END, elo_rating DESC LIMIT 10")
      .all(q.toUpperCase(), escapedPrefix, q.toUpperCase(), q.toLowerCase());
    return rows.map((r) => toFriendSummary(r, currentUserId));
  }

  function getFriendshipOverview(currentUserId) {
    const rows = db.prepare('SELECT * FROM friendships WHERE requester_id = ? OR addressee_id = ? ORDER BY created_at DESC').all(currentUserId, currentUserId);
    const friends = [], incoming = [], outgoing = [];
    for (const f of rows) {
      const otherId = f.requester_id === currentUserId ? f.addressee_id : f.requester_id;
      const uRow = db.prepare('SELECT * FROM users WHERE id = ?').get(otherId);
      if (!uRow) continue;
      const fid = Number(f.id);
      if (f.status === 'accepted') friends.push(toFriendSummary(uRow, currentUserId, { relationStatus: 'friends', friendshipId: fid }));
      else if (f.status === 'pending' && f.addressee_id === currentUserId) incoming.push(toFriendSummary(uRow, currentUserId, { relationStatus: 'incoming_pending', friendshipId: fid }));
      else if (f.status === 'pending' && f.requester_id === currentUserId) outgoing.push(toFriendSummary(uRow, currentUserId, { relationStatus: 'outgoing_pending', friendshipId: fid }));
    }
    return { friends, incoming, outgoing };
  }

  function sendFriendRequest(currentUserId, targetQuery) {
    const q = String(targetQuery ?? '').trim().replace(/^[@#]+/, '').trim();
    if (!q) throw new Error('Vui lòng nhập mã kết bạn (VD: DC-100001) hoặc @username.');
    const target = db.prepare('SELECT * FROM users WHERE public_code = ? OR username = ?').get(q.toUpperCase(), q.toLowerCase());
    if (!target) throw new Error('Không tìm thấy kỳ thủ nào khớp với mã hoặc tên đăng nhập này.');
    if (target.id === currentUserId) throw new Error('Bạn không thể tự kết bạn với chính mình.');
    const existing = db.prepare('SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)').all(currentUserId, target.id, target.id, currentUserId);
    if (existing.some((r) => r.status === 'accepted')) throw new Error(`Bạn và ${target.display_name} đã là bạn bè.`);
    const incomingRow = existing.find((r) => r.requester_id === target.id && r.status === 'pending');
    if (incomingRow) {
      db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(incomingRow.id);
      return { messageVi: `Đã kết bạn thành công với ${target.display_name}!`, overview: getFriendshipOverview(currentUserId) };
    }
    if (existing.some((r) => r.requester_id === currentUserId && r.status === 'pending')) throw new Error(`Bạn đã gửi lời mời kết bạn tới ${target.display_name} rồi.`);
    db.prepare("INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, 'pending', ?)").run(currentUserId, target.id, new Date().toISOString());
    return { messageVi: `Đã gửi lời mời kết bạn tới ${target.display_name} (${target.public_code}).`, overview: getFriendshipOverview(currentUserId) };
  }

  function respondFriendRequest(currentUserId, targetUserId, action) {
    const q = String(targetUserId ?? '').trim().replace(/^[@#]+/, '').trim();
    const found = db.prepare('SELECT id FROM users WHERE public_code = ? OR username = ?').get(q.toUpperCase(), q.toLowerCase());
    if (!found) throw new Error('Không tìm thấy kỳ thủ tương ứng.');
    const otherId = found.id;
    if (action === 'accept') {
      const res = db.prepare("UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'").run(otherId, currentUserId);
      if (!res.changes) throw new Error('Không tìm thấy lời mời kết bạn đang chờ chấp nhận.');
      return { messageVi: 'Đã chấp nhận lời mời kết bạn!', overview: getFriendshipOverview(currentUserId) };
    }
    if (action === 'decline' || action === 'remove') {
      db.prepare('DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)').run(currentUserId, otherId, otherId, currentUserId);
      return { messageVi: action === 'decline' ? 'Đã từ chối lời mời kết bạn.' : 'Đã hủy kết bạn.', overview: getFriendshipOverview(currentUserId) };
    }
    throw new Error('Hành động xử lý kết bạn không hợp lệ.');
  }

  function recordMatch(userId, payload = {}) {
    const ownerId = String(userId || '').trim();
    if (!ownerId) throw new Error('Chưa xác thực người dùng để lưu ván đấu.');
    const clean = sanitizeIncomingMatchPayload(ownerId, payload, crypto.randomBytes(4).toString('hex'));
    db.prepare(`
      INSERT INTO matches (id, user_id, mode, time_label, white_name, black_name, white_elo, black_elo,
        player_side, result, outcome, accuracy, moves_count, pgn, played_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        time_label = excluded.time_label,
        accuracy = COALESCE(excluded.accuracy, matches.accuracy),
        pgn = excluded.pgn
      WHERE matches.user_id = excluded.user_id
    `).run(clean.id, ownerId, clean.mode, clean.timeLabel, clean.whiteName, clean.blackName, clean.whiteElo, clean.blackElo, clean.playerSide, clean.result, clean.outcome, clean.accuracy, clean.movesCount, clean.pgn, clean.playedAt);
    const saved = db.prepare('SELECT * FROM matches WHERE id = ? AND user_id = ?').get(clean.id, ownerId);
    if (!saved) {
      const err = new Error('Không thể ghi đè ván đấu không thuộc quyền sở hữu của bạn.');
      err.statusCode = 403;
      throw err;
    }
    return rowToMatchRecord(saved);
  }

  function listMatches(userId, limit = 50) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    return db.prepare('SELECT * FROM matches WHERE user_id = ? ORDER BY played_at DESC, rowid DESC LIMIT ?').all(String(userId), safeLimit).map(rowToMatchRecord);
  }

  function getVoiceUnlocksForUser(userId) {
    const uid = String(userId || '').trim();
    if (!uid) return [];
    return db
      .prepare('SELECT voice_id, redeemed_at FROM voice_pack_redemptions WHERE user_id = ?')
      .all(uid)
      .map((r) => ({ voiceId: r.voice_id, redeemedAt: r.redeemed_at }));
  }

  function getVoiceUnlockForUser(userId, voiceId = 'mahiru') {
    const uid = String(userId || '').trim();
    const vid = String(voiceId || 'mahiru').trim();
    if (!uid) return { unlocked: false, redeemedAt: null };
    const row = db
      .prepare(
        'SELECT code_hash, redeemed_at FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1',
      )
      .get(uid, vid);
    return {
      unlocked: Boolean(row),
      redeemedAt: row?.redeemed_at ?? null,
    };
  }

  function redeemVoiceInviteCode(userId, codeHash, voiceId = 'mahiru') {
    const uid = String(userId || '').trim();
    const hash = String(codeHash || '').trim().toLowerCase();
    const vid =
      voiceId === 'doraemon'
        ? 'doraemon'
        : voiceId === 'luffy'
          ? 'luffy'
          : voiceId === 'rem'
            ? 'rem'
            : voiceId === 'aatrox'
              ? 'aatrox'
              : voiceId === 'dopamine'
                ? 'dopamine'
                : 'mahiru';
    const voiceLabelVi =
      vid === 'doraemon'
        ? 'Mèo Ú Doraemon'
        : vid === 'luffy'
          ? 'Thuyền Trưởng Luffy'
          : vid === 'rem'
            ? 'Hầu Gái Rem'
            : vid === 'aatrox'
              ? 'Quỷ Kiếm Darking'
              : vid === 'dopamine'
                ? 'Full Thanh Đôpamine'
                : 'Trợ Lý Mahiru';
    if (!uid || hash.length !== 64) {
      const err = new Error('Thông tin tài khoản hoặc mã nội bộ không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const byCode = db
      .prepare(
        'SELECT user_id, voice_id, redeemed_at FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1',
      )
      .get(hash);
    if (byCode) {
      if (byCode.user_id !== uid) {
        const err = new Error(
          'Mã nội bộ này đã được sử dụng cho một tài khoản khác (mỗi mã chỉ dùng 1 lần duy nhất).',
        );
        err.statusCode = 403;
        throw err;
      }
      return {
        status: 'already_bound_to_this_account',
        voiceId: vid,
        redeemedAt: byCode.redeemed_at,
        messageVi: `Đã khôi phục gói giọng ${voiceLabelVi} gắn với tài khoản của bạn!`,
      };
    }

    const byUserAndVoice = db
      .prepare(
        'SELECT code_hash, redeemed_at FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1',
      )
      .get(uid, vid);
    if (byUserAndVoice) {
      return {
        status: 'account_already_unlocked_code_preserved',
        voiceId: vid,
        redeemedAt: byUserAndVoice.redeemed_at,
        messageVi: `Tài khoản của bạn đã mở khóa ${voiceLabelVi} từ trước — mã mới bạn vừa nhập chưa bị tiêu thụ và vẫn còn nguyên hiệu lực cho người khác.`,
      };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
    ).run(hash, vid, uid, nowIso);

    const verifyOwner = db
      .prepare('SELECT user_id, redeemed_at FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1')
      .get(hash);
    if (!verifyOwner || verifyOwner.user_id !== uid) {
      const err = new Error(
        'Mã nội bộ này đã được sử dụng cho một tài khoản khác (mỗi mã chỉ dùng 1 lần duy nhất).',
      );
      err.statusCode = 403;
      throw err;
    }

    return {
      status: 'redeemed',
      voiceId: vid,
      redeemedAt: verifyOwner.redeemed_at,
      messageVi: `Đã kích hoạt ${voiceLabelVi} thành công! Mã này đã được gắn vĩnh viễn cho riêng tài khoản của bạn.`,
    };
  }

  function grantVoiceFromFormSubmission({
    publicCodes = [],
    usernames = [],
    submissionHash = '',
    voiceId = 'mahiru',
  } = {}) {
    const hash = String(submissionHash || '').trim().toLowerCase();
    const vid =
      voiceId === 'doraemon'
        ? 'doraemon'
        : voiceId === 'luffy'
          ? 'luffy'
          : voiceId === 'rem'
            ? 'rem'
            : voiceId === 'aatrox'
              ? 'aatrox'
              : voiceId === 'dopamine'
                ? 'dopamine'
                : 'mahiru';
    if (hash.length !== 64) {
      return { granted: false, reason: 'invalid_hash' };
    }

    // 1 Form submission row can unlock at most 1 account
    const usedRow = db
      .prepare('SELECT user_id FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1')
      .get(hash);
    if (usedRow) {
      return { granted: false, reason: 'submission_already_used', userId: usedRow.user_id };
    }

    let targetUser = null;
    for (const rawCode of publicCodes) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      targetUser = db
        .prepare('SELECT id, username, public_code FROM users WHERE public_code = ? COLLATE NOCASE LIMIT 1')
        .get(code);
      if (targetUser) break;
    }

    if (!targetUser) {
      for (const rawName of usernames) {
        const uname = String(rawName || '').trim().toLowerCase();
        if (!uname) continue;
        targetUser = db
          .prepare('SELECT id, username, public_code FROM users WHERE username = ? COLLATE NOCASE LIMIT 1')
          .get(uname);
        if (targetUser) break;
      }
    }

    if (!targetUser) {
      return { granted: false, reason: 'user_not_found' };
    }

    const alreadyUnlocked = db
      .prepare('SELECT code_hash FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1')
      .get(targetUser.id, vid);
    if (alreadyUnlocked) {
      return { granted: false, reason: 'already_unlocked', userId: targetUser.id };
    }

    const nowIso = new Date().toISOString();
    const info = db
      .prepare(
        'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
      )
      .run(hash, vid, targetUser.id, nowIso);

    return {
      granted: info.changes > 0,
      userId: targetUser.id,
      publicCode: targetUser.public_code,
      username: targetUser.username,
    };
  }

  function getLuffyBossStatus(userId, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    if (!uid) return buildLuffyBossStatusPayload(null, false, nowMs);
    const row = db
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .get(uid, 'luffy');
    const unlockInfo = getVoiceUnlockForUser(uid, 'luffy');
    return buildLuffyBossStatusPayload(row, unlockInfo.unlocked, nowMs);
  }

  function startLuffyBossChallenge(userId, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    if (!uid) {
      const err = new Error('Bạn cần đăng nhập để khiêu chiến Boss Luffy.');
      err.statusCode = 401;
      throw err;
    }
    const row = db
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .get(uid, 'luffy');
    if (row?.cooldown_until) {
      const cdMs = Date.parse(String(row.cooldown_until));
      if (Number.isFinite(cdMs) && cdMs > nowMs) {
        const remSec = Math.ceil((cdMs - nowMs) / 1000);
        const err = new Error(formatLuffyCooldownVi(remSec));
        err.statusCode = 429;
        err.retryAfterSec = remSec;
        throw err;
      }
    }
    const nowIso = new Date(nowMs).toISOString();
    if (row?.active_attempt_id) {
      const lastTouchMs = Date.parse(String(row.updated_at || row.active_started_at || ''));
      const implicitEndMs = Number.isFinite(lastTouchMs) ? Math.min(nowMs, lastTouchMs) : nowMs;
      const abandonedCdUntilMs = implicitEndMs + LUFFY_BOSS_COOLDOWN_MS;
      if (abandonedCdUntilMs > nowMs) {
        const abandonedCdIso = new Date(abandonedCdUntilMs).toISOString();
        db.prepare(
          `UPDATE boss_raid_progress
           SET active_attempt_id = NULL,
               active_moves_json = NULL,
               cooldown_until = ?,
               updated_at = ?
           WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ?`,
        ).run(abandonedCdIso, nowIso, uid, String(row.active_attempt_id));
        const remSec = Math.max(1, Math.ceil((abandonedCdUntilMs - nowMs) / 1000));
        const err = new Error(formatLuffyCooldownVi(remSec));
        err.statusCode = 429;
        err.retryAfterSec = remSec;
        throw err;
      }
    }
    const validFailCount = Math.max(0, Number(row?.valid_fail_count || 0));
    const difficultyTier = computeLuffyRaidTier(validFailCount);
    const attemptId = `luffy_att_${nowMs}_${crypto.randomBytes(8).toString('hex')}`;
    const staleActiveCutoffIso = new Date(nowMs - LUFFY_BOSS_COOLDOWN_MS).toISOString();

    const startUpsert = db
      .prepare(
        `INSERT INTO boss_raid_progress (
           user_id, boss_id, valid_fail_count, total_attempts, wins_count, full_power_win,
           best_win_ply, active_attempt_id, active_tier, active_started_at, active_moves_json, cooldown_until, updated_at
         ) VALUES (?, 'luffy', 0, 1, 0, 0, NULL, ?, ?, ?, '[]', NULL, ?)
         ON CONFLICT(user_id, boss_id) DO UPDATE SET
           total_attempts = boss_raid_progress.total_attempts + 1,
           active_attempt_id = excluded.active_attempt_id,
           active_tier = excluded.active_tier,
           active_started_at = excluded.active_started_at,
           active_moves_json = '[]',
           cooldown_until = NULL,
           updated_at = excluded.updated_at
         WHERE (boss_raid_progress.cooldown_until IS NULL OR boss_raid_progress.cooldown_until <= ?)
           AND (boss_raid_progress.active_attempt_id IS NULL OR boss_raid_progress.updated_at <= ?)`,
      )
      .run(uid, attemptId, difficultyTier, nowIso, nowIso, nowIso, staleActiveCutoffIso);

    if (Number(startUpsert?.changes ?? 0) !== 1) {
      const latest = db
        .prepare('SELECT cooldown_until FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
        .get(uid, 'luffy');
      const cdMs = latest?.cooldown_until ? Date.parse(String(latest.cooldown_until)) : nowMs + 60_000;
      const remSec = Math.max(1, Math.ceil((cdMs - nowMs) / 1000));
      const err = new Error(formatLuffyCooldownVi(remSec));
      err.statusCode = 429;
      err.retryAfterSec = remSec;
      throw err;
    }

    const status = getLuffyBossStatus(uid, nowMs);
    return {
      attemptId,
      difficultyTier,
      gearElos: { ...LUFFY_TIER_ELOS[difficultyTier] },
      status,
    };
  }

  function playLuffyBossMove(userId, payload = {}, nowMs = Date.now(), rngFn = undefined) {
    const uid = String(userId || '').trim();
    const attemptId = String(payload?.attemptId || '').trim();
    const playerMoveUci = String(payload?.moveUci || payload?.playerMoveUci || '').trim();
    if (!uid || !attemptId || !playerMoveUci) {
      const err = new Error('Thông tin nước đi khiêu chiến Boss Luffy không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const row = db
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .get(uid, 'luffy');
    if (!row || !row.active_attempt_id || String(row.active_attempt_id) !== attemptId) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc hoặc không tồn tại.');
      err.statusCode = 409;
      throw err;
    }

    if (row.active_started_at) {
      const startedMs = Date.parse(String(row.active_started_at));
      if (Number.isFinite(startedMs) && nowMs - startedMs > LUFFY_BOSS_ATTEMPT_TTL_MS) {
        const nowIso = new Date(nowMs).toISOString();
        const expiredCooldownIso = new Date(nowMs + LUFFY_BOSS_COOLDOWN_MS).toISOString();
        db.prepare(
          "UPDATE boss_raid_progress SET active_attempt_id = NULL, active_moves_json = '[]', cooldown_until = ?, updated_at = ? WHERE user_id = ? AND boss_id = ? AND active_attempt_id = ?",
        ).run(expiredCooldownIso, nowIso, uid, 'luffy', attemptId);
        const err = new Error('Lượt khiêu chiến đã quá hạn 30 phút.');
        err.statusCode = 410;
        throw err;
      }
    }

    const prevJson = row.active_moves_json ? String(row.active_moves_json) : '[]';
    const activeTier = Math.max(1, Math.min(3, Number(row.active_tier || 1)));
    const turnOut = executeAuthoritativeLuffyTurn({
      activeMovesJson: prevJson,
      playerMoveUci,
      difficultyTier: activeTier,
      rngFn,
    });

    const nextJson = JSON.stringify(turnOut.nextMovesUci);
    const upd = db
      .prepare(
        `UPDATE boss_raid_progress
            SET active_moves_json = ?,
                updated_at = ?
          WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ? AND COALESCE(active_moves_json, '[]') = ?`,
      )
      .run(nextJson, new Date(nowMs).toISOString(), uid, attemptId, prevJson);

    if (Number(upd?.changes ?? 0) !== 1) {
      const err = new Error('Xung đột đồng bộ nước đi với Boss Luffy. Vui lòng thử lại.');
      err.statusCode = 409;
      throw err;
    }

    return {
      attemptId,
      playerMoveSan: turnOut.playerMoveSan,
      bossMoveUci: turnOut.bossMoveUci,
      bossMoveSan: turnOut.bossMoveSan,
      fenAfter: turnOut.fenAfter,
      evalAfterCp: turnOut.evalAfterCp,
      isCheckmateByPlayer: turnOut.isCheckmateByPlayer,
      isBossCheckmate: turnOut.isBossCheckmate,
      isDraw: turnOut.isDraw,
      pliesCount: turnOut.pliesCount,
    };
  }

  function completeLuffyBossChallenge(userId, payload = {}, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    const attemptId = String(payload?.attemptId || '').trim();
    const outcome = String(payload?.outcome || 'loss').trim().toLowerCase();
    const playerColor = payload?.playerColor === 'b' ? 'b' : 'w';
    if (!uid || !attemptId) {
      const err = new Error('Phiên khiêu chiến Boss Luffy không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }
    const row = db
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .get(uid, 'luffy');
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!row || !row.active_attempt_id || String(row.active_attempt_id) !== attemptId) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc hoặc không tồn tại.');
      err.statusCode = 409;
      throw err;
    }
    if (row.active_started_at) {
      const startedMs = Date.parse(String(row.active_started_at));
      if (Number.isFinite(startedMs) && nowMs - startedMs > LUFFY_BOSS_ATTEMPT_TTL_MS) {
        const nowIso = new Date(nowMs).toISOString();
        const expiredCooldownIso = new Date(nowMs + LUFFY_BOSS_COOLDOWN_MS).toISOString();
        db.prepare(
          "UPDATE boss_raid_progress SET active_attempt_id = NULL, active_moves_json = '[]', cooldown_until = ?, updated_at = ? WHERE user_id = ? AND boss_id = ? AND active_attempt_id = ?",
        ).run(expiredCooldownIso, nowIso, uid, 'luffy', attemptId);
        const err = new Error('Lượt khiêu chiến đã quá hạn 30 phút.');
        err.statusCode = 410;
        throw err;
      }
    }
    const pgnCheck = verifyLuffyBossMatchPgn({
      pgn: payload?.pgn || '',
      playerColor,
      outcome,
      authoritativeMovesJson: row.active_moves_json ?? '[]',
      finalMoveUci: payload?.finalMoveUci || '',
      startedAtIso: row.active_started_at || undefined,
      nowMs,
    });
    if (!pgnCheck.valid) {
      const err = new Error(pgnCheck.errorVi || 'Biên bản ván đấu Boss không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const nowIso = new Date(nowMs).toISOString();
    const cooldownUntilIso = new Date(nowMs + LUFFY_BOSS_COOLDOWN_MS).toISOString();
    const activeTier = Math.max(1, Math.min(3, Number(row.active_tier || 1)));
    if (outcome === 'win') {
      const prevBestPly =
        row.best_win_ply !== null && row.best_win_ply !== undefined
          ? Number(row.best_win_ply)
          : null;
      const nextBestPly =
        prevBestPly === null ? pgnCheck.pliesCount : Math.min(prevBestPly, pgnCheck.pliesCount);
      const nextFullPower = row.full_power_win || activeTier === 1 ? 1 : 0;

      const winUpd = db
        .prepare(
          `UPDATE boss_raid_progress
           SET wins_count = wins_count + 1,
               full_power_win = ?,
               best_win_ply = ?,
               first_won_at = COALESCE(first_won_at, ?),
               active_attempt_id = NULL,
               active_moves_json = NULL,
               cooldown_until = ?,
               updated_at = ?
           WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ?`,
        )
        .run(nextFullPower, nextBestPly, nowIso, cooldownUntilIso, nowIso, uid, attemptId);

      if (Number(winUpd?.changes ?? 0) !== 1) {
        const err = new Error('Lượt khiêu chiến Boss Luffy đã được ghi nhận trước đó.');
        err.statusCode = 409;
        throw err;
      }

      const existingUnlock = getVoiceUnlockForUser(uid, 'luffy');
      const rewardCodeHash = `boss_luffy_win_${uid}`.slice(0, 64);
      db.prepare(
        'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
      ).run(rewardCodeHash, 'luffy', uid, nowIso);
      const status = getLuffyBossStatus(uid, nowMs);
      const isIdentified = Boolean(
        userRow &&
          (userRow.provider === 'password' ||
            userRow.provider === 'google' ||
            Boolean(userRow.password_hash)),
      );
      const luffyGemAward = isIdentified
        ? awardGemsIdempotent({
            userId: uid,
            idempotencyKey: `milestone:luffy_win:${uid}`,
            kind: 'luffy_win',
            deltaGems: LUFFY_WIN_REWARD_GEMS,
            noteVi: 'Chiến thắng Boss Tiến Hóa Luffy (+5 Gems)',
            nowMs,
          })
        : { addedGems: 0, balance: 0 };
      return {
        outcome: 'win',
        voiceUnlocked: true,
        voiceNewlyUnlocked: !existingUnlock.unlocked,
        earnedFullPowerBadge: activeTier === 1 && !row.full_power_win,
        verifiedPlies: pgnCheck.pliesCount,
        pityIncremented: false,
        gemsAwarded: luffyGemAward.addedGems,
        gemBalance: luffyGemAward.balance,
        status,
        messageVi:
          luffyGemAward.addedGems > 0
            ? `Chúc mừng chiến thắng! Bạn nhận được +${luffyGemAward.addedGems} Gems và mở khóa vĩnh viễn Giọng Gia Sư Luffy!`
            : activeTier === 1
              ? 'Chiến tích Tứ Hoàng! Bạn đã đánh gục Boss Luffy 100% Sức Mạnh và thu phục vĩnh viễn Giọng Gia Sư Luffy!'
              : 'Chúc mừng chiến thắng! Bạn đã đánh bại Boss Luffy và mở khóa vĩnh viễn Giọng Gia Sư Luffy!',
      };
    }

    const pityIncremented = pgnCheck.pliesCount >= LUFFY_BOSS_PITY_MIN_PLIES;
    const lossUpd = db
      .prepare(
        `UPDATE boss_raid_progress
         SET valid_fail_count = valid_fail_count + ?,
             active_attempt_id = NULL,
             active_moves_json = NULL,
             cooldown_until = ?,
             updated_at = ?
         WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ?`,
      )
      .run(pityIncremented ? 1 : 0, cooldownUntilIso, nowIso, uid, attemptId);

    if (Number(lossUpd?.changes ?? 0) !== 1) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc trước đó.');
      err.statusCode = 409;
      throw err;
    }

    const status = getLuffyBossStatus(uid, nowMs);
    return {
      outcome,
      voiceUnlocked: status.voiceUnlocked,
      voiceNewlyUnlocked: false,
      earnedFullPowerBadge: false,
      verifiedPlies: pgnCheck.pliesCount,
      pityIncremented,
      status,
      messageVi: pityIncremented
        ? 'Trận chiến kịch tính đã làm tiêu hao thể lực của Luffy! Hãy nghỉ ngơi 20 phút rồi quay lại phục thù.'
        : 'Ván đấu kết thúc dưới 10 nước nên thể lực Luffy vẫn còn nguyên. Hẹn tái đấu sau 20 phút!',
    };
  }

  function ensureUserGemWalletRow(uid, nowIso) {
    db.prepare(
      'INSERT OR IGNORE INTO gem_wallets (user_id, balance, total_earned, total_donated_vnd, checkin_streak, total_checkins, updated_at) VALUES (?, 0, 0, 0, 0, 0, ?)',
    ).run(uid, nowIso);
  }

  function assertIdentifiedUserForGemEconomy(userRow) {
    const ok = Boolean(
      userRow &&
        (userRow.provider === 'password' ||
          userRow.provider === 'google' ||
          Boolean(userRow.password_hash)),
    );
    if (!ok) {
      const err = new Error(
        'Vui lòng đặt mật khẩu bảo vệ tài khoản hoặc đăng nhập Google trước khi điểm danh nhận Gem và mở Rương Giọng Đọc.',
      );
      err.statusCode = 403;
      throw err;
    }
  }

  function awardGemsIdempotent({
    userId,
    idempotencyKey,
    kind,
    deltaGems,
    donatedVnd = 0,
    noteVi,
    checkinUpdate = null,
    nowMs = Date.now(),
  }) {
    const uid = String(userId || '').trim();
    const idem = String(idempotencyKey || '').trim();
    const delta = Math.max(0, Math.floor(Number(deltaGems) || 0));
    const vnd = Math.max(0, Math.floor(Number(donatedVnd) || 0));
    const nowIso = new Date(nowMs).toISOString();

    return runAtomicTx(() => {
      ensureUserGemWalletRow(uid, nowIso);
      if (!uid || !idem || delta <= 0) {
        const w = db.prepare('SELECT balance FROM gem_wallets WHERE user_id = ?').get(uid);
        return { newlyCredited: false, addedGems: 0, balance: Number(w?.balance || 0) };
      }

      const ins = db
        .prepare(
          `INSERT OR IGNORE INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
           VALUES (?, ?, ?, ?, COALESCE((SELECT balance FROM gem_wallets WHERE user_id = ?), 0) + ?, ?, ?)`,
        )
        .run(uid, idem, kind, delta, uid, delta, String(noteVi || ''), nowIso);

      if (Number(ins?.changes ?? 0) !== 1) {
        const w = db.prepare('SELECT balance FROM gem_wallets WHERE user_id = ?').get(uid);
        return { newlyCredited: false, addedGems: 0, balance: Number(w?.balance || 0) };
      }

      if (checkinUpdate) {
        db.prepare(
          `UPDATE gem_wallets
           SET balance = balance + ?,
               total_earned = total_earned + ?,
               last_checkin_date_vn = ?,
               checkin_streak = ?,
               total_checkins = total_checkins + 1,
               updated_at = ?
           WHERE user_id = ?`,
        ).run(delta, delta, checkinUpdate.todayVn, checkinUpdate.nextStreak, nowIso, uid);
      } else {
        db.prepare(
          `UPDATE gem_wallets
           SET balance = balance + ?,
               total_earned = total_earned + ?,
               total_donated_vnd = total_donated_vnd + ?,
               updated_at = ?
           WHERE user_id = ?`,
        ).run(delta, delta, vnd, nowIso, uid);
      }

      const newBalance = Number(
        db.prepare('SELECT balance FROM gem_wallets WHERE user_id = ?').get(uid)?.balance || 0,
      );
      return { newlyCredited: true, addedGems: delta, balance: newBalance };
    });
  }

  function hasLuffyBossVictoryInDb(uid) {
    const raidRow = db
      .prepare("SELECT wins_count FROM boss_raid_progress WHERE user_id = ? AND boss_id = 'luffy' LIMIT 1")
      .get(uid);
    if (Number(raidRow?.wins_count || 0) >= 1) return true;
    const redRow = db
      .prepare("SELECT code_hash FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = 'luffy' LIMIT 1")
      .get(uid);
    return String(redRow?.code_hash || '').startsWith('boss_luffy_win_');
  }

  function getGemWalletStatus(userId, envLike = process.env, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    const userRow = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(uid);
    if (!userRow) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }

    const isAccountSecured = Boolean(
      userRow.password_hash || userRow.provider === 'password' || userRow.provider === 'google',
    );
    const profile = rowToUserProfile(userRow);
    const curriculumInfo = evaluateCurriculumCompletion(profile);
    const todayVn = getVietnamDateYmd(nowMs);

    if (!isAccountSecured) {
      return {
        balance: 0,
        totalEarned: 0,
        lifetimeEarned: 0,
        lifetimeSpent: 0,
        totalDonatedVnd: 0,
        checkedInToday: false,
        todayDateVn: todayVn,
        checkinStreak: 0,
        totalCheckins: 0,
        accountSecured: false,
        publicCode: String(userRow.public_code || ''),
        milestones: {
          campaignFull: {
            completedTiles: curriculumInfo.completedTiles,
            totalTiles: curriculumInfo.totalTiles,
            eligible: false,
            claimed: false,
            rewardGems: CAMPAIGN_FULL_REWARD_GEMS,
          },
          luffyWin: {
            eligible: false,
            claimed: false,
            rewardGems: LUFFY_WIN_REWARD_GEMS,
          },
          newYear2027Lixi: {
            eventDateVn: NEW_YEAR_2027_LIXI_DATE_VN,
            activeToday: todayVn === NEW_YEAR_2027_LIXI_DATE_VN,
            eligible: false,
            claimed: false,
            claimedGems: null,
          },
        },
        recentTransactions: [],
        chestHistory: [],
        ownedPieceThemes: [],
        donate: buildSepayDonateClientConfig(envLike, userRow.public_code),
      };
    }

    ensureUserGemWalletRow(uid, new Date(nowMs).toISOString());
    ensurePreviousMonthsSettledOnce(nowMs);
    const luffyWon = hasLuffyBossVictoryInDb(uid);

    if (curriculumInfo.isFullCompleted) {
      awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:campaign_full:${uid}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
        nowMs,
      });
    }
    if (luffyWon) {
      awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:luffy_win:${uid}`,
        kind: 'luffy_win',
        deltaGems: LUFFY_WIN_REWARD_GEMS,
        noteVi: 'Chiến thắng Boss Tiến Hóa Luffy (+5 Gems)',
        nowMs,
      });
    }

    const walletRow = db.prepare('SELECT * FROM gem_wallets WHERE user_id = ? LIMIT 1').get(uid);
    const txRows = db
      .prepare(
        'SELECT id, kind, delta_gems, balance_after, note_vi, created_at FROM gem_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 12',
      )
      .all(uid);
    const claimedRows = db
      .prepare(
        'SELECT idempotency_key, delta_gems FROM gem_transactions WHERE user_id = ? AND idempotency_key IN (?, ?, ?)',
      )
      .all(
        uid,
        `milestone:campaign_full:${uid}`,
        `milestone:luffy_win:${uid}`,
        `milestone:newyear_lixi_2027:${uid}`,
      );
    const claimedKeys = new Set(claimedRows.map((r) => String(r.idempotency_key)));
    const lixiClaimedRow = claimedRows.find(
      (r) => String(r.idempotency_key) === `milestone:newyear_lixi_2027:${uid}`,
    );
    const lixiClaimedGems =
      lixiClaimedRow && Number(lixiClaimedRow.delta_gems) > 0
        ? Number(lixiClaimedRow.delta_gems)
        : null;
    const chestRows = db
      .prepare(
        `SELECT h.id, h.voice_id, h.outcome_type, h.gift_code, h.spent_gems, h.created_at,
                r.user_id AS redeemed_user_id, r.redeemed_at
           FROM voice_chest_history h
           LEFT JOIN voice_pack_redemptions r ON r.code_hash = h.code_hash
          WHERE h.user_id = ?
          ORDER BY CASE WHEN h.outcome_type = 'duplicate_code' AND r.user_id IS NULL THEN 0 ELSE 1 END ASC, h.id DESC
          LIMIT 30`,
      )
      .all(uid);

    const ownedThemeRows = db
      .prepare(
        'SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? ORDER BY purchased_at ASC',
      )
      .all(uid);
    const ownedPieceThemes = ownedThemeRows
      .map((r) => String(r?.theme_id || '').trim().toLowerCase())
      .filter((id) => Boolean(getShopPieceThemeSpec(id)));

    const vaultSecret = String(envLike?.VOICE_GRANT_HMAC_SECRET || '').trim();
    const hasValidVaultSecret = vaultSecret.length >= MIN_GIFT_VAULT_SECRET_LENGTH;
    const resolvedChestHistory = chestRows.map((row) => {
      if (row?.outcome_type !== 'duplicate_code' || !row?.gift_code) {
        return mapVoiceChestHistoryRow(row, null);
      }
      const rawStored = String(row.gift_code || '').trim();
      if (rawStored && !rawStored.startsWith('enc:v1:') && hasValidVaultSecret) {
        const newlyEnc = encryptGiftCodeSync(rawStored, vaultSecret);
        if (newlyEnc && newlyEnc.startsWith('enc:v1:')) {
          db.prepare('UPDATE voice_chest_history SET gift_code = ? WHERE id = ?').run(
            newlyEnc,
            row.id,
          );
        }
      }
      const decrypted = decryptGiftCodeSync(rawStored, vaultSecret);
      const visibleCode = row?.redeemed_user_id
        ? maskRedeemedGiftCode(decrypted || '')
        : decrypted;
      return mapVoiceChestHistoryRow(row, visibleCode);
    });

    const lastCheckin = walletRow?.last_checkin_date_vn ? String(walletRow.last_checkin_date_vn) : null;
    const checkedInToday = lastCheckin === todayVn;
    const dayDiff = lastCheckin ? diffYmdDays(lastCheckin, todayVn) : 999;
    const effectiveStreak =
      checkedInToday || dayDiff === 1 ? Number(walletRow?.checkin_streak || 0) : 0;

    return {
      balance: Number(walletRow?.balance || 0),
      totalEarned: Number(walletRow?.total_earned || 0),
      totalDonatedVnd: Number(walletRow?.total_donated_vnd || 0),
      checkedInToday,
      todayDateVn: todayVn,
      checkinStreak: effectiveStreak,
      totalCheckins: Number(walletRow?.total_checkins || 0),
      accountSecured: Boolean(userRow.password_hash || userRow.provider === 'google'),
      publicCode: String(userRow.public_code || ''),
      milestones: {
        campaignFull: {
          completedTiles: curriculumInfo.completedTiles,
          totalTiles: curriculumInfo.totalTiles,
          eligible: curriculumInfo.isFullCompleted,
          claimed: claimedKeys.has(`milestone:campaign_full:${uid}`),
          rewardGems: CAMPAIGN_FULL_REWARD_GEMS,
        },
        luffyWin: {
          eligible: luffyWon,
          claimed: claimedKeys.has(`milestone:luffy_win:${uid}`),
          rewardGems: LUFFY_WIN_REWARD_GEMS,
        },
        newYear2027Lixi: {
          eventDateVn: NEW_YEAR_2027_LIXI_DATE_VN,
          activeToday: todayVn === NEW_YEAR_2027_LIXI_DATE_VN,
          eligible:
            todayVn === NEW_YEAR_2027_LIXI_DATE_VN &&
            Boolean(userRow.password_hash || userRow.provider === 'google'),
          claimed: claimedKeys.has(`milestone:newyear_lixi_2027:${uid}`),
          claimedGems: lixiClaimedGems,
        },
      },
      recentTransactions: txRows.map((t) => ({
        id: Number(t.id),
        kind: String(t.kind),
        deltaGems: Number(t.delta_gems),
        balanceAfter: Number(t.balance_after),
        noteVi: String(t.note_vi || ''),
        createdAt: String(t.created_at),
      })),
      chestHistory: resolvedChestHistory,
      ownedPieceThemes,
      donate: buildSepayDonateClientConfig(envLike, userRow.public_code),
    };
  }

  function getOwnedPieceThemes(userId) {
    const uid = String(userId || '').trim();
    if (!uid) return [];
    return db
      .prepare('SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? ORDER BY purchased_at ASC')
      .all(uid)
      .map((r) => String(r?.theme_id || '').trim().toLowerCase())
      .filter((id) => Boolean(getShopPieceThemeSpec(id)));
  }

  function purchasePieceTheme(userId, rawThemeId, envLike = process.env, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!userRow) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const spec = getShopPieceThemeSpec(rawThemeId);
    if (!spec) {
      const err = new Error('Giao diện quân cờ không tồn tại trong Cửa hàng.');
      err.statusCode = 400;
      throw err;
    }

    const nowIso = new Date(nowMs).toISOString();
    ensureUserGemWalletRow(uid, nowIso);

    const existing = db
      .prepare('SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? AND theme_id = ? LIMIT 1')
      .get(uid, spec.themeId);
    if (existing) {
      const status = getGemWalletStatus(uid, envLike, nowMs);
      return {
        themeId: spec.themeId,
        themeNameVi: spec.nameVi,
        alreadyOwned: true,
        spentGems: 0,
        ownedPieceThemes: status.ownedPieceThemes || [spec.themeId],
        status,
        messageVi: `Bạn đã sở hữu giao diện quân cờ ${spec.nameVi} rồi — có thể trang bị ngay!`,
      };
    }

    const idemKey = `shop_piece:${uid}:${spec.themeId}`;
    const txNoteVi = `Mua giao diện quân cờ ${spec.nameVi} (-${spec.costGems} Gems)`;

    try {
      runAtomicTx(() => {
        const deductRes = db
          .prepare(
            'UPDATE gem_wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
          )
          .run(spec.costGems, nowIso, uid, spec.costGems);
        if (Number(deductRes?.changes ?? 0) !== 1) {
          const wRow = db
            .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
            .get(uid);
          const err = new Error(
            `Số dư hiện tại của bạn là ${Number(wRow?.balance || 0)} Gems — cần đủ ${spec.costGems} Gems để mua giao diện ${spec.nameVi}.`,
          );
          err.statusCode = 400;
          throw err;
        }

        db.prepare(
          'INSERT INTO user_owned_piece_themes (user_id, theme_id, spent_gems, purchased_at) VALUES (?, ?, ?, ?)',
        ).run(uid, spec.themeId, spec.costGems, nowIso);

        const wAfter = db
          .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
          .get(uid);
        const balanceAfter = Number(wAfter?.balance || 0);

        db.prepare(
          'INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(uid, idemKey, 'shop_piece_theme', -spec.costGems, balanceAfter, txNoteVi, nowIso);
      });
    } catch (txErr) {
      if (String(txErr?.message || txErr).toUpperCase().includes('UNIQUE')) {
        const status = getGemWalletStatus(uid, envLike, nowMs);
        return {
          themeId: spec.themeId,
          themeNameVi: spec.nameVi,
          alreadyOwned: true,
          spentGems: 0,
          ownedPieceThemes: status.ownedPieceThemes || [spec.themeId],
          status,
          messageVi: `Bạn đã sở hữu giao diện quân cờ ${spec.nameVi} rồi — có thể trang bị ngay!`,
        };
      }
      throw txErr;
    }

    const status = getGemWalletStatus(uid, envLike, nowMs);
    return {
      themeId: spec.themeId,
      themeNameVi: spec.nameVi,
      alreadyOwned: false,
      spentGems: spec.costGems,
      ownedPieceThemes: status.ownedPieceThemes || [spec.themeId],
      status,
      messageVi: `Đã mua và mở khóa vĩnh viễn bộ quân cờ ${spec.nameVi}!`,
    };
  }

  function claimDailyGemCheckin(userId, envLike = process.env, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!userRow) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const todayVn = getVietnamDateYmd(nowMs);
    ensureUserGemWalletRow(uid, new Date(nowMs).toISOString());
    const walletRow = db
      .prepare('SELECT last_checkin_date_vn, checkin_streak FROM gem_wallets WHERE user_id = ? LIMIT 1')
      .get(uid);
    const prevDate = walletRow?.last_checkin_date_vn ? String(walletRow.last_checkin_date_vn) : null;
    if (prevDate === todayVn) {
      return {
        newlyClaimed: false,
        addedGems: 0,
        messageVi: 'Hôm nay bạn đã điểm danh nhận Gem rồi! Hẹn gặp lại vào ngày mai nhé.',
        status: getGemWalletStatus(uid, envLike, nowMs),
      };
    }
    const diff = prevDate ? diffYmdDays(prevDate, todayVn) : 999;
    const nextStreak = diff === 1 ? Math.max(1, Number(walletRow?.checkin_streak || 0) + 1) : 1;
    const awarded = awardGemsIdempotent({
      userId: uid,
      idempotencyKey: `checkin:${uid}:${todayVn}`,
      kind: 'daily_checkin',
      deltaGems: DAILY_CHECKIN_REWARD_GEMS,
      noteVi: `Điểm danh ngày ${todayVn} · Chuỗi ${nextStreak} ngày (+1 Gem)`,
      checkinUpdate: { todayVn, nextStreak },
      nowMs,
    });
    return {
      newlyClaimed: awarded.newlyCredited,
      addedGems: awarded.addedGems,
      messageVi: awarded.newlyCredited
        ? `Điểm danh thành công! Bạn nhận được +${DAILY_CHECKIN_REWARD_GEMS} Gem (Chuỗi ${nextStreak} ngày).`
        : 'Hôm nay bạn đã điểm danh nhận Gem rồi!',
      status: getGemWalletStatus(uid, envLike, nowMs),
    };
  }

  function claimGemMilestone(
    userId,
    milestoneKey,
    envLike = process.env,
    nowMs = Date.now(),
    randomFloatOrOptions = undefined,
    maybeOptions = undefined,
  ) {
    const randomFloatFn =
      typeof randomFloatOrOptions === 'function'
        ? randomFloatOrOptions
        : typeof randomFloatOrOptions?.randomFloatFn === 'function'
          ? randomFloatOrOptions.randomFloatFn
          : typeof maybeOptions?.randomFloatFn === 'function'
            ? maybeOptions.randomFloatFn
            : undefined;
    const options =
      randomFloatOrOptions && typeof randomFloatOrOptions === 'object'
        ? randomFloatOrOptions
        : maybeOptions && typeof maybeOptions === 'object'
          ? maybeOptions
          : {};
    const ipHash = String(options?.ipHash || '').trim();

    const uid = String(userId || '').trim();
    const userRow = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(uid);
    if (!userRow) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const key = String(milestoneKey || '').trim();
    if (key === 'campaign_full') {
      const curInfo = evaluateCurriculumCompletion(rowToUserProfile(userRow));
      if (!curInfo.isFullCompleted) {
        const err = new Error(
          `Bạn cần hoàn thành đủ ${curInfo.totalTiles} ải Học Vượt Ải (hiện đạt ${curInfo.completedTiles}/${curInfo.totalTiles}) để nhận +5 Gems.`,
        );
        err.statusCode = 400;
        throw err;
      }
      const out = awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:campaign_full:${uid}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
        nowMs,
      });
      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? 'Chúc mừng hoàn tất toàn bộ Học Vượt Ải! Bạn nhận được +5 Gems!'
          : 'Phần thưởng hoàn tất Học Vượt Ải đã được cộng vào ví Gem của bạn trước đó.',
        status: getGemWalletStatus(uid, envLike, nowMs),
      };
    }
    if (key === 'luffy_win') {
      if (!hasLuffyBossVictoryInDb(uid)) {
        const err = new Error('Bạn cần đánh thắng Boss Tiến Hóa Luffy để nhận +5 Gems.');
        err.statusCode = 400;
        throw err;
      }
      const out = awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:luffy_win:${uid}`,
        kind: 'luffy_win',
        deltaGems: LUFFY_WIN_REWARD_GEMS,
        noteVi: 'Chiến thắng Boss Tiến Hóa Luffy (+5 Gems)',
        nowMs,
      });
      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? 'Tuyệt đỉnh! Bạn nhận được +5 Gems chiến thắng Boss Luffy!'
          : 'Phần thưởng hạ Boss Luffy đã được cộng vào ví Gem của bạn trước đó.',
        status: getGemWalletStatus(uid, envLike, nowMs),
      };
    }
    if (key === 'newyear_lixi_2027') {
      const todayVn = getVietnamDateYmd(nowMs);
      if (todayVn !== NEW_YEAR_2027_LIXI_DATE_VN) {
        const err = new Error(
          'Sự kiện Lì Xì Đầu Năm Mới chỉ diễn ra duy nhất trong ngày 01/01/2027 (giờ Việt Nam).',
        );
        err.statusCode = 400;
        throw err;
      }

      const idemKey = `milestone:newyear_lixi_2027:${uid}`;
      const existingMilestoneTx = db
        .prepare(
          'SELECT delta_gems FROM gem_transactions WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
        )
        .get(uid, idemKey);
      if (existingMilestoneTx) {
        return {
          newlyClaimed: false,
          addedGems: 0,
          messageVi: 'Bạn đã mở và nhận Lì Xì Khai Xuân 01/01/2027 trước đó rồi!',
          status: getGemWalletStatus(uid, envLike, nowMs),
        };
      }

      const lixiIpBucketKey = ipHash ? `lixi_2027_ip:${ipHash}` : '';
      if (lixiIpBucketKey) {
        try {
          enforcePersistentRateLimit(lixiIpBucketKey, 2, 48 * 3600_000, nowMs);
        } catch (rlErr) {
          if (rlErr?.statusCode === 429) {
            const err = new Error(
              'Địa chỉ mạng này đã đạt giới hạn tối đa 2 tài khoản nhận Lì Xì Đầu Năm 2027.',
            );
            err.statusCode = 429;
            if (rlErr?.retryAfterSec) err.retryAfterSec = rlErr.retryAfterSec;
            throw err;
          }
          throw rlErr;
        }
      }

      let out;
      try {
        const rolledGems = rollNewYear2027LixiGems(randomFloatFn);
        out = awardGemsIdempotent({
          userId: uid,
          idempotencyKey: idemKey,
          kind: 'new_year_lixi',
          deltaGems: rolledGems,
          noteVi: `Lì Xì Khai Xuân 01/01/2027 (+${rolledGems} Gems)`,
          nowMs,
        });
      } catch (awardErr) {
        if (lixiIpBucketKey) {
          try {
            db.prepare(
              'UPDATE rate_limit_buckets SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END WHERE bucket_key = ?',
            ).run(lixiIpBucketKey);
          } catch {
            // ignore rollback error
          }
        }
        throw awardErr;
      }

      if (!out.newlyCredited && lixiIpBucketKey) {
        try {
          db.prepare(
            'UPDATE rate_limit_buckets SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END WHERE bucket_key = ?',
          ).run(lixiIpBucketKey);
        } catch {
          // ignore
        }
      }

      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? `Chúc Mừng Năm Mới 2027! Bạn bốc trúng +${out.addedGems} Gems Lì Xì Khai Xuân!`
          : 'Bạn đã mở và nhận Lì Xì Khai Xuân 01/01/2027 trước đó rồi!',
        status: getGemWalletStatus(uid, envLike, nowMs),
      };
    }
    const err = new Error('Mốc phần thưởng không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  function mintNodeVoiceGiftCodeSync(voiceId) {
    const vid = String(voiceId || '').trim();
    const salt = VOICE_INVITE_CODE_SALTS[vid];
    if (!salt) {
      throw new Error('Gói giọng đọc không hợp lệ để tạo mã quà tặng.');
    }
    const suffix16 = generateRandomAlnum16();
    const giftCode = `duckchess-${vid}-${suffix16}`;
    const codeHash = crypto
      .createHash('sha256')
      .update(`${salt}${giftCode}`)
      .digest('hex');
    return { voiceId: vid, giftCode, codeHash };
  }

  function isValidChestGiftCodeHash(codeHash, voiceId) {
    const hash = String(codeHash || '').trim().toLowerCase();
    const vid = String(voiceId || '').trim();
    if (hash.length !== 64 || !vid) return false;
    const row = db
      .prepare(
        "SELECT 1 AS ok FROM voice_chest_history WHERE code_hash = ? AND voice_id = ? AND outcome_type = 'duplicate_code' LIMIT 1",
      )
      .get(hash, vid);
    return Boolean(row);
  }

  function openVoiceChest(
    userId,
    envLike = process.env,
    nowMs = Date.now(),
    randomFloatFn = undefined,
  ) {
    const uid = String(userId || '').trim();
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!userRow) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const nowIso = new Date(nowMs).toISOString();
    ensureUserGemWalletRow(uid, nowIso);

    const walletBefore = db
      .prepare('SELECT balance, total_donated_vnd FROM gem_wallets WHERE user_id = ? LIMIT 1')
      .get(uid);
    const curBal = Number(walletBefore?.balance || 0);
    if (curBal < VOICE_CHEST_COST_GEMS) {
      const err = new Error(
        `Số dư hiện tại của bạn là ${curBal} Gems — cần đủ ${VOICE_CHEST_COST_GEMS} Gems để mở Rương Giọng Đọc.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const isVerifiedDonor = Number(walletBefore?.total_donated_vnd || 0) >= SEPAY_MIN_DONATE_VND;
    const existingUnlocks = getVoiceUnlocksForUser(uid);
    const ownedSet = new Set(existingUnlocks.map((u) => u.voiceId));
    let winner = pickRandomVoiceFromChest([...ownedSet], randomFloatFn);

    if (ownedSet.has(winner.voiceId) && !isVerifiedDonor) {
      const unownedCandidate = pickRandomUnownedVoiceFromChest([...ownedSet], randomFloatFn);
      if (!unownedCandidate) {
        const err = new Error(
          'Bạn đã sưu tầm đủ 5/5 giọng đọc trong Rương! Tính năng đúc Mã Gift Code trùng để tặng bạn bè chỉ mở cho tài khoản đã từng ủng hộ qua SePay (tối thiểu 10.000đ). Hệ thống giữ nguyên số Gem của bạn.',
        );
        err.statusCode = 403;
        throw err;
      }
      winner = unownedCandidate;
    }

    let outcomeType = 'unlocked';
    let giftCode = null;
    let encryptedGiftCode = null;
    let historyCodeHash = null;

    if (ownedSet.has(winner.voiceId)) {
      const minted = mintNodeVoiceGiftCodeSync(winner.voiceId);
      outcomeType = 'duplicate_code';
      giftCode = minted.giftCode;
      historyCodeHash = minted.codeHash;
      encryptedGiftCode = encryptGiftCodeSync(
        minted.giftCode,
        envLike?.VOICE_GRANT_HMAC_SECRET || '',
      );
    }

    const idemKey = `chest_open:${uid}:${winner.voiceId}:${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
    const txNoteVi =
      outcomeType === 'duplicate_code'
        ? `Mở Rương Giọng Đọc (-${VOICE_CHEST_COST_GEMS} Gems) → Trùng ${winner.nameVi} (Nhận Mã Code)`
        : `Mở Rương Giọng Đọc (-${VOICE_CHEST_COST_GEMS} Gems) → Mở khóa ${winner.nameVi}`;

    let chestHistoryId = 0;
    try {
      runAtomicTx(() => {
        const deductRes = db
          .prepare(
            'UPDATE gem_wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
          )
          .run(VOICE_CHEST_COST_GEMS, nowIso, uid, VOICE_CHEST_COST_GEMS);

        if (Number(deductRes?.changes ?? 0) !== 1) {
          const wRow = db
            .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
            .get(uid);
          const err = new Error(
            `Số dư hiện tại của bạn là ${Number(wRow?.balance || 0)} Gems — cần đủ ${VOICE_CHEST_COST_GEMS} Gems để mở Rương Giọng Đọc.`,
          );
          err.statusCode = 400;
          throw err;
        }

        if (outcomeType === 'unlocked') {
          const directHash = `gem_chest_${uid}_${winner.voiceId}`.slice(0, 64);
          db.prepare(
            'INSERT INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
          ).run(directHash, winner.voiceId, uid, nowIso);
        }

        const histIns = db
          .prepare(
            'INSERT INTO voice_chest_history (user_id, voice_id, outcome_type, gift_code, code_hash, spent_gems, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          )
          .run(
            uid,
            winner.voiceId,
            outcomeType,
            encryptedGiftCode,
            historyCodeHash,
            VOICE_CHEST_COST_GEMS,
            nowIso,
          );
        chestHistoryId = Number(histIns?.lastInsertRowid || 0);

        const wAfter = db
          .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
          .get(uid);
        const balanceAfter = Number(wAfter?.balance || 0);

        db.prepare(
          'INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(
          uid,
          idemKey,
          'voice_chest_open',
          -VOICE_CHEST_COST_GEMS,
          balanceAfter,
          txNoteVi,
          nowIso,
        );
      });
    } catch (txErr) {
      if (String(txErr?.message || txErr).toUpperCase().includes('UNIQUE')) {
        const err = new Error(
          'Phiên mở rương bị trùng thao tác đồng thời — hệ thống giữ nguyên số Gem của bạn.',
        );
        err.statusCode = 409;
        throw err;
      }
      throw txErr;
    }

    const updatedUnlocks = getVoiceUnlocksForUser(uid);
    const status = getGemWalletStatus(uid, envLike, nowMs);

    return {
      wonVoiceId: winner.voiceId,
      wonVoiceNameVi: winner.nameVi,
      rarity: winner.rarity,
      rarityLabelVi: winner.rarityLabelVi,
      colorHex: winner.colorHex,
      spentGems: VOICE_CHEST_COST_GEMS,
      outcomeType,
      giftCode,
      chestHistoryId,
      unlockedVoices: updatedUnlocks.map((u) => u.voiceId),
      status,
      messageVi:
        outcomeType === 'duplicate_code'
          ? `Bạn quay trúng ${winner.nameVi} (đã sở hữu) — hệ thống đã trao cho bạn 1 Mã Code ${winner.nameVi} dùng 1 lần để tặng bạn bè!`
          : `Chúc mừng! Bạn đã mở trúng giọng đọc ${winner.nameVi} (${winner.rarityLabelVi})!`,
    };
  }

  function processSepayWebhook(payload = {}, envOrNowMs = process.env, maybeNowMs = undefined) {
    const envLike =
      typeof envOrNowMs === 'number' || envOrNowMs === null || envOrNowMs === undefined
        ? process.env
        : envOrNowMs;
    const nowMs =
      typeof envOrNowMs === 'number'
        ? envOrNowMs
        : typeof maybeNowMs === 'number'
          ? maybeNowMs
          : Date.now();

    const normExpectedAccount = normalizeSepayBankAccount(envLike?.SEPAY_ACCOUNT_NUMBER);
    if (!normExpectedAccount || normExpectedAccount.length < 6) {
      const err = new Error('Beneficiary bank account SEPAY_ACCOUNT_NUMBER is not configured.');
      err.statusCode = 503;
      throw err;
    }

    const rawTxId = payload?.id !== undefined && payload?.id !== null ? String(payload.id).trim() : '';
    const canonicalTxKey = buildCanonicalSepayTxKey(payload);
    if (!rawTxId || rawTxId.length > 64 || !canonicalTxKey) {
      const err = new Error('Missing or invalid SePay transaction id.');
      err.statusCode = 400;
      throw err;
    }

    const crossLock = db
      .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
      .get(canonicalTxKey);
    if (crossLock && crossLock.channel !== 'gem_donate') {
      return {
        success: true,
        duplicate: true,
        granted: false,
        status: 'already_credited_other_channel',
        reason: 'already_credited_other_channel',
        gemsAwarded: 0,
      };
    }

    const existingLog = db
      .prepare('SELECT status, gems_awarded, matched_user_id FROM sepay_webhook_logs WHERE sepay_tx_id = ? LIMIT 1')
      .get(rawTxId);
    if (existingLog && existingLog.status !== 'unmatched_user') {
      return {
        success: true,
        duplicate: true,
        status: existingLog.status,
        gemsAwarded: Number(existingLog.gems_awarded || 0),
        userId: existingLog.matched_user_id || null,
      };
    }
    const transferType = String(payload?.transferType || '').trim().toLowerCase();
    const transferAmount = Math.max(0, Math.floor(Number(payload?.transferAmount) || 0));
    const gateway = sanitizePlainText(payload?.gateway, 48);
    const transactionDate = sanitizePlainText(payload?.transactionDate, 48);
    const accountNumber = sanitizePlainText(payload?.subAccount || payload?.accountNumber, 48);
    const referenceCode = sanitizePlainText(payload?.referenceCode, 64);
    const content = sanitizePlainText(
      [payload?.code, payload?.content, payload?.description].filter(Boolean).join(' '),
      240,
    );
    const nowIso = new Date(nowMs).toISOString();

    const normAcct = normalizeSepayBankAccount(payload?.accountNumber);
    const normSubAcct = normalizeSepayBankAccount(payload?.subAccount);
    if (normAcct !== normExpectedAccount && normSubAcct !== normExpectedAccount) {
      return {
        ok: true,
        success: true,
        ignored: true,
        duplicate: false,
        granted: false,
        status: 'account_mismatch',
        reason: 'account_mismatch',
        gemsAwarded: 0,
      };
    }

    if (transferType !== 'in') {
      db.prepare(
        "INSERT OR IGNORE INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, 'ignored_out', ?)",
      ).run(rawTxId, gateway, transactionDate, accountNumber, transferType || 'out', transferAmount, referenceCode, content, nowIso);
      return { success: true, duplicate: false, status: 'ignored_out', gemsAwarded: 0 };
    }

    if (hasConflictingDualSepayMemos(payload)) {
      return {
        success: true,
        duplicate: false,
        granted: false,
        status: 'ambiguous_dual_memo',
        reason: 'ambiguous_dual_memo',
        gemsAwarded: 0,
      };
    }

    if (isExtensionVipOnlySepayPayload(payload)) {
      return {
        success: true,
        duplicate: false,
        granted: false,
        status: 'ignored_ext_billing',
        reason: 'ignored_ext_billing',
        gemsAwarded: 0,
      };
    }

    const extractedPublicCode = extractPublicCodeFromSepayPayload(payload);
    const targetUser = extractedPublicCode
      ? db.prepare('SELECT id, public_code FROM users WHERE public_code = ? COLLATE NOCASE LIMIT 1').get(extractedPublicCode)
      : null;

    if (!targetUser) {
      db.prepare(
        `INSERT INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at)
         VALUES (?, ?, ?, ?, 'in', ?, ?, ?, NULL, ?, 0, 'unmatched_user', ?)
         ON CONFLICT(sepay_tx_id) DO UPDATE SET
           gateway = excluded.gateway,
           transaction_date = excluded.transaction_date,
           account_number = excluded.account_number,
           transfer_amount = excluded.transfer_amount,
           reference_code = excluded.reference_code,
           content = excluded.content,
           matched_public_code = excluded.matched_public_code,
           created_at = excluded.created_at
         WHERE sepay_webhook_logs.status = 'unmatched_user'`,
      ).run(rawTxId, gateway, transactionDate, accountNumber, transferAmount, referenceCode, content, extractedPublicCode, nowIso);
      return { success: true, duplicate: false, status: 'unmatched_user', gemsAwarded: 0 };
    }

    const gemsToAward = computeDonateGemsFromVnd(transferAmount);
    if (gemsToAward <= 0) {
      db.prepare(
        `INSERT INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at)
         VALUES (?, ?, ?, ?, 'in', ?, ?, ?, ?, ?, 0, 'below_minimum', ?)
         ON CONFLICT(sepay_tx_id) DO UPDATE SET
           matched_user_id = excluded.matched_user_id,
           matched_public_code = excluded.matched_public_code,
           status = 'below_minimum',
           created_at = excluded.created_at
         WHERE sepay_webhook_logs.status = 'unmatched_user'`,
      ).run(rawTxId, gateway, transactionDate, accountNumber, transferAmount, referenceCode, content, targetUser.id, targetUser.public_code, nowIso);
      return { success: true, duplicate: false, status: 'below_minimum', gemsAwarded: 0, userId: targetUser.id };
    }

    ensureUserGemWalletRow(targetUser.id, nowIso);
    const vndFormatted = transferAmount.toLocaleString('vi-VN');
    const idemKey = `sepay:tx:${rawTxId}`;
    const noteVi = `Tri ân ủng hộ ${vndFormatted}đ qua SePay (+${gemsToAward} Gems)`;

    try {
      let nextBalance = 0;
      let logChanges = 0;
      runAtomicTx(() => {
        db.prepare(
          "INSERT INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms) VALUES (?, 'gem_donate', ?)",
        ).run(canonicalTxKey, nowMs);

        const logIns = db
          .prepare(
            `INSERT INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at)
             VALUES (?, ?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, 'credited', ?)
             ON CONFLICT(sepay_tx_id) DO UPDATE SET
               gateway = excluded.gateway,
               transaction_date = excluded.transaction_date,
               account_number = excluded.account_number,
               transfer_amount = excluded.transfer_amount,
               reference_code = excluded.reference_code,
               content = excluded.content,
               matched_user_id = excluded.matched_user_id,
               matched_public_code = excluded.matched_public_code,
               gems_awarded = excluded.gems_awarded,
               status = 'credited',
               created_at = excluded.created_at
             WHERE sepay_webhook_logs.status = 'unmatched_user'`,
          )
          .run(
            rawTxId,
            gateway,
            transactionDate,
            accountNumber,
            transferAmount,
            referenceCode,
            content,
            targetUser.id,
            targetUser.public_code,
            gemsToAward,
            nowIso,
          );
        logChanges = Number(logIns?.changes ?? 0);
        if (logChanges === 1) {
          db.prepare(
            `INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
             VALUES (?, ?, 'sepay_donate', ?, COALESCE((SELECT balance FROM gem_wallets WHERE user_id = ?), 0) + ?, ?, ?)`,
          ).run(targetUser.id, idemKey, gemsToAward, targetUser.id, gemsToAward, noteVi, nowIso);

          db.prepare(
            `UPDATE gem_wallets
                SET balance = balance + ?,
                    total_earned = total_earned + ?,
                    total_donated_vnd = total_donated_vnd + ?,
                    updated_at = ?
              WHERE user_id = ?`,
          ).run(gemsToAward, gemsToAward, transferAmount, nowIso, targetUser.id);
        }

        const wAfter = db
          .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
          .get(targetUser.id);
        nextBalance = Number(wAfter?.balance || 0);
      });

      if (logChanges !== 1) {
        return {
          success: true,
          duplicate: true,
          status: 'credited',
          gemsAwarded: 0,
          balance: nextBalance,
          userId: targetUser.id,
        };
      }

      return {
        success: true,
        duplicate: false,
        status: 'credited',
        gemsAwarded: gemsToAward,
        balance: nextBalance,
        userId: targetUser.id,
        publicCode: targetUser.public_code,
      };
    } catch (txErr) {
      if (String(txErr?.message || txErr).toUpperCase().includes('UNIQUE')) {
        const afterCross = db
          .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
          .get(canonicalTxKey);
        if (afterCross && afterCross.channel !== 'gem_donate') {
          return {
            success: true,
            duplicate: true,
            granted: false,
            status: 'already_credited_other_channel',
            reason: 'already_credited_other_channel',
            gemsAwarded: 0,
          };
        }
        return {
          success: true,
          duplicate: true,
          status: 'credited',
          gemsAwarded: 0,
          userId: targetUser.id,
        };
      }
      throw txErr;
    }
  }

  function isExcludedLeaderboardAccountId(userId) {
    const s = String(userId || '').trim().toLowerCase();
    return s.startsWith('vanta_') || s.startsWith('qburn_') || SEEDED_USER_IDS.has(s);
  }

  function createPuzzleRunTokenSync({ userId, mode, secret, nowMs = Date.now() }) {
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
    let secretKey;
    if (typeof secret === 'string' && secret.startsWith('duckchess-puzzle-run-hmac-v1:')) {
      const rawPart = secret.slice('duckchess-puzzle-run-hmac-v1:'.length).trim();
      if (rawPart.length < MIN_PUZZLE_HMAC_SECRET_LENGTH) {
        const err = new Error(
          'Khóa ký phiên Bảng Xếp Hạng Puzzle không đủ độ dài tối thiểu (>= 32 ký tự).',
        );
        err.statusCode = 503;
        throw err;
      }
      secretKey = `duckchess-puzzle-run-hmac-v1:${rawPart}`;
    } else {
      secretKey = resolvePuzzleRunHmacSecret({ VOICE_GRANT_HMAC_SECRET: secret });
    }

    const ts = Math.floor(Number(nowMs) || Date.now());
    const nonce = crypto.randomBytes(8).toString('hex');
    const msg = `${uid}|${cleanMode}|${ts}|${nonce}`;
    const sig = crypto.createHmac('sha256', secretKey).update(msg, 'utf8').digest('hex').slice(0, 32);
    return {
      runToken: `pzl1.${cleanMode}.${ts}.${nonce}.${sig}`,
      mode: cleanMode,
      issuedAtMs: ts,
      nonce,
    };
  }

  function startAuthoritativePuzzleRun(userId, { mode, secret } = {}, nowMs = Date.now()) {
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

    const ticket = createPuzzleRunTokenSync({
      userId: uid,
      mode: cleanMode,
      secret,
      nowMs,
    });

    if (cleanMode === 'themed') {
      return {
        runToken: ticket.runToken,
        mode: ticket.mode,
        issuedAtMs: ticket.issuedAtMs,
      };
    }

    const runId = `prun_${ticket.nonce}_${crypto.randomBytes(6).toString('hex')}`;
    const deck = buildAuthoritativeProgressiveWaveDeck(1);
    const startedMs = ticket.issuedAtMs;

    db.prepare(
      `INSERT INTO puzzle_active_runs (
         run_id, user_id, mode, nonce, started_at_ms, last_action_at_ms, deck_json,
         cursor_idx, step_idx, score, lives_left, skip_used, wrong_count, wave_num, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, 0, 3, 0, 0, 1, 'active')`,
    ).run(runId, uid, cleanMode, ticket.nonce, startedMs, startedMs, JSON.stringify(deck));

    const firstPuzzle = getAuthoritativePuzzleById(deck[0]);
    return {
      runId,
      runToken: ticket.runToken,
      mode: cleanMode,
      issuedAtMs: startedMs,
      score: 0,
      livesLeft: 3,
      skipAvailable: cleanMode === 'survival_3',
      puzzle: toPublicServerPuzzlePrompt(firstPuzzle, 0, 1),
    };
  }

  function advanceAuthoritativeDeckCursor(deckArr, currentCursor, currentWave) {
    const nextCursor = currentCursor + 1;
    let nextWave = currentWave;
    let nextDeck = deckArr;
    if (nextCursor >= nextDeck.length) {
      nextWave = currentWave + 1;
      nextDeck = [...nextDeck, ...buildAuthoritativeProgressiveWaveDeck(nextWave)];
    }
    const nextPuzzleObj = getAuthoritativePuzzleById(nextDeck[nextCursor]);
    return {
      nextCursor,
      nextWave,
      nextDeck,
      nextPuzzlePrompt: toPublicServerPuzzlePrompt(nextPuzzleObj, nextCursor, nextWave),
    };
  }

  function playAuthoritativePuzzleMove(
    userId,
    { runId, moveUci, action } = {},
    nowMs = Date.now(),
  ) {
    const uid = String(userId || '').trim();
    const cleanRunId = String(runId || '').trim();
    if (!uid) {
      const err = new Error('Phiên người dùng không hợp lệ.');
      err.statusCode = 401;
      throw err;
    }
    if (!cleanRunId) {
      const err = new Error('Thiếu mã phiên giải bài trực tiếp.');
      err.statusCode = 400;
      throw err;
    }

    const row = db
      .prepare('SELECT * FROM puzzle_active_runs WHERE run_id = ? AND user_id = ? LIMIT 1')
      .get(cleanRunId, uid);
    if (!row) {
      const err = new Error('Không tìm thấy phiên giải bài đang hoạt động.');
      err.statusCode = 404;
      throw err;
    }

    const runMode = String(row.mode || 'blitz_3m');
    const curScore = Math.max(0, Number(row.score || 0));
    const curLives = Math.max(0, Number(row.lives_left ?? 3));
    const curSkipUsed = Number(row.skip_used || 0);
    const curWaveNum = Math.max(1, Number(row.wave_num || 1));
    const curCursorIdx = Math.max(0, Number(row.cursor_idx || 0));
    const curStepIdx = Number(row.step_idx) === 2 ? 2 : 1;
    const startedAtMs = Number(row.started_at_ms || 0);
    const curNowMs = Math.floor(Number(nowMs) || Date.now());

    if (String(row.status) !== 'active') {
      return {
        status: 'finished',
        mode: runMode,
        stepIdx: 1,
        score: curScore,
        livesLeft: curLives,
        skipAvailable: false,
        runFinished: true,
      };
    }

    const maxTtl =
      runMode === 'blitz_3m' ? BLITZ_3M_MAX_RUN_TTL_MS : SURVIVAL_3_MAX_RUN_TTL_MS;
    if (curNowMs - startedAtMs > maxTtl) {
      const expUpd = db
        .prepare(
          "UPDATE puzzle_active_runs SET status = 'finished', last_action_at_ms = ? WHERE run_id = ? AND status = 'active'",
        )
        .run(curNowMs, cleanRunId);
      let recordedResult = null;
      if (Number(expUpd?.changes ?? 0) === 1) {
        recordedResult = recordVerifiedPuzzleRun(
          uid,
          {
            nonce: String(row.nonce),
            mode: runMode,
            issuedAtMs: startedAtMs,
            elapsedMs: maxTtl,
            verifiedCount: curScore,
            blitzScore: runMode === 'blitz_3m' ? curScore : 0,
            survivalScore: runMode === 'survival_3' ? curScore : 0,
          },
          curNowMs,
        );
      }
      return {
        status: 'expired',
        mode: runMode,
        stepIdx: 1,
        score: curScore,
        livesLeft: curLives,
        skipAvailable: false,
        runFinished: true,
        recordedResult,
      };
    }

    const cleanAction = String(action || '').trim().toLowerCase();
    if (cleanAction === 'finish') {
      const finUpd = db
        .prepare(
          "UPDATE puzzle_active_runs SET status = 'finished', last_action_at_ms = ? WHERE run_id = ? AND status = 'active'",
        )
        .run(curNowMs, cleanRunId);
      let recordedResult = null;
      if (Number(finUpd?.changes ?? 0) === 1) {
        recordedResult = recordVerifiedPuzzleRun(
          uid,
          {
            nonce: String(row.nonce),
            mode: runMode,
            issuedAtMs: startedAtMs,
            elapsedMs: Math.max(0, curNowMs - startedAtMs),
            verifiedCount: curScore,
            blitzScore: runMode === 'blitz_3m' ? curScore : 0,
            survivalScore: runMode === 'survival_3' ? curScore : 0,
          },
          curNowMs,
        );
      }
      return {
        status: 'finished',
        mode: runMode,
        stepIdx: 1,
        score: curScore,
        livesLeft: curLives,
        skipAvailable: false,
        runFinished: true,
        recordedResult,
      };
    }

    let deck = [];
    try {
      const parsed = JSON.parse(String(row.deck_json || '[]'));
      if (Array.isArray(parsed)) deck = parsed;
    } catch {
      deck = [];
    }

    if (cleanAction === 'skip') {
      if (runMode !== 'survival_3' || curSkipUsed !== 0) {
        const err = new Error(
          'Quyền bỏ qua (Skip) chỉ dùng được 1 lần duy nhất trong chế độ Sinh Tồn.',
        );
        err.statusCode = 400;
        throw err;
      }
      const adv = advanceAuthoritativeDeckCursor(deck, curCursorIdx, curWaveNum);
      const skipUpd = db
        .prepare(
          `UPDATE puzzle_active_runs
              SET skip_used = 1,
                  cursor_idx = ?,
                  step_idx = 1,
                  wave_num = ?,
                  deck_json = ?
            WHERE run_id = ? AND status = 'active' AND skip_used = 0`,
        )
        .run(adv.nextCursor, adv.nextWave, JSON.stringify(adv.nextDeck), cleanRunId);
      if (Number(skipUpd?.changes ?? 0) !== 1) {
        const err = new Error('Phiên giải bài đã thay đổi trạng thái.');
        err.statusCode = 409;
        throw err;
      }
      return {
        status: 'skipped',
        mode: runMode,
        stepIdx: 1,
        score: curScore,
        livesLeft: curLives,
        skipAvailable: false,
        nextPuzzle: adv.nextPuzzlePrompt,
        runFinished: false,
      };
    }

    if (curNowMs - Number(row.last_action_at_ms || 0) < MIN_HUMAN_PUZZLE_SOLVE_STEP_MS) {
      const err = new Error(
        'Thao tác quá nhanh bất thường. Vui lòng giải trực tiếp trên bàn cờ.',
      );
      err.statusCode = 429;
      throw err;
    }

    const currentPuzzle = getAuthoritativePuzzleById(deck[curCursorIdx]);
    if (!currentPuzzle) {
      const err = new Error('Không tìm thấy dữ liệu thế cờ hiện tại của phiên.');
      err.statusCode = 500;
      throw err;
    }

    const check = matchAuthoritativePuzzleStepMove(currentPuzzle, curStepIdx, moveUci);
    if (!check.validFormat) {
      const err = new Error('Định dạng nước đi UCI không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    if (!check.matched) {
      const nextLives = runMode === 'survival_3' ? Math.max(0, curLives - 1) : curLives;
      const correctSolution =
        curStepIdx === 2 && Array.isArray(currentPuzzle.secondSolutionUci)
          ? currentPuzzle.secondSolutionUci
          : currentPuzzle.solutionUci;

      if (runMode === 'survival_3' && nextLives <= 0) {
        const overUpd = db
          .prepare(
            `UPDATE puzzle_active_runs
                SET status = 'finished',
                    lives_left = 0,
                    wrong_count = wrong_count + 1,
                    last_action_at_ms = ?
              WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = ?`,
          )
          .run(curNowMs, cleanRunId, curCursorIdx, curStepIdx);
        if (Number(overUpd?.changes ?? 0) !== 1) {
          const err = new Error('Xung đột đồng bộ nước đi giải bài. Vui lòng thử lại.');
          err.statusCode = 409;
          throw err;
        }
        const recordedResult = recordVerifiedPuzzleRun(
          uid,
          {
            nonce: String(row.nonce),
            mode: runMode,
            issuedAtMs: startedAtMs,
            elapsedMs: Math.max(0, curNowMs - startedAtMs),
            verifiedCount: curScore,
            blitzScore: 0,
            survivalScore: curScore,
          },
          curNowMs,
        );
        return {
          status: 'wrong_move',
          mode: runMode,
          stepIdx: 1,
          score: curScore,
          livesLeft: 0,
          skipAvailable: false,
          correctSolutionUci: correctSolution,
          explanationVi: currentPuzzle.explanationVi || null,
          nextPuzzle: null,
          runFinished: true,
          recordedResult,
        };
      }

      const adv = advanceAuthoritativeDeckCursor(deck, curCursorIdx, curWaveNum);
      const wrongUpd = db
        .prepare(
          `UPDATE puzzle_active_runs
              SET cursor_idx = ?,
                  step_idx = 1,
                  lives_left = ?,
                  wrong_count = wrong_count + 1,
                  wave_num = ?,
                  deck_json = ?,
                  last_action_at_ms = ?
            WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = ?`,
        )
        .run(
          adv.nextCursor,
          nextLives,
          adv.nextWave,
          JSON.stringify(adv.nextDeck),
          curNowMs,
          cleanRunId,
          curCursorIdx,
          curStepIdx,
        );
      if (Number(wrongUpd?.changes ?? 0) !== 1) {
        const err = new Error('Xung đột đồng bộ nước đi giải bài. Vui lòng thử lại.');
        err.statusCode = 409;
        throw err;
      }
      return {
        status: 'wrong_move',
        mode: runMode,
        stepIdx: 1,
        score: curScore,
        livesLeft: nextLives,
        skipAvailable: runMode === 'survival_3' && curSkipUsed === 0,
        correctSolutionUci: correctSolution,
        explanationVi: currentPuzzle.explanationVi || null,
        nextPuzzle: adv.nextPuzzlePrompt,
        runFinished: false,
      };
    }

    if (curStepIdx === 1 && currentPuzzle.totalSteps === 2 && currentPuzzle.opponentReplyUci) {
      const stepUpd = db
        .prepare(
          `UPDATE puzzle_active_runs
              SET step_idx = 2,
                  last_action_at_ms = ?
            WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = 1`,
        )
        .run(curNowMs, cleanRunId, curCursorIdx);
      if (Number(stepUpd?.changes ?? 0) !== 1) {
        const err = new Error('Xung đột đồng bộ nước đi giải bài. Vui lòng thử lại.');
        err.statusCode = 409;
        throw err;
      }
      return {
        status: 'step_ok',
        mode: runMode,
        stepIdx: 2,
        score: curScore,
        livesLeft: curLives,
        skipAvailable: runMode === 'survival_3' && curSkipUsed === 0,
        opponentReplyUci: currentPuzzle.opponentReplyUci,
        runFinished: false,
      };
    }

    const nextScore = curScore + 1;
    const adv = advanceAuthoritativeDeckCursor(deck, curCursorIdx, curWaveNum);
    const solveUpd = db
      .prepare(
        `UPDATE puzzle_active_runs
            SET score = ?,
                cursor_idx = ?,
                step_idx = 1,
                wave_num = ?,
                deck_json = ?,
                last_action_at_ms = ?
          WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = ?`,
      )
      .run(
        nextScore,
        adv.nextCursor,
        adv.nextWave,
        JSON.stringify(adv.nextDeck),
        curNowMs,
        cleanRunId,
        curCursorIdx,
        curStepIdx,
      );
    if (Number(solveUpd?.changes ?? 0) !== 1) {
      const err = new Error('Xung đột đồng bộ nước đi giải bài. Vui lòng thử lại.');
      err.statusCode = 409;
      throw err;
    }

    return {
      status: 'puzzle_solved',
      mode: runMode,
      stepIdx: 1,
      score: nextScore,
      livesLeft: curLives,
      skipAvailable: runMode === 'survival_3' && curSkipUsed === 0,
      explanationVi: currentPuzzle.explanationVi || null,
      nextPuzzle: adv.nextPuzzlePrompt,
      runFinished: false,
    };
  }

  function recordVerifiedPuzzleRun(userId, verifiedRun, nowMs = Date.now()) {
    const uid = String(userId || '').trim();
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!userRow || isExcludedLeaderboardAccountId(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }

    const verifiedCount = Math.max(0, Math.floor(Number(verifiedRun?.verifiedCount) || 0));
    const blitzScore = Math.max(0, Math.floor(Number(verifiedRun?.blitzScore) || 0));
    const survivalScore = Math.max(0, Math.floor(Number(verifiedRun?.survivalScore) || 0));
    const nonce = String(verifiedRun?.nonce || '').trim();
    if (!nonce) {
      const err = new Error('Thiếu mã định danh phiên giải bài.');
      err.statusCode = 400;
      throw err;
    }

    const isSecured = Boolean(
      userRow.password_hash || userRow.provider === 'password' || userRow.provider === 'google',
    );
    if (!isSecured) {
      return {
        recorded: false,
        reason: 'guest_unsecured',
        verifiedCount,
        blitzScore,
        survivalScore,
      };
    }

    return runAtomicTx(() => {
      try {
        db.prepare(
          'INSERT INTO puzzle_run_nonces (nonce, user_id, created_at_ms) VALUES (?, ?, ?)',
        ).run(nonce, uid, Math.floor(nowMs));
      } catch (nonceErr) {
        if (String(nonceErr?.message || nonceErr).toUpperCase().includes('UNIQUE')) {
          const err = new Error('Kết quả lượt giải bài này đã được ghi nhận trước đó.');
          err.statusCode = 409;
          throw err;
        }
        throw nonceErr;
      }

      db.prepare('DELETE FROM puzzle_run_nonces WHERE created_at_ms < ?').run(
        Math.floor(nowMs - PUZZLE_NONCE_RETENTION_MS),
      );

      if (verifiedCount <= 0) {
        return {
          recorded: false,
          reason: 'zero_solves',
          verifiedCount: 0,
          blitzScore: 0,
          survivalScore: 0,
        };
      }

      const runMode = String(verifiedRun?.mode || '');
      if (runMode !== 'blitz_3m' && runMode !== 'survival_3') {
        return {
          recorded: false,
          reason: 'practice_only',
          verifiedCount,
          blitzScore: 0,
          survivalScore: 0,
        };
      }

      const effectiveIssuedMs =
        Number.isFinite(Number(verifiedRun?.issuedAtMs)) && Number(verifiedRun.issuedAtMs) > 0
          ? Math.floor(Number(verifiedRun.issuedAtMs))
          : nowMs;
      const { monthKey } = getVietnamLeaderboardPeriods(effectiveIssuedMs);
      const nowIso = new Date(nowMs).toISOString();
      const initialBlitzAt = blitzScore > 0 ? nowIso : null;
      const initialSurvivalAt = survivalScore > 0 ? nowIso : null;
      const upsertStmt = db.prepare(`
        INSERT INTO puzzle_leaderboard_stats (
          user_id, period_type, period_key, solved_count, best_blitz, best_survival, runs_count, updated_at, best_blitz_at, best_survival_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
        ON CONFLICT(user_id, period_type, period_key) DO UPDATE SET
          solved_count = puzzle_leaderboard_stats.solved_count + excluded.solved_count,
          best_blitz_at = CASE
            WHEN excluded.best_blitz > puzzle_leaderboard_stats.best_blitz THEN excluded.updated_at
            WHEN puzzle_leaderboard_stats.best_blitz > 0 THEN COALESCE(puzzle_leaderboard_stats.best_blitz_at, puzzle_leaderboard_stats.updated_at)
            ELSE puzzle_leaderboard_stats.best_blitz_at
          END,
          best_survival_at = CASE
            WHEN excluded.best_survival > puzzle_leaderboard_stats.best_survival THEN excluded.updated_at
            WHEN puzzle_leaderboard_stats.best_survival > 0 THEN COALESCE(puzzle_leaderboard_stats.best_survival_at, puzzle_leaderboard_stats.updated_at)
            ELSE puzzle_leaderboard_stats.best_survival_at
          END,
          best_blitz = MAX(puzzle_leaderboard_stats.best_blitz, excluded.best_blitz),
          best_survival = MAX(puzzle_leaderboard_stats.best_survival, excluded.best_survival),
          runs_count = puzzle_leaderboard_stats.runs_count + 1,
          updated_at = excluded.updated_at
      `);

      upsertStmt.run(
        uid,
        'month',
        monthKey,
        verifiedCount,
        blitzScore,
        survivalScore,
        nowIso,
        initialBlitzAt,
        initialSurvivalAt,
      );

      publicLeaderboardCache.clear();
      return {
        recorded: true,
        verifiedCount,
        blitzScore,
        survivalScore,
      };
    });
  }

  function settleCompletedPuzzlePeriods(nowMs = Date.now()) {
    const { monthKey: curMonthKey } = getVietnamLeaderboardPeriods(nowMs);
    const nowIso = new Date(nowMs).toISOString();

    for (const metric of ['blitz_3m', 'survival_3']) {
      const scoreCol = metric === 'survival_3' ? 's.best_survival' : 's.best_blitz';
      const tieCol = metric === 'survival_3' ? 's.best_blitz' : 's.best_survival';
      const bestAtExpr =
        metric === 'survival_3'
          ? 'COALESCE(s.best_survival_at, s.updated_at)'
          : 'COALESCE(s.best_blitz_at, s.updated_at)';

      const pendingPeriods = db
        .prepare(
          `SELECT DISTINCT s.period_type, s.period_key
           FROM puzzle_leaderboard_stats s
           LEFT JOIN puzzle_period_settlements p
             ON p.period_type = s.period_type
            AND p.period_key = s.period_key
            AND p.metric = ?
           WHERE p.period_key IS NULL
             AND ${scoreCol} > 0
             AND s.period_type = 'month'
             AND s.period_key >= ?
             AND s.period_key < ?
           ORDER BY s.period_key ASC
           LIMIT 8`,
        )
        .all(metric, MONTHLY_REWARD_START_KEY, curMonthKey);

      for (const item of pendingPeriods) {
        const pType = String(item.period_type || '');
        const pKey = String(item.period_key || '');
        if (!pType || !pKey) continue;

        runAtomicTx(() => {
          const lockRes = db
            .prepare(
              'INSERT OR IGNORE INTO puzzle_period_settlements (period_type, period_key, metric, settled_at, winners_count) VALUES (?, ?, ?, ?, 0)',
            )
            .run(pType, pKey, metric, nowIso);
          if (Number(lockRes?.changes ?? 0) !== 1) return;

          const maxRank = pType === 'day' ? 3 : 10;
          const winners = db
            .prepare(
              `SELECT s.user_id, s.best_blitz, s.best_survival
               FROM puzzle_leaderboard_stats s
               INNER JOIN users u ON u.id = s.user_id
               WHERE s.period_type = ?
                 AND s.period_key = ?
                 AND ${scoreCol} > 0
                 AND (u.password_hash IS NOT NULL OR u.provider IN ('password', 'google'))
                 AND u.id NOT LIKE 'vanta_%'
                 AND u.id NOT LIKE 'qburn_%'
                 AND u.id NOT LIKE 'seed_%'
               ORDER BY ${scoreCol} DESC, ${tieCol} DESC, s.solved_count DESC, ${bestAtExpr} ASC, u.public_code ASC
               LIMIT ?`,
            )
            .all(pType, pKey, maxRank);

          let awardedCount = 0;
          for (let idx = 0; idx < winners.length; idx += 1) {
            const rank = idx + 1;
            const winnerUid = String(winners[idx].user_id || '');
            const spec = getPuzzleRankRewardSpec(pType, pKey, rank);
            if (!winnerUid || !spec || !spec.activeForPeriod) continue;

            if (spec.rewardKind === 'gems' && spec.gemAmount > 0) {
              const grantIns = db
                .prepare(
                  `INSERT OR IGNORE INTO puzzle_reward_grants (
                     period_type, period_key, metric, rank, user_id, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at
                   ) VALUES (?, ?, ?, ?, ?, 'gems', ?, NULL, 'credited', ?, ?)`,
                )
                .run(pType, pKey, metric, rank, winnerUid, spec.gemAmount, nowIso, nowIso);

              if (Number(grantIns?.changes ?? 0) === 1) {
                awardGemsIdempotent({
                  userId: winnerUid,
                  idempotencyKey: `puzzle_lb:${pType}:${pKey}:${metric}:${winnerUid}`,
                  kind: 'puzzle_leaderboard_reward',
                  deltaGems: spec.gemAmount,
                  noteVi: formatPuzzleRewardTxNoteVi({
                    periodType: pType,
                    periodKey: pKey,
                    metric,
                    rank,
                    gemAmount: spec.gemAmount,
                  }),
                  nowMs,
                });
                awardedCount += 1;
              }
            } else if (spec.rewardKind === 'voice_choice') {
              const grantIns = db
                .prepare(
                  `INSERT OR IGNORE INTO puzzle_reward_grants (
                     period_type, period_key, metric, rank, user_id, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at
                   ) VALUES (?, ?, ?, ?, ?, 'voice_choice', 0, NULL, 'pending_choice', ?, NULL)`,
                )
                .run(pType, pKey, metric, rank, winnerUid, nowIso);

              if (Number(grantIns?.changes ?? 0) === 1) {
                awardedCount += 1;
              }
            }
          }

          db.prepare(
            'UPDATE puzzle_period_settlements SET winners_count = ? WHERE period_type = ? AND period_key = ? AND metric = ?',
          ).run(awardedCount, pType, pKey, metric);
        });
      }
    }
    settledCheckedForMonthKey = curMonthKey;
    publicLeaderboardCache.clear();
  }

  function ensurePreviousMonthsSettledOnce(nowMs = Date.now()) {
    const { monthKey: curMonthKey } = getVietnamLeaderboardPeriods(nowMs);
    if (settledCheckedForMonthKey !== curMonthKey) {
      settleCompletedPuzzlePeriods(nowMs);
    }
  }

  function claimPuzzleTop1VoiceReward(
    userId,
    payload = {},
    envLike = process.env,
    nowMs = Date.now(),
  ) {
    settleCompletedPuzzlePeriods(nowMs);
    const uid = String(userId || '').trim();
    const grantId = Math.floor(Number(payload?.grantId) || 0);
    const voiceId = String(payload?.voiceId || '').trim().toLowerCase();

    if (!grantId || !isValidPuzzleRewardVoiceId(voiceId)) {
      const err = new Error('Giọng đọc hoặc mã phần thưởng bạn chọn không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const voiceMeta = getPuzzleVoiceChoiceMeta(voiceId);
    const userRow = db
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(uid);
    if (!userRow || isExcludedLeaderboardAccountId(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    return runAtomicTx(() => {
      const grantRow = db
        .prepare('SELECT * FROM puzzle_reward_grants WHERE id = ? AND user_id = ? LIMIT 1')
        .get(grantId, uid);
      if (!grantRow || String(grantRow.reward_kind) !== 'voice_choice') {
        const err = new Error('Không tìm thấy phần thưởng Quán Quân BXH Tháng của bạn.');
        err.statusCode = 404;
        throw err;
      }
      if (String(grantRow.status) !== 'pending_choice') {
        const err = new Error('Bạn đã nhận phần thưởng Giọng Đọc của kỳ này rồi.');
        err.statusCode = 409;
        throw err;
      }

      const existingUnlocks = getVoiceUnlocksForUser(uid);
      const walletRow = db
        .prepare('SELECT total_donated_vnd FROM gem_wallets WHERE user_id = ? LIMIT 1')
        .get(uid);
      const ownedSet = new Set(existingUnlocks.map((u) => u.voiceId));
      const isVerifiedDonor = Number(walletRow?.total_donated_vnd || 0) >= SEPAY_MIN_DONATE_VND;
      const hasUnownedVoice = PUZZLE_VOICE_CHOICE_CATALOG.some((v) => !ownedSet.has(v.voiceId));

      if (ownedSet.has(voiceId) && !isVerifiedDonor) {
        if (hasUnownedVoice) {
          const err = new Error(
            `Bạn đã sở hữu giọng ${voiceMeta.nameVi}! Vui lòng chọn một giọng đọc khác bạn chưa mở khóa.`,
          );
          err.statusCode = 400;
          throw err;
        }
        const err = new Error(
          'Bạn đã sở hữu đủ 6/6 giọng đọc! Tính năng đúc Mã Gift Code chuyển nhượng chỉ mở cho tài khoản đã từng ủng hộ qua SePay (tối thiểu 10.000đ).',
        );
        err.statusCode = 403;
        throw err;
      }

      const nowIso = new Date(nowMs).toISOString();
      let outcomeType = 'unlocked';
      let giftCode = null;
      let encryptedGiftCode = null;
      let historyCodeHash = null;

      if (ownedSet.has(voiceId)) {
        const minted = mintNodeVoiceGiftCodeSync(voiceId);
        outcomeType = 'duplicate_code';
        giftCode = minted.giftCode;
        historyCodeHash = minted.codeHash;
        encryptedGiftCode = encryptGiftCodeSync(
          minted.giftCode,
          envLike?.VOICE_GRANT_HMAC_SECRET || '',
        );
      }

      const claimUpd = db
        .prepare(
          "UPDATE puzzle_reward_grants SET status = 'claimed', chosen_voice_id = ?, claimed_at = ? WHERE id = ? AND user_id = ? AND status = 'pending_choice'",
        )
        .run(voiceId, nowIso, grantId, uid);

      if (Number(claimUpd?.changes ?? 0) !== 1) {
        const err = new Error('Phần thưởng này đã được nhận ở một phiên khác.');
        err.statusCode = 409;
        throw err;
      }

      if (outcomeType === 'unlocked') {
        db.prepare(
          'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
        ).run(`pzl_m1_${grantId}_${uid}`.slice(0, 64), voiceId, uid, nowIso);
      }

      db.prepare(
        'INSERT INTO voice_chest_history (user_id, voice_id, outcome_type, gift_code, code_hash, spent_gems, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
      ).run(uid, voiceId, outcomeType, encryptedGiftCode, historyCodeHash, nowIso);

      const updatedUnlocks = getVoiceUnlocksForUser(uid);
      const periodFmt = formatPeriodDisplayVi('month', grantRow.period_key);

      return {
        grantId,
        periodKey: String(grantRow.period_key),
        voiceId,
        voiceNameVi: voiceMeta.nameVi,
        outcomeType,
        giftCode,
        unlockedVoices: updatedUnlocks.map((u) => u.voiceId),
        messageVi:
          outcomeType === 'duplicate_code'
            ? `Quán Quân Tháng ${periodFmt}: Bạn đã sở hữu ${voiceMeta.nameVi} nên hệ thống trao tặng bạn 1 Mã Gift Code ${voiceMeta.nameVi} dùng 1 lần!`
            : `Chúc mừng Quán Quân Tháng ${periodFmt}! Đã mở khóa vĩnh viễn giọng đọc ${voiceMeta.nameVi}!`,
      };
    });
  }

  function getPuzzleLeaderboard(params = {}, nowMs = Date.now()) {
    ensurePreviousMonthsSettledOnce(nowMs);
    const { period, metric, limit } = normalizeLeaderboardQuery(params);
    const viewerUserId = params?.viewerUserId ? String(params.viewerUserId).trim() : '';
    const periods = getVietnamLeaderboardPeriods(nowMs);
    const periodKey = resolvePeriodKeyForType(period, nowMs);

    const scoreCol = metric === 'survival_3' ? 's.best_survival' : 's.best_blitz';
    const tieCol = metric === 'survival_3' ? 's.best_blitz' : 's.best_survival';
    const tie2Col = 's.solved_count';
    const bestAtExpr =
      metric === 'survival_3'
        ? 'COALESCE(s.best_survival_at, s.updated_at)'
        : 'COALESCE(s.best_blitz_at, s.updated_at)';

    const baseWhere = `
      s.period_type = ?
      AND s.period_key = ?
      AND ${scoreCol} > 0
      AND (u.password_hash IS NOT NULL OR u.provider IN ('password', 'google'))
      AND u.id NOT LIKE 'vanta_%'
      AND u.id NOT LIKE 'qburn_%'
      AND u.id NOT LIKE 'seed_%'
    `;

    const cacheKey = `${periodKey}:${metric}:${limit}`;
    const cached = publicLeaderboardCache.get(cacheKey);
    let entriesBase;
    let totalParticipants;

    if (
      cached &&
      nowMs >= cached.cachedAtMs &&
      nowMs - cached.cachedAtMs < PUBLIC_LB_CACHE_TTL_MS
    ) {
      entriesBase = cached.entriesBase;
      totalParticipants = cached.totalParticipants;
    } else {
      const topRows = db
        .prepare(
          `SELECT
             s.user_id,
             s.solved_count,
             s.best_blitz,
             s.best_survival,
             s.runs_count,
             s.updated_at,
             ${scoreCol} AS score_value,
             u.public_code,
             u.username,
             u.display_name,
             u.avatar_color,
             u.elo_rating
           FROM puzzle_leaderboard_stats s
           INNER JOIN users u ON u.id = s.user_id
           WHERE ${baseWhere}
           ORDER BY ${scoreCol} DESC, ${tieCol} DESC, ${tie2Col} DESC, ${bestAtExpr} ASC, u.public_code ASC
           LIMIT ?`,
        )
        .all(period, periodKey, limit);

      const countRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM puzzle_leaderboard_stats s
           WHERE s.period_type = ?
             AND s.period_key = ?
             AND ${scoreCol} > 0
             AND s.user_id NOT LIKE 'vanta_%'
             AND s.user_id NOT LIKE 'qburn_%'
             AND s.user_id NOT LIKE 'seed_%'`,
        )
        .get(period, periodKey);

      entriesBase = topRows.map((row, index) => {
        const rank = index + 1;
        return {
          _userId: String(row.user_id || ''),
          rank,
          publicCode: String(row.public_code || ''),
          username: String(row.username || ''),
          displayName: String(row.display_name || row.username || 'Kỳ thủ'),
          avatarColor: String(row.avatar_color || '#10b981'),
          eloRating: Number(row.elo_rating || 400),
          scoreValue: Number(row.score_value || 0),
          solvedCount: Number(row.solved_count || 0),
          bestBlitz: Number(row.best_blitz || 0),
          bestSurvival: Number(row.best_survival || 0),
          runsCount: Number(row.runs_count || 0),
          updatedAt: String(row.updated_at || ''),
          rewardBadge: getPuzzleRankRewardSpec(period, periodKey, rank),
        };
      });
      totalParticipants = Number(countRow?.cnt || 0);
      publicLeaderboardCache.set(cacheKey, {
        entriesBase,
        totalParticipants,
        cachedAtMs: nowMs,
      });
    }

    const entries = entriesBase.map(({ _userId, ...publicEntry }) => ({
      ...publicEntry,
      isMe: Boolean(viewerUserId && _userId === viewerUserId),
    }));

    let viewerSecured = false;
    let myEntry = entries.find((e) => e.isMe) || null;
    let pendingVoiceRewards = [];
    let recentMyRewards = [];

    if (viewerUserId) {
      const viewerRow = db
        .prepare(
          'SELECT id, public_code, username, display_name, avatar_color, elo_rating, provider, password_hash FROM users WHERE id = ? LIMIT 1',
        )
        .get(viewerUserId);
      viewerSecured = Boolean(
        viewerRow &&
          !isExcludedLeaderboardAccountId(viewerRow.id) &&
          (viewerRow.password_hash ||
            viewerRow.provider === 'password' ||
            viewerRow.provider === 'google'),
      );

      if (viewerSecured) {
        const pendingRows = db
          .prepare(
            "SELECT id, period_type, period_key, metric, rank, created_at FROM puzzle_reward_grants WHERE user_id = ? AND reward_kind = 'voice_choice' AND status = 'pending_choice' ORDER BY id DESC LIMIT 5",
          )
          .all(viewerUserId);
        const recentRows = db
          .prepare(
            "SELECT id, period_type, period_key, metric, rank, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at FROM puzzle_reward_grants WHERE user_id = ? AND period_type = 'month' ORDER BY id DESC LIMIT 6",
          )
          .all(viewerUserId);

        pendingVoiceRewards = pendingRows.map((r) => ({
          id: Number(r.id),
          periodType: 'month',
          periodKey: String(r.period_key || ''),
          periodDisplayVi: formatPeriodDisplayVi('month', r.period_key),
          metric: String(r.metric) === 'survival_3' ? 'survival_3' : 'blitz_3m',
          rank: Number(r.rank || 1),
          createdAt: String(r.created_at || ''),
        }));

        recentMyRewards = recentRows.map((r) => ({
          id: Number(r.id),
          periodType: 'month',
          periodKey: String(r.period_key || ''),
          periodDisplayVi: formatPeriodDisplayVi(r.period_type, r.period_key),
          metric: String(r.metric) === 'survival_3' ? 'survival_3' : 'blitz_3m',
          rank: Number(r.rank || 1),
          rewardKind: String(r.reward_kind) === 'voice_choice' ? 'voice_choice' : 'gems',
          gemAmount: Number(r.gem_amount || 0),
          chosenVoiceId: r.chosen_voice_id ? String(r.chosen_voice_id) : null,
          status: String(r.status || 'credited'),
          createdAt: String(r.created_at || ''),
          claimedAt: r.claimed_at ? String(r.claimed_at) : null,
        }));
      }

      if (!myEntry && viewerSecured && viewerRow) {
        const myStat = db
          .prepare(
            `SELECT
               s.solved_count,
               s.best_blitz,
               s.best_survival,
               s.runs_count,
               s.updated_at,
               ${scoreCol} AS score_value,
               ${tieCol} AS tie_value,
               ${tie2Col} AS tie2_value,
               ${bestAtExpr} AS best_at_value
             FROM puzzle_leaderboard_stats s
             WHERE s.user_id = ? AND s.period_type = ? AND s.period_key = ?
             LIMIT 1`,
          )
          .get(viewerUserId, period, periodKey);

        const myScore = Number(myStat?.score_value || 0);
        if (myStat && myScore > 0) {
          const myTie = Number(myStat.tie_value || 0);
          const myTie2 = Number(myStat.tie2_value || 0);
          const myUpdated = String(myStat.updated_at || '');
          const myBestAt = String(myStat.best_at_value || myUpdated);
          const myCode = String(viewerRow.public_code || '');
          const aheadRow = db
            .prepare(
              `SELECT COUNT(*) AS ahead
               FROM puzzle_leaderboard_stats s
               INNER JOIN users u ON u.id = s.user_id
               WHERE ${baseWhere}
                 AND (
                   ${scoreCol} > ?
                   OR (${scoreCol} = ? AND ${tieCol} > ?)
                   OR (${scoreCol} = ? AND ${tieCol} = ? AND ${tie2Col} > ?)
                   OR (${scoreCol} = ? AND ${tieCol} = ? AND ${tie2Col} = ? AND ${bestAtExpr} < ?)
                   OR (${scoreCol} = ? AND ${tieCol} = ? AND ${tie2Col} = ? AND ${bestAtExpr} = ? AND u.public_code < ?)
                 )`,
            )
            .get(
              period,
              periodKey,
              myScore,
              myScore,
              myTie,
              myScore,
              myTie,
              myTie2,
              myScore,
              myTie,
              myTie2,
              myBestAt,
              myScore,
              myTie,
              myTie2,
              myBestAt,
              myCode,
            );

          const rank = Number(aheadRow?.ahead || 0) + 1;
          myEntry = {
            rank,
            publicCode: myCode,
            username: String(viewerRow.username || ''),
            displayName: String(viewerRow.display_name || viewerRow.username || 'Kỳ thủ'),
            avatarColor: String(viewerRow.avatar_color || '#10b981'),
            eloRating: Number(viewerRow.elo_rating || 400),
            scoreValue: myScore,
            solvedCount: Number(myStat.solved_count || 0),
            bestBlitz: Number(myStat.best_blitz || 0),
            bestSurvival: Number(myStat.best_survival || 0),
            runsCount: Number(myStat.runs_count || 0),
            updatedAt: myUpdated,
            isMe: true,
            rewardBadge: getPuzzleRankRewardSpec(period, periodKey, rank),
          };
        }
      }
    }

    return {
      period,
      periodKey,
      metric,
      todayDateVn: periods.dayKey,
      monthKeyVn: periods.monthKey,
      monthlyRewardStartKey: MONTHLY_REWARD_START_KEY,
      monthlyRewardActive: period === 'month' ? periodKey >= MONTHLY_REWARD_START_KEY : true,
      totalParticipants,
      entries,
      myEntry,
      viewerSecured,
      pendingVoiceRewards,
      recentMyRewards,
    };
  }

  return {
    db, close: () => db.close(), registerAccount, loginAccount, oauthOrQuickLogin, changePassword, upgradeGuestToPasswordAccount, revokeAllSessions, logoutSession,
    getUserBySessionToken, getUserById, syncLocalUser, updateUserProfile, applyProgressAction, searchUsers, sendFriendRequest,
    respondFriendRequest, getFriendshipOverview, recordMatch, listMatches,
    enforcePersistentRateLimit, enforceDailyPasswordAccountQuota,
    getVoiceUnlocksForUser, getVoiceUnlockForUser, redeemVoiceInviteCode, grantVoiceFromFormSubmission,
    getLuffyBossStatus, startLuffyBossChallenge, playLuffyBossMove, completeLuffyBossChallenge,
    getGemWalletStatus, claimDailyGemCheckin, claimGemMilestone, isValidChestGiftCodeHash, openVoiceChest, getOwnedPieceThemes, purchasePieceTheme, processSepayWebhook,
    startAuthoritativePuzzleRun, playAuthoritativePuzzleMove,
    recordVerifiedPuzzleRun, settleCompletedPuzzlePeriods, claimPuzzleTop1VoiceReward, getPuzzleLeaderboard,
  };
}

let defaultDbInstance = null;
export function getDefaultDatabase() {
  if (!defaultDbInstance) {
    const targetDbPath =
      process.env.DUCKCHESS_DB_PATH?.trim() ||
      path.resolve(process.cwd(), 'data', 'duckchess.sqlite');
    defaultDbInstance = createDuckChessDatabase(targetDbPath);
  }
  return defaultDbInstance;
}
