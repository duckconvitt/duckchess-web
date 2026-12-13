import { CONSENT_VERSION_VN, STORAGE_KEYS } from '@/shared/constants';
import type {
  FriendshipOverview,
  FriendUserSummary,
  MatchGameMode,
  MatchHistoryRecord,
  MatchOutcome,
  UserProfile,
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
  provider: 'google' | 'facebook' | 'quick' | 'guest';
  displayName?: string;
  existingUserId?: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  consentVersion?: string;
}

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

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.SESSION_TOKEN);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (!token) {
      localStorage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
    } else {
      localStorage.setItem(STORAGE_KEYS.SESSION_TOKEN, token);
    }
  } catch {
    // Ignore quota errors
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredSessionToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
  });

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
  return { token: data.token, user: data.user };
}

export async function apiLogoutSession(): Promise<void> {
  try {
    if (getStoredSessionToken()) {
      await apiFetch<{ ok: true }>('/api/db/auth/logout', { method: 'POST' });
    }
  } catch {
    // Ignore offline logout
  } finally {
    setStoredSessionToken(null);
  }
}

export async function apiFetchCurrentUser(): Promise<UserProfile | null> {
  if (!getStoredSessionToken()) return null;
  try {
    const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/me');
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

export async function apiSyncLocalAccountSession(
  profile: UserProfile,
): Promise<{ token: string; user: UserProfile } | null> {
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
    return { token: data.token, user: data.user };
  } catch {
    return null;
  }
}

export async function apiSyncUserProfile(
  profile: Partial<UserProfile>,
): Promise<UserProfile | null> {
  if (!getStoredSessionToken()) return null;
  try {
    const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/profile', {
      method: 'PUT',
      body: JSON.stringify({ profile }),
    });
    return data.user;
  } catch {
    return null;
  }
}

export async function apiUpdateAccountMeta(params: {
  displayName?: string;
  bio?: string;
  username?: string;
}): Promise<UserProfile> {
  const data = await apiFetch<{ ok: true; user: UserProfile }>('/api/db/profile', {
    method: 'PUT',
    body: JSON.stringify({ profile: params }),
  });
  return data.user;
}

export async function apiFetchMatchHistory(userId?: string): Promise<MatchHistoryRecord[]> {
  const activeProfile = readCurrentLocalUserProfile();
  const effectiveUserId = (userId && userId.trim()) || activeProfile?.id || '';

  const allLocal = readLocalMatchesFallback();
  let migratedLegacyLocal = false;
  const userLocalMatches: MatchHistoryRecord[] = [];

  for (const item of allLocal) {
    if (!effectiveUserId) {
      userLocalMatches.push(item);
    } else if (item.userId === effectiveUserId) {
      userLocalMatches.push(item);
    } else if (item.userId === 'local_user' && activeProfile?.id === effectiveUserId) {
      // Adopt matches recorded before user ID hydration
      item.userId = effectiveUserId;
      migratedLegacyLocal = true;
      userLocalMatches.push(item);
    }
  }

  if (migratedLegacyLocal) {
    writeLocalMatchesFallback(allLocal);
  }

  try {
    const qs = effectiveUserId ? `?userId=${encodeURIComponent(effectiveUserId)}` : '';
    const data = await apiFetch<{ ok: true; matches: MatchHistoryRecord[] }>(
      `/api/db/matches${qs}`,
    );
    const serverMatches = Array.isArray(data.matches) ? data.matches : [];
    const serverIds = new Set(serverMatches.map((m) => m.id));

    const unsyncedLocal = userLocalMatches.filter((lm) => !serverIds.has(lm.id));
    if (unsyncedLocal.length > 0 && effectiveUserId) {
      // Automatically backfill any cached local matches into SQLite in the background
      void (async () => {
        for (const lm of unsyncedLocal) {
          try {
            const resp = await apiFetch<{
              ok: true;
              match: MatchHistoryRecord;
              token?: string;
            }>('/api/db/matches', {
              method: 'POST',
              body: JSON.stringify({
                match: lm,
                userId: effectiveUserId,
                userProfile: activeProfile,
              }),
            });
            if (resp.token) {
              setStoredSessionToken(resp.token);
            }
          } catch {
            // Keep safely in localStorage for future retry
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
  const activeProfile = readCurrentLocalUserProfile();
  const effectiveUserId =
    (fallbackUserId && fallbackUserId !== 'local_user' ? fallbackUserId : null) ??
    activeProfile?.id ??
    fallbackUserId ??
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

  // 1. Write synchronously to localStorage FIRST so even an immediate F5 reload never loses the match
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
  upsertLocalMatchFallback(optimisticRecord);

  // 2. Persist to SQLite (auto-syncing local user profile if session token was missing or expired)
  try {
    const data = await apiFetch<{
      ok: true;
      match: MatchHistoryRecord;
      token?: string;
    }>('/api/db/matches', {
      method: 'POST',
      body: JSON.stringify({
        match: {
          ...match,
          id: matchId,
          timeLabel,
          playedAt,
        },
        userId: effectiveUserId,
        userProfile: activeProfile,
      }),
    });
    if (data.token) {
      setStoredSessionToken(data.token);
    }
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
