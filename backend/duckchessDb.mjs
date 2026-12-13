import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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
    voiceMuted: false, voiceGender: 'female', voiceRate: 1.3, recommendedStageId: 'stage-0', unlockedStageIds: ['stage-0'],
    completedLessonIds: [], completedBossStageIds: [], lastSkillScores: null, termsAcceptedAt: p.termsAcceptedAt ?? null,
    privacyAcceptedAt: p.privacyAcceptedAt ?? null, consentVersion: p.consentVersion ?? null, createdAt: p.createdAt,
  };
}

function rowToUserProfile(row) {
  let parsed = {};
  try { parsed = row.profile_json ? JSON.parse(row.profile_json) : {}; } catch { parsed = {}; }
  return {
    ...parsed, id: row.id, username: row.username, publicCode: row.public_code, bio: row.bio ?? '',
    displayName: row.display_name, provider: row.provider, avatarColor: row.avatar_color,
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
    CREATE INDEX IF NOT EXISTS idx_matches_user_played ON matches(user_id, played_at DESC);
    CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id);
    CREATE INDEX IF NOT EXISTS idx_friendships_addr ON friendships(addressee_id);
  `);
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

  function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, new Date().toISOString());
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
    if (password.length < 6) throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
    const displayName = String(payload.displayName ?? '').trim() || username;
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new Error('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên đăng nhập khác.');
    const id = `user_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const user = insertNewUser({ id, username, passwordHash: hashPassword(password), displayName, provider: 'password', consentVersion: payload.consentVersion });
    return { token: createSession(user.id), user };
  }

  function loginAccount(payload = {}) {
    const rawId = String(payload.identifier ?? '').trim().replace(/^[@#]+/, '').trim();
    const password = String(payload.password ?? '');
    if (!rawId || !password) throw new Error('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
    const row = db.prepare('SELECT * FROM users WHERE username = ? OR public_code = ?').get(rawId, rawId);
    if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) throw new Error('Tài khoản hoặc mật khẩu không chính xác.');
    return { token: createSession(row.id), user: rowToUserProfile(row) };
  }

  function oauthOrQuickLogin(payload = {}) {
    const provider = ['google', 'facebook', 'quick', 'guest'].includes(payload.provider) ? payload.provider : 'quick';
    if (payload.existingUserId) {
      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(String(payload.existingUserId));
      if (existing) return { token: createSession(existing.id), user: rowToUserProfile(existing) };
    }
    assertLegalConsent(payload);
    const defaultName = provider === 'google' ? 'Học viên Google' : provider === 'facebook' ? 'Học viên Facebook' : provider === 'guest' ? 'Khách Trải Nghiệm' : 'Kỳ Thủ Mới';
    const displayName = String(payload.displayName ?? '').trim() || defaultName;
    const id = `${provider}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const user = insertNewUser({ id, username: generateUniqueUsername(displayName), passwordHash: null, displayName, provider, consentVersion: payload.consentVersion });
    return { token: createSession(user.id), user };
  }

  function logoutSession(token) {
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(String(token));
    return { ok: true };
  }

  function getUserBySessionToken(token) {
    if (!token) return null;
    const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(String(token));
    return row ? rowToUserProfile(row) : null;
  }

  function getUserById(userId) {
    if (!userId) return null;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userId));
    return row ? rowToUserProfile(row) : null;
  }

  function syncLocalUser(rawProfile = {}) {
    const id = String(rawProfile?.id ?? '').trim();
    if (!id) throw new Error('Thiếu mã định danh tài khoản cần đồng bộ.');

    const existingRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (existingRow) {
      const existing = rowToUserProfile(existingRow);
      const mergedLessons = Array.from(
        new Set([...(existing.completedLessonIds ?? []), ...(Array.isArray(rawProfile.completedLessonIds) ? rawProfile.completedLessonIds : [])]),
      );
      const mergedBosses = Array.from(
        new Set([...(existing.completedBossStageIds ?? []), ...(Array.isArray(rawProfile.completedBossStageIds) ? rawProfile.completedBossStageIds : [])]),
      );
      const mergedUnlocked = Array.from(
        new Set([...(existing.unlockedStageIds ?? ['stage-0']), ...(Array.isArray(rawProfile.unlockedStageIds) ? rawProfile.unlockedStageIds : [])]),
      );
      const updated = updateUserProfile(id, {
        onboardingCompleted: Boolean(existing.onboardingCompleted || rawProfile.onboardingCompleted),
        learnerTrack: existing.learnerTrack ?? rawProfile.learnerTrack ?? null,
        eloRating: existing.onboardingCompleted ? existing.eloRating : (Number.isFinite(rawProfile.eloRating) ? rawProfile.eloRating : existing.eloRating),
        xp: Math.max(Number(existing.xp) || 0, Number(rawProfile.xp) || 0),
        streak: Math.max(Number(existing.streak) || 1, Number(rawProfile.streak) || 1),
        isPro: Boolean(existing.isPro || rawProfile.isPro),
        licenseKey: existing.licenseKey ?? rawProfile.licenseKey ?? null,
        recommendedStageId: existing.recommendedStageId || rawProfile.recommendedStageId || 'stage-0',
        unlockedStageIds: mergedUnlocked,
        completedLessonIds: mergedLessons,
        completedBossStageIds: mergedBosses,
      });
      return { token: createSession(id), user: updated };
    }

    const nowIso = new Date().toISOString();
    const provider = ['password', 'google', 'facebook', 'quick', 'guest'].includes(rawProfile.provider)
      ? rawProfile.provider
      : 'quick';
    const displayName = String(rawProfile.displayName ?? '').trim() || 'Kỳ Thủ DuckChess';

    let username = '';
    const candidateUsername = String(rawProfile.username ?? '').trim().replace(/^@+/, '').toLowerCase();
    if (USERNAME_RE.test(candidateUsername) && !db.prepare('SELECT 1 FROM users WHERE username = ?').get(candidateUsername)) {
      username = candidateUsername;
    } else {
      username = generateUniqueUsername(displayName);
    }

    let publicCode = '';
    const candidateCode = String(rawProfile.publicCode ?? '').trim().toUpperCase();
    if (/^DC-\d{6}$/.test(candidateCode) && !db.prepare('SELECT 1 FROM users WHERE public_code = ?').get(candidateCode)) {
      publicCode = candidateCode;
    } else {
      publicCode = generateUniquePublicCode();
    }

    const avatarColor =
      typeof rawProfile.avatarColor === 'string' && rawProfile.avatarColor
        ? rawProfile.avatarColor
        : AVATAR_COLORS[crypto.randomInt(0, AVATAR_COLORS.length)];
    const eloRating = Number.isFinite(rawProfile.eloRating) ? Math.max(100, Math.round(rawProfile.eloRating)) : 400;
    const tier = VALID_TIERS.has(rawProfile.tier) ? rawProfile.tier : tierForElo(eloRating);
    const xp = Number.isFinite(rawProfile.xp) ? Math.max(0, Math.round(rawProfile.xp)) : 0;
    const streak = Number.isFinite(rawProfile.streak) ? Math.max(1, Math.round(rawProfile.streak)) : 1;
    const isPro = Boolean(rawProfile.isPro);
    const licenseKey = rawProfile.licenseKey ? String(rawProfile.licenseKey) : null;
    const onboardingCompleted = Boolean(rawProfile.onboardingCompleted);
    const learnerTrack = rawProfile.learnerTrack ?? null;
    const bio = String(rawProfile.bio ?? '').trim().slice(0, 240);
    const createdAt = typeof rawProfile.createdAt === 'string' && rawProfile.createdAt ? rawProfile.createdAt : nowIso;
    const termsAcceptedAt = typeof rawProfile.termsAcceptedAt === 'string' && rawProfile.termsAcceptedAt ? rawProfile.termsAcceptedAt : nowIso;
    const privacyAcceptedAt = typeof rawProfile.privacyAcceptedAt === 'string' && rawProfile.privacyAcceptedAt ? rawProfile.privacyAcceptedAt : nowIso;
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
        isPro,
        licenseKey,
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
    let nextUsername = cur.username;
    if (patch.username !== undefined && String(patch.username).trim() !== '') {
      const cand = normalizeAndValidateUsername(patch.username);
      if (cand !== cur.username.toLowerCase()) {
        if (db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(cand, row.id)) throw new Error('Tên đăng nhập này đã có người sử dụng.');
        nextUsername = cand;
      }
    }
    const nextDisplayName = patch.displayName !== undefined ? String(patch.displayName).trim() || cur.displayName : cur.displayName;
    const nextBio = patch.bio !== undefined ? String(patch.bio).trim().slice(0, 240) : cur.bio;
    const nextElo = Number.isFinite(patch.eloRating) ? Math.max(100, Math.round(patch.eloRating)) : cur.eloRating;
    const nextTier = VALID_TIERS.has(patch.tier) ? patch.tier : tierForElo(nextElo);
    const nextXp = Number.isFinite(patch.xp) ? Math.max(0, Math.round(patch.xp)) : cur.xp;
    const nextStreak = Number.isFinite(patch.streak) ? Math.max(0, Math.round(patch.streak)) : cur.streak;
    const nextIsPro = typeof patch.isPro === 'boolean' ? patch.isPro : cur.isPro;
    const nextLicenseKey = patch.licenseKey !== undefined ? (patch.licenseKey ? String(patch.licenseKey) : null) : cur.licenseKey;
    const nextOnboarding = typeof patch.onboardingCompleted === 'boolean' ? patch.onboardingCompleted : cur.onboardingCompleted;
    const nextTrack = patch.learnerTrack !== undefined ? (patch.learnerTrack ?? null) : cur.learnerTrack;
    const nextColor = typeof patch.avatarColor === 'string' && patch.avatarColor ? patch.avatarColor : cur.avatarColor;
    const merged = {
      ...cur, ...patch, id: row.id, username: nextUsername, publicCode: row.public_code, displayName: nextDisplayName,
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
    return rowToUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(row.id));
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
    const hasSession = Boolean(db.prepare('SELECT 1 FROM sessions WHERE user_id = ? LIMIT 1').get(row.id));
    const summary = {
      id: row.id, username: row.username, publicCode: row.public_code, displayName: row.display_name,
      avatarColor: row.avatar_color, eloRating: Number(row.elo_rating), tier: row.tier, bio: row.bio || '',
      isOnline: hasSession || SEEDED_USER_IDS.has(row.id), createdAt: row.created_at, relationStatus: rel.relationStatus,
    };
    if (rel.friendshipId !== undefined) summary.friendshipId = rel.friendshipId;
    return summary;
  }

  function searchUsers(currentUserId, rawQuery) {
    const q = String(rawQuery ?? '').trim().replace(/^[@#]+/, '').trim();
    const rows = q
      ? db.prepare('SELECT * FROM users WHERE public_code = ? OR id = ? OR username LIKE ? OR display_name LIKE ? ORDER BY CASE WHEN public_code = ? OR username = ? THEN 0 ELSE 1 END, elo_rating DESC LIMIT 15').all(q, q, `%${q}%`, `%${q}%`, q, q)
      : db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 15').all();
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
    const target = db.prepare('SELECT * FROM users WHERE id = ? OR public_code = ? OR username = ?').get(q, q, q);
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
    const otherId = db.prepare('SELECT id FROM users WHERE id = ? OR public_code = ? OR username = ?').get(q, q, q)?.id ?? q;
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
    const id = String(payload.id || `match_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
    const mode = ['sparring', 'boss', 'review'].includes(payload.mode) ? payload.mode : 'sparring';
    const timeLabel = String(payload.timeLabel || (mode === 'sparring' ? 'Đấu Bot' : mode === 'boss' ? 'Đấu Trùm' : 'Phân tích'));
    const whiteElo = Number.isFinite(payload.whiteElo) ? Math.round(payload.whiteElo) : null;
    const blackElo = Number.isFinite(payload.blackElo) ? Math.round(payload.blackElo) : null;
    const accuracy = Number.isFinite(payload.accuracy) ? Number(payload.accuracy) : null;
    const movesCount = Number.isFinite(payload.movesCount) ? Math.max(0, Math.round(payload.movesCount)) : 0;
    const outcome = ['win', 'loss', 'draw'].includes(payload.outcome) ? payload.outcome : 'draw';
    db.prepare(`
      INSERT OR REPLACE INTO matches (id, user_id, mode, time_label, white_name, black_name, white_elo, black_elo,
        player_side, result, outcome, accuracy, moves_count, pgn, played_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, String(userId), mode, timeLabel, String(payload.whiteName || 'Trắng').trim(), String(payload.blackName || 'Đen').trim(), whiteElo, blackElo, payload.playerSide === 'b' ? 'b' : 'w', String(payload.result || '*'), outcome, accuracy, movesCount, String(payload.pgn ?? ''), String(payload.playedAt || new Date().toISOString()));
    return rowToMatchRecord(db.prepare('SELECT * FROM matches WHERE id = ?').get(id));
  }

  function listMatches(userId, limit = 50) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    return db.prepare('SELECT * FROM matches WHERE user_id = ? ORDER BY played_at DESC, rowid DESC LIMIT ?').all(String(userId), safeLimit).map(rowToMatchRecord);
  }

  return {
    db, close: () => db.close(), registerAccount, loginAccount, oauthOrQuickLogin, logoutSession,
    getUserBySessionToken, getUserById, syncLocalUser, updateUserProfile, searchUsers, sendFriendRequest,
    respondFriendRequest, getFriendshipOverview, recordMatch, listMatches,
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
