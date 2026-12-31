/**
 * Cloudflare D1 (Serverless SQLite) Async Data Layer for DuckChess.
 * 100% Web Standard Runtime (zero node:* imports) — uses Web Crypto PBKDF2-SHA256
 * and indexed D1 JOIN queries to minimize D1 daily row-read quota usage.
 */

import {
  computeServerProgressionPatch,
  escapeSqlLikeLiteral,
  isValidSessionTokenFormat,
  MAX_SESSIONS_PER_USER,
  sanitizeAllowedProfilePatch,
  sanitizeIncomingMatchPayload,
  sanitizePlainText,
  SESSION_MAX_AGE_MS,
} from './securityGuard.mjs';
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
} from './luffyBossValidator.mjs';
import {
  buildCanonicalSepayTxKey,
  buildSepayDonateClientConfig,
  CAMPAIGN_FULL_REWARD_GEMS,
  computeDonateGemsFromVnd,
  DAILY_CHECKIN_REWARD_GEMS,
  diffYmdDays,
  evaluateCurriculumCompletion,
  extractPublicCodeFromSepayPayload,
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
} from './sepayHelper.mjs';
import {
  decryptStoredGiftCode,
  encryptGiftCodeForStorage,
  generateDynamicVoiceGiftCode,
  maskRedeemedGiftCode,
  MIN_GIFT_VAULT_SECRET_LENGTH,
} from './mahiruPack.mjs';
import {
  BLITZ_3M_MAX_RUN_TTL_MS,
  buildAuthoritativeProgressiveWaveDeck,
  createPuzzleRunToken,
  formatPeriodDisplayVi,
  formatPuzzleRewardTxNoteVi,
  getAuthoritativePuzzleById,
  getPuzzleRankRewardSpec,
  getPuzzleVoiceChoiceMeta,
  getVietnamLeaderboardPeriods,
  isValidPuzzleRewardVoiceId,
  matchAuthoritativePuzzleStepMove,
  MIN_HUMAN_PUZZLE_SOLVE_STEP_MS,
  MONTHLY_REWARD_START_KEY,
  normalizeLeaderboardQuery,
  PUZZLE_NONCE_RETENTION_MS,
  PUZZLE_VOICE_CHOICE_CATALOG,
  resolvePeriodKeyForType,
  SURVIVAL_3_MAX_RUN_TTL_MS,
  toPublicServerPuzzlePrompt,
  VALID_PUZZLE_RUN_MODES,
} from './puzzleLeaderboardHelper.mjs';

export const CONSENT_VERSION_VN = '2026.1-VN';
export const CONSENT_ERROR_VI =
  'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo vệ dữ liệu cá nhân theo quy định pháp luật Việt Nam.';

const AVATAR_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#a855f7', '#ec4899'];
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const VALID_TIERS = new Set(['beginner', 'novice', 'intermediate', 'club', 'advanced']);
const PBKDF2_TARGET_ITERATIONS = 600_000;
const PBKDF2_FALLBACK_ITERATIONS = 100_000;
let resolvedPbkdf2Iterations = null;

const COMMUNITY_SEED_USERS = [
  {
    id: 'seed_minhquan',
    username: 'minhquan',
    publicCode: 'DC-100001',
    displayName: 'Minh Quân',
    bio: 'Yêu chiến thuật chĩa đôi & cờ nhanh 10 phút.',
    avatarColor: '#0ea5e9',
    eloRating: 860,
  },
  {
    id: 'seed_anhkhoa',
    username: 'anhkhoa',
    publicCode: 'DC-100002',
    displayName: 'Anh Khoa',
    bio: 'Thành viên CLB Cờ Vua DuckChess Hà Nội.',
    avatarColor: '#10b981',
    eloRating: 1240,
  },
  {
    id: 'seed_kientuongvit',
    username: 'kientuongvit',
    publicCode: 'DC-100003',
    displayName: 'Kiện Tướng Vịt',
    bio: 'Chuyên gia tàn cuộc Xe & huấn luyện viên cộng đồng.',
    avatarColor: '#a855f7',
    eloRating: 1620,
  },
  {
    id: 'seed_vitchamchi',
    username: 'vitchamchi',
    publicCode: 'DC-100004',
    displayName: 'Vịt Con Chăm Chỉ',
    bio: 'Đang luyện lộ trình nhập môn DuckChess mỗi tối!',
    avatarColor: '#f59e0b',
    eloRating: 520,
  },
];
const SEEDED_USER_IDS = new Set(COMMUNITY_SEED_USERS.map((u) => u.id));

function isRevokedTestAccountId(userId) {
  const s = String(userId || '').trim().toLowerCase();
  return s.startsWith('vanta_') || s.startsWith('qburn_');
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLength) {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function randomInt(minInclusive, maxExclusive) {
  const span = maxExclusive - minInclusive;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return minInclusive + (arr[0] % span);
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPasswordWebCrypto(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const candidates =
    resolvedPbkdf2Iterations !== null
      ? [resolvedPbkdf2Iterations]
      : [PBKDF2_TARGET_ITERATIONS, PBKDF2_FALLBACK_ITERATIONS];

  for (const iter of candidates) {
    try {
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt,
          iterations: iter,
          hash: 'SHA-256',
        },
        keyMaterial,
        256,
      );
      resolvedPbkdf2Iterations = iter;
      return `pbkdf2$${iter}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
    } catch {
      // Fallback to 100,000 only if current Web Crypto runtime caps PBKDF2 iterations at 100k
    }
  }
  throw new Error('Không thể mã hóa mật khẩu an toàn lúc này.');
}

function parsePbkdf2Iterations(storedHash) {
  if (typeof storedHash !== 'string') return 0;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return 0;
  const n = Number(parts[1]);
  return Number.isFinite(n) ? n : 0;
}

async function verifyPasswordWebCrypto(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 1_200_000) return false;
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (salt.length === 0 || expected.length === 0) return false;

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8,
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

function tierForElo(elo) {
  if (elo < 480) return 'beginner';
  if (elo < 800) return 'novice';
  if (elo < 1150) return 'intermediate';
  if (elo < 1450) return 'club';
  return 'advanced';
}

function normalizeAndValidateUsername(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^@+/, '');
  if (!USERNAME_RE.test(cleaned)) {
    throw new Error(
      'Tên đăng nhập phải từ 3–24 ký tự (chỉ gồm chữ cái không dấu, chữ số và ký tự _ . -).',
    );
  }
  return cleaned.toLowerCase();
}

function slugifyBaseUsername(displayName) {
  const base = String(displayName || 'kythu')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 15);
  return base.length >= 3 ? base : 'kythu';
}

function assertLegalConsent(payload) {
  if (payload?.acceptTerms !== true || payload?.acceptPrivacy !== true) {
    throw new Error(CONSENT_ERROR_VI);
  }
}

function buildBaseProfileJson(p) {
  return {
    id: p.id,
    username: p.username,
    publicCode: p.publicCode,
    bio: p.bio ?? '',
    displayName: p.displayName,
    provider: p.provider,
    avatarColor: p.avatarColor,
    onboardingCompleted: Boolean(p.onboardingCompleted),
    learnerTrack: p.learnerTrack ?? null,
    eloRating: p.eloRating,
    tier: p.tier,
    xp: p.xp ?? 0,
    streak: p.streak ?? 1,
    isPro: true,
    licenseKey: p.licenseKey ?? null,
    voiceEnabled: true,
    voiceVolume: 0.85,
    voiceMuted: false,
    voiceGender: 'female',
    voiceRate: 1.3,
    recommendedStageId: 'stage-0',
    unlockedStageIds: ['stage-0'],
    completedLessonIds: [],
    completedBossStageIds: [],
    lastSkillScores: null,
    termsAcceptedAt: p.termsAcceptedAt ?? null,
    privacyAcceptedAt: p.privacyAcceptedAt ?? null,
    consentVersion: p.consentVersion ?? null,
    createdAt: p.createdAt,
  };
}

function rowToUserProfile(row) {
  let parsed = {};
  try {
    parsed = row.profile_json ? JSON.parse(row.profile_json) : {};
  } catch {
    parsed = {};
  }
  return {
    ...parsed,
    id: row.id,
    username: row.username,
    publicCode: row.public_code,
    bio: row.bio ?? '',
    displayName: row.display_name,
    provider: row.provider,
    hasPassword: Boolean(row.password_hash),
    avatarColor: row.avatar_color,
    onboardingCompleted: Boolean(row.onboarding_completed),
    learnerTrack: row.learner_track ?? null,
    eloRating: Number(row.elo_rating),
    tier: row.tier,
    xp: Number(row.xp),
    streak: Number(row.streak),
    isPro: true,
    licenseKey: row.license_key ?? null,
    termsAcceptedAt: row.terms_accepted_at ?? null,
    privacyAcceptedAt: row.privacy_accepted_at ?? null,
    consentVersion: row.consent_version ?? null,
    createdAt: row.created_at,
  };
}

function rowToMatchRecord(row) {
  const rec = {
    id: row.id,
    userId: row.user_id,
    mode: row.mode,
    timeLabel: row.time_label,
    whiteName: row.white_name,
    blackName: row.black_name,
    playerSide: row.player_side,
    result: row.result,
    outcome: row.outcome,
    accuracy: row.accuracy ?? null,
    movesCount: Number(row.moves_count),
    pgn: row.pgn,
    playedAt: row.played_at,
  };
  if (row.white_elo !== null && row.white_elo !== undefined) rec.whiteElo = Number(row.white_elo);
  if (row.black_elo !== null && row.black_elo !== undefined) rec.blackElo = Number(row.black_elo);
  return rec;
}

const PUBLIC_LB_CACHE_TTL_MS = 10_000;
const bootedBindings = new WeakSet();
const bindingRuntimeCaches = new WeakMap();

function getBindingRuntimeCache(d1) {
  let state = bindingRuntimeCaches.get(d1);
  if (!state) {
    state = {
      settledCheckedForMonthKey: '',
      publicLeaderboardCache: new Map(),
    };
    bindingRuntimeCaches.set(d1, state);
  }
  return state;
}

export function createCloudflareD1Service(d1) {
  if (!d1 || typeof d1.prepare !== 'function') {
    throw new Error('Chưa gắn Cloudflare D1 database binding (env.DB).');
  }
  const runtimeCache = getBindingRuntimeCache(d1);

  async function ensureReady() {
    if (bootedBindings.has(d1)) return;

    // Fast 1-row read check: avoids executing DDL statements on every cold isolate boot
    const existingTables = await d1
      .prepare(
        "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE (type = 'table' AND name IN ('rate_limit_buckets', 'voice_chest_history', 'sepay_processed_tx', 'user_owned_piece_themes', 'puzzle_active_runs')) OR (type = 'index' AND name = 'idx_puzzle_lb_blitz_rank_v2')",
      )
      .first();
    if (Number(existingTables?.cnt ?? 0) === 6) {
      const hasSeed = await d1
        .prepare('SELECT 1 AS ok FROM users WHERE id = ? LIMIT 1')
        .bind('seed_minhquan')
        .first();
      if (hasSeed) {
        bootedBindings.add(d1);
        return;
      }
    }

    await d1.batch([
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE, public_code TEXT UNIQUE NOT NULL COLLATE NOCASE, password_hash TEXT, display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', provider TEXT NOT NULL, avatar_color TEXT NOT NULL, elo_rating INTEGER NOT NULL DEFAULT 400, tier TEXT NOT NULL DEFAULT 'beginner', xp INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 1, is_pro INTEGER NOT NULL DEFAULT 1, license_key TEXT, onboarding_completed INTEGER NOT NULL DEFAULT 0, learner_track TEXT, profile_json TEXT NOT NULL, terms_accepted_at TEXT, privacy_accepted_at TEXT, consent_version TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, mode TEXT NOT NULL, time_label TEXT NOT NULL, white_name TEXT NOT NULL, black_name TEXT NOT NULL, white_elo INTEGER, black_elo INTEGER, player_side TEXT NOT NULL, result TEXT NOT NULL, outcome TEXT NOT NULL, accuracy REAL, moves_count INTEGER NOT NULL, pgn TEXT NOT NULL, played_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS friendships (id INTEGER PRIMARY KEY AUTOINCREMENT, requester_id TEXT NOT NULL, addressee_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(requester_id, addressee_id), FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS voice_code_redemptions (code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, redeemed_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS voice_pack_redemptions (code_hash TEXT PRIMARY KEY, voice_id TEXT NOT NULL, user_id TEXT NOT NULL, redeemed_at TEXT NOT NULL, UNIQUE(user_id, voice_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS rate_limit_buckets (bucket_key TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at INTEGER NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS google_identities (google_sub TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, email TEXT NOT NULL COLLATE NOCASE, picture_url TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS boss_raid_progress (user_id TEXT NOT NULL, boss_id TEXT NOT NULL DEFAULT 'luffy', valid_fail_count INTEGER NOT NULL DEFAULT 0, total_attempts INTEGER NOT NULL DEFAULT 0, wins_count INTEGER NOT NULL DEFAULT 0, full_power_win INTEGER NOT NULL DEFAULT 0, best_win_ply INTEGER, active_attempt_id TEXT, active_tier INTEGER NOT NULL DEFAULT 1, active_started_at TEXT, active_moves_json TEXT, cooldown_until TEXT, first_won_at TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, boss_id))`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS gem_wallets (user_id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), total_earned INTEGER NOT NULL DEFAULT 0, total_donated_vnd INTEGER NOT NULL DEFAULT 0, last_checkin_date_vn TEXT, checkin_streak INTEGER NOT NULL DEFAULT 0, total_checkins INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS gem_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, delta_gems INTEGER NOT NULL, balance_after INTEGER NOT NULL, note_vi TEXT NOT NULL, created_at TEXT NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS sepay_webhook_logs (sepay_tx_id TEXT PRIMARY KEY, gateway TEXT, transaction_date TEXT, account_number TEXT, transfer_type TEXT NOT NULL, transfer_amount INTEGER NOT NULL, reference_code TEXT, content TEXT, matched_user_id TEXT, matched_public_code TEXT, gems_awarded INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, created_at TEXT NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS sepay_processed_tx (sepay_tx_id TEXT PRIMARY KEY, channel TEXT NOT NULL, created_at_ms INTEGER NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS voice_chest_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, voice_id TEXT NOT NULL, outcome_type TEXT NOT NULL, gift_code TEXT, code_hash TEXT UNIQUE, spent_gems INTEGER NOT NULL DEFAULT 10, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_leaderboard_stats (user_id TEXT NOT NULL, period_type TEXT NOT NULL, period_key TEXT NOT NULL, solved_count INTEGER NOT NULL DEFAULT 0, best_blitz INTEGER NOT NULL DEFAULT 0, best_survival INTEGER NOT NULL DEFAULT 0, runs_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, best_blitz_at TEXT, best_survival_at TEXT, PRIMARY KEY (user_id, period_type, period_key))`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_active_runs (run_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, mode TEXT NOT NULL, nonce TEXT NOT NULL UNIQUE, started_at_ms INTEGER NOT NULL, last_action_at_ms INTEGER NOT NULL, deck_json TEXT NOT NULL, cursor_idx INTEGER NOT NULL DEFAULT 0, step_idx INTEGER NOT NULL DEFAULT 1, score INTEGER NOT NULL DEFAULT 0, lives_left INTEGER NOT NULL DEFAULT 3, skip_used INTEGER NOT NULL DEFAULT 0, wrong_count INTEGER NOT NULL DEFAULT 0, wave_num INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'active')`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_run_nonces (nonce TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at_ms INTEGER NOT NULL)`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_daily_themed_solves (user_id TEXT NOT NULL, day_key TEXT NOT NULL, puzzle_id TEXT NOT NULL, PRIMARY KEY (user_id, day_key, puzzle_id))`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_period_settlements (period_type TEXT NOT NULL, period_key TEXT NOT NULL, metric TEXT NOT NULL DEFAULT 'blitz_3m', settled_at TEXT NOT NULL, winners_count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (period_type, period_key, metric))`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS puzzle_reward_grants (id INTEGER PRIMARY KEY AUTOINCREMENT, period_type TEXT NOT NULL, period_key TEXT NOT NULL, metric TEXT NOT NULL DEFAULT 'blitz_3m', rank INTEGER NOT NULL, user_id TEXT NOT NULL, reward_kind TEXT NOT NULL, gem_amount INTEGER NOT NULL DEFAULT 0, chosen_voice_id TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL, claimed_at TEXT, UNIQUE(period_type, period_key, metric, user_id))`,
      ),
      d1.prepare(
        `CREATE TABLE IF NOT EXISTS user_owned_piece_themes (user_id TEXT NOT NULL, theme_id TEXT NOT NULL, spent_gems INTEGER NOT NULL DEFAULT 10, purchased_at TEXT NOT NULL, PRIMARY KEY (user_id, theme_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_owned_piece_themes_user ON user_owned_piece_themes(user_id, purchased_at ASC)`,
      ),
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_matches_user_played ON matches(user_id, played_at DESC)`,
      ),
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id)`),
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_friendships_addr ON friendships(addressee_id)`),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_voice_redemptions_user ON voice_code_redemptions(user_id)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_voice_pack_redemptions_user ON voice_pack_redemptions(user_id)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_gem_tx_user_created ON gem_transactions(user_id, id DESC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_voice_chest_history_user ON voice_chest_history(user_id, id DESC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_voice_chest_history_hash ON voice_chest_history(code_hash)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_lb_solved ON puzzle_leaderboard_stats(period_type, period_key, solved_count DESC, best_blitz DESC, updated_at ASC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, solved_count DESC, updated_at ASC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, solved_count DESC, updated_at ASC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_run_nonces_created ON puzzle_run_nonces(created_at_ms)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_daily_themed_day ON puzzle_daily_themed_solves(day_key)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_reward_grants_user ON puzzle_reward_grants(user_id, status, id DESC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_user ON puzzle_active_runs(user_id, status, started_at_ms DESC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_started ON puzzle_active_runs(started_at_ms)`,
      ),
    ]);

    try {
      await d1.prepare('ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_blitz_at TEXT').run();
    } catch {
      // Column already exists
    }
    try {
      await d1.prepare('ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_survival_at TEXT').run();
    } catch {
      // Column already exists
    }
    await d1.batch([
      d1.prepare(
        'UPDATE puzzle_leaderboard_stats SET best_blitz_at = updated_at WHERE best_blitz_at IS NULL AND best_blitz > 0',
      ),
      d1.prepare(
        'UPDATE puzzle_leaderboard_stats SET best_survival_at = updated_at WHERE best_survival_at IS NULL AND best_survival > 0',
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz_rank_v2 ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, best_survival DESC, solved_count DESC, best_blitz_at ASC)`,
      ),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival_rank_v2 ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, best_blitz DESC, solved_count DESC, best_survival_at ASC)`,
      ),
    ]);

    const seedCheck = await d1
      .prepare('SELECT id FROM users WHERE id = ? LIMIT 1')
      .bind('seed_minhquan')
      .first();

    if (!seedCheck) {
      const seedIso = new Date().toISOString();
      const seedStmts = COMMUNITY_SEED_USERS.map((s) => {
        const tier = tierForElo(s.eloRating);
        const profile = buildBaseProfileJson({
          ...s,
          provider: 'password',
          tier,
          onboardingCompleted: true,
          learnerTrack: 'tested',
          termsAcceptedAt: seedIso,
          privacyAcceptedAt: seedIso,
          consentVersion: CONSENT_VERSION_VN,
          createdAt: seedIso,
        });
        return d1
          .prepare(
            `INSERT OR IGNORE INTO users (id, username, public_code, password_hash, display_name, bio, provider, avatar_color, elo_rating, tier, xp, streak, is_pro, license_key, onboarding_completed, learner_track, profile_json, terms_accepted_at, privacy_accepted_at, consent_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            s.id,
            s.username,
            s.publicCode,
            null,
            s.displayName,
            s.bio,
            'password',
            s.avatarColor,
            s.eloRating,
            tier,
            150,
            3,
            1,
            null,
            1,
            'tested',
            JSON.stringify(profile),
            seedIso,
            seedIso,
            CONSENT_VERSION_VN,
            seedIso,
            seedIso,
          );
      });
      await d1.batch(seedStmts);
    }

    bootedBindings.add(d1);
  }

  async function generateUniquePublicCode() {
    for (let i = 0; i < 40; i += 1) {
      const code = `DC-${randomInt(100000, 1000000)}`;
      const exists = await d1
        .prepare('SELECT 1 AS ok FROM users WHERE public_code = ? LIMIT 1')
        .bind(code)
        .first();
      if (!exists) return code;
    }
    throw new Error('Không thể khởi tạo mã định danh kỳ thủ lúc này.');
  }

  async function generateUniqueUsername(displayName) {
    const base = slugifyBaseUsername(displayName);
    for (let i = 0; i < 40; i += 1) {
      const candidate = `${base}_${randomInt(1000, 9999)}`;
      const exists = await d1
        .prepare('SELECT 1 AS ok FROM users WHERE username = ? LIMIT 1')
        .bind(candidate)
        .first();
      if (!exists) return candidate;
    }
    return `kythu_${randomHex(3)}`;
  }

  async function checkDistributedRateLimit(bucketKey, maxHits, windowMs, options = {}) {
    await ensureReady();
    const failClosed = options?.failClosed !== false;
    const now =
      Number.isFinite(Number(options?.nowMs)) && Number(options.nowMs) > 0
        ? Math.floor(Number(options.nowMs))
        : Date.now();
    const nextResetAt = now + windowMs;
    let row = null;
    try {
      row = await d1
        .prepare(
          `INSERT INTO rate_limit_buckets (bucket_key, hits, reset_at)
           VALUES (?, 1, ?)
           ON CONFLICT(bucket_key) DO UPDATE SET
             hits = CASE WHEN rate_limit_buckets.reset_at <= ? THEN 1 ELSE rate_limit_buckets.hits + 1 END,
             reset_at = CASE WHEN rate_limit_buckets.reset_at <= ? THEN ? ELSE rate_limit_buckets.reset_at END
           RETURNING hits, reset_at`,
        )
        .bind(bucketKey, nextResetAt, now, now, nextResetAt)
        .first();
    } catch (writeErr) {
      if (failClosed) {
        const err = new Error(
          'Hệ thống bảo mật đang tạm quá tải hoặc chạm hạn mức ghi trong ngày. Vui lòng thử lại sau.',
        );
        err.statusCode = 503;
        throw err;
      }
      return;
    }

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

  /**
   * Enforces at most 1 successful standalone password account creation per 24h per normalized IP/subnet:
   * 1. Caps registration attempts at 10 per 10 minutes (`auth_reg_attempt:<ipHash>`) against brute-force spam.
   * 2. Atomically reserves the 24h creation slot (`auth_create_day:<ipHash>`, max 1) BEFORE running `createFn`
   *    so concurrent requests cannot race.
   * 3. Rolls back the reserved 24h hit (`hits - 1`) if `createFn` fails validation (e.g. duplicate username or
   *    short password) so legitimate users are NEVER falsely locked out for 24h on a typo.
   */
  async function enforceDailyPasswordAccountQuota(ipHash, createFn) {
    await checkDistributedRateLimit(`auth_reg_attempt:${ipHash}`, 10, 10 * 60_000);
    const dayBucketKey = `auth_create_day:${ipHash}`;
    try {
      await checkDistributedRateLimit(dayBucketKey, 1, 24 * 60 * 60_000);
    } catch (rlErr) {
      const err = new Error(
        'Thiết bị/mạng này đã tạo tài khoản mới trong 24 giờ qua. Vui lòng đăng nhập tài khoản đã tạo hoặc bấm "Tiếp tục bằng Google".',
      );
      err.statusCode = 429;
      if (rlErr?.retryAfterSec) err.retryAfterSec = rlErr.retryAfterSec;
      throw err;
    }

    try {
      return await createFn();
    } catch (createErr) {
      try {
        await d1
          .prepare(
            `UPDATE rate_limit_buckets
             SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END
             WHERE bucket_key = ?`,
          )
          .bind(dayBucketKey)
          .run();
      } catch {
        // Ignore rollback write failure; surface original validation error
      }
      throw createErr;
    }
  }

  async function createSession(userId) {
    const token = randomHex(32);
    const nowIso = new Date().toISOString();
    await d1
      .prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)')
      .bind(token, userId, nowIso)
      .run();

    // Cap concurrent sessions per user to MAX_SESSIONS_PER_USER so sessions table cannot bloat
    await d1
      .prepare(
        `DELETE FROM sessions WHERE user_id = ? AND token NOT IN (
           SELECT token FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
         )`,
      )
      .bind(userId, userId, MAX_SESSIONS_PER_USER)
      .run();

    return token;
  }

  async function insertNewUser({
    id,
    username,
    passwordHash,
    displayName,
    provider,
    consentVersion,
  }) {
    const nowIso = new Date().toISOString();
    const publicCode = await generateUniquePublicCode();
    const avatarColor = AVATAR_COLORS[randomInt(0, AVATAR_COLORS.length)];
    const ver = consentVersion || CONSENT_VERSION_VN;
    const profile = buildBaseProfileJson({
      id,
      username,
      publicCode,
      displayName,
      provider,
      avatarColor,
      eloRating: 400,
      tier: 'beginner',
      onboardingCompleted: false,
      learnerTrack: null,
      termsAcceptedAt: nowIso,
      privacyAcceptedAt: nowIso,
      consentVersion: ver,
      createdAt: nowIso,
    });

    await d1
      .prepare(
        `INSERT INTO users (id, username, public_code, password_hash, display_name, bio, provider, avatar_color, elo_rating, tier, xp, streak, is_pro, license_key, onboarding_completed, learner_track, profile_json, terms_accepted_at, privacy_accepted_at, consent_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        username,
        publicCode,
        passwordHash ?? null,
        displayName,
        '',
        provider,
        avatarColor,
        400,
        'beginner',
        0,
        1,
        1,
        null,
        0,
        null,
        JSON.stringify(profile),
        nowIso,
        nowIso,
        ver,
        nowIso,
        nowIso,
      )
      .run();

    const row = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    return rowToUserProfile(row);
  }

  async function registerAccount(payload = {}) {
    await ensureReady();
    assertLegalConsent(payload);
    const username = normalizeAndValidateUsername(payload.username);
    const password = String(payload.password ?? '');
    if (password.length < 6 || password.length > 128) {
      throw new Error('Mật khẩu phải từ 6 đến 128 ký tự.');
    }
    const displayName = sanitizePlainText(payload.displayName, 32) || username;

    const dup = await d1
      .prepare('SELECT 1 AS ok FROM users WHERE username = ? LIMIT 1')
      .bind(username)
      .first();
    if (dup) {
      throw new Error('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên đăng nhập khác.');
    }

    const id = `user_${Date.now()}_${randomHex(8)}`;
    const passwordHash = await hashPasswordWebCrypto(password);
    const user = await insertNewUser({
      id,
      username,
      passwordHash,
      displayName,
      provider: 'password',
      consentVersion: payload.consentVersion,
    });
    const token = await createSession(user.id);
    return { token, user };
  }

  async function loginAccount(payload = {}) {
    await ensureReady();
    const rawId = String(payload.identifier ?? '')
      .trim()
      .replace(/^[@#]+/, '')
      .trim()
      .slice(0, 48);
    const password = String(payload.password ?? '');
    if (!rawId || !password) {
      throw new Error('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
    }
    if (password.length > 128) {
      const err = new Error('Tài khoản hoặc mật khẩu không chính xác.');
      err.statusCode = 401;
      throw err;
    }
    const row = await d1
      .prepare('SELECT * FROM users WHERE username = ? OR public_code = ? LIMIT 1')
      .bind(rawId, rawId)
      .first();
    if (
      !row ||
      isRevokedTestAccountId(row.id) ||
      !row.password_hash ||
      !(await verifyPasswordWebCrypto(password, row.password_hash))
    ) {
      const err = new Error('Tài khoản hoặc mật khẩu không chính xác.');
      err.statusCode = 401;
      throw err;
    }
    // Transparently upgrade older 100k PBKDF2 hashes to 600k when supported by runtime
    const currentIter = parsePbkdf2Iterations(row.password_hash);
    const targetIter = resolvedPbkdf2Iterations ?? PBKDF2_TARGET_ITERATIONS;
    if (currentIter > 0 && currentIter < targetIter) {
      try {
        const upgradedHash = await hashPasswordWebCrypto(password);
        if (parsePbkdf2Iterations(upgradedHash) > currentIter) {
          await d1
            .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
            .bind(upgradedHash, new Date().toISOString(), row.id)
            .run();
        }
      } catch {
        // Non-blocking rehash
      }
    }
    const token = await createSession(row.id);
    return { token, user: rowToUserProfile(row) };
  }

  async function oauthOrQuickLogin(payload = {}) {
    await ensureReady();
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
    const id = `${provider}_${Date.now()}_${randomHex(8)}`;
    const username = await generateUniqueUsername(displayName);
    const user = await insertNewUser({
      id,
      username,
      passwordHash: null,
      displayName,
      provider,
      consentVersion: payload.consentVersion,
    });
    const token = await createSession(user.id);
    return { token, user };
  }

  async function changePassword(userId, payload = {}) {
    await ensureReady();
    const row = await d1
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(String(userId || ''))
      .first();
    if (!row || isRevokedTestAccountId(row.id)) {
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
      if (
        !currentPassword ||
        currentPassword.length > 128 ||
        !(await verifyPasswordWebCrypto(currentPassword, row.password_hash))
      ) {
        const err = new Error('Mật khẩu hiện tại không chính xác.');
        err.statusCode = 403;
        throw err;
      }
    }

    const nextHash = await hashPasswordWebCrypto(newPassword);
    const nowIso = new Date().toISOString();
    const curProfile = rowToUserProfile(row);
    const upgradedProfile = {
      ...curProfile,
      provider: 'password',
    };

    // Update password hash, upgrade provider to 'password', and atomically revoke ALL old sessions!
    await d1.batch([
      d1
        .prepare(
          `UPDATE users SET password_hash = ?, provider = 'password', profile_json = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(nextHash, JSON.stringify(upgradedProfile), nowIso, row.id),
      d1.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id),
    ]);

    runtimeCache.publicLeaderboardCache.clear();
    const freshToken = await createSession(row.id);
    const updatedRow = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(row.id).first();
    return {
      token: freshToken,
      user: rowToUserProfile(updatedRow),
      revokedAllOldSessions: true,
    };
  }

  async function upgradeGuestToPasswordAccount(userId, payload = {}) {
    await ensureReady();
    const row = await d1
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(String(userId || ''))
      .first();
    if (!row || isRevokedTestAccountId(row.id)) {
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
      const err = new Error('Tài khoản Google đã được định danh bảo mật, không sử dụng luồng nâng cấp khách.');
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

    const used = await d1
      .prepare('SELECT 1 AS ok FROM users WHERE username = ? AND id != ? LIMIT 1')
      .bind(nextUsername, row.id)
      .first();
    if (used) {
      throw new Error('Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác.');
    }

    const cleanDisplayName =
      payload.displayName !== undefined && String(payload.displayName).trim()
        ? sanitizePlainText(payload.displayName, 32) || row.display_name
        : row.display_name;
    const nextHash = await hashPasswordWebCrypto(newPassword);
    const nowIso = new Date().toISOString();
    const curProfile = rowToUserProfile(row);
    const upgradedProfile = {
      ...curProfile,
      username: nextUsername,
      displayName: cleanDisplayName,
      provider: 'password',
      hasPassword: true,
    };

    await d1.batch([
      d1
        .prepare(
          `UPDATE users SET username = ?, display_name = ?, password_hash = ?, provider = 'password', profile_json = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(nextUsername, cleanDisplayName, nextHash, JSON.stringify(upgradedProfile), nowIso, row.id),
      d1.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id),
    ]);

    runtimeCache.publicLeaderboardCache.clear();
    const freshToken = await createSession(row.id);
    const updatedRow = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(row.id).first();
    return {
      token: freshToken,
      user: rowToUserProfile(updatedRow),
    };
  }

  async function revokeAllSessions(userId, options = {}) {
    await ensureReady();
    const uid = String(userId || '').trim();
    if (!uid) throw new Error('Thiếu định danh tài khoản.');
    await d1.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid).run();
    if (options?.rotateCurrent === true) {
      const freshToken = await createSession(uid);
      return { ok: true, token: freshToken };
    }
    return { ok: true, token: null };
  }

  async function logoutSession(token) {
    await ensureReady();
    if (isValidSessionTokenFormat(token)) {
      await d1.prepare('DELETE FROM sessions WHERE token = ?').bind(token.trim()).run();
    }
    return { ok: true };
  }

  async function getUserBySessionToken(token) {
    await ensureReady();
    if (!isValidSessionTokenFormat(token)) return null;
    const cleanToken = token.trim();
    const row = await d1
      .prepare(
        'SELECT u.*, s.created_at AS session_created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? LIMIT 1',
      )
      .bind(cleanToken)
      .first();
    if (!row || isRevokedTestAccountId(row.id)) return null;
    const createdMs = Date.parse(String(row.session_created_at || ''));
    if (Number.isFinite(createdMs) && Date.now() - createdMs > SESSION_MAX_AGE_MS) {
      await d1.prepare('DELETE FROM sessions WHERE token = ?').bind(cleanToken).run();
      return null;
    }
    return rowToUserProfile(row);
  }

  async function getUserById(userId) {
    await ensureReady();
    if (!userId) return null;
    const row = await d1
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(String(userId))
      .first();
    return row ? rowToUserProfile(row) : null;
  }

  async function updateUserProfile(userId, patch = {}) {
    await ensureReady();
    const row = await d1
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(String(userId))
      .first();
    if (!row) throw new Error('Không tìm thấy hồ sơ người dùng.');
    const cur = rowToUserProfile(row);
    const safePatch = sanitizeAllowedProfilePatch(cur, patch);

    let nextUsername = cur.username;
    if (patch.username !== undefined && String(patch.username).trim() !== '') {
      const cand = normalizeAndValidateUsername(patch.username);
      if (cand !== cur.username.toLowerCase()) {
        // Require current password verification before changing login @username on password accounts!
        if (row.password_hash) {
          const curPwd = String(patch.currentPassword ?? '');
          if (!curPwd || curPwd.length > 128 || !(await verifyPasswordWebCrypto(curPwd, row.password_hash))) {
            const err = new Error(
              'Vui lòng nhập đúng mật khẩu hiện tại để xác nhận đổi tên đăng nhập (@username).',
            );
            err.statusCode = 403;
            throw err;
          }
        }
        const used = await d1
          .prepare('SELECT 1 AS ok FROM users WHERE username = ? AND id != ? LIMIT 1')
          .bind(cand, row.id)
          .first();
        if (used) throw new Error('Tên đăng nhập này đã có người sử dụng.');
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
    const nextLicenseKey = cur.licenseKey;
    const nextOnboarding = cur.onboardingCompleted;
    const nextTrack = cur.learnerTrack;
    const nextColor = safePatch.avatarColor ?? cur.avatarColor;

    const merged = {
      ...cur,
      ...safePatch,
      id: row.id,
      username: nextUsername,
      publicCode: row.public_code,
      displayName: nextDisplayName,
      bio: nextBio,
      provider: row.provider,
      avatarColor: nextColor,
      eloRating: nextElo,
      tier: nextTier,
      xp: nextXp,
      streak: nextStreak,
      isPro: true,
      licenseKey: nextLicenseKey,
      onboardingCompleted: nextOnboarding,
      learnerTrack: nextTrack,
      termsAcceptedAt: row.terms_accepted_at ?? null,
      privacyAcceptedAt: row.privacy_accepted_at ?? null,
      consentVersion: row.consent_version ?? null,
      createdAt: row.created_at,
    };

    await d1
      .prepare(
        `UPDATE users SET username = ?, display_name = ?, bio = ?, avatar_color = ?, elo_rating = ?, tier = ?, xp = ?, streak = ?, is_pro = 1, license_key = ?, onboarding_completed = ?, learner_track = ?, profile_json = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(
        nextUsername,
        nextDisplayName,
        nextBio,
        nextColor,
        nextElo,
        nextTier,
        nextXp,
        nextStreak,
        nextLicenseKey,
        nextOnboarding ? 1 : 0,
        nextTrack,
        JSON.stringify(merged),
        new Date().toISOString(),
        row.id,
      )
      .run();

    runtimeCache.publicLeaderboardCache.clear();
    const updated = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(row.id).first();
    const nextProfile = rowToUserProfile(updated);
    const isAccountSecured = Boolean(
      row.password_hash || row.provider === 'password' || row.provider === 'google',
    );
    if (isAccountSecured && evaluateCurriculumCompletion(nextProfile).isFullCompleted) {
      await awardGemsIdempotent({
        userId: row.id,
        idempotencyKey: `milestone:campaign_full:${row.id}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        donatedVnd: 0,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
      });
    }
    return nextProfile;
  }

  async function applyProgressAction(userId, actionPayload = {}) {
    await ensureReady();
    const row = await d1
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(String(userId))
      .first();
    if (!row || isRevokedTestAccountId(row.id)) {
      throw new Error('Không tìm thấy hồ sơ người dùng.');
    }
    const cur = rowToUserProfile(row);
    const progPatch = computeServerProgressionPatch(cur, actionPayload);
    if (!progPatch || Object.keys(progPatch).length === 0) {
      return cur;
    }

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

    await d1
      .prepare(
        `UPDATE users SET elo_rating = ?, tier = ?, xp = ?, streak = ?, onboarding_completed = ?, learner_track = ?, profile_json = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(
        nextElo,
        nextTier,
        nextXp,
        nextStreak,
        nextOnboarding ? 1 : 0,
        nextTrack,
        JSON.stringify(merged),
        new Date().toISOString(),
        row.id,
      )
      .run();

    const updated = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(row.id).first();
    const nextProfile = rowToUserProfile(updated);
    const isAccountSecured = Boolean(
      row.password_hash || row.provider === 'password' || row.provider === 'google',
    );
    if (isAccountSecured && evaluateCurriculumCompletion(nextProfile).isFullCompleted) {
      await awardGemsIdempotent({
        userId: row.id,
        idempotencyKey: `milestone:campaign_full:${row.id}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        donatedVnd: 0,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
      });
    }
    return nextProfile;
  }

  async function syncLocalUser(rawProfile = {}, authenticatedUserId = null, rateLimitBeforeCreate = null) {
    await ensureReady();
    const requestedId = String(rawProfile?.id ?? '').trim().slice(0, 64);

    if (requestedId) {
      const existingRow = await d1
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .bind(requestedId)
        .first();
      if (existingRow) {
        // CRITICAL: If ID already exists in DB, MUST have valid Bearer token for that exact user (else 403 with ZERO D1 writes!)
        if (!authenticatedUserId || authenticatedUserId !== existingRow.id) {
          const err = new Error('Không có quyền đồng bộ tài khoản hiện có mà không xác thực phiên.');
          err.statusCode = 403;
          throw err;
        }
        const existing = rowToUserProfile(existingRow);
        const updated = await updateUserProfile(existing.id, rawProfile);
        return { token: null, user: updated };
      }
    }

    if (authenticatedUserId) {
      const ownRow = await d1
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .bind(authenticatedUserId)
        .first();
      if (ownRow) {
        const updated = await updateUserProfile(ownRow.id, rawProfile);
        return { token: null, user: updated };
      }
    }

    if (typeof rateLimitBeforeCreate === 'function') {
      await rateLimitBeforeCreate();
    }

    // Create brand-new guest/quick account ONLY with server-generated ID, random DC-XXXXXX, & zeroed initial stats!
    const provider = rawProfile?.provider === 'guest' ? 'guest' : 'quick';
    const id = `quick_${Date.now()}_${randomHex(8)}`;
    const nowIso = new Date().toISOString();
    const displayName = sanitizePlainText(rawProfile.displayName, 32) || 'Kỳ Thủ DuckChess';
    const username = await generateUniqueUsername(displayName);
    const publicCode = await generateUniquePublicCode();

    const avatarColor =
      typeof rawProfile.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawProfile.avatarColor.trim())
        ? rawProfile.avatarColor.trim().toLowerCase()
        : AVATAR_COLORS[randomInt(0, AVATAR_COLORS.length)];
    const eloRating = 400;
    const tier = 'beginner';
    const xp = 0;
    const streak = 1;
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
      isPro: true,
      onboardingCompleted,
      learnerTrack,
      termsAcceptedAt,
      privacyAcceptedAt,
      consentVersion,
      createdAt,
    };

    await d1
      .prepare(
        `INSERT INTO users (id, username, public_code, password_hash, display_name, bio, provider, avatar_color, elo_rating, tier, xp, streak, is_pro, license_key, onboarding_completed, learner_track, profile_json, terms_accepted_at, privacy_accepted_at, consent_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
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
        null,
        onboardingCompleted ? 1 : 0,
        learnerTrack,
        JSON.stringify(fullProfile),
        termsAcceptedAt,
        privacyAcceptedAt,
        consentVersion,
        createdAt,
        nowIso,
      )
      .run();

    const inserted = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    const token = await createSession(id);
    return { token, user: rowToUserProfile(inserted) };
  }

  function buildRelationMap(friendshipRows, currentUserId) {
    const map = new Map();
    if (!currentUserId) return map;
    for (const r of friendshipRows) {
      const otherId = r.requester_id === currentUserId ? r.addressee_id : r.requester_id;
      const fid = Number(r.id);
      if (r.status === 'accepted') {
        map.set(otherId, { relationStatus: 'friends', friendshipId: fid });
      } else if (r.status === 'pending' && r.requester_id === currentUserId && !map.has(otherId)) {
        map.set(otherId, { relationStatus: 'outgoing_pending', friendshipId: fid });
      } else if (r.status === 'pending' && r.addressee_id === currentUserId && !map.has(otherId)) {
        map.set(otherId, { relationStatus: 'incoming_pending', friendshipId: fid });
      }
    }
    return map;
  }

  function toSummary(row, currentUserId, rel) {
    const relation =
      currentUserId && row.id === currentUserId
        ? { relationStatus: 'self' }
        : rel ?? { relationStatus: 'none' };
    // SECURITY FIX: Never expose internal `row.id` OR `has_session` active session presence!
    const summary = {
      id: row.public_code,
      username: row.username,
      publicCode: row.public_code,
      displayName: row.display_name,
      avatarColor: row.avatar_color,
      eloRating: Number(row.elo_rating),
      tier: row.tier,
      bio: row.bio || '',
      createdAt: row.created_at,
      relationStatus: relation.relationStatus,
    };
    if (relation.friendshipId !== undefined) summary.friendshipId = relation.friendshipId;
    return summary;
  }

  async function searchUsers(currentUserId, rawQuery) {
    await ensureReady();
    const rawTrimmed = String(rawQuery ?? '').trim().replace(/^[@#]+/, '').trim();
    if (rawTrimmed.length > 32) {
      const err = new Error('Yêu cầu không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }
    const q = rawTrimmed;

    // Block empty queries & wildcard-only scraping (`%`, `_`, 1-char queries)
    const alnumCount = (q.match(/[a-zA-Z0-9]/g) || []).length;
    if (q.length < 2 || alnumCount < 2) {
      return [];
    }

    const escapedPrefix = `${escapeSqlLikeLiteral(q)}%`;
    // Indexed B-Tree lookup ONLY on `public_code = ?` or `username LIKE 'prefix%'` (zero has_session leak!)
    const { results: rows = [] } = await d1
      .prepare(
        `SELECT u.id, u.username, u.public_code, u.display_name, u.avatar_color, u.elo_rating, u.tier, u.bio, u.created_at
         FROM users u
         WHERE (u.public_code = ? OR u.username LIKE ? ESCAPE '\\')
           AND u.id NOT LIKE 'qburn_%'
           AND u.id NOT LIKE 'vanta_%'
         ORDER BY CASE WHEN u.public_code = ? OR u.username = ? THEN 0 ELSE 1 END, u.elo_rating DESC
         LIMIT 10`,
      )
      .bind(q.toUpperCase(), escapedPrefix, q.toUpperCase(), q.toLowerCase())
      .all();

    let relMap = new Map();
    if (currentUserId && rows.length > 0) {
      const { results: fRows = [] } = await d1
        .prepare(
          'SELECT id, requester_id, addressee_id, status FROM friendships WHERE requester_id = ? OR addressee_id = ?',
        )
        .bind(currentUserId, currentUserId)
        .all();
      relMap = buildRelationMap(fRows, currentUserId);
    }

    return rows.map((r) => toSummary(r, currentUserId, relMap.get(r.id)));
  }

  async function getFriendshipOverview(currentUserId) {
    await ensureReady();
    // Single indexed JOIN query — never queries `sessions` (`has_session` removed for privacy!)
    const { results: rows = [] } = await d1
      .prepare(
        `SELECT f.id AS fid, f.requester_id, f.addressee_id, f.status,
                u.id, u.username, u.public_code, u.display_name, u.avatar_color, u.elo_rating, u.tier, u.bio, u.created_at
         FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
         WHERE f.requester_id = ? OR f.addressee_id = ?
         ORDER BY f.created_at DESC`,
      )
      .bind(currentUserId, currentUserId, currentUserId)
      .all();

    const friends = [];
    const incoming = [];
    const outgoing = [];

    for (const r of rows) {
      const fid = Number(r.fid);
      if (r.status === 'accepted') {
        friends.push(toSummary(r, currentUserId, { relationStatus: 'friends', friendshipId: fid }));
      } else if (r.status === 'pending' && r.addressee_id === currentUserId) {
        incoming.push(
          toSummary(r, currentUserId, { relationStatus: 'incoming_pending', friendshipId: fid }),
        );
      } else if (r.status === 'pending' && r.requester_id === currentUserId) {
        outgoing.push(
          toSummary(r, currentUserId, { relationStatus: 'outgoing_pending', friendshipId: fid }),
        );
      }
    }

    return { friends, incoming, outgoing };
  }

  async function sendFriendRequest(currentUserId, targetQuery) {
    await ensureReady();
    const q = String(targetQuery ?? '')
      .trim()
      .replace(/^[@#]+/, '')
      .trim();
    if (!q) throw new Error('Vui lòng nhập mã kết bạn (VD: DC-100001) hoặc @username.');

    const target = await d1
      .prepare('SELECT * FROM users WHERE public_code = ? OR username = ? LIMIT 1')
      .bind(q.toUpperCase(), q.toLowerCase())
      .first();
    if (!target || isRevokedTestAccountId(target.id)) {
      throw new Error('Không tìm thấy kỳ thủ nào khớp với mã hoặc tên đăng nhập này.');
    }
    if (target.id === currentUserId) {
      throw new Error('Bạn không thể tự kết bạn với chính mình.');
    }

    const { results: existing = [] } = await d1
      .prepare(
        'SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)',
      )
      .bind(currentUserId, target.id, target.id, currentUserId)
      .all();

    if (existing.some((r) => r.status === 'accepted')) {
      throw new Error(`Bạn và ${target.display_name} đã là bạn bè.`);
    }

    const incomingRow = existing.find((r) => r.requester_id === target.id && r.status === 'pending');
    if (incomingRow) {
      await d1
        .prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?")
        .bind(incomingRow.id)
        .run();
      return {
        messageVi: `Đã kết bạn thành công với ${target.display_name}!`,
        overview: await getFriendshipOverview(currentUserId),
      };
    }

    if (existing.some((r) => r.requester_id === currentUserId && r.status === 'pending')) {
      throw new Error(`Bạn đã gửi lời mời kết bạn tới ${target.display_name} rồi.`);
    }

    await d1
      .prepare(
        "INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, 'pending', ?)",
      )
      .bind(currentUserId, target.id, new Date().toISOString())
      .run();

    return {
      messageVi: `Đã gửi lời mời kết bạn tới ${target.display_name} (${target.public_code}).`,
      overview: await getFriendshipOverview(currentUserId),
    };
  }

  async function respondFriendRequest(currentUserId, targetUserId, action) {
    await ensureReady();
    const q = String(targetUserId ?? '')
      .trim()
      .replace(/^[@#]+/, '')
      .trim();
    const found = await d1
      .prepare('SELECT id FROM users WHERE public_code = ? OR username = ? LIMIT 1')
      .bind(q.toUpperCase(), q.toLowerCase())
      .first();
    if (!found || isRevokedTestAccountId(found.id)) {
      throw new Error('Không tìm thấy kỳ thủ tương ứng.');
    }
    const otherId = found.id;

    if (action === 'accept') {
      const res = await d1
        .prepare(
          "UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'",
        )
        .bind(otherId, currentUserId)
        .run();
      const changes = Number(res?.meta?.changes ?? res?.changes ?? 0);
      if (!changes) {
        throw new Error('Không tìm thấy lời mời kết bạn đang chờ chấp nhận.');
      }
      return {
        messageVi: 'Đã chấp nhận lời mời kết bạn!',
        overview: await getFriendshipOverview(currentUserId),
      };
    }

    if (action === 'decline' || action === 'remove') {
      await d1
        .prepare(
          'DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)',
        )
        .bind(currentUserId, otherId, otherId, currentUserId)
        .run();
      return {
        messageVi: action === 'decline' ? 'Đã từ chối lời mời kết bạn.' : 'Đã hủy kết bạn.',
        overview: await getFriendshipOverview(currentUserId),
      };
    }

    throw new Error('Hành động xử lý kết bạn không hợp lệ.');
  }

  async function recordMatch(userId, payload = {}) {
    await ensureReady();
    const ownerId = String(userId || '').trim();
    if (!ownerId) throw new Error('Chưa xác thực người dùng để lưu ván đấu.');
    const clean = sanitizeIncomingMatchPayload(ownerId, payload, randomHex(4));

    // SECURITY FIX: Use ownership-guarded UPSERT (`WHERE matches.user_id = excluded.user_id`)
    // instead of `INSERT OR REPLACE` so no user can EVER overwrite or delete another user's match!
    await d1
      .prepare(
        `INSERT INTO matches (id, user_id, mode, time_label, white_name, black_name, white_elo, black_elo, player_side, result, outcome, accuracy, moves_count, pgn, played_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           time_label = excluded.time_label,
           accuracy = COALESCE(excluded.accuracy, matches.accuracy),
           pgn = excluded.pgn
         WHERE matches.user_id = excluded.user_id`,
      )
      .bind(
        clean.id,
        ownerId,
        clean.mode,
        clean.timeLabel,
        clean.whiteName,
        clean.blackName,
        clean.whiteElo,
        clean.blackElo,
        clean.playerSide,
        clean.result,
        clean.outcome,
        clean.accuracy,
        clean.movesCount,
        clean.pgn,
        clean.playedAt,
      )
      .run();

    const saved = await d1
      .prepare('SELECT * FROM matches WHERE id = ? AND user_id = ? LIMIT 1')
      .bind(clean.id, ownerId)
      .first();
    if (!saved) {
      const err = new Error('Không thể ghi đè ván đấu không thuộc quyền sở hữu của bạn.');
      err.statusCode = 403;
      throw err;
    }
    return rowToMatchRecord(saved);
  }

  async function listMatches(userId, limit = 50) {
    await ensureReady();
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const { results: rows = [] } = await d1
      .prepare('SELECT * FROM matches WHERE user_id = ? ORDER BY played_at DESC LIMIT ?')
      .bind(String(userId), safeLimit)
      .all();
    return rows.map(rowToMatchRecord);
  }

  async function getVoiceUnlocksForUser(userId) {
    await ensureReady();
    const uid = String(userId || '').trim();
    if (!uid) return [];
    const { results = [] } = await d1
      .prepare('SELECT voice_id, redeemed_at FROM voice_pack_redemptions WHERE user_id = ?')
      .bind(uid)
      .all();
    return results.map((r) => ({
      voiceId: r.voice_id,
      redeemedAt: r.redeemed_at,
    }));
  }

  async function getVoiceUnlockForUser(userId, voiceId = 'mahiru') {
    await ensureReady();
    const uid = String(userId || '').trim();
    const vid = String(voiceId || 'mahiru').trim();
    if (!uid) return { unlocked: false, redeemedAt: null };
    const row = await d1
      .prepare(
        'SELECT code_hash, redeemed_at FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1',
      )
      .bind(uid, vid)
      .first();
    return {
      unlocked: Boolean(row),
      redeemedAt: row?.redeemed_at ?? null,
    };
  }

  async function redeemVoiceInviteCode(userId, codeHash, voiceId = 'mahiru') {
    await ensureReady();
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

    const byCode = await d1
      .prepare(
        'SELECT user_id, voice_id, redeemed_at FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1',
      )
      .bind(hash)
      .first();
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

    const byUserAndVoice = await d1
      .prepare(
        'SELECT code_hash, redeemed_at FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1',
      )
      .bind(uid, vid)
      .first();
    if (byUserAndVoice) {
      return {
        status: 'account_already_unlocked_code_preserved',
        voiceId: vid,
        redeemedAt: byUserAndVoice.redeemed_at,
        messageVi: `Tài khoản của bạn đã mở khóa ${voiceLabelVi} từ trước — mã mới bạn vừa nhập chưa bị tiêu thụ và vẫn còn nguyên hiệu lực cho người khác.`,
      };
    }

    const nowIso = new Date().toISOString();
    await d1
      .prepare(
        'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
      )
      .bind(hash, vid, uid, nowIso)
      .run();

    const verifyOwner = await d1
      .prepare('SELECT user_id, redeemed_at FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1')
      .bind(hash)
      .first();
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

  async function grantVoiceFromFormSubmission({
    publicCodes = [],
    usernames = [],
    submissionHash = '',
    voiceId = 'mahiru',
  } = {}) {
    await ensureReady();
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

    const usedRow = await d1
      .prepare('SELECT user_id FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1')
      .bind(hash)
      .first();
    if (usedRow) {
      return { granted: false, reason: 'submission_already_used', userId: usedRow.user_id };
    }

    let targetUser = null;
    for (const rawCode of publicCodes) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      targetUser = await d1
        .prepare(
          'SELECT id, username, public_code FROM users WHERE public_code = ? COLLATE NOCASE LIMIT 1',
        )
        .bind(code)
        .first();
      if (targetUser) break;
    }

    if (!targetUser) {
      for (const rawName of usernames) {
        const uname = String(rawName || '').trim().toLowerCase();
        if (!uname) continue;
        targetUser = await d1
          .prepare(
            'SELECT id, username, public_code FROM users WHERE username = ? COLLATE NOCASE LIMIT 1',
          )
          .bind(uname)
          .first();
        if (targetUser) break;
      }
    }

    if (!targetUser) {
      return { granted: false, reason: 'user_not_found' };
    }

    const alreadyUnlocked = await d1
      .prepare(
        'SELECT code_hash FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = ? LIMIT 1',
      )
      .bind(targetUser.id, vid)
      .first();
    if (alreadyUnlocked) {
      return { granted: false, reason: 'already_unlocked', userId: targetUser.id };
    }

    const nowIso = new Date().toISOString();
    await d1
      .prepare(
        'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
      )
      .bind(hash, vid, targetUser.id, nowIso)
      .run();

    const verify = await d1
      .prepare('SELECT user_id FROM voice_pack_redemptions WHERE code_hash = ? LIMIT 1')
      .bind(hash)
      .first();
    return {
      granted: Boolean(verify && verify.user_id === targetUser.id),
      userId: targetUser.id,
      publicCode: targetUser.public_code,
      username: targetUser.username,
    };
  }

  let bossRaidTableChecked = false;
  async function ensureBossRaidTable() {
    await ensureReady();
    if (bossRaidTableChecked) return;
    await d1
      .prepare(
        `CREATE TABLE IF NOT EXISTS boss_raid_progress (
           user_id TEXT NOT NULL,
           boss_id TEXT NOT NULL DEFAULT 'luffy',
           valid_fail_count INTEGER NOT NULL DEFAULT 0,
           total_attempts INTEGER NOT NULL DEFAULT 0,
           wins_count INTEGER NOT NULL DEFAULT 0,
           full_power_win INTEGER NOT NULL DEFAULT 0,
           best_win_ply INTEGER,
           active_attempt_id TEXT,
           active_tier INTEGER NOT NULL DEFAULT 1,
           active_started_at TEXT,
           active_moves_json TEXT,
           cooldown_until TEXT,
           first_won_at TEXT,
           updated_at TEXT NOT NULL,
           PRIMARY KEY (user_id, boss_id)
         )`,
      )
      .run();
    try {
      await d1.prepare('ALTER TABLE boss_raid_progress ADD COLUMN active_moves_json TEXT').run();
    } catch {
      // Column already exists
    }
    bossRaidTableChecked = true;
  }

  async function getLuffyBossStatus(userId, nowMs = Date.now()) {
    await ensureBossRaidTable();
    const uid = String(userId || '').trim();
    if (!uid) {
      return buildLuffyBossStatusPayload(null, false, nowMs);
    }
    const [row, unlockInfo] = await Promise.all([
      d1
        .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
        .bind(uid, 'luffy')
        .first(),
      getVoiceUnlockForUser(uid, 'luffy'),
    ]);
    return buildLuffyBossStatusPayload(row, unlockInfo.unlocked, nowMs);
  }

  async function startLuffyBossChallenge(userId, nowMs = Date.now()) {
    await ensureBossRaidTable();
    const uid = String(userId || '').trim();
    if (!uid) {
      const err = new Error('Bạn cần đăng nhập để khiêu chiến Boss Luffy.');
      err.statusCode = 401;
      throw err;
    }

    const row = await d1
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .bind(uid, 'luffy')
      .first();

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
        await d1
          .prepare(
            `UPDATE boss_raid_progress
             SET active_attempt_id = NULL,
                 active_moves_json = NULL,
                 cooldown_until = ?,
                 updated_at = ?
             WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ?`,
          )
          .bind(abandonedCdIso, nowIso, uid, String(row.active_attempt_id))
          .run();
        const remSec = Math.max(1, Math.ceil((abandonedCdUntilMs - nowMs) / 1000));
        const err = new Error(formatLuffyCooldownVi(remSec));
        err.statusCode = 429;
        err.retryAfterSec = remSec;
        throw err;
      }
    }

    const validFailCount = Math.max(0, Number(row?.valid_fail_count || 0));
    const difficultyTier = computeLuffyRaidTier(validFailCount);
    const attemptId = `luffy_att_${nowMs}_${randomHex(8)}`;
    const staleActiveCutoffIso = new Date(nowMs - LUFFY_BOSS_COOLDOWN_MS).toISOString();

    const startUpsert = await d1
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
      .bind(uid, attemptId, difficultyTier, nowIso, nowIso, nowIso, staleActiveCutoffIso)
      .run();

    if (Number(startUpsert?.meta?.changes ?? 0) !== 1) {
      const latest = await d1
        .prepare('SELECT cooldown_until FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
        .bind(uid, 'luffy')
        .first();
      const cdMs = latest?.cooldown_until ? Date.parse(String(latest.cooldown_until)) : nowMs + 60_000;
      const remSec = Math.max(1, Math.ceil((cdMs - nowMs) / 1000));
      const err = new Error(formatLuffyCooldownVi(remSec));
      err.statusCode = 429;
      err.retryAfterSec = remSec;
      throw err;
    }

    const status = await getLuffyBossStatus(uid, nowMs);
    return {
      attemptId,
      difficultyTier,
      gearElos: { ...LUFFY_TIER_ELOS[difficultyTier] },
      status,
    };
  }

  async function playLuffyBossMove(userId, payload = {}, nowMs = Date.now(), rngFn = undefined) {
    await ensureBossRaidTable();
    const uid = String(userId || '').trim();
    const attemptId = String(payload?.attemptId || '').trim();
    const playerMoveUci = String(payload?.moveUci || payload?.playerMoveUci || '').trim();
    if (!uid || !attemptId || !playerMoveUci) {
      const err = new Error('Thông tin nước đi khiêu chiến Boss Luffy không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const row = await d1
      .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
      .bind(uid, 'luffy')
      .first();
    if (!row || !row.active_attempt_id || String(row.active_attempt_id) !== attemptId) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc hoặc không tồn tại.');
      err.statusCode = 409;
      throw err;
    }

    if (row.active_started_at) {
      const startedMs = Date.parse(String(row.active_started_at));
      if (Number.isFinite(startedMs) && nowMs - startedMs > LUFFY_BOSS_ATTEMPT_TTL_MS) {
        const expiredCooldownIso = new Date(nowMs + LUFFY_BOSS_COOLDOWN_MS).toISOString();
        await d1
          .prepare(
            "UPDATE boss_raid_progress SET active_attempt_id = NULL, active_moves_json = '[]', cooldown_until = ?, updated_at = ? WHERE user_id = ? AND boss_id = ? AND active_attempt_id = ?",
          )
          .bind(expiredCooldownIso, new Date(nowMs).toISOString(), uid, 'luffy', attemptId)
          .run();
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
    const upd = await d1
      .prepare(
        `UPDATE boss_raid_progress
            SET active_moves_json = ?,
                updated_at = ?
          WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ? AND COALESCE(active_moves_json, '[]') = ?`,
      )
      .bind(nextJson, new Date(nowMs).toISOString(), uid, attemptId, prevJson)
      .run();

    if (Number(upd?.meta?.changes ?? 0) !== 1) {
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

  async function completeLuffyBossChallenge(userId, payload = {}, nowMs = Date.now()) {
    await ensureBossRaidTable();
    const uid = String(userId || '').trim();
    const attemptId = String(payload?.attemptId || '').trim();
    const outcome = String(payload?.outcome || 'loss').trim().toLowerCase();
    const playerColor = payload?.playerColor === 'b' ? 'b' : 'w';

    if (!uid || !attemptId) {
      const err = new Error('Phiên khiêu chiến Boss Luffy không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const [row, userRow] = await Promise.all([
      d1
        .prepare('SELECT * FROM boss_raid_progress WHERE user_id = ? AND boss_id = ? LIMIT 1')
        .bind(uid, 'luffy')
        .first(),
      d1.prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1').bind(uid).first(),
    ]);
    if (!row || !row.active_attempt_id || String(row.active_attempt_id) !== attemptId) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc hoặc không tồn tại.');
      err.statusCode = 409;
      throw err;
    }

    if (row.active_started_at) {
      const startedMs = Date.parse(String(row.active_started_at));
      if (Number.isFinite(startedMs) && nowMs - startedMs > LUFFY_BOSS_ATTEMPT_TTL_MS) {
        const expiredCooldownIso = new Date(nowMs + LUFFY_BOSS_COOLDOWN_MS).toISOString();
        await d1
          .prepare(
            "UPDATE boss_raid_progress SET active_attempt_id = NULL, active_moves_json = '[]', cooldown_until = ?, updated_at = ? WHERE user_id = ? AND boss_id = ? AND active_attempt_id = ?",
          )
          .bind(expiredCooldownIso, new Date(nowMs).toISOString(), uid, 'luffy', attemptId)
          .run();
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
        prevBestPly === null
          ? pgnCheck.pliesCount
          : Math.min(prevBestPly, pgnCheck.pliesCount);
      const nextFullPower = row.full_power_win || activeTier === 1 ? 1 : 0;

      // Atomic TOCTOU guard: `AND active_attempt_id = ?` ensures concurrent duplicate completions fail 409!
      const winUpd = await d1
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
        .bind(nextFullPower, nextBestPly, nowIso, cooldownUntilIso, nowIso, uid, attemptId)
        .run();

      if (Number(winUpd?.meta?.changes ?? 0) !== 1) {
        const err = new Error('Lượt khiêu chiến Boss Luffy đã được ghi nhận trước đó.');
        err.statusCode = 409;
        throw err;
      }

      const existingUnlock = await getVoiceUnlockForUser(uid, 'luffy');
      const rewardCodeHash = `boss_luffy_win_${uid}`.slice(0, 64);
      await d1
        .prepare(
          'INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at) VALUES (?, ?, ?, ?)',
        )
        .bind(rewardCodeHash, 'luffy', uid, nowIso)
        .run();

      const status = await getLuffyBossStatus(uid, nowMs);
      const isIdentified = Boolean(
        userRow &&
          (userRow.provider === 'password' ||
            userRow.provider === 'google' ||
            Boolean(userRow.password_hash)),
      );
      const luffyGemAward = isIdentified
        ? await awardGemsIdempotent({
            userId: uid,
            idempotencyKey: `milestone:luffy_win:${uid}`,
            kind: 'luffy_win',
            deltaGems: LUFFY_WIN_REWARD_GEMS,
            donatedVnd: 0,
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
    const lossUpd = await d1
      .prepare(
        `UPDATE boss_raid_progress
         SET valid_fail_count = valid_fail_count + ?,
             active_attempt_id = NULL,
             active_moves_json = NULL,
             cooldown_until = ?,
             updated_at = ?
         WHERE user_id = ? AND boss_id = 'luffy' AND active_attempt_id = ?`,
      )
      .bind(pityIncremented ? 1 : 0, cooldownUntilIso, nowIso, uid, attemptId)
      .run();

    if (Number(lossUpd?.meta?.changes ?? 0) !== 1) {
      const err = new Error('Lượt khiêu chiến Boss Luffy đã kết thúc trước đó.');
      err.statusCode = 409;
      throw err;
    }

    const status = await getLuffyBossStatus(uid, nowMs);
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

  /**
   * Quota-aware scheduled cleanup for pentester (`vanta_%`) & spam (`qburn_%`) test accounts.
   * Deletes `vanta_%` immediately and purges `qburn_%` in bounded batches (~15% of daily D1 free-tier write budget)
   * so active players always retain 85%+ of daily write capacity.
   */
  async function purgeTestAndSpamAccountsBatch(batchLimit = 2500, nowMs = Date.now()) {
    await ensureReady();
    const safeBatch = Math.max(100, Math.min(5000, Number(batchLimit) || 2500));
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const extRetentionCutoffMs = now - 7 * 86_400_000;
    const sessionCutoffIso = new Date(now - SESSION_MAX_AGE_MS).toISOString();

    // 1. Delete white-hat PoC account(s) `vanta_%`, expired >30-day sessions, and expired rate-limit buckets
    await d1.batch([
      d1.prepare("DELETE FROM sessions WHERE user_id LIKE 'vanta_%'"),
      d1.prepare('DELETE FROM sessions WHERE created_at < ?').bind(sessionCutoffIso),
      d1.prepare("DELETE FROM matches WHERE user_id LIKE 'vanta_%'"),
      d1.prepare(
        "DELETE FROM friendships WHERE requester_id LIKE 'vanta_%' OR addressee_id LIKE 'vanta_%'",
      ),
      d1.prepare("DELETE FROM users WHERE id LIKE 'vanta_%' OR username LIKE 'vanta%'"),
      d1.prepare('DELETE FROM rate_limit_buckets WHERE reset_at < ?').bind(now),
    ]);

    // 1b. Purge expired Extension daily quota logs (> 7 days), preview counters (> 7 days), expired auth handoffs, & old puzzle nonces/runs
    for (const [sql, cutoff] of [
      ['DELETE FROM ext_daily_games WHERE created_at_ms < ?', extRetentionCutoffMs],
      ['DELETE FROM ext_daily_previews WHERE updated_at_ms < ?', extRetentionCutoffMs],
      ['DELETE FROM ext_daily_ip_previews WHERE updated_at_ms < ?', extRetentionCutoffMs],
      ['DELETE FROM ext_auth_handoffs WHERE expires_at_ms < ?', now],
      ['DELETE FROM puzzle_run_nonces WHERE created_at_ms < ?', Math.floor(now - PUZZLE_NONCE_RETENTION_MS)],
      ['DELETE FROM puzzle_active_runs WHERE started_at_ms < ?', Math.floor(now - 24 * 3600_000)],
    ]) {
      try {
        await d1.prepare(sql).bind(cutoff).run();
      } catch {
        // Safe no-op if extension tables have not been initialized yet
      }
    }

    // 2. Check if any `qburn_%` quota-burn rows remain before issuing bounded batch deletes
    const hasQburn = await d1
      .prepare("SELECT 1 AS ok FROM users WHERE id LIKE 'qburn_%' LIMIT 1")
      .first();
    if (!hasQburn) {
      return { cleaned: true, qburnRemaining: false };
    }

    await d1
      .prepare(
        `DELETE FROM sessions WHERE token IN (
           SELECT token FROM sessions WHERE user_id LIKE 'qburn_%' LIMIT ?
         )`,
      )
      .bind(safeBatch)
      .run();

    await d1
      .prepare(
        `DELETE FROM users WHERE id IN (
           SELECT id FROM users WHERE id LIKE 'qburn_%' LIMIT ?
         )`,
      )
      .bind(safeBatch)
      .run();

    return { cleaned: true, qburnRemaining: true };
  }

  async function loginOrCreateVerifiedGoogleUser({
    sub,
    email,
    displayName,
    pictureUrl,
    ipHash,
    nowMs = Date.now(),
  } = {}) {
    await ensureReady();
    const googleSub = String(sub || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanIpHash = String(ipHash || '').trim();
    if (!googleSub || googleSub.length > 128 || !cleanEmail || !cleanEmail.includes('@')) {
      const err = new Error('Thông tin xác thực Google không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    await d1
      .prepare(
        `CREATE TABLE IF NOT EXISTS google_identities (
           google_sub TEXT PRIMARY KEY,
           user_id TEXT NOT NULL UNIQUE,
           email TEXT NOT NULL COLLATE NOCASE,
           picture_url TEXT,
           created_at TEXT NOT NULL,
           updated_at TEXT NOT NULL,
           FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
         )`,
      )
      .run();

    const safePicture = pictureUrl ? String(pictureUrl).trim().slice(0, 512) : null;
    const nowIso = new Date(nowMs).toISOString();

    const existingIdentity = await d1
      .prepare('SELECT user_id FROM google_identities WHERE google_sub = ? LIMIT 1')
      .bind(googleSub)
      .first();

    if (existingIdentity?.user_id) {
      const existingUserRow = await d1
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .bind(existingIdentity.user_id)
        .first();
      if (existingUserRow && !isRevokedTestAccountId(existingUserRow.id)) {
        await d1
          .prepare(
            'UPDATE google_identities SET email = ?, picture_url = ?, updated_at = ? WHERE google_sub = ?',
          )
          .bind(cleanEmail, safePicture, nowIso, googleSub)
          .run();
        const token = await createSession(existingUserRow.id);
        return {
          token,
          user: {
            ...rowToUserProfile(existingUserRow),
            email: cleanEmail,
            pictureUrl: safePicture,
          },
          isNew: false,
        };
      }
      await d1.prepare('DELETE FROM google_identities WHERE google_sub = ?').bind(googleSub).run();
    }

    const existingEmailIdentity = await d1
      .prepare(
        'SELECT google_sub, user_id FROM google_identities WHERE email = ? COLLATE NOCASE LIMIT 1',
      )
      .bind(cleanEmail)
      .first();

    if (existingEmailIdentity?.user_id) {
      const existingEmailUser = await d1
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .bind(existingEmailIdentity.user_id)
        .first();
      if (existingEmailUser && !isRevokedTestAccountId(existingEmailUser.id)) {
        await d1
          .prepare(
            'UPDATE google_identities SET google_sub = ?, email = ?, picture_url = ?, updated_at = ? WHERE user_id = ?',
          )
          .bind(googleSub, cleanEmail, safePicture, nowIso, existingEmailUser.id)
          .run();
        const token = await createSession(existingEmailUser.id);
        return {
          token,
          user: {
            ...rowToUserProfile(existingEmailUser),
            email: cleanEmail,
            pictureUrl: safePicture,
          },
          isNew: false,
        };
      }
    }

    const googleCreateBucket = cleanIpHash ? `google_create_day:${cleanIpHash}` : '';
    if (googleCreateBucket) {
      try {
        await checkDistributedRateLimit(googleCreateBucket, 2, 24 * 3600_000, { nowMs });
      } catch (rlErr) {
        if (rlErr?.statusCode === 429) {
          const err = new Error(
            'Mỗi kết nối mạng chỉ được tạo mới tối đa 2 tài khoản Google trong 24 giờ.',
          );
          err.statusCode = 429;
          if (rlErr?.retryAfterSec) err.retryAfterSec = rlErr.retryAfterSec;
          throw err;
        }
        throw rlErr;
      }
    }

    try {
      const emailLocal = cleanEmail.split('@')[0] || 'kythu';
      const safeName = sanitizePlainText(displayName || emailLocal, 32) || 'Kỳ Thủ Google';
      const username = await generateUniqueUsername(safeName);
      const id = `google_${Date.now()}_${randomHex(8)}`;
      const user = await insertNewUser({
        id,
        username,
        passwordHash: null,
        displayName: safeName,
        provider: 'google',
        consentVersion: CONSENT_VERSION_VN,
      });

      await d1
        .prepare(
          `INSERT INTO google_identities (google_sub, user_id, email, picture_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(googleSub, user.id, cleanEmail, safePicture, nowIso, nowIso)
        .run();

      const token = await createSession(user.id);
      return {
        token,
        user: {
          ...user,
          email: cleanEmail,
          pictureUrl: safePicture,
        },
        isNew: true,
      };
    } catch (createErr) {
      if (googleCreateBucket) {
        try {
          await d1
            .prepare(
              `UPDATE rate_limit_buckets
               SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END
               WHERE bucket_key = ?`,
            )
            .bind(googleCreateBucket)
            .run();
        } catch {
          // Best-effort quota rollback
        }
      }
      throw createErr;
    }
  }

  async function ensureUserGemWalletRow(uid, nowIso) {
    await d1
      .prepare(
        `INSERT OR IGNORE INTO gem_wallets (user_id, balance, total_earned, total_donated_vnd, checkin_streak, total_checkins, updated_at)
         VALUES (?, 0, 0, 0, 0, 0, ?)`,
      )
      .bind(uid, nowIso)
      .run();
  }

  async function awardGemsIdempotent({
    userId,
    idempotencyKey,
    kind,
    deltaGems,
    donatedVnd = 0,
    noteVi,
    checkinUpdate = null,
    nowMs = Date.now(),
  }) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const idem = String(idempotencyKey || '').trim();
    const delta = Math.max(0, Math.floor(Number(deltaGems) || 0));
    const vnd = Math.max(0, Math.floor(Number(donatedVnd) || 0));
    const nowIso = new Date(nowMs).toISOString();

    await ensureUserGemWalletRow(uid, nowIso);
    if (!uid || !idem || delta <= 0) {
      const w = await d1.prepare('SELECT balance FROM gem_wallets WHERE user_id = ?').bind(uid).first();
      return { newlyCredited: false, addedGems: 0, balance: Number(w?.balance || 0) };
    }

    const txStmt = d1
      .prepare(
        `INSERT OR IGNORE INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
         VALUES (?, ?, ?, ?, COALESCE((SELECT balance FROM gem_wallets WHERE user_id = ?), 0) + ?, ?, ?)`,
      )
      .bind(uid, idem, kind, delta, uid, delta, String(noteVi || ''), nowIso);

    const walletStmt = checkinUpdate
      ? d1
          .prepare(
            `UPDATE gem_wallets
             SET balance = balance + ?,
                 total_earned = total_earned + ?,
                 last_checkin_date_vn = ?,
                 checkin_streak = ?,
                 total_checkins = total_checkins + 1,
                 updated_at = ?
             WHERE user_id = ? AND changes() > 0`,
          )
          .bind(delta, delta, checkinUpdate.todayVn, checkinUpdate.nextStreak, nowIso, uid)
      : d1
          .prepare(
            `UPDATE gem_wallets
             SET balance = balance + ?,
                 total_earned = total_earned + ?,
                 total_donated_vnd = total_donated_vnd + ?,
                 updated_at = ?
             WHERE user_id = ? AND changes() > 0`,
          )
          .bind(delta, delta, vnd, nowIso, uid);

    const batchRes = await d1.batch([txStmt, walletStmt]);
    const insertedChanges = Number(batchRes?.[0]?.meta?.changes ?? 0);
    const updatedWallet = await d1
      .prepare('SELECT balance FROM gem_wallets WHERE user_id = ?')
      .bind(uid)
      .first();
    const newBalance = Number(updatedWallet?.balance || 0);
    if (insertedChanges !== 1) {
      return { newlyCredited: false, addedGems: 0, balance: newBalance };
    }
    return { newlyCredited: true, addedGems: delta, balance: newBalance };
  }

  async function hasLuffyBossVictoryInDb(uid) {
    await ensureBossRaidTable();
    const [raidRow, bossRedemption] = await Promise.all([
      d1
        .prepare("SELECT wins_count FROM boss_raid_progress WHERE user_id = ? AND boss_id = 'luffy' LIMIT 1")
        .bind(uid)
        .first(),
      d1
        .prepare("SELECT code_hash FROM voice_pack_redemptions WHERE user_id = ? AND voice_id = 'luffy' LIMIT 1")
        .bind(uid)
        .first(),
    ]);
    if (Number(raidRow?.wins_count || 0) >= 1) return true;
    if (String(bossRedemption?.code_hash || '').startsWith('boss_luffy_win_')) return true;
    return false;
  }

  async function getGemWalletStatus(userId, envLike = {}, nowMs = Date.now()) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const userRow = await d1.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(uid).first();
    if (!userRow || isRevokedTestAccountId(userRow.id)) {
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

    const nowIso = new Date(nowMs).toISOString();
    await ensureUserGemWalletRow(uid, nowIso);
    await ensurePreviousMonthsSettledOnce(nowMs);
    const luffyWon = await hasLuffyBossVictoryInDb(uid);

    // Auto-credit retroactive / newly reached one-time milestones ONLY for identified accounts (anti-guest farming)
    if (curriculumInfo.isFullCompleted) {
      await awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:campaign_full:${uid}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
        nowMs,
      });
    }
    if (luffyWon) {
      await awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:luffy_win:${uid}`,
        kind: 'luffy_win',
        deltaGems: LUFFY_WIN_REWARD_GEMS,
        noteVi: 'Chiến thắng Boss Tiến Hóa Luffy (+5 Gems)',
        nowMs,
      });
    }

    const [walletRow, txOut, claimedOut, chestOut, ownedThemesOut] = await Promise.all([
      d1.prepare('SELECT * FROM gem_wallets WHERE user_id = ? LIMIT 1').bind(uid).first(),
      d1
        .prepare(
          'SELECT id, kind, delta_gems, balance_after, note_vi, created_at FROM gem_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 12',
        )
        .bind(uid)
        .all(),
      d1
        .prepare(
          "SELECT idempotency_key, delta_gems FROM gem_transactions WHERE user_id = ? AND idempotency_key IN (?, ?, ?)",
        )
        .bind(
          uid,
          `milestone:campaign_full:${uid}`,
          `milestone:luffy_win:${uid}`,
          `milestone:newyear_lixi_2027:${uid}`,
        )
        .all(),
      d1
        .prepare(
          `SELECT h.id, h.voice_id, h.outcome_type, h.gift_code, h.spent_gems, h.created_at,
                  r.user_id AS redeemed_user_id, r.redeemed_at
             FROM voice_chest_history h
             LEFT JOIN voice_pack_redemptions r ON r.code_hash = h.code_hash
            WHERE h.user_id = ?
            ORDER BY CASE WHEN h.outcome_type = 'duplicate_code' AND r.user_id IS NULL THEN 0 ELSE 1 END ASC, h.id DESC
            LIMIT 30`,
        )
        .bind(uid)
        .all(),
      d1
        .prepare(
          'SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? ORDER BY purchased_at ASC',
        )
        .bind(uid)
        .all(),
    ]);

    const vaultSecret = String(envLike?.VOICE_GRANT_HMAC_SECRET || '').trim();
    const hasValidVaultSecret = vaultSecret.length >= MIN_GIFT_VAULT_SECRET_LENGTH;
    const resolvedChestHistory = await Promise.all(
      (chestOut?.results || []).map(async (row) => {
        if (row?.outcome_type !== 'duplicate_code' || !row?.gift_code) {
          return mapVoiceChestHistoryRow(row, null);
        }
        const rawStored = String(row.gift_code || '').trim();
        if (rawStored && !rawStored.startsWith('enc:v1:') && hasValidVaultSecret) {
          const newlyEnc = await encryptGiftCodeForStorage(rawStored, vaultSecret);
          if (newlyEnc.startsWith('enc:v1:')) {
            await d1
              .prepare('UPDATE voice_chest_history SET gift_code = ? WHERE id = ?')
              .bind(newlyEnc, row.id)
              .run();
          }
        }
        const decrypted = await decryptStoredGiftCode(rawStored, vaultSecret);
        const visibleCode = row?.redeemed_user_id
          ? maskRedeemedGiftCode(decrypted || '')
          : decrypted;
        return mapVoiceChestHistoryRow(row, visibleCode);
      }),
    );

    const claimedRowsList = claimedOut?.results || [];
    const claimedKeys = new Set(claimedRowsList.map((r) => String(r.idempotency_key)));
    const lixiClaimedRow = claimedRowsList.find(
      (r) => String(r.idempotency_key) === `milestone:newyear_lixi_2027:${uid}`,
    );
    const lixiClaimedGems =
      lixiClaimedRow && Number(lixiClaimedRow.delta_gems) > 0
        ? Number(lixiClaimedRow.delta_gems)
        : null;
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
      recentTransactions: (txOut?.results || []).map((t) => ({
        id: Number(t.id),
        kind: String(t.kind),
        deltaGems: Number(t.delta_gems),
        balanceAfter: Number(t.balance_after),
        noteVi: String(t.note_vi || ''),
        createdAt: String(t.created_at),
      })),
      chestHistory: resolvedChestHistory,
      ownedPieceThemes: (ownedThemesOut?.results || [])
        .map((r) => String(r?.theme_id || '').trim().toLowerCase())
        .filter((id) => Boolean(getShopPieceThemeSpec(id))),
      donate: buildSepayDonateClientConfig(envLike, userRow.public_code),
    };
  }

  async function getOwnedPieceThemes(userId) {
    await ensureReady();
    const uid = String(userId || '').trim();
    if (!uid) return [];
    const out = await d1
      .prepare('SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? ORDER BY purchased_at ASC')
      .bind(uid)
      .all();
    return (out?.results || [])
      .map((r) => String(r?.theme_id || '').trim().toLowerCase())
      .filter((id) => Boolean(getShopPieceThemeSpec(id)));
  }

  async function purchasePieceTheme(userId, rawThemeId, envLike = {}, nowMs = Date.now()) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const userRow = await d1
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(uid)
      .first();
    if (!userRow || isRevokedTestAccountId(userRow.id)) {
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
    await ensureUserGemWalletRow(uid, nowIso);

    const existing = await d1
      .prepare('SELECT theme_id FROM user_owned_piece_themes WHERE user_id = ? AND theme_id = ? LIMIT 1')
      .bind(uid, spec.themeId)
      .first();
    if (existing) {
      const status = await getGemWalletStatus(uid, envLike, nowMs);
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

    const walletBefore = await d1
      .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
      .bind(uid)
      .first();
    const curBal = Number(walletBefore?.balance || 0);
    if (curBal < spec.costGems) {
      const err = new Error(
        `Số dư hiện tại của bạn là ${curBal} Gems — cần đủ ${spec.costGems} Gems để mua giao diện ${spec.nameVi}.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const idemKey = `shop_piece:${uid}:${spec.themeId}`;
    const txNoteVi = `Mua giao diện quân cờ ${spec.nameVi} (-${spec.costGems} Gems)`;

    const deductStmt = d1
      .prepare(
        'UPDATE gem_wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
      )
      .bind(spec.costGems, nowIso, uid, spec.costGems);

    const ownStmt = d1
      .prepare(
        `INSERT INTO user_owned_piece_themes (user_id, theme_id, spent_gems, purchased_at)
         SELECT ?, ?, ?, ?
         WHERE changes() > 0`,
      )
      .bind(uid, spec.themeId, spec.costGems, nowIso);

    const txStmt = d1
      .prepare(
        `INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
         SELECT ?, ?, 'shop_piece_theme', ?, (SELECT balance FROM gem_wallets WHERE user_id = ?), ?, ?
         WHERE changes() > 0`,
      )
      .bind(uid, idemKey, -spec.costGems, uid, txNoteVi, nowIso);

    let batchRes;
    try {
      batchRes = await d1.batch([deductStmt, ownStmt, txStmt]);
    } catch (batchErr) {
      if (String(batchErr?.message || batchErr).toUpperCase().includes('UNIQUE')) {
        const status = await getGemWalletStatus(uid, envLike, nowMs);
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
      throw batchErr;
    }

    if (Number(batchRes?.[0]?.meta?.changes ?? 0) !== 1) {
      const latestW = await d1
        .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
        .bind(uid)
        .first();
      const err = new Error(
        `Số dư hiện tại của bạn là ${Number(latestW?.balance || 0)} Gems — cần đủ ${spec.costGems} Gems để mua giao diện ${spec.nameVi}.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const status = await getGemWalletStatus(uid, envLike, nowMs);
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

  async function claimDailyGemCheckin(userId, envLike = {}, nowMs = Date.now()) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const userRow = await d1
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(uid)
      .first();
    if (!userRow || isRevokedTestAccountId(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const todayVn = getVietnamDateYmd(nowMs);
    await ensureUserGemWalletRow(uid, new Date(nowMs).toISOString());
    const walletRow = await d1
      .prepare('SELECT last_checkin_date_vn, checkin_streak FROM gem_wallets WHERE user_id = ? LIMIT 1')
      .bind(uid)
      .first();

    const prevDate = walletRow?.last_checkin_date_vn ? String(walletRow.last_checkin_date_vn) : null;
    if (prevDate === todayVn) {
      const status = await getGemWalletStatus(uid, envLike, nowMs);
      return {
        newlyClaimed: false,
        addedGems: 0,
        messageVi: 'Hôm nay bạn đã điểm danh nhận Gem rồi! Hẹn gặp lại vào ngày mai nhé.',
        status,
      };
    }

    const diff = prevDate ? diffYmdDays(prevDate, todayVn) : 999;
    const nextStreak = diff === 1 ? Math.max(1, Number(walletRow?.checkin_streak || 0) + 1) : 1;

    const awarded = await awardGemsIdempotent({
      userId: uid,
      idempotencyKey: `checkin:${uid}:${todayVn}`,
      kind: 'daily_checkin',
      deltaGems: DAILY_CHECKIN_REWARD_GEMS,
      noteVi: `Điểm danh ngày ${todayVn} · Chuỗi ${nextStreak} ngày (+1 Gem)`,
      checkinUpdate: { todayVn, nextStreak },
      nowMs,
    });

    const status = await getGemWalletStatus(uid, envLike, nowMs);
    return {
      newlyClaimed: awarded.newlyCredited,
      addedGems: awarded.addedGems,
      messageVi: awarded.newlyCredited
        ? `Điểm danh thành công! Bạn nhận được +${DAILY_CHECKIN_REWARD_GEMS} Gem (Chuỗi ${nextStreak} ngày).`
        : 'Hôm nay bạn đã điểm danh nhận Gem rồi!',
      status,
    };
  }

  async function claimGemMilestone(
    userId,
    milestoneKey,
    envLike = {},
    nowMs = Date.now(),
    randomFloatOrOptions = undefined,
    maybeOptions = undefined,
  ) {
    await ensureReady();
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
    const userRow = await d1.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(uid).first();
    if (!userRow || isRevokedTestAccountId(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const key = String(milestoneKey || '').trim();
    if (key === 'campaign_full') {
      const profile = rowToUserProfile(userRow);
      const curInfo = evaluateCurriculumCompletion(profile);
      if (!curInfo.isFullCompleted) {
        const err = new Error(
          `Bạn cần hoàn thành đủ ${curInfo.totalTiles} ải Học Vượt Ải (hiện đạt ${curInfo.completedTiles}/${curInfo.totalTiles}) để nhận +5 Gems.`,
        );
        err.statusCode = 400;
        throw err;
      }
      const out = await awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:campaign_full:${uid}`,
        kind: 'campaign_full',
        deltaGems: CAMPAIGN_FULL_REWARD_GEMS,
        noteVi: 'Hoàn tất trọn bộ 64 ải Học Vượt Ải (+5 Gems)',
        nowMs,
      });
      const status = await getGemWalletStatus(uid, envLike, nowMs);
      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? 'Chúc mừng hoàn tất toàn bộ Học Vượt Ải! Bạn nhận được +5 Gems!'
          : 'Phần thưởng hoàn tất Học Vượt Ải đã được cộng vào ví Gem của bạn trước đó.',
        status,
      };
    }

    if (key === 'luffy_win') {
      const won = await hasLuffyBossVictoryInDb(uid);
      if (!won) {
        const err = new Error('Bạn cần đánh thắng Boss Tiến Hóa Luffy để nhận +5 Gems.');
        err.statusCode = 400;
        throw err;
      }
      const out = await awardGemsIdempotent({
        userId: uid,
        idempotencyKey: `milestone:luffy_win:${uid}`,
        kind: 'luffy_win',
        deltaGems: LUFFY_WIN_REWARD_GEMS,
        noteVi: 'Chiến thắng Boss Tiến Hóa Luffy (+5 Gems)',
        nowMs,
      });
      const status = await getGemWalletStatus(uid, envLike, nowMs);
      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? 'Tuyệt đỉnh! Bạn nhận được +5 Gems chiến thắng Boss Luffy!'
          : 'Phần thưởng hạ Boss Luffy đã được cộng vào ví Gem của bạn trước đó.',
        status,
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
      const existingMilestoneTx = await d1
        .prepare(
          'SELECT delta_gems FROM gem_transactions WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
        )
        .bind(uid, idemKey)
        .first();
      if (existingMilestoneTx) {
        const status = await getGemWalletStatus(uid, envLike, nowMs);
        return {
          newlyClaimed: false,
          addedGems: 0,
          messageVi: 'Bạn đã mở và nhận Lì Xì Khai Xuân 01/01/2027 trước đó rồi!',
          status,
        };
      }

      const lixiIpBucketKey = ipHash ? `lixi_2027_ip:${ipHash}` : '';
      if (lixiIpBucketKey) {
        try {
          await checkDistributedRateLimit(lixiIpBucketKey, 2, 48 * 3600_000, { nowMs });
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
        out = await awardGemsIdempotent({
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
            await d1
              .prepare(
                'UPDATE rate_limit_buckets SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END WHERE bucket_key = ?',
              )
              .bind(lixiIpBucketKey)
              .run();
          } catch {
            // ignore rollback error
          }
        }
        throw awardErr;
      }

      if (!out.newlyCredited && lixiIpBucketKey) {
        try {
          await d1
            .prepare(
              'UPDATE rate_limit_buckets SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END WHERE bucket_key = ?',
            )
            .bind(lixiIpBucketKey)
            .run();
        } catch {
          // ignore
        }
      }

      const status = await getGemWalletStatus(uid, envLike, nowMs);
      return {
        newlyClaimed: out.newlyCredited,
        addedGems: out.addedGems,
        messageVi: out.newlyCredited
          ? `Chúc Mừng Năm Mới 2027! Bạn bốc trúng +${out.addedGems} Gems Lì Xì Khai Xuân!`
          : 'Bạn đã mở và nhận Lì Xì Khai Xuân 01/01/2027 trước đó rồi!',
        status,
      };
    }

    const err = new Error('Mốc phần thưởng không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  async function isValidChestGiftCodeHash(codeHash, voiceId) {
    await ensureReady();
    const hash = String(codeHash || '').trim().toLowerCase();
    const vid = String(voiceId || '').trim();
    if (hash.length !== 64 || !vid) return false;
    const row = await d1
      .prepare(
        "SELECT 1 AS ok FROM voice_chest_history WHERE code_hash = ? AND voice_id = ? AND outcome_type = 'duplicate_code' LIMIT 1",
      )
      .bind(hash, vid)
      .first();
    return Boolean(row);
  }

  async function openVoiceChest(
    userId,
    envLike = {},
    nowMs = Date.now(),
    randomFloatFn = undefined,
  ) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const userRow = await d1
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(uid)
      .first();
    if (!userRow || isRevokedTestAccountId(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const nowIso = new Date(nowMs).toISOString();
    await ensureUserGemWalletRow(uid, nowIso);

    const [walletBefore, existingUnlocks] = await Promise.all([
      d1
        .prepare('SELECT balance, total_donated_vnd FROM gem_wallets WHERE user_id = ? LIMIT 1')
        .bind(uid)
        .first(),
      getVoiceUnlocksForUser(uid),
    ]);

    const curBal = Number(walletBefore?.balance || 0);
    if (curBal < VOICE_CHEST_COST_GEMS) {
      const err = new Error(
        `Số dư hiện tại của bạn là ${curBal} Gems — cần đủ ${VOICE_CHEST_COST_GEMS} Gems để mở Rương Giọng Đọc.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const isVerifiedDonor = Number(walletBefore?.total_donated_vnd || 0) >= SEPAY_MIN_DONATE_VND;
    const ownedSet = new Set(existingUnlocks.map((u) => u.voiceId));
    let winner = pickRandomVoiceFromChest([...ownedSet], randomFloatFn);

    // Anti-multi-account gift-code farming (`HIGH-01`):
    // Only verified donors (`total_donated_vnd >= 10,000`) can mint transferable duplicate gift codes;
    // free-Gem spins automatically reroll to an unowned chest voice (or preserve Gems if all 5/5 chest voices are owned).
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
      const minted = await generateDynamicVoiceGiftCode(winner.voiceId);
      outcomeType = 'duplicate_code';
      giftCode = minted.giftCode;
      historyCodeHash = minted.codeHash;
      encryptedGiftCode = await encryptGiftCodeForStorage(
        minted.giftCode,
        envLike?.VOICE_GRANT_HMAC_SECRET || '',
      );
    }

    const idemKey = `chest_open:${uid}:${winner.voiceId}:${nowMs}_${randomHex(4)}`;
    const txNoteVi =
      outcomeType === 'duplicate_code'
        ? `Mở Rương Giọng Đọc (-${VOICE_CHEST_COST_GEMS} Gems) → Trùng ${winner.nameVi} (Nhận Mã Code)`
        : `Mở Rương Giọng Đọc (-${VOICE_CHEST_COST_GEMS} Gems) → Mở khóa ${winner.nameVi}`;

    // Single atomic `d1.batch` (`HIGH-03`): balance deduction + unlock/history + ledger commit or roll back together!
    const deductStmt = d1
      .prepare(
        'UPDATE gem_wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
      )
      .bind(VOICE_CHEST_COST_GEMS, nowIso, uid, VOICE_CHEST_COST_GEMS);

    const histStmt = d1
      .prepare(
        `INSERT INTO voice_chest_history (user_id, voice_id, outcome_type, gift_code, code_hash, spent_gems, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?
         WHERE changes() > 0`,
      )
      .bind(
        uid,
        winner.voiceId,
        outcomeType,
        encryptedGiftCode,
        historyCodeHash,
        VOICE_CHEST_COST_GEMS,
        nowIso,
      );

    const txStmt = d1
      .prepare(
        `INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
         SELECT ?, ?, 'voice_chest_open', ?, (SELECT balance FROM gem_wallets WHERE user_id = ?), ?, ?
         WHERE changes() > 0`,
      )
      .bind(uid, idemKey, -VOICE_CHEST_COST_GEMS, uid, txNoteVi, nowIso);

    const stmts =
      outcomeType === 'unlocked'
        ? [
            deductStmt,
            d1
              .prepare(
                `INSERT INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at)
                 SELECT ?, ?, ?, ?
                 WHERE changes() > 0`,
              )
              .bind(`gem_chest_${uid}_${winner.voiceId}`.slice(0, 64), winner.voiceId, uid, nowIso),
            histStmt,
            txStmt,
          ]
        : [deductStmt, histStmt, txStmt];

    let batchRes;
    try {
      batchRes = await d1.batch(stmts);
    } catch (batchErr) {
      if (String(batchErr?.message || batchErr).toUpperCase().includes('UNIQUE')) {
        const err = new Error(
          'Phiên mở rương bị trùng thao tác đồng thời — hệ thống giữ nguyên số Gem của bạn.',
        );
        err.statusCode = 409;
        throw err;
      }
      throw batchErr;
    }

    if (Number(batchRes?.[0]?.meta?.changes ?? 0) !== 1) {
      const latestW = await d1
        .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
        .bind(uid)
        .first();
      const err = new Error(
        `Số dư hiện tại của bạn là ${Number(latestW?.balance || 0)} Gems — cần đủ ${VOICE_CHEST_COST_GEMS} Gems để mở Rương Giọng Đọc.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const histIdx = outcomeType === 'unlocked' ? 2 : 1;
    const chestHistoryId = Number(batchRes?.[histIdx]?.meta?.last_row_id || 0);

    const [updatedUnlocks, status] = await Promise.all([
      getVoiceUnlocksForUser(uid),
      getGemWalletStatus(uid, envLike, nowMs),
    ]);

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

  async function processSepayWebhook(payload = {}, envOrNowMs = {}, maybeNowMs = undefined) {
    await ensureReady();
    const envLike =
      typeof envOrNowMs === 'number' || envOrNowMs === null || envOrNowMs === undefined
        ? {}
        : envOrNowMs;
    const nowMs =
      typeof envOrNowMs === 'number'
        ? envOrNowMs
        : typeof maybeNowMs === 'number'
          ? maybeNowMs
          : Date.now();

    // Fail-closed 503 if beneficiary account `SEPAY_ACCOUNT_NUMBER` is not configured (`HIGH-02`)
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

    // Cross-channel replay guard (`CRITICAL-01`): prevent double-dipping with `/api/ext/webhook/sepay`
    const crossLock = await d1
      .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
      .bind(canonicalTxKey)
      .first();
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

    const existingLog = await d1
      .prepare('SELECT status, gems_awarded, matched_user_id FROM sepay_webhook_logs WHERE sepay_tx_id = ? LIMIT 1')
      .bind(rawTxId)
      .first();
    // Allow reprocessing ONLY when prior attempt was `unmatched_user` (`HIGH-02`)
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

    // Beneficiary bank account verification (`HIGH-02` & `MEDIUM-05b`) BEFORE `transferType !== 'in'` (0 DB writes on mismatch!)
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
      await d1
        .prepare(
          `INSERT OR IGNORE INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, 'ignored_out', ?)`,
        )
        .bind(rawTxId, gateway, transactionDate, accountNumber, transferType || 'out', transferAmount, referenceCode, content, nowIso)
        .run();
      return { success: true, duplicate: false, status: 'ignored_out', gemsAwarded: 0 };
    }

    // Dual-prefix memo rejection (`CRITICAL-01`)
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

    // Ignore Chrome Extension VIP transfers sharing the same SePay VA (`DUCKxxxxxx`) so they don't pollute `sepay_webhook_logs`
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
    let targetUser = null;
    if (extractedPublicCode) {
      targetUser = await d1
        .prepare('SELECT id, public_code FROM users WHERE public_code = ? COLLATE NOCASE LIMIT 1')
        .bind(extractedPublicCode)
        .first();
    }

    if (!targetUser) {
      await d1
        .prepare(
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
        )
        .bind(rawTxId, gateway, transactionDate, accountNumber, transferAmount, referenceCode, content, extractedPublicCode, nowIso)
        .run();
      return { success: true, duplicate: false, status: 'unmatched_user', gemsAwarded: 0 };
    }

    const gemsToAward = computeDonateGemsFromVnd(transferAmount);
    if (gemsToAward <= 0) {
      await d1
        .prepare(
          `INSERT INTO sepay_webhook_logs (sepay_tx_id, gateway, transaction_date, account_number, transfer_type, transfer_amount, reference_code, content, matched_user_id, matched_public_code, gems_awarded, status, created_at)
           VALUES (?, ?, ?, ?, 'in', ?, ?, ?, ?, ?, 0, 'below_minimum', ?)
           ON CONFLICT(sepay_tx_id) DO UPDATE SET
             matched_user_id = excluded.matched_user_id,
             matched_public_code = excluded.matched_public_code,
             status = 'below_minimum',
             created_at = excluded.created_at
           WHERE sepay_webhook_logs.status = 'unmatched_user'`,
        )
        .bind(rawTxId, gateway, transactionDate, accountNumber, transferAmount, referenceCode, content, targetUser.id, targetUser.public_code, nowIso)
        .run();
      return {
        success: true,
        duplicate: false,
        status: 'below_minimum',
        gemsAwarded: 0,
        userId: targetUser.id,
      };
    }

    await ensureUserGemWalletRow(targetUser.id, nowIso);
    const vndFormatted = transferAmount.toLocaleString('vi-VN');
    const idemKey = `sepay:tx:${rawTxId}`;
    const noteVi = `Tri ân ủng hộ ${vndFormatted}đ qua SePay (+${gemsToAward} Gems)`;

    // Atomic `d1.batch` (`CRITICAL-01` + `HIGH-03`): cross-channel lock + webhook log + ledger + wallet credit!
    const lockStmt = d1
      .prepare(
        `INSERT INTO sepay_processed_tx (sepay_tx_id, channel, created_at_ms)
         VALUES (?, 'gem_donate', ?)`,
      )
      .bind(canonicalTxKey, nowMs);

    const logStmt = d1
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
      .bind(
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

    const txStmt = d1
      .prepare(
        `INSERT INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
         SELECT ?, ?, 'sepay_donate', ?, COALESCE((SELECT balance FROM gem_wallets WHERE user_id = ?), 0) + ?, ?, ?
         WHERE changes() > 0`,
      )
      .bind(targetUser.id, idemKey, gemsToAward, targetUser.id, gemsToAward, noteVi, nowIso);

    const walletStmt = d1
      .prepare(
        `UPDATE gem_wallets
            SET balance = balance + ?,
                total_earned = total_earned + ?,
                total_donated_vnd = total_donated_vnd + ?,
                updated_at = ?
          WHERE user_id = ? AND changes() > 0`,
      )
      .bind(gemsToAward, gemsToAward, transferAmount, nowIso, targetUser.id);

    let batchRes;
    try {
      batchRes = await d1.batch([lockStmt, logStmt, txStmt, walletStmt]);
    } catch (batchErr) {
      if (String(batchErr?.message || batchErr).toUpperCase().includes('UNIQUE')) {
        const afterCross = await d1
          .prepare('SELECT channel FROM sepay_processed_tx WHERE sepay_tx_id = ? LIMIT 1')
          .bind(canonicalTxKey)
          .first();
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
      throw batchErr;
    }

    const logChanges = Number(batchRes?.[1]?.meta?.changes ?? 0);
    const updatedWallet = await d1
      .prepare('SELECT balance FROM gem_wallets WHERE user_id = ? LIMIT 1')
      .bind(targetUser.id)
      .first();
    const nextBalance = Number(updatedWallet?.balance || 0);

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
  }

  async function startAuthoritativePuzzleRun(userId, { mode, secret } = {}, nowMs = Date.now()) {
    await ensureReady();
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

    const ticket = await createPuzzleRunToken({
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

    const nonceParts = String(ticket.runToken || '').split('.');
    const nonce = nonceParts.length === 5 ? nonceParts[3] : randomHex(8);
    const runId = `prun_${nonce}_${randomHex(6)}`;
    const deck = buildAuthoritativeProgressiveWaveDeck(1);
    const startedMs = ticket.issuedAtMs;

    await d1
      .prepare(
        `INSERT INTO puzzle_active_runs (
           run_id, user_id, mode, nonce, started_at_ms, last_action_at_ms, deck_json,
           cursor_idx, step_idx, score, lives_left, skip_used, wrong_count, wave_num, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, 0, 3, 0, 0, 1, 'active')`,
      )
      .bind(runId, uid, cleanMode, nonce, startedMs, startedMs, JSON.stringify(deck))
      .run();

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

  async function playAuthoritativePuzzleMove(
    userId,
    { runId, moveUci, action } = {},
    nowMs = Date.now(),
  ) {
    await ensureReady();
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

    const row = await d1
      .prepare('SELECT * FROM puzzle_active_runs WHERE run_id = ? AND user_id = ? LIMIT 1')
      .bind(cleanRunId, uid)
      .first();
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
      const expUpd = await d1
        .prepare(
          "UPDATE puzzle_active_runs SET status = 'finished', last_action_at_ms = ? WHERE run_id = ? AND status = 'active'",
        )
        .bind(curNowMs, cleanRunId)
        .run();
      let recordedResult = null;
      if (Number(expUpd?.meta?.changes ?? 0) === 1) {
        recordedResult = await recordVerifiedPuzzleRun(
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
      const finUpd = await d1
        .prepare(
          "UPDATE puzzle_active_runs SET status = 'finished', last_action_at_ms = ? WHERE run_id = ? AND status = 'active'",
        )
        .bind(curNowMs, cleanRunId)
        .run();
      let recordedResult = null;
      if (Number(finUpd?.meta?.changes ?? 0) === 1) {
        recordedResult = await recordVerifiedPuzzleRun(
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
      const skipUpd = await d1
        .prepare(
          `UPDATE puzzle_active_runs
              SET skip_used = 1,
                  cursor_idx = ?,
                  step_idx = 1,
                  wave_num = ?,
                  deck_json = ?
            WHERE run_id = ? AND status = 'active' AND skip_used = 0`,
        )
        .bind(adv.nextCursor, adv.nextWave, JSON.stringify(adv.nextDeck), cleanRunId)
        .run();
      if (Number(skipUpd?.meta?.changes ?? 0) !== 1) {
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
        const overUpd = await d1
          .prepare(
            `UPDATE puzzle_active_runs
                SET status = 'finished',
                    lives_left = 0,
                    wrong_count = wrong_count + 1,
                    last_action_at_ms = ?
              WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = ?`,
          )
          .bind(curNowMs, cleanRunId, curCursorIdx, curStepIdx)
          .run();
        if (Number(overUpd?.meta?.changes ?? 0) !== 1) {
          const err = new Error('Xung đột đồng bộ nước đi giải bài. Vui lòng thử lại.');
          err.statusCode = 409;
          throw err;
        }
        const recordedResult = await recordVerifiedPuzzleRun(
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
      const wrongUpd = await d1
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
        .bind(
          adv.nextCursor,
          nextLives,
          adv.nextWave,
          JSON.stringify(adv.nextDeck),
          curNowMs,
          cleanRunId,
          curCursorIdx,
          curStepIdx,
        )
        .run();
      if (Number(wrongUpd?.meta?.changes ?? 0) !== 1) {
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
      const stepUpd = await d1
        .prepare(
          `UPDATE puzzle_active_runs
              SET step_idx = 2,
                  last_action_at_ms = ?
            WHERE run_id = ? AND status = 'active' AND cursor_idx = ? AND step_idx = 1`,
        )
        .bind(curNowMs, cleanRunId, curCursorIdx)
        .run();
      if (Number(stepUpd?.meta?.changes ?? 0) !== 1) {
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
    const solveUpd = await d1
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
      .bind(
        nextScore,
        adv.nextCursor,
        adv.nextWave,
        JSON.stringify(adv.nextDeck),
        curNowMs,
        cleanRunId,
        curCursorIdx,
        curStepIdx,
      )
      .run();
    if (Number(solveUpd?.meta?.changes ?? 0) !== 1) {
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

  async function recordVerifiedPuzzleRun(userId, verifiedRun, nowMs = Date.now()) {
    await ensureReady();
    const uid = String(userId || '').trim();
    const userRow = await d1
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(uid)
      .first();
    if (!userRow || isRevokedTestAccountId(userRow.id) || SEEDED_USER_IDS.has(userRow.id)) {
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

    const nonceInsertStmt = d1
      .prepare('INSERT INTO puzzle_run_nonces (nonce, user_id, created_at_ms) VALUES (?, ?, ?)')
      .bind(nonce, uid, Math.floor(nowMs));
    const nonceCleanupStmt = d1
      .prepare('DELETE FROM puzzle_run_nonces WHERE created_at_ms < ?')
      .bind(Math.floor(nowMs - PUZZLE_NONCE_RETENTION_MS));

    const runMode = String(verifiedRun?.mode || '');
    if (verifiedCount <= 0 || (runMode !== 'blitz_3m' && runMode !== 'survival_3')) {
      try {
        await d1.batch([nonceInsertStmt, nonceCleanupStmt]);
      } catch (nonceErr) {
        if (String(nonceErr?.message || nonceErr).toUpperCase().includes('UNIQUE')) {
          const err = new Error('Kết quả lượt giải bài này đã được ghi nhận trước đó.');
          err.statusCode = 409;
          throw err;
        }
        throw nonceErr;
      }
      if (verifiedCount <= 0) {
        return {
          recorded: false,
          reason: 'zero_solves',
          verifiedCount: 0,
          blitzScore: 0,
          survivalScore: 0,
        };
      }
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

    const upsertSql = `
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
    `;

    try {
      await d1.batch([
        nonceInsertStmt,
        nonceCleanupStmt,
        d1
          .prepare(upsertSql)
          .bind(
            uid,
            'month',
            monthKey,
            verifiedCount,
            blitzScore,
            survivalScore,
            nowIso,
            initialBlitzAt,
            initialSurvivalAt,
          ),
      ]);
    } catch (nonceErr) {
      if (String(nonceErr?.message || nonceErr).toUpperCase().includes('UNIQUE')) {
        const err = new Error('Kết quả lượt giải bài này đã được ghi nhận trước đó.');
        err.statusCode = 409;
        throw err;
      }
      throw nonceErr;
    }

    runtimeCache.publicLeaderboardCache.clear();
    return {
      recorded: true,
      verifiedCount,
      blitzScore,
      survivalScore,
    };
  }

  async function settleCompletedPuzzlePeriods(nowMs = Date.now()) {
    await ensureReady();
    const { monthKey: curMonthKey } = getVietnamLeaderboardPeriods(nowMs);
    const nowIso = new Date(nowMs).toISOString();

    for (const metric of ['blitz_3m', 'survival_3']) {
      const scoreCol = metric === 'survival_3' ? 's.best_survival' : 's.best_blitz';
      const tieCol = metric === 'survival_3' ? 's.best_blitz' : 's.best_survival';
      const bestAtExpr =
        metric === 'survival_3'
          ? 'COALESCE(s.best_survival_at, s.updated_at)'
          : 'COALESCE(s.best_blitz_at, s.updated_at)';

      const unsettledRes = await d1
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
        .bind(metric, MONTHLY_REWARD_START_KEY, curMonthKey)
        .all();

      const pendingPeriods = unsettledRes?.results || [];
      for (const item of pendingPeriods) {
        const pType = String(item.period_type || '');
        const pKey = String(item.period_key || '');
        if (!pType || !pKey) continue;

        const maxRank = pType === 'day' ? 3 : 10;
        const winnersRes = await d1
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
          .bind(pType, pKey, maxRank)
          .all();

        const winners = winnersRes?.results || [];
        const eligibleWinners = [];
        for (let idx = 0; idx < winners.length; idx += 1) {
          const rank = idx + 1;
          const winnerUid = String(winners[idx].user_id || '');
          const spec = getPuzzleRankRewardSpec(pType, pKey, rank);
          if (!winnerUid || !spec || !spec.activeForPeriod) continue;
          if (
            (spec.rewardKind === 'gems' && spec.gemAmount > 0) ||
            spec.rewardKind === 'voice_choice'
          ) {
            eligibleWinners.push({ rank, winnerUid, spec });
          }
        }

        const periodStmts = [
          d1
            .prepare(
              'INSERT OR IGNORE INTO puzzle_period_settlements (period_type, period_key, metric, settled_at, winners_count) VALUES (?, ?, ?, ?, ?)',
            )
            .bind(pType, pKey, metric, nowIso, eligibleWinners.length),
        ];

        for (const { rank, winnerUid, spec } of eligibleWinners) {
          if (spec.rewardKind === 'gems' && spec.gemAmount > 0) {
            const idemKey = `puzzle_lb:${pType}:${pKey}:${metric}:${winnerUid}`;
            const noteVi = formatPuzzleRewardTxNoteVi({
              periodType: pType,
              periodKey: pKey,
              metric,
              rank,
              gemAmount: spec.gemAmount,
            });
            periodStmts.push(
              d1
                .prepare(
                  `INSERT OR IGNORE INTO gem_wallets (user_id, balance, total_earned, total_donated_vnd, checkin_streak, total_checkins, updated_at)
                   VALUES (?, 0, 0, 0, 0, 0, ?)`,
                )
                .bind(winnerUid, nowIso),
              d1
                .prepare(
                  `INSERT OR IGNORE INTO puzzle_reward_grants (
                     period_type, period_key, metric, rank, user_id, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at
                   ) VALUES (?, ?, ?, ?, ?, 'gems', ?, NULL, 'credited', ?, ?)`,
                )
                .bind(pType, pKey, metric, rank, winnerUid, spec.gemAmount, nowIso, nowIso),
              d1
                .prepare(
                  `INSERT OR IGNORE INTO gem_transactions (user_id, idempotency_key, kind, delta_gems, balance_after, note_vi, created_at)
                   VALUES (?, ?, 'puzzle_leaderboard_reward', ?, COALESCE((SELECT balance FROM gem_wallets WHERE user_id = ?), 0) + ?, ?, ?)`,
                )
                .bind(winnerUid, idemKey, spec.gemAmount, winnerUid, spec.gemAmount, noteVi, nowIso),
              d1
                .prepare(
                  `UPDATE gem_wallets
                      SET balance = balance + ?,
                          total_earned = total_earned + ?,
                          updated_at = ?
                    WHERE user_id = ? AND changes() > 0`,
                )
                .bind(spec.gemAmount, spec.gemAmount, nowIso, winnerUid),
            );
          } else if (spec.rewardKind === 'voice_choice') {
            periodStmts.push(
              d1
                .prepare(
                  `INSERT OR IGNORE INTO puzzle_reward_grants (
                     period_type, period_key, metric, rank, user_id, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at
                   ) VALUES (?, ?, ?, ?, ?, 'voice_choice', 0, NULL, 'pending_choice', ?, NULL)`,
                )
                .bind(pType, pKey, metric, rank, winnerUid, nowIso),
            );
          }
        }

        await d1.batch(periodStmts);
      }
    }

    runtimeCache.settledCheckedForMonthKey = curMonthKey;
    runtimeCache.publicLeaderboardCache.clear();
  }

  async function ensurePreviousMonthsSettledOnce(nowMs = Date.now()) {
    const { monthKey: curMonthKey } = getVietnamLeaderboardPeriods(nowMs);
    if (runtimeCache.settledCheckedForMonthKey !== curMonthKey) {
      await settleCompletedPuzzlePeriods(nowMs);
    }
  }

  async function claimPuzzleTop1VoiceReward(
    userId,
    payload = {},
    envLike = {},
    nowMs = Date.now(),
  ) {
    await ensureReady();
    await settleCompletedPuzzlePeriods(nowMs);
    const uid = String(userId || '').trim();
    const grantId = Math.floor(Number(payload?.grantId) || 0);
    const voiceId = String(payload?.voiceId || '').trim().toLowerCase();

    if (!grantId || !isValidPuzzleRewardVoiceId(voiceId)) {
      const err = new Error('Giọng đọc hoặc mã phần thưởng bạn chọn không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    const voiceMeta = getPuzzleVoiceChoiceMeta(voiceId);
    const userRow = await d1
      .prepare('SELECT id, provider, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(uid)
      .first();
    if (!userRow || isRevokedTestAccountId(userRow.id) || SEEDED_USER_IDS.has(userRow.id)) {
      const err = new Error('Không tìm thấy tài khoản người dùng.');
      err.statusCode = 404;
      throw err;
    }
    assertIdentifiedUserForGemEconomy(userRow);

    const grantRow = await d1
      .prepare('SELECT * FROM puzzle_reward_grants WHERE id = ? AND user_id = ? LIMIT 1')
      .bind(grantId, uid)
      .first();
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

    const [existingUnlocks, walletRow] = await Promise.all([
      getVoiceUnlocksForUser(uid),
      d1.prepare('SELECT total_donated_vnd FROM gem_wallets WHERE user_id = ? LIMIT 1').bind(uid).first(),
    ]);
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
      const minted = await generateDynamicVoiceGiftCode(voiceId);
      outcomeType = 'duplicate_code';
      giftCode = minted.giftCode;
      historyCodeHash = minted.codeHash;
      encryptedGiftCode = await encryptGiftCodeForStorage(
        minted.giftCode,
        envLike?.VOICE_GRANT_HMAC_SECRET || '',
      );
    }

    const claimStmt = d1
      .prepare(
        "UPDATE puzzle_reward_grants SET status = 'claimed', chosen_voice_id = ?, claimed_at = ? WHERE id = ? AND user_id = ? AND status = 'pending_choice'",
      )
      .bind(voiceId, nowIso, grantId, uid);

    const histStmt = d1
      .prepare(
        `INSERT INTO voice_chest_history (user_id, voice_id, outcome_type, gift_code, code_hash, spent_gems, created_at)
         SELECT ?, ?, ?, ?, ?, 0, ?
         WHERE changes() > 0`,
      )
      .bind(uid, voiceId, outcomeType, encryptedGiftCode, historyCodeHash, nowIso);

    const stmts =
      outcomeType === 'unlocked'
        ? [
            claimStmt,
            histStmt,
            d1
              .prepare(
                `INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at)
                 SELECT ?, ?, ?, ?
                 WHERE changes() > 0`,
              )
              .bind(`pzl_m1_${grantId}_${uid}`.slice(0, 64), voiceId, uid, nowIso),
          ]
        : [claimStmt, histStmt];

    const batchRes = await d1.batch(stmts);
    if (Number(batchRes?.[0]?.meta?.changes ?? 0) !== 1) {
      const err = new Error('Phần thưởng này đã được nhận ở một phiên khác.');
      err.statusCode = 409;
      throw err;
    }

    const updatedUnlocks = await getVoiceUnlocksForUser(uid);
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
  }

  async function getPuzzleLeaderboard(params = {}, nowMs = Date.now()) {
    await ensureReady();
    await ensurePreviousMonthsSettledOnce(nowMs);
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
    const cached = runtimeCache.publicLeaderboardCache.get(cacheKey);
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
      const [topRowsRes, countRow] = await Promise.all([
        d1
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
          .bind(period, periodKey, limit)
          .all(),
        d1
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
          .bind(period, periodKey)
          .first(),
      ]);

      entriesBase = (topRowsRes?.results || []).map((row, index) => {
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
      runtimeCache.publicLeaderboardCache.set(cacheKey, {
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
      const viewerRow = await d1
        .prepare(
          'SELECT id, public_code, username, display_name, avatar_color, elo_rating, provider, password_hash FROM users WHERE id = ? LIMIT 1',
        )
        .bind(viewerUserId)
        .first();
      viewerSecured = Boolean(
        viewerRow &&
          !isRevokedTestAccountId(viewerRow.id) &&
          !SEEDED_USER_IDS.has(viewerRow.id) &&
          (viewerRow.password_hash ||
            viewerRow.provider === 'password' ||
            viewerRow.provider === 'google'),
      );

      if (viewerSecured) {
        const [pendingRes, recentRes] = await Promise.all([
          d1
            .prepare(
              "SELECT id, period_type, period_key, metric, rank, created_at FROM puzzle_reward_grants WHERE user_id = ? AND reward_kind = 'voice_choice' AND status = 'pending_choice' ORDER BY id DESC LIMIT 5",
            )
            .bind(viewerUserId)
            .all(),
          d1
            .prepare(
              "SELECT id, period_type, period_key, metric, rank, reward_kind, gem_amount, chosen_voice_id, status, created_at, claimed_at FROM puzzle_reward_grants WHERE user_id = ? AND period_type = 'month' ORDER BY id DESC LIMIT 6",
            )
            .bind(viewerUserId)
            .all(),
        ]);

        pendingVoiceRewards = (pendingRes?.results || []).map((r) => ({
          id: Number(r.id),
          periodType: 'month',
          periodKey: String(r.period_key || ''),
          periodDisplayVi: formatPeriodDisplayVi('month', r.period_key),
          metric: String(r.metric) === 'survival_3' ? 'survival_3' : 'blitz_3m',
          rank: Number(r.rank || 1),
          createdAt: String(r.created_at || ''),
        }));

        recentMyRewards = (recentRes?.results || []).map((r) => ({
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
        const myStat = await d1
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
          .bind(viewerUserId, period, periodKey)
          .first();

        const myScore = Number(myStat?.score_value || 0);
        if (myStat && myScore > 0) {
          const myTie = Number(myStat.tie_value || 0);
          const myTie2 = Number(myStat.tie2_value || 0);
          const myUpdated = String(myStat.updated_at || '');
          const myBestAt = String(myStat.best_at_value || myUpdated);
          const myCode = String(viewerRow.public_code || '');
          const aheadRow = await d1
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
            .bind(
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
            )
            .first();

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
    ensureReady,
    registerAccount,
    loginAccount,
    loginOrCreateVerifiedGoogleUser,
    oauthOrQuickLogin,
    changePassword,
    revokeAllSessions,
    syncLocalUser,
    logoutSession,
    getUserBySessionToken,
    getUserById,
    updateUserProfile,
    applyProgressAction,
    searchUsers,
    getFriendshipOverview,
    sendFriendRequest,
    respondFriendRequest,
    recordMatch,
    listMatches,
    checkDistributedRateLimit,
    enforceDailyPasswordAccountQuota,
    purgeTestAndSpamAccountsBatch,
    getVoiceUnlocksForUser,
    getVoiceUnlockForUser,
    redeemVoiceInviteCode,
    grantVoiceFromFormSubmission,
    getLuffyBossStatus,
    startLuffyBossChallenge,
    playLuffyBossMove,
    completeLuffyBossChallenge,
    upgradeGuestToPasswordAccount,
    getGemWalletStatus,
    claimDailyGemCheckin,
    claimGemMilestone,
    isValidChestGiftCodeHash,
    openVoiceChest,
    getOwnedPieceThemes,
    purchasePieceTheme,
    processSepayWebhook,
    startAuthoritativePuzzleRun,
    playAuthoritativePuzzleMove,
    recordVerifiedPuzzleRun,
    settleCompletedPuzzlePeriods,
    claimPuzzleTop1VoiceReward,
    getPuzzleLeaderboard,
  };
}
