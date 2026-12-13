/**
 * Cloudflare D1 (Serverless SQLite) Async Data Layer for DuckChess.
 * 100% Web Standard Runtime (zero node:* imports) — uses Web Crypto PBKDF2-SHA256
 * and indexed D1 JOIN queries to minimize D1 daily row-read quota usage.
 */

export const CONSENT_VERSION_VN = '2026.1-VN';
export const CONSENT_ERROR_VI =
  'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo vệ dữ liệu cá nhân theo quy định pháp luật Việt Nam.';

const AVATAR_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#a855f7', '#ec4899'];
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const VALID_TIERS = new Set(['beginner', 'novice', 'intermediate', 'club', 'advanced']);
const PBKDF2_ITERATIONS = 100_000;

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
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPasswordWebCrypto(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) return false;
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

const bootedBindings = new WeakSet();

export function createCloudflareD1Service(d1) {
  if (!d1 || typeof d1.prepare !== 'function') {
    throw new Error('Chưa gắn Cloudflare D1 database binding (env.DB).');
  }

  async function ensureReady() {
    if (bootedBindings.has(d1)) return;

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
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`),
      d1.prepare(
        `CREATE INDEX IF NOT EXISTS idx_matches_user_played ON matches(user_id, played_at DESC)`,
      ),
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id)`),
      d1.prepare(`CREATE INDEX IF NOT EXISTS idx_friendships_addr ON friendships(addressee_id)`),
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

  async function createSession(userId) {
    const token = randomHex(32);
    await d1
      .prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)')
      .bind(token, userId, new Date().toISOString())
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
    if (password.length < 6) throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
    const displayName = String(payload.displayName ?? '').trim() || username;

    const dup = await d1
      .prepare('SELECT 1 AS ok FROM users WHERE username = ? LIMIT 1')
      .bind(username)
      .first();
    if (dup) {
      throw new Error('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên đăng nhập khác.');
    }

    const id = `user_${Date.now()}_${randomHex(3)}`;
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
      .trim();
    const password = String(payload.password ?? '');
    if (!rawId || !password) {
      throw new Error('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
    }
    const row = await d1
      .prepare('SELECT * FROM users WHERE username = ? OR public_code = ? LIMIT 1')
      .bind(rawId, rawId)
      .first();
    if (!row || !row.password_hash || !(await verifyPasswordWebCrypto(password, row.password_hash))) {
      throw new Error('Tài khoản hoặc mật khẩu không chính xác.');
    }
    const token = await createSession(row.id);
    return { token, user: rowToUserProfile(row) };
  }

  async function oauthOrQuickLogin(payload = {}) {
    await ensureReady();
    const provider = ['google', 'facebook', 'quick', 'guest'].includes(payload.provider)
      ? payload.provider
      : 'quick';
    if (payload.existingUserId) {
      const existing = await d1
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .bind(String(payload.existingUserId))
        .first();
      if (existing) {
        const token = await createSession(existing.id);
        return { token, user: rowToUserProfile(existing) };
      }
    }
    assertLegalConsent(payload);
    const defaultName =
      provider === 'google'
        ? 'Học viên Google'
        : provider === 'facebook'
          ? 'Học viên Facebook'
          : provider === 'guest'
            ? 'Khách Trải Nghiệm'
            : 'Kỳ Thủ Mới';
    const displayName = String(payload.displayName ?? '').trim() || defaultName;
    const id = `${provider}_${Date.now()}_${randomHex(3)}`;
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

  async function logoutSession(token) {
    await ensureReady();
    if (token) {
      await d1.prepare('DELETE FROM sessions WHERE token = ?').bind(String(token)).run();
    }
    return { ok: true };
  }

  async function getUserBySessionToken(token) {
    await ensureReady();
    if (!token) return null;
    const row = await d1
      .prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? LIMIT 1')
      .bind(String(token))
      .first();
    return row ? rowToUserProfile(row) : null;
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

    let nextUsername = cur.username;
    if (patch.username !== undefined && String(patch.username).trim() !== '') {
      const cand = normalizeAndValidateUsername(patch.username);
      if (cand !== cur.username.toLowerCase()) {
        const used = await d1
          .prepare('SELECT 1 AS ok FROM users WHERE username = ? AND id != ? LIMIT 1')
          .bind(cand, row.id)
          .first();
        if (used) throw new Error('Tên đăng nhập này đã có người sử dụng.');
        nextUsername = cand;
      }
    }

    const nextDisplayName =
      patch.displayName !== undefined
        ? String(patch.displayName).trim() || cur.displayName
        : cur.displayName;
    const nextBio =
      patch.bio !== undefined ? String(patch.bio).trim().slice(0, 240) : cur.bio;
    const nextElo = Number.isFinite(patch.eloRating)
      ? Math.max(100, Math.round(patch.eloRating))
      : cur.eloRating;
    const nextTier = VALID_TIERS.has(patch.tier) ? patch.tier : tierForElo(nextElo);
    const nextXp = Number.isFinite(patch.xp) ? Math.max(0, Math.round(patch.xp)) : cur.xp;
    const nextStreak = Number.isFinite(patch.streak)
      ? Math.max(0, Math.round(patch.streak))
      : cur.streak;
    const nextLicenseKey =
      patch.licenseKey !== undefined
        ? patch.licenseKey
          ? String(patch.licenseKey)
          : null
        : cur.licenseKey;
    const nextOnboarding =
      typeof patch.onboardingCompleted === 'boolean'
        ? patch.onboardingCompleted
        : cur.onboardingCompleted;
    const nextTrack =
      patch.learnerTrack !== undefined ? (patch.learnerTrack ?? null) : cur.learnerTrack;
    const nextColor =
      typeof patch.avatarColor === 'string' && patch.avatarColor
        ? patch.avatarColor
        : cur.avatarColor;

    const merged = {
      ...cur,
      ...patch,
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

    const updated = await d1.prepare('SELECT * FROM users WHERE id = ?').bind(row.id).first();
    return rowToUserProfile(updated);
  }

  async function syncLocalUser(rawProfile = {}) {
    await ensureReady();
    const id = String(rawProfile?.id ?? '').trim();
    if (!id) throw new Error('Thiếu mã định danh tài khoản cần đồng bộ.');

    const existingRow = await d1.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(id).first();
    if (existingRow) {
      const existing = rowToUserProfile(existingRow);
      const mergedLessons = Array.from(
        new Set([
          ...(existing.completedLessonIds ?? []),
          ...(Array.isArray(rawProfile.completedLessonIds) ? rawProfile.completedLessonIds : []),
        ]),
      );
      const mergedBosses = Array.from(
        new Set([
          ...(existing.completedBossStageIds ?? []),
          ...(Array.isArray(rawProfile.completedBossStageIds)
            ? rawProfile.completedBossStageIds
            : []),
        ]),
      );
      const mergedUnlocked = Array.from(
        new Set([
          ...(existing.unlockedStageIds ?? ['stage-0']),
          ...(Array.isArray(rawProfile.unlockedStageIds) ? rawProfile.unlockedStageIds : []),
        ]),
      );
      const updated = await updateUserProfile(id, {
        onboardingCompleted: Boolean(existing.onboardingCompleted || rawProfile.onboardingCompleted),
        learnerTrack: existing.learnerTrack ?? rawProfile.learnerTrack ?? null,
        eloRating: existing.onboardingCompleted
          ? existing.eloRating
          : Number.isFinite(rawProfile.eloRating)
            ? rawProfile.eloRating
            : existing.eloRating,
        xp: Math.max(Number(existing.xp) || 0, Number(rawProfile.xp) || 0),
        streak: Math.max(Number(existing.streak) || 1, Number(rawProfile.streak) || 1),
        recommendedStageId:
          existing.recommendedStageId || rawProfile.recommendedStageId || 'stage-0',
        unlockedStageIds: mergedUnlocked,
        completedLessonIds: mergedLessons,
        completedBossStageIds: mergedBosses,
      });
      const token = await createSession(id);
      return { token, user: updated };
    }

    const nowIso = new Date().toISOString();
    const provider = ['password', 'google', 'facebook', 'quick', 'guest'].includes(
      rawProfile.provider,
    )
      ? rawProfile.provider
      : 'quick';
    const displayName = String(rawProfile.displayName ?? '').trim() || 'Kỳ Thủ DuckChess';

    let username = '';
    const candUsername = String(rawProfile.username ?? '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();
    if (USERNAME_RE.test(candUsername)) {
      const taken = await d1
        .prepare('SELECT 1 AS ok FROM users WHERE username = ? LIMIT 1')
        .bind(candUsername)
        .first();
      if (!taken) username = candUsername;
    }
    if (!username) {
      username = await generateUniqueUsername(displayName);
    }

    let publicCode = '';
    const candCode = String(rawProfile.publicCode ?? '').trim().toUpperCase();
    if (/^DC-\d{6}$/.test(candCode)) {
      const taken = await d1
        .prepare('SELECT 1 AS ok FROM users WHERE public_code = ? LIMIT 1')
        .bind(candCode)
        .first();
      if (!taken) publicCode = candCode;
    }
    if (!publicCode) {
      publicCode = await generateUniquePublicCode();
    }

    const avatarColor =
      typeof rawProfile.avatarColor === 'string' && rawProfile.avatarColor
        ? rawProfile.avatarColor
        : AVATAR_COLORS[randomInt(0, AVATAR_COLORS.length)];
    const eloRating = Number.isFinite(rawProfile.eloRating)
      ? Math.max(100, Math.round(rawProfile.eloRating))
      : 400;
    const tier = VALID_TIERS.has(rawProfile.tier) ? rawProfile.tier : tierForElo(eloRating);
    const xp = Number.isFinite(rawProfile.xp) ? Math.max(0, Math.round(rawProfile.xp)) : 0;
    const streak = Number.isFinite(rawProfile.streak)
      ? Math.max(1, Math.round(rawProfile.streak))
      : 1;
    const onboardingCompleted = Boolean(rawProfile.onboardingCompleted);
    const learnerTrack = rawProfile.learnerTrack ?? null;
    const bio = String(rawProfile.bio ?? '').trim().slice(0, 240);
    const createdAt =
      typeof rawProfile.createdAt === 'string' && rawProfile.createdAt
        ? rawProfile.createdAt
        : nowIso;
    const termsAcceptedAt =
      typeof rawProfile.termsAcceptedAt === 'string' && rawProfile.termsAcceptedAt
        ? rawProfile.termsAcceptedAt
        : nowIso;
    const privacyAcceptedAt =
      typeof rawProfile.privacyAcceptedAt === 'string' && rawProfile.privacyAcceptedAt
        ? rawProfile.privacyAcceptedAt
        : nowIso;
    const consentVersion = rawProfile.consentVersion || CONSENT_VERSION_VN;

    const fullProfile = {
      ...buildBaseProfileJson({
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
      }),
      ...rawProfile,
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

  function toSummary(row, currentUserId, rel, isOnline) {
    const relation =
      currentUserId && row.id === currentUserId
        ? { relationStatus: 'self' }
        : rel ?? { relationStatus: 'none' };
    const summary = {
      id: row.id,
      username: row.username,
      publicCode: row.public_code,
      displayName: row.display_name,
      avatarColor: row.avatar_color,
      eloRating: Number(row.elo_rating),
      tier: row.tier,
      bio: row.bio || '',
      isOnline: Boolean(isOnline || SEEDED_USER_IDS.has(row.id)),
      createdAt: row.created_at,
      relationStatus: relation.relationStatus,
    };
    if (relation.friendshipId !== undefined) summary.friendshipId = relation.friendshipId;
    return summary;
  }

  async function searchUsers(currentUserId, rawQuery) {
    await ensureReady();
    const q = String(rawQuery ?? '')
      .trim()
      .replace(/^[@#]+/, '')
      .trim();

    const { results: rows = [] } = q
      ? await d1
          .prepare(
            `SELECT u.*, EXISTS(SELECT 1 FROM sessions s WHERE s.user_id = u.id) AS has_session
             FROM users u
             WHERE u.public_code = ? OR u.id = ? OR u.username LIKE ? OR u.display_name LIKE ?
             ORDER BY CASE WHEN u.public_code = ? OR u.username = ? THEN 0 ELSE 1 END, u.elo_rating DESC
             LIMIT 15`,
          )
          .bind(q, q, `%${q}%`, `%${q}%`, q, q)
          .all()
      : await d1
          .prepare(
            `SELECT u.*, EXISTS(SELECT 1 FROM sessions s WHERE s.user_id = u.id) AS has_session
             FROM users u ORDER BY u.created_at DESC LIMIT 15`,
          )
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

    return rows.map((r) => toSummary(r, currentUserId, relMap.get(r.id), Boolean(r.has_session)));
  }

  async function getFriendshipOverview(currentUserId) {
    await ensureReady();
    // Single indexed JOIN query instead of N+1 user lookups!
    const { results: rows = [] } = await d1
      .prepare(
        `SELECT f.id AS fid, f.requester_id, f.addressee_id, f.status,
                u.*, EXISTS(SELECT 1 FROM sessions s WHERE s.user_id = u.id) AS has_session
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
        friends.push(
          toSummary(r, currentUserId, { relationStatus: 'friends', friendshipId: fid }, Boolean(r.has_session)),
        );
      } else if (r.status === 'pending' && r.addressee_id === currentUserId) {
        incoming.push(
          toSummary(
            r,
            currentUserId,
            { relationStatus: 'incoming_pending', friendshipId: fid },
            Boolean(r.has_session),
          ),
        );
      } else if (r.status === 'pending' && r.requester_id === currentUserId) {
        outgoing.push(
          toSummary(
            r,
            currentUserId,
            { relationStatus: 'outgoing_pending', friendshipId: fid },
            Boolean(r.has_session),
          ),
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
      .prepare('SELECT * FROM users WHERE id = ? OR public_code = ? OR username = ? LIMIT 1')
      .bind(q, q, q)
      .first();
    if (!target) {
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
      .prepare('SELECT id FROM users WHERE id = ? OR public_code = ? OR username = ? LIMIT 1')
      .bind(q, q, q)
      .first();
    const otherId = found?.id ?? q;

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
    const id = String(payload.id || `match_${Date.now()}_${randomHex(3)}`);
    const mode = ['sparring', 'boss', 'review'].includes(payload.mode) ? payload.mode : 'sparring';
    const timeLabel = String(
      payload.timeLabel ||
        (mode === 'sparring' ? 'Đấu Bot' : mode === 'boss' ? 'Đấu Trùm' : 'Phân tích'),
    );
    const whiteElo = Number.isFinite(payload.whiteElo) ? Math.round(payload.whiteElo) : null;
    const blackElo = Number.isFinite(payload.blackElo) ? Math.round(payload.blackElo) : null;
    const accuracy = Number.isFinite(payload.accuracy) ? Number(payload.accuracy) : null;
    const movesCount = Number.isFinite(payload.movesCount)
      ? Math.max(0, Math.round(payload.movesCount))
      : 0;
    const outcome = ['win', 'loss', 'draw'].includes(payload.outcome) ? payload.outcome : 'draw';
    const playedAt = String(payload.playedAt || new Date().toISOString());

    await d1
      .prepare(
        `INSERT OR REPLACE INTO matches (id, user_id, mode, time_label, white_name, black_name, white_elo, black_elo, player_side, result, outcome, accuracy, moves_count, pgn, played_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        String(userId),
        mode,
        timeLabel,
        String(payload.whiteName || 'Trắng').trim(),
        String(payload.blackName || 'Đen').trim(),
        whiteElo,
        blackElo,
        payload.playerSide === 'b' ? 'b' : 'w',
        String(payload.result || '*'),
        outcome,
        accuracy,
        movesCount,
        String(payload.pgn ?? ''),
        playedAt,
      )
      .run();

    const saved = await d1.prepare('SELECT * FROM matches WHERE id = ?').bind(id).first();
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

  return {
    ensureReady,
    registerAccount,
    loginAccount,
    oauthOrQuickLogin,
    syncLocalUser,
    logoutSession,
    getUserBySessionToken,
    getUserById,
    updateUserProfile,
    searchUsers,
    getFriendshipOverview,
    sendFriendRequest,
    respondFriendRequest,
    recordMatch,
    listMatches,
  };
}
