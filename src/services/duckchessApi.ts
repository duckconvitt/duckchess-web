import { CONSENT_VERSION_VN, STORAGE_KEYS } from '@/shared/constants';
import type {
  EloPillarScores,
  EloSkillScores,
  FriendshipOverview,
  FriendUserSummary,
  GemMilestoneKey,
  GemWalletStatus,
  LuffyBossRaidStatus,
  MatchGameMode,
  MatchHistoryRecord,
  MatchOutcome,
  PieceThemePurchaseResult,
  PuzzleClaimVoiceRewardResponse,
  PuzzleLeaderboardMetric,
  PuzzleLeaderboardPeriod,
  PuzzleLeaderboardResponse,
  PuzzleMoveAttemptResponse,
  PuzzlePracticeCheckResponse,
  PuzzleRunMode,
  PuzzleRunStartResponse,
  PuzzleRunSubmitResponse,
  PuzzleSolveProofItem,
  ShopPieceThemeId,
  SpecialVoiceId,
  UserProfile,
  VoiceChestOpenResult,
} from '@/shared/types';

export interface RegisterPayload {
  username: string;
  password: string;
  displayName: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  consentVersion?: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
  acceptTerms?: boolean;
  acceptPrivacy?: boolean;
}

export interface OAuthLoginPayload {
  provider: 'quick' | 'guest';
  displayName?: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  consentVersion?: string;
}

export type ServerProgressPayload =
  | { action: 'choose_zero_track' }
  | { action: 'reset_onboarding' }
  | {
      action: 'complete_elo_test';
      estimatedElo: number;
      skillScores?: EloSkillScores | null;
      pillarScores?: EloPillarScores | null;
      ratingDeviation?: number;
      recentEloQuestionIds?: string[];
    }
  | {
      action: 'complete_lesson';
      lessonId: string;
      stageId?: string;
    }
  | {
      action: 'complete_boss';
      stageId: string;
    }
  | {
      action: 'record_practice_session';
      mode: 'blitz_3m' | 'survival_3' | 'themed' | 'coord_60s' | 'endgame';
      score: number;
      puzzlesSolved?: number;
      endgameId?: string;
    }
  | {
      action: 'complete_opening_drill';
      openingId: string;
    }
  | {
      action: 'complete_mistake_clinic';
      mistakesFixed: number;
    };

export interface CreateMatchPayload {
  id?: string;
  mode: MatchGameMode;
  timeLabel?: string;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  playerSide: 'w' | 'b';
  result: string;
  outcome: MatchOutcome;
  accuracy?: number | null;
  movesCount: number;
  pgn: string;
  playedAt?: string;
}

/**
 * Volatile in-memory token ONLY (never persisted to `localStorage` to prevent XSS token theft).
 * Browser persistence across page reloads relies on the `HttpOnly; Secure; SameSite=Lax` `dc_session` cookie.
 */
let volatileSessionToken: string | null = null;
let hasCookieAuthenticatedSession = false;

function purgeLegacyLocalStorageSecrets(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.INTERNAL_VOICE_CODE);
      localStorage.removeItem(STORAGE_KEYS.INTERNAL_VOICE_GRANTS);
    }
  } catch {
    // Ignore storage access errors
  }
}

purgeLegacyLocalStorageSecrets();

export function getStoredSessionToken(): string | null {
  purgeLegacyLocalStorageSecrets();
  return volatileSessionToken;
}

export function hasActiveSessionAuth(): boolean {
  return hasCookieAuthenticatedSession || Boolean(volatileSessionToken);
}

export function setStoredSessionToken(token: string | null): void {
  volatileSessionToken = token ? token.trim() : null;
  hasCookieAuthenticatedSession = Boolean(volatileSessionToken);
  purgeLegacyLocalStorageSecrets();
}

export function clearAllClientSessionStorage(): void {
  volatileSessionToken = null;
  hasCookieAuthenticatedSession = false;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
    localStorage.removeItem(STORAGE_KEYS.USERS_MAP);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_MATCHES_FALLBACK);
    localStorage.removeItem(STORAGE_KEYS.LAST_CHESS_USERNAME);
    localStorage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.INTERNAL_VOICE_CODE);
    localStorage.removeItem(STORAGE_KEYS.INTERNAL_VOICE_GRANTS);

    const keysToDelete: string[] = [];
    if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith('duckchess_voice_hidden_')) {
          keysToDelete.push(k);
        }
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredSessionToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-DuckChess-Client': 'web-v1',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  if (res.status === 401) {
    volatileSessionToken = null;
    hasCookieAuthenticatedSession = false;
  }

  let data: (T & { ok?: boolean; error?: string }) | null = null;
  try {
    data = (await res.json()) as T & { ok?: boolean; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok || (data && data.ok === false)) {
    const message = data?.error || `Lỗi kết nối máy chủ (${res.status}).`;
    throw new Error(message);
  }

  if (!data) {
    throw new Error('Phản hồi máy chủ không hợp lệ.');
  }

  return data;
}

export async function apiRegisterAccount(
  payload: RegisterPayload,
): Promise<{ token: string; user: UserProfile }> {
  const data = await apiFetch<{ ok: true; token: string; user: UserProfile }>(
    '/api/db/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        consentVersion: payload.consentVersion ?? CONSENT_VERSION_VN,
      }),
    },
  );
  setStoredSessionToken(data.token);
  hasCookieAuthenticatedSession = true;
  return { token: data.token, user: data.user };
}

export async function apiLoginAccount(
  payload: LoginPayload,
): Promise<{ token: string; user: UserProfile }> {
  const data = await apiFetch<{ ok: true; token: string; user: UserProfile }>(
    '/api/db/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  setStoredSessionToken(data.token);
  hasCookieAuthenticatedSession = true;
  return { token: data.token, user: data.user };
}

export async function apiLoginOAuthOrQuick(
  payload: OAuthLoginPayload,
): Promise<{ token: string; user: UserProfile }> {
  const data = await apiFetch<{ ok: true; token: string; user: UserProfile }>(
    '/api/db/auth/oauth',
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        consentVersion: payload.consentVersion ?? CONSENT_VERSION_VN,
      }),
    },
  );
  setStoredSessionToken(data.token);
  hasCookieAuthenticatedSession = true;
  return { token: data.token, user: data.user };
}

export async function apiLogoutSession(): Promise<void> {
  try {
    await apiFetch<{ ok: true }>('/api/db/auth/logout', { method: 'POST' });
  } catch {
    // Ignore offline logout
  } finally {
    setStoredSessionToken(null);
  }
}

export async function apiChangePassword(params: {
  currentPassword?: string;
  newPassword: string;
}): Promise<{ user: UserProfile; messageVi: string }> {
  const data = await apiFetch<{
    ok: true;
    token: string;
    user: UserProfile;
    messageVi: string;
  }>('/api/db/auth/password', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  setStoredSessionToken(data.token);
  hasCookieAuthenticatedSession = true;
  return { user: data.user, messageVi: data.messageVi };
}

export async function apiRevokeAllSessions(
  keepCurrent = true,
): Promise<{ messageVi: string }> {
  const data = await apiFetch<{
    ok: true;
    token?: string;
    messageVi: string;
  }>('/api/db/auth/revoke-sessions', {
    method: 'POST',
    body: JSON.stringify({ keepCurrent }),
  });
  if (keepCurrent && data.token) {
    setStoredSessionToken(data.token);
    hasCookieAuthenticatedSession = true;
  } else if (!keepCurrent) {
    setStoredSessionToken(null);
  }
  return { messageVi: data.messageVi };
}

export async function apiFetchCurrentUser(): Promise<UserProfile | null> {
  try {
    const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/me');
    hasCookieAuthenticatedSession = true;
    return data.user;
  } catch {
    return null;
  }
}

function readCurrentLocalUserProfile(): UserProfile | null {
  try {
    const currentId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
    if (!currentId) return null;
    const rawMap = localStorage.getItem(STORAGE_KEYS.USERS_MAP);
    if (!rawMap) return null;
    const map = JSON.parse(rawMap) as Record<string, UserProfile>;
    return map[currentId] ?? null;
  } catch {
    return null;
  }
}

function readLocalMatchesFallback(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_MATCHES_FALLBACK);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchHistoryRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalMatchesFallback(list: MatchHistoryRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_MATCHES_FALLBACK, JSON.stringify(list.slice(0, 150)));
  } catch {
    // Ignore storage quota errors
  }
}

function upsertLocalMatchFallback(record: MatchHistoryRecord): void {
  const existing = readLocalMatchesFallback();
  const deduped = [record, ...existing.filter((m) => m.id !== record.id)];
  deduped.sort((a, b) => (b.playedAt || '').localeCompare(a.playedAt || ''));
  writeLocalMatchesFallback(deduped);
}

function adoptServerAssignedProfile(previousId: string, serverUser: UserProfile): void {
  try {
    const newId = serverUser?.id;
    if (!newId) return;

    const rawMap = localStorage.getItem(STORAGE_KEYS.USERS_MAP);
    const map = rawMap ? (JSON.parse(rawMap) as Record<string, UserProfile>) : {};
    if (previousId && previousId !== newId) {
      delete map[previousId];
    }
    map[newId] = serverUser;
    localStorage.setItem(STORAGE_KEYS.USERS_MAP, JSON.stringify(map));

    const currentActiveId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
    if (!currentActiveId || currentActiveId === previousId) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, newId);
    }

    // Migrate ONLY matches explicitly belonging to `previousId` (NEVER adopt anonymous `local_user`!)
    if (previousId && previousId !== newId && previousId !== 'local_user') {
      const localMatches = readLocalMatchesFallback();
      let changed = false;
      for (const m of localMatches) {
        if (m.userId === previousId) {
          m.userId = newId;
          changed = true;
        }
      }
      if (changed) {
        writeLocalMatchesFallback(localMatches);
      }
    }
  } catch {
    // Ignore storage synchronization errors
  }
}

let inFlightLocalSync: Promise<{ token: string; user: UserProfile } | null> | null = null;

export async function apiSyncLocalAccountSession(
  profile: UserProfile,
): Promise<{ token: string; user: UserProfile } | null> {
  if (profile.provider === 'password') return null;
  if (inFlightLocalSync) return inFlightLocalSync;

  inFlightLocalSync = (async () => {
    try {
      const data = await apiFetch<{ ok: true; token: string; user: UserProfile }>(
        '/api/db/auth/sync',
        {
          method: 'POST',
          body: JSON.stringify({ user: profile }),
        },
      );
      if (data.token) {
        setStoredSessionToken(data.token);
      }
      hasCookieAuthenticatedSession = true;
      if (data.user) {
        adoptServerAssignedProfile(profile.id, data.user);
      }
      return { token: data.token, user: data.user };
    } catch {
      return null;
    } finally {
      inFlightLocalSync = null;
    }
  })();

  return inFlightLocalSync;
}

export async function apiSyncUserProfile(
  profile: Partial<UserProfile>,
): Promise<UserProfile | null> {
  if (!hasActiveSessionAuth()) return null;
  try {
    const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/profile', {
      method: 'PUT',
      body: JSON.stringify({
        profile: {
          displayName: profile.displayName,
          bio: profile.bio,
          avatarColor: profile.avatarColor,
          voiceEnabled: profile.voiceEnabled,
          voiceMuted: profile.voiceMuted,
          voiceVolume: profile.voiceVolume,
          voiceGender: profile.voiceGender,
          voiceRate: profile.voiceRate,
          sfxMuted: profile.sfxMuted,
        },
      }),
    });
    return data.user;
  } catch {
    return null;
  }
}

export async function apiApplyServerProgress(
  payload: ServerProgressPayload,
): Promise<UserProfile | null> {
  if (!hasActiveSessionAuth()) return null;
  try {
    const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.user;
  } catch {
    return null;
  }
}

export async function apiUpdateAccountMeta(params: {
  displayName?: string;
  bio?: string;
  avatarColor?: string;
  username?: string;
  currentPassword?: string;
}): Promise<UserProfile> {
  const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/profile', {
    method: 'PUT',
    body: JSON.stringify({ profile: params }),
  });
  return data.user;
}

export async function apiFetchMatchHistory(userId?: string): Promise<MatchHistoryRecord[]> {
  const requestedId = (userId && userId.trim()) || '';
  let activeProfile = readCurrentLocalUserProfile();

  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    const synced = await apiSyncLocalAccountSession(activeProfile);
    if (synced?.user) {
      activeProfile = synced.user;
    }
  }

  const effectiveUserId = activeProfile?.id || requestedId;

  // Strictly isolate matches by exact `effectiveUserId` (NEVER adopt `local_user` or another user's matches!)
  const allLocal = readLocalMatchesFallback();
  let migratedSameGuestId = false;
  const userLocalMatches: MatchHistoryRecord[] = [];

  if (effectiveUserId && effectiveUserId !== 'local_user') {
    for (const item of allLocal) {
      if (item.userId === effectiveUserId) {
        userLocalMatches.push(item);
      } else if (
        requestedId &&
        requestedId !== 'local_user' &&
        item.userId === requestedId &&
        activeProfile?.id === effectiveUserId &&
        activeProfile?.provider !== 'password'
      ) {
        item.userId = effectiveUserId;
        migratedSameGuestId = true;
        userLocalMatches.push(item);
      }
    }
  }

  if (migratedSameGuestId) {
    writeLocalMatchesFallback(allLocal);
  }

  try {
    const data = await apiFetch<{ ok: true; matches: MatchHistoryRecord[] }>('/api/db/matches');
    hasCookieAuthenticatedSession = true;
    const serverMatches = Array.isArray(data.matches) ? data.matches : [];
    const serverIds = new Set(serverMatches.map((m) => m.id));

    const unsyncedLocal = userLocalMatches.filter((lm) => !serverIds.has(lm.id));
    if (unsyncedLocal.length > 0 && effectiveUserId && effectiveUserId !== 'local_user') {
      void (async () => {
        for (const lm of unsyncedLocal) {
          try {
            await apiFetch<{
              ok: true;
              match: MatchHistoryRecord;
            }>('/api/db/matches', {
              method: 'POST',
              body: JSON.stringify({
                match: lm,
              }),
            });
          } catch {
            // Keep safely in localStorage for future retry by the same owner
          }
        }
      })();
    }

    const merged = [...serverMatches, ...unsyncedLocal];
    merged.sort((a, b) => (b.playedAt || '').localeCompare(a.playedAt || ''));
    return merged;
  } catch {
    userLocalMatches.sort((a, b) => (b.playedAt || '').localeCompare(a.playedAt || ''));
    return userLocalMatches;
  }
}

export async function apiRecordMatch(
  match: CreateMatchPayload,
  fallbackUserId = 'local_user',
): Promise<MatchHistoryRecord | null> {
  let activeProfile = readCurrentLocalUserProfile();
  let effectiveUserId =
    activeProfile?.id ??
    (fallbackUserId && fallbackUserId !== 'local_user' ? fallbackUserId : null) ??
    'local_user';

  const matchId = match.id ?? `match_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const playedAt = match.playedAt ?? new Date().toISOString();
  const timeLabel =
    match.timeLabel ??
    (match.mode === 'sparring'
      ? 'Đấu Bot'
      : match.mode === 'boss'
        ? 'Đấu Trùm'
        : 'Phân tích');

  const optimisticRecord: MatchHistoryRecord = {
    id: matchId,
    userId: effectiveUserId,
    mode: match.mode,
    timeLabel,
    whiteName: match.whiteName,
    blackName: match.blackName,
    whiteElo: match.whiteElo,
    blackElo: match.blackElo,
    playerSide: match.playerSide,
    result: match.result,
    outcome: match.outcome,
    accuracy: match.accuracy ?? null,
    movesCount: match.movesCount,
    pgn: match.pgn,
    playedAt,
  };
  if (effectiveUserId !== 'local_user') {
    upsertLocalMatchFallback(optimisticRecord);
  }

  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    const synced = await apiSyncLocalAccountSession(activeProfile);
    if (synced?.user) {
      activeProfile = synced.user;
      effectiveUserId = synced.user.id;
      optimisticRecord.userId = effectiveUserId;
      upsertLocalMatchFallback(optimisticRecord);
    }
  }

  try {
    const data = await apiFetch<{
      ok: true;
      match: MatchHistoryRecord;
    }>('/api/db/matches', {
      method: 'POST',
      body: JSON.stringify({
        match: {
          ...match,
          id: matchId,
          timeLabel,
          playedAt,
        },
      }),
    });
    hasCookieAuthenticatedSession = true;
    upsertLocalMatchFallback(data.match);
    return data.match;
  } catch {
    return optimisticRecord;
  }
}

export async function apiFetchFriendsOverview(): Promise<FriendshipOverview> {
  try {
    const data = await apiFetch<{ ok: true; overview: FriendshipOverview }>('/api/db/friends');
    return data.overview;
  } catch {
    return { friends: [], incoming: [], outgoing: [] };
  }
}

export async function apiSearchUsersForFriend(query: string): Promise<FriendUserSummary[]> {
  const data = await apiFetch<{ ok: true; results: FriendUserSummary[] }>(
    `/api/db/friends/search?q=${encodeURIComponent(query.trim())}`,
  );
  return data.results;
}

export async function apiSendFriendRequest(
  targetQuery: string,
): Promise<{ messageVi: string; overview: FriendshipOverview }> {
  const data = await apiFetch<{
    ok: true;
    messageVi: string;
    overview: FriendshipOverview;
  }>('/api/db/friends/request', {
    method: 'POST',
    body: JSON.stringify({ targetQuery: targetQuery.trim() }),
  });
  return { messageVi: data.messageVi, overview: data.overview };
}

export async function apiRespondFriendRequest(
  targetUserId: string,
  action: 'accept' | 'decline' | 'remove',
): Promise<{ messageVi: string; overview: FriendshipOverview }> {
  const data = await apiFetch<{
    ok: true;
    messageVi: string;
    overview: FriendshipOverview;
  }>('/api/db/friends/respond', {
    method: 'POST',
    body: JSON.stringify({ targetUserId, action }),
  });
  return { messageVi: data.messageVi, overview: data.overview };
}

export async function apiFetchLuffyBossStatus(): Promise<LuffyBossRaidStatus | null> {
  try {
    const data = await apiFetch<{ ok: true; status: LuffyBossRaidStatus }>('/api/db/boss/luffy');
    return data.status;
  } catch {
    return null;
  }
}

export async function apiStartLuffyBossChallenge(): Promise<{
  attemptId: string;
  difficultyTier: 1 | 2 | 3;
  gearElos: { 1: number; 3: number; 4: number; 5: number };
  status: LuffyBossRaidStatus;
}> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{
    ok: true;
    attemptId: string;
    difficultyTier: 1 | 2 | 3;
    gearElos: { 1: number; 3: number; 4: number; 5: number };
    status: LuffyBossRaidStatus;
  }>('/api/db/boss/luffy/start', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    attemptId: data.attemptId,
    difficultyTier: data.difficultyTier,
    gearElos: data.gearElos,
    status: data.status,
  };
}

export async function apiPlayLuffyBossMove(params: {
  attemptId: string;
  moveUci: string;
}): Promise<{
  attemptId: string;
  playerMoveSan: string;
  bossMoveUci: string | null;
  bossMoveSan: string | null;
  fenAfter: string;
  evalAfterCp: number;
  isCheckmateByPlayer: boolean;
  isBossCheckmate: boolean;
  isDraw: boolean;
  pliesCount: number;
}> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
  try {
    const data = await apiFetch<{
      ok: true;
      attemptId: string;
      playerMoveSan: string;
      bossMoveUci: string | null;
      bossMoveSan: string | null;
      fenAfter: string;
      evalAfterCp: number;
      isCheckmateByPlayer: boolean;
      isBossCheckmate: boolean;
      isDraw: boolean;
      pliesCount: number;
    }>('/api/db/boss/luffy/move', {
      method: 'POST',
      body: JSON.stringify(params),
      ...(controller ? { signal: controller.signal } : {}),
    });
    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Máy chủ Boss Luffy phản hồi quá thời gian — vui lòng đi lại nước vừa rồi nhé.');
    }
    throw err;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function apiCompleteLuffyBossChallenge(params: {
  attemptId: string;
  outcome: 'win' | 'loss' | 'draw' | 'timeout' | 'resign';
  pgn: string;
  playerColor: 'w' | 'b';
  finalMoveUci?: string;
}): Promise<{
  outcome: string;
  voiceUnlocked: boolean;
  voiceNewlyUnlocked: boolean;
  earnedFullPowerBadge: boolean;
  verifiedPlies: number;
  pityIncremented: boolean;
  gemsAwarded?: number;
  gemBalance?: number;
  status: LuffyBossRaidStatus;
  messageVi: string;
}> {
  const data = await apiFetch<{
    ok: true;
    outcome: string;
    voiceUnlocked: boolean;
    voiceNewlyUnlocked: boolean;
    earnedFullPowerBadge: boolean;
    verifiedPlies: number;
    pityIncremented: boolean;
    gemsAwarded?: number;
    gemBalance?: number;
    status: LuffyBossRaidStatus;
    messageVi: string;
  }>('/api/db/boss/luffy/complete', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return data;
}

export async function apiUpgradeGuestAccount(params: {
  username: string;
  newPassword: string;
  displayName?: string;
}): Promise<{ user: UserProfile; messageVi: string }> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{
    ok: true;
    token: string;
    user: UserProfile;
    messageVi: string;
  }>('/api/db/auth/upgrade-guest', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  setStoredSessionToken(data.token);
  hasCookieAuthenticatedSession = true;
  if (activeProfile && data.user) {
    adoptServerAssignedProfile(activeProfile.id, data.user);
  }
  return { user: data.user, messageVi: data.messageVi };
}

export async function apiFetchGemWalletStatus(): Promise<GemWalletStatus | null> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  try {
    const data = await apiFetch<{ ok: true; status: GemWalletStatus }>('/api/db/gems/status');
    hasCookieAuthenticatedSession = true;
    return data.status;
  } catch {
    return null;
  }
}

export async function apiClaimDailyGemCheckin(): Promise<{
  newlyClaimed: boolean;
  addedGems: number;
  messageVi: string;
  status: GemWalletStatus;
}> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{
    ok: true;
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
    status: GemWalletStatus;
  }>('/api/db/gems/checkin', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    newlyClaimed: data.newlyClaimed,
    addedGems: data.addedGems,
    messageVi: data.messageVi,
    status: data.status,
  };
}

export async function apiClaimGemMilestone(
  milestone: GemMilestoneKey,
): Promise<{
  newlyClaimed: boolean;
  addedGems: number;
  messageVi: string;
  status: GemWalletStatus;
}> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{
    ok: true;
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
    status: GemWalletStatus;
  }>('/api/db/gems/claim-milestone', {
    method: 'POST',
    body: JSON.stringify({ milestone }),
  });
  return {
    newlyClaimed: data.newlyClaimed,
    addedGems: data.addedGems,
    messageVi: data.messageVi,
    status: data.status,
  };
}

export async function apiOpenVoiceChest(): Promise<VoiceChestOpenResult> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{ ok: true } & VoiceChestOpenResult>(
    '/api/db/gems/open-voice-chest',
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
  return {
    wonVoiceId: data.wonVoiceId,
    wonVoiceNameVi: data.wonVoiceNameVi,
    rarity: data.rarity,
    rarityLabelVi: data.rarityLabelVi,
    colorHex: data.colorHex,
    spentGems: data.spentGems,
    outcomeType: data.outcomeType ?? 'unlocked',
    giftCode: data.giftCode ?? null,
    chestHistoryId: Number(data.chestHistoryId ?? 0),
    grant: data.grant ?? null,
    unlockedVoices: data.unlockedVoices,
    status: data.status,
    messageVi: data.messageVi,
  };
}

export async function apiBuyPieceTheme(
  themeId: ShopPieceThemeId,
): Promise<PieceThemePurchaseResult> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{ ok: true } & PieceThemePurchaseResult>(
    '/api/db/gems/buy-piece-theme',
    {
      method: 'POST',
      body: JSON.stringify({ themeId }),
    },
  );
  return {
    themeId: data.themeId,
    themeNameVi: data.themeNameVi,
    alreadyOwned: Boolean(data.alreadyOwned),
    spentGems: Number(data.spentGems ?? 0),
    ownedPieceThemes: Array.isArray(data.ownedPieceThemes) ? data.ownedPieceThemes : [],
    status: data.status,
    messageVi: data.messageVi,
  };
}

export async function apiFetchPuzzleLeaderboard(
  period: PuzzleLeaderboardPeriod = 'month',
  metric: PuzzleLeaderboardMetric = 'blitz_3m',
): Promise<PuzzleLeaderboardResponse> {
  const qs = new URLSearchParams({ period, metric });
  const data = await apiFetch<{ ok: true } & PuzzleLeaderboardResponse>(
    `/api/db/puzzle/leaderboard?${qs.toString()}`,
  );
  return {
    period: data.period,
    periodKey: data.periodKey,
    metric: data.metric,
    todayDateVn: data.todayDateVn,
    monthKeyVn: data.monthKeyVn,
    monthlyRewardStartKey: data.monthlyRewardStartKey ?? '2027-01',
    monthlyRewardActive: Boolean(data.monthlyRewardActive),
    totalParticipants: Number(data.totalParticipants ?? 0),
    entries: Array.isArray(data.entries) ? data.entries : [],
    myEntry: data.myEntry ?? null,
    viewerSecured: Boolean(data.viewerSecured),
    pendingVoiceRewards: Array.isArray(data.pendingVoiceRewards) ? data.pendingVoiceRewards : [],
    recentMyRewards: Array.isArray(data.recentMyRewards) ? data.recentMyRewards : [],
  };
}

export async function apiClaimPuzzleVoiceReward(params: {
  grantId: number;
  voiceId: SpecialVoiceId;
}): Promise<PuzzleClaimVoiceRewardResponse> {
  const data = await apiFetch<{ ok: true } & PuzzleClaimVoiceRewardResponse>(
    '/api/db/puzzle/claim-voice-reward',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
  );
  return {
    grantId: Number(data.grantId),
    periodKey: data.periodKey,
    voiceId: data.voiceId,
    voiceNameVi: data.voiceNameVi,
    outcomeType: data.outcomeType,
    giftCode: data.giftCode ?? null,
    grant: data.grant ?? null,
    unlockedVoices: Array.isArray(data.unlockedVoices) ? data.unlockedVoices : [],
    messageVi: data.messageVi,
  };
}

export async function apiStartPuzzleRun(
  mode: PuzzleRunMode,
): Promise<PuzzleRunStartResponse> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{ ok: true } & PuzzleRunStartResponse>('/api/db/puzzle/start', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
  return {
    runId: data.runId,
    runToken: data.runToken,
    mode: data.mode,
    issuedAtMs: Number(data.issuedAtMs),
    score: typeof data.score === 'number' ? data.score : undefined,
    livesLeft: typeof data.livesLeft === 'number' ? data.livesLeft : undefined,
    skipAvailable: typeof data.skipAvailable === 'boolean' ? data.skipAvailable : undefined,
    puzzle: data.puzzle ?? null,
  };
}

export async function apiPlayPuzzleMove(params: {
  runId: string;
  moveUci?: string;
  action?: 'skip' | 'finish';
}): Promise<PuzzleMoveAttemptResponse> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{ ok: true } & PuzzleMoveAttemptResponse>('/api/db/puzzle/move', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    status: data.status,
    stepIdx: data.stepIdx === 2 ? 2 : 1,
    score: Number(data.score ?? 0),
    livesLeft: Number(data.livesLeft ?? 0),
    skipAvailable: Boolean(data.skipAvailable),
    opponentReplyUci: data.opponentReplyUci ?? null,
    correctSolutionUci: Array.isArray(data.correctSolutionUci) ? data.correctSolutionUci : null,
    explanationVi: data.explanationVi ?? null,
    nextPuzzle: data.nextPuzzle ?? null,
    runFinished: Boolean(data.runFinished),
    recordedResult: data.recordedResult ?? null,
  };
}

export async function apiCheckPracticePuzzleMove(params: {
  puzzleId: string;
  stepIdx: 1 | 2;
  moveUci?: string;
  revealSolution?: boolean;
}): Promise<PuzzlePracticeCheckResponse> {
  const data = await apiFetch<{ ok: true } & PuzzlePracticeCheckResponse>(
    '/api/db/puzzle/practice-check',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
  );
  return {
    correct: Boolean(data.correct),
    completedPuzzle: Boolean(data.completedPuzzle),
    nextStepIdx: data.nextStepIdx === 2 ? 2 : 1,
    opponentReplyUci: data.opponentReplyUci ?? null,
    solutionUci: Array.isArray(data.solutionUci) ? data.solutionUci : null,
    explanationVi: data.explanationVi ?? null,
  };
}

export async function apiSubmitPuzzleRun(params: {
  mode: PuzzleRunMode;
  runId?: string;
  runToken: string;
  solves?: PuzzleSolveProofItem[];
}): Promise<PuzzleRunSubmitResponse> {
  const activeProfile = readCurrentLocalUserProfile();
  if (!hasActiveSessionAuth() && activeProfile && activeProfile.provider !== 'password') {
    await apiSyncLocalAccountSession(activeProfile);
  }
  const data = await apiFetch<{ ok: true } & PuzzleRunSubmitResponse>('/api/db/puzzle/submit', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    recorded: Boolean(data.recorded),
    reason: data.reason,
    verifiedCount: Number(data.verifiedCount ?? 0),
    blitzScore: Number(data.blitzScore ?? 0),
    survivalScore: Number(data.survivalScore ?? 0),
  };
}
