import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  apiFetchCurrentUser,
  apiLoginAccount,
  apiLoginOAuthOrQuick,
  apiLogoutSession,
  apiRecordMatch,
  apiRegisterAccount,
  apiSyncLocalAccountSession,
  apiSyncUserProfile,
  apiUpdateAccountMeta,
  getStoredSessionToken,
  type CreateMatchPayload,
  type LoginPayload,
  type RegisterPayload,
} from '@/services/duckchessApi';
import {
  CONSENT_VERSION_VN,
  getTierByElo,
  STORAGE_KEYS,
  VALID_PRO_KEYS,
} from '@/shared/constants';
import type {
  AuthProviderType,
  BoardThemeId,
  EloPlacementResult,
  UserProfile,
  VoiceGender,
} from '@/shared/types';

export interface ConsentFlags {
  acceptTerms: boolean;
  acceptPrivacy: boolean;
}

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  boardTheme: BoardThemeId;
  setBoardTheme: (theme: BoardThemeId) => void;
  voiceVolume: number;
  voiceMuted: boolean;
  voiceGender: VoiceGender;
  voiceRate: number;
  setVoiceVolume: (volume: number) => void;
  toggleVoiceMute: () => void;
  setVoiceGender: (gender: VoiceGender) => void;
  setVoiceRate: (rate: number) => void;
  registerWithPassword: (payload: RegisterPayload) => Promise<void>;
  loginWithPassword: (payload: LoginPayload) => Promise<void>;
  loginWithProvider: (
    provider: 'google' | 'facebook' | 'guest',
    consent?: ConsentFlags,
  ) => Promise<void>;
  registerQuickAccount: (displayName: string, consent?: ConsentFlags) => Promise<void>;
  updateAccountMeta: (params: {
    displayName?: string;
    bio?: string;
    username?: string;
  }) => Promise<void>;
  recordCompletedMatch: (match: CreateMatchPayload) => Promise<void>;
  matchHistoryVersion: number;
  logout: () => void;
  chooseZeroBeginnerTrack: () => void;
  applyEloTestResult: (result: EloPlacementResult, newlyAnsweredIds?: string[]) => void;
  resetOnboardingToRetakeTest: () => void;
  completeLesson: (lessonId: string, xpReward: number, stageId: string) => void;
  completeStageBoss: (stageId: string, xpReward: number, nextStageId?: string) => void;
  activateProKey: (rawKey: string) => { ok: boolean; messageVi: string };
  toggleVoice: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const AVATAR_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#a855f7', '#ec4899'];
const DEFAULT_VOICE_RATE = 1.3;
const RATE_MIGRATION_KEY = 'chesstutor_rate_migrated_v23';

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.85;
  return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
}

function clampRate(r: number): number {
  if (!Number.isFinite(r)) return DEFAULT_VOICE_RATE;
  return Math.max(0.8, Math.min(1.6, Math.round(r * 100) / 100));
}

function slugifyUsername(name: string, fallbackSuffix: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 16);
  return base.length >= 3 ? `${base}_${fallbackSuffix}` : `kythu_${fallbackSuffix}`;
}

function generatePublicCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `DC-${num}`;
}

function normalizeUserProfile(raw: UserProfile, migrateLegacyRate = false): UserProfile {
  const voiceMuted =
    typeof raw.voiceMuted === 'boolean' ? raw.voiceMuted : !raw.voiceEnabled;
  let rate = raw.voiceRate ?? DEFAULT_VOICE_RATE;
  if (migrateLegacyRate && Math.abs(rate - 1.2) < 0.01) {
    rate = DEFAULT_VOICE_RATE;
  }
  const suffix = raw.id.replace(/[^0-9]/g, '').slice(-4) || '1024';
  return {
    ...raw,
    username: raw.username || slugifyUsername(raw.displayName || 'kythu', suffix),
    publicCode: raw.publicCode || `DC-${(raw.id.replace(/[^0-9]/g, '') + '104829').slice(0, 6)}`,
    bio: raw.bio ?? '',
    voiceEnabled: !voiceMuted,
    voiceVolume: clampVolume(raw.voiceVolume ?? 0.85),
    voiceMuted,
    voiceGender: raw.voiceGender === 'male' ? 'male' : 'female',
    voiceRate: clampRate(rate),
    completedBossStageIds: raw.completedBossStageIds ?? [],
  };
}

function readUsersMap(): Record<string, UserProfile> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USERS_MAP);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, UserProfile>;
  } catch {
    return {};
  }
}

function writeUsersMap(map: Record<string, UserProfile>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.USERS_MAP, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function createFreshProfile(params: {
  id: string;
  displayName: string;
  provider: AuthProviderType;
  username?: string;
  termsAcceptedAt?: string;
  privacyAcceptedAt?: string;
}): UserProfile {
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const nowIso = new Date().toISOString();
  const suffix = String(Date.now()).slice(-4);
  return {
    id: params.id,
    username: params.username || slugifyUsername(params.displayName, suffix),
    publicCode: generatePublicCode(),
    bio: '',
    displayName: params.displayName,
    provider: params.provider,
    avatarColor: color,
    onboardingCompleted: false,
    learnerTrack: null,
    eloRating: 400,
    tier: 'beginner',
    xp: 0,
    streak: 1,
    isPro: false,
    licenseKey: null,
    voiceEnabled: true,
    voiceVolume: 0.85,
    voiceMuted: false,
    voiceGender: 'female',
    voiceRate: DEFAULT_VOICE_RATE,
    recommendedStageId: 'stage-0',
    unlockedStageIds: ['stage-0'],
    completedLessonIds: [],
    completedBossStageIds: [],
    lastSkillScores: null,
    termsAcceptedAt: params.termsAcceptedAt ?? nowIso,
    privacyAcceptedAt: params.privacyAcceptedAt ?? nowIso,
    consentVersion: CONSENT_VERSION_VN,
    createdAt: nowIso,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOARD_THEME) as BoardThemeId | null;
      if (saved === 'chesscom' || saved === 'lichess' || saved === 'ice') return saved;
    } catch {
      // Ignore
    }
    return 'chesscom';
  });

  const setBoardTheme = useCallback((theme: BoardThemeId) => {
    setBoardThemeState(theme);
    try {
      localStorage.setItem(STORAGE_KEYS.BOARD_THEME, theme);
    } catch {
      // Ignore
    }
  }, []);

  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [matchHistoryVersion, setMatchHistoryVersion] = useState<number>(0);

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const currentId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
      if (!currentId) return null;
      const users = readUsersMap();
      const found = users[currentId];
      if (!found) return null;
      const shouldMigrate = !localStorage.getItem(RATE_MIGRATION_KEY);
      return normalizeUserProfile(found, shouldMigrate);
    } catch {
      return null;
    }
  });

  const userRef = useRef<UserProfile | null>(user);
  userRef.current = user;

  useEffect(() => {
    try {
      if (!localStorage.getItem(RATE_MIGRATION_KEY)) {
        localStorage.setItem(RATE_MIGRATION_KEY, '1');
      }
    } catch {
      // Ignore
    }
  }, []);

  const [anonVoice, setAnonVoice] = useState<{
    volume: number;
    muted: boolean;
    gender: VoiceGender;
    rate: number;
  }>({
    volume: 0.85,
    muted: false,
    gender: 'female',
    rate: DEFAULT_VOICE_RATE,
  });

  const lastNonZeroVolumeRef = useRef<number>(
    user?.voiceVolume && user.voiceVolume > 0 ? user.voiceVolume : 0.85,
  );

  const voiceVolume = clampVolume(user ? (user.voiceVolume ?? 0.85) : anonVoice.volume);
  const voiceMuted = user ? (user.voiceMuted ?? !user.voiceEnabled) : anonVoice.muted;
  const voiceGender: VoiceGender = user
    ? user.voiceGender === 'male'
      ? 'male'
      : 'female'
    : anonVoice.gender;
  const voiceRate = clampRate(user ? (user.voiceRate ?? DEFAULT_VOICE_RATE) : anonVoice.rate);

  const persistUserLocalOnly = useCallback((next: UserProfile | null) => {
    const normalized = next ? normalizeUserProfile(next) : null;
    setUser(normalized);
    try {
      if (!normalized) {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
        return;
      }
      const map = readUsersMap();
      map[normalized.id] = normalized;
      writeUsersMap(map);
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, normalized.id);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistUser = useCallback(
    (next: UserProfile | null) => {
      persistUserLocalOnly(next);
      if (next && getStoredSessionToken()) {
        void apiSyncUserProfile(normalizeUserProfile(next)).then((serverUser) => {
          if (serverUser) {
            persistUserLocalOnly(serverUser);
          }
        });
      }
    },
    [persistUserLocalOnly],
  );

  // Hydrate latest profile from SQLite backend, or auto-sync legacy browser account into SQLite session
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (getStoredSessionToken()) {
        const remoteUser = await apiFetchCurrentUser();
        if (!cancelled && remoteUser) {
          persistUserLocalOnly(remoteUser);
          return;
        }
      }
      // If session token is missing or expired while a local user exists, bridge them into SQLite
      const localProfile = userRef.current;
      if (!cancelled && localProfile) {
        const synced = await apiSyncLocalAccountSession(localProfile);
        if (!cancelled && synced?.user) {
          persistUserLocalOnly(synced.user);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [persistUserLocalOnly]);

  useEffect(() => {
    if (!user) return;
    const map = readUsersMap();
    map[user.id] = user;
    writeUsersMap(map);
  }, [user]);

  const setVoiceVolume = useCallback(
    (rawVolume: number) => {
      const vol = clampVolume(rawVolume);
      if (vol > 0.02) {
        lastNonZeroVolumeRef.current = vol;
      }
      const nextMuted = vol <= 0.001;
      if (!user) {
        setAnonVoice((prev) => ({ ...prev, volume: vol, muted: nextMuted }));
        return;
      }
      persistUser({
        ...user,
        voiceVolume: vol,
        voiceMuted: nextMuted,
        voiceEnabled: !nextMuted,
      });
    },
    [persistUser, user],
  );

  const toggleVoiceMute = useCallback(() => {
    if (!user) {
      setAnonVoice((prev) => {
        if (prev.muted || prev.volume <= 0.001) {
          const restored =
            lastNonZeroVolumeRef.current > 0.05 ? lastNonZeroVolumeRef.current : 0.85;
          return { ...prev, muted: false, volume: restored };
        }
        lastNonZeroVolumeRef.current = prev.volume > 0.05 ? prev.volume : 0.85;
        return { ...prev, muted: true };
      });
      return;
    }

    const currentlyMuted = user.voiceMuted ?? !user.voiceEnabled;
    if (currentlyMuted || (user.voiceVolume ?? 0.85) <= 0.001) {
      const restored = lastNonZeroVolumeRef.current > 0.05 ? lastNonZeroVolumeRef.current : 0.85;
      persistUser({
        ...user,
        voiceMuted: false,
        voiceEnabled: true,
        voiceVolume: restored,
      });
    } else {
      const currentVol = user.voiceVolume ?? 0.85;
      if (currentVol > 0.05) lastNonZeroVolumeRef.current = currentVol;
      persistUser({
        ...user,
        voiceMuted: true,
        voiceEnabled: false,
      });
    }
  }, [persistUser, user]);

  const setVoiceGender = useCallback(
    (gender: VoiceGender) => {
      if (!user) {
        setAnonVoice((prev) => ({ ...prev, gender }));
        return;
      }
      persistUser({
        ...user,
        voiceGender: gender,
      });
    },
    [persistUser, user],
  );

  const setVoiceRate = useCallback(
    (rawRate: number) => {
      const rate = clampRate(rawRate);
      if (!user) {
        setAnonVoice((prev) => ({ ...prev, rate }));
        return;
      }
      persistUser({
        ...user,
        voiceRate: rate,
      });
    },
    [persistUser, user],
  );

  const registerWithPassword = useCallback(
    async (payload: RegisterPayload) => {
      setAuthLoading(true);
      try {
        const { user: registeredUser } = await apiRegisterAccount(payload);
        persistUserLocalOnly(registeredUser);
      } finally {
        setAuthLoading(false);
      }
    },
    [persistUserLocalOnly],
  );

  const loginWithPassword = useCallback(
    async (payload: LoginPayload) => {
      setAuthLoading(true);
      try {
        const { user: loggedInUser } = await apiLoginAccount(payload);
        persistUserLocalOnly(loggedInUser);
      } finally {
        setAuthLoading(false);
      }
    },
    [persistUserLocalOnly],
  );

  const loginWithProvider = useCallback(
    async (
      provider: 'google' | 'facebook' | 'guest',
      consent: ConsentFlags = { acceptTerms: true, acceptPrivacy: true },
    ) => {
      setAuthLoading(true);
      try {
        const map = readUsersMap();
        const existingLocal = Object.values(map).find((u) => u.provider === provider);
        try {
          const { user: remoteUser } = await apiLoginOAuthOrQuick({
            provider,
            existingUserId: existingLocal?.id,
            acceptTerms: consent.acceptTerms,
            acceptPrivacy: consent.acceptPrivacy,
            consentVersion: CONSENT_VERSION_VN,
          });
          persistUserLocalOnly(remoteUser);
          return;
        } catch (err) {
          if (err instanceof Error && /điều khoản|dữ liệu cá nhân/i.test(err.message)) {
            throw err;
          }
          // Offline fallback
        }

        if (existingLocal) {
          persistUserLocalOnly(existingLocal);
          return;
        }
        const defaultName =
          provider === 'google'
            ? 'Học viên Google'
            : provider === 'facebook'
              ? 'Học viên Facebook'
              : 'Khách Trải Nghiệm';
        persistUserLocalOnly(
          createFreshProfile({
            id: `${provider}_${Date.now()}`,
            displayName: defaultName,
            provider,
          }),
        );
      } finally {
        setAuthLoading(false);
      }
    },
    [persistUserLocalOnly],
  );

  const registerQuickAccount = useCallback(
    async (
      displayName: string,
      consent: ConsentFlags = { acceptTerms: true, acceptPrivacy: true },
    ) => {
      setAuthLoading(true);
      try {
        const cleanName = displayName.trim() || 'Kỳ Thủ Mới';
        try {
          const { user: remoteUser } = await apiLoginOAuthOrQuick({
            provider: 'quick',
            displayName: cleanName,
            acceptTerms: consent.acceptTerms,
            acceptPrivacy: consent.acceptPrivacy,
            consentVersion: CONSENT_VERSION_VN,
          });
          persistUserLocalOnly(remoteUser);
          return;
        } catch (err) {
          if (err instanceof Error && /điều khoản|dữ liệu cá nhân/i.test(err.message)) {
            throw err;
          }
        }

        const profile = createFreshProfile({
          id: `quick_${Date.now()}`,
          displayName: cleanName,
          provider: 'quick',
        });
        persistUserLocalOnly(profile);
      } finally {
        setAuthLoading(false);
      }
    },
    [persistUserLocalOnly],
  );

  const updateAccountMeta = useCallback(
    async (params: { displayName?: string; bio?: string; username?: string }) => {
      if (!user) return;
      if (getStoredSessionToken()) {
        const updated = await apiUpdateAccountMeta(params);
        persistUserLocalOnly(updated);
        return;
      }
      persistUserLocalOnly({
        ...user,
        displayName: params.displayName?.trim() || user.displayName,
        bio: params.bio !== undefined ? params.bio.trim() : user.bio,
        username: params.username?.trim() || user.username,
      });
    },
    [persistUserLocalOnly, user],
  );

  const recordCompletedMatch = useCallback(
    async (match: CreateMatchPayload) => {
      const effectiveId = userRef.current?.id ?? user?.id ?? 'local_user';
      await apiRecordMatch(match, effectiveId);
      setMatchHistoryVersion((v) => v + 1);
    },
    [user?.id],
  );

  const logout = useCallback(() => {
    void apiLogoutSession();
    persistUserLocalOnly(null);
  }, [persistUserLocalOnly]);

  const chooseZeroBeginnerTrack = useCallback(() => {
    if (!user) return;
    persistUser({
      ...user,
      onboardingCompleted: true,
      learnerTrack: 'zero',
      eloRating: 400,
      tier: 'beginner',
      recommendedStageId: 'stage-0',
      unlockedStageIds: ['stage-0'],
    });
  }, [persistUser, user]);

  const applyEloTestResult = useCallback(
    (result: EloPlacementResult, newlyAnsweredIds?: string[]) => {
      if (!user) return;
      const mergedUnlocked = Array.from(
        new Set([...user.unlockedStageIds, ...result.unlockedStageIds]),
      );
      const prevSeen = user.recentEloQuestionIds ?? [];
      const mergedSeen = newlyAnsweredIds?.length
        ? Array.from(new Set([...prevSeen, ...newlyAnsweredIds])).slice(-24)
        : prevSeen;

      persistUser({
        ...user,
        onboardingCompleted: true,
        learnerTrack: 'tested',
        eloRating: result.estimatedElo,
        tier: result.tier,
        recommendedStageId: result.recommendedStageId,
        unlockedStageIds: mergedUnlocked,
        lastSkillScores: result.skillScores,
        lastPillarScores: result.pillarScores ?? user.lastPillarScores ?? null,
        lastRatingDeviation: result.ratingDeviation ?? user.lastRatingDeviation,
        recentEloQuestionIds: mergedSeen,
        xp: user.xp + 60,
      });
    },
    [persistUser, user],
  );

  const resetOnboardingToRetakeTest = useCallback(() => {
    if (!user) return;
    persistUser({
      ...user,
      onboardingCompleted: false,
    });
  }, [persistUser, user]);

  const completeLesson = useCallback(
    (lessonId: string, xpReward: number, stageId: string) => {
      if (!user) return;
      const alreadyDone = user.completedLessonIds.includes(lessonId);
      const nextCompleted = alreadyDone
        ? user.completedLessonIds
        : [...user.completedLessonIds, lessonId];
      const nextElo = alreadyDone ? user.eloRating : Math.min(1650, user.eloRating + 15);
      const { tier } = getTierByElo(nextElo);
      const nextUnlocked = user.unlockedStageIds.includes(stageId)
        ? user.unlockedStageIds
        : [...user.unlockedStageIds, stageId];

      persistUser({
        ...user,
        completedLessonIds: nextCompleted,
        xp: alreadyDone ? user.xp : user.xp + xpReward,
        eloRating: nextElo,
        tier,
        unlockedStageIds: nextUnlocked,
      });
    },
    [persistUser, user],
  );

  const completeStageBoss = useCallback(
    (stageId: string, xpReward: number, nextStageId?: string) => {
      if (!user) return;
      const existingBoss = user.completedBossStageIds ?? [];
      const alreadyBeat = existingBoss.includes(stageId);
      const nextBoss = alreadyBeat ? existingBoss : [...existingBoss, stageId];
      const nextElo = alreadyBeat ? user.eloRating : Math.min(1650, user.eloRating + 30);
      const { tier } = getTierByElo(nextElo);
      const nextUnlocked = new Set([...user.unlockedStageIds, stageId]);
      if (nextStageId) nextUnlocked.add(nextStageId);

      persistUser({
        ...user,
        completedBossStageIds: nextBoss,
        xp: alreadyBeat ? user.xp : user.xp + xpReward,
        eloRating: nextElo,
        tier,
        recommendedStageId: nextStageId ?? user.recommendedStageId,
        unlockedStageIds: Array.from(nextUnlocked),
      });
    },
    [persistUser, user],
  );

  const activateProKey = useCallback(
    (rawKey: string) => {
      if (!user) return { ok: false, messageVi: 'Bạn cần đăng nhập trước khi kích hoạt.' };
      const normalized = rawKey.trim().toUpperCase();
      const matched = VALID_PRO_KEYS[normalized];
      if (!matched) {
        return {
          ok: false,
          messageVi: 'Mã Key không hợp lệ. Dùng thử: DUCKCHESS-VIP-2027',
        };
      }
      persistUser({
        ...user,
        isPro: true,
        licenseKey: normalized,
      });
      return {
        ok: true,
        messageVi: `Kích hoạt thành công ${matched.label} (${matched.tierName})!`,
      };
    },
    [persistUser, user],
  );

  const toggleVoice = useCallback(() => {
    toggleVoiceMute();
  }, [toggleVoiceMute]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authLoading,
      boardTheme,
      setBoardTheme,
      voiceVolume,
      voiceMuted,
      voiceGender,
      voiceRate,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      registerWithPassword,
      loginWithPassword,
      loginWithProvider,
      registerQuickAccount,
      updateAccountMeta,
      recordCompletedMatch,
      matchHistoryVersion,
      logout,
      chooseZeroBeginnerTrack,
      applyEloTestResult,
      resetOnboardingToRetakeTest,
      completeLesson,
      completeStageBoss,
      activateProKey,
      toggleVoice,
    }),
    [
      user,
      authLoading,
      boardTheme,
      setBoardTheme,
      voiceVolume,
      voiceMuted,
      voiceGender,
      voiceRate,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      registerWithPassword,
      loginWithPassword,
      loginWithProvider,
      registerQuickAccount,
      updateAccountMeta,
      recordCompletedMatch,
      matchHistoryVersion,
      logout,
      chooseZeroBeginnerTrack,
      applyEloTestResult,
      resetOnboardingToRetakeTest,
      completeLesson,
      completeStageBoss,
      activateProKey,
      toggleVoice,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
