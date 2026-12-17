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
  apiApplyServerProgress,
  apiChangePassword,
  apiFetchCurrentUser,
  apiLoginAccount,
  apiLoginOAuthOrQuick,
  apiLogoutSession,
  apiRecordMatch,
  apiRegisterAccount,
  apiRevokeAllSessions,
  apiSyncLocalAccountSession,
  apiSyncUserProfile,
  apiUpdateAccountMeta,
  clearAllClientSessionStorage,
  hasActiveSessionAuth,
  type CreateMatchPayload,
  type LoginPayload,
  type RegisterPayload,
} from '@/services/duckchessApi';
import {
  CONSENT_VERSION_VN,
  getTierByElo,
  STORAGE_KEYS,
} from '@/shared/constants';
import { syncSpeechPreferences } from '@/utils/speech';
import type {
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
  internalVoiceCode: string | null;
  voiceGrants: { mahiru: string | null; dopamine: string | null; aatrox: string | null };
  isMahiruUnlocked: boolean;
  isDopamineUnlocked: boolean;
  isAatroxUnlocked: boolean;
  setVoiceVolume: (volume: number) => void;
  toggleVoiceMute: () => void;
  setVoiceGender: (gender: VoiceGender) => void;
  setVoiceRate: (rate: number) => void;
  unlockInternalVoice: (
    rawCode: string,
  ) => Promise<{ ok: boolean; voiceId?: 'mahiru' | 'dopamine' | 'aatrox'; messageVi: string }>;
  lockInternalVoice: (voiceId?: 'mahiru' | 'dopamine' | 'aatrox') => void;
  registerWithPassword: (payload: RegisterPayload) => Promise<void>;
  loginWithPassword: (payload: LoginPayload) => Promise<void>;
  loginWithProvider: (
    provider: 'guest',
    consent?: ConsentFlags,
  ) => Promise<void>;
  registerQuickAccount: (displayName: string, consent?: ConsentFlags) => Promise<void>;
  updateAccountMeta: (params: {
    displayName?: string;
    bio?: string;
    username?: string;
    currentPassword?: string;
  }) => Promise<void>;
  changeAccountPassword: (params: {
    currentPassword?: string;
    newPassword: string;
  }) => Promise<string>;
  revokeOtherSessions: (keepCurrent?: boolean) => Promise<string>;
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

const DEFAULT_VOICE_RATE = 1.3;
const RATE_MIGRATION_KEY = 'chesstutor_rate_migrated_v23';
const DEVICE_HIDE_PREFIX = 'duckchess_voice_hidden_';

function normalizeVoiceGender(v?: string): VoiceGender {
  if (v === 'mahiru' || v === 'dopamine' || v === 'aatrox' || v === 'male' || v === 'female') {
    return v;
  }
  return 'female';
}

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

function normalizeUserProfile(
  raw: UserProfile,
  migrateLegacyRate = false,
): UserProfile {
  const voiceMuted =
    typeof raw.voiceMuted === 'boolean' ? raw.voiceMuted : !raw.voiceEnabled;
  const gender = normalizeVoiceGender(raw.voiceGender);
  const isCustomVoice = gender === 'mahiru' || gender === 'dopamine' || gender === 'aatrox';
  let rate = raw.voiceRate ?? (isCustomVoice ? 1.0 : DEFAULT_VOICE_RATE);
  if (migrateLegacyRate && !isCustomVoice && Math.abs(rate - 1.2) < 0.01) {
    rate = 1.3;
  }
  const suffix = raw.id.replace(/[^0-9]/g, '').slice(-4) || '1024';
  return {
    ...raw,
    username: raw.username || slugifyUsername(raw.displayName || 'kythu', suffix),
    publicCode: raw.publicCode || `DC-${(raw.id.replace(/[^0-9]/g, '') + '104829').slice(0, 6)}`,
    bio: raw.bio ?? '',
    isPro: true,
    voiceEnabled: !voiceMuted,
    voiceVolume: clampVolume(raw.voiceVolume ?? 0.85),
    voiceMuted,
    voiceGender: gender,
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

  // Unlocked internal voice flags live strictly in React memory (grants are stored in HttpOnly cookies)
  const [unlockedVoices, setUnlockedVoices] = useState<{
    mahiru: boolean;
    dopamine: boolean;
    aatrox: boolean;
  }>({
    mahiru: false,
    dopamine: false,
    aatrox: false,
  });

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

  const isMahiruUnlocked = Boolean(user && unlockedVoices.mahiru);
  const isDopamineUnlocked = Boolean(user && unlockedVoices.dopamine);
  const isAatroxUnlocked = Boolean(user && unlockedVoices.aatrox);

  const voiceGrants = useMemo(
    () => ({
      mahiru: isMahiruUnlocked ? 'cookie-bound' : null,
      dopamine: isDopamineUnlocked ? 'cookie-bound' : null,
      aatrox: isAatroxUnlocked ? 'cookie-bound' : null,
    }),
    [isAatroxUnlocked, isDopamineUnlocked, isMahiruUnlocked],
  );
  const internalVoiceCode = voiceGrants.mahiru;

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
  const rawVoiceGender: VoiceGender = user
    ? normalizeVoiceGender(user.voiceGender)
    : anonVoice.gender;
  const isSelectedCustomLocked =
    (rawVoiceGender === 'mahiru' && !isMahiruUnlocked) ||
    (rawVoiceGender === 'dopamine' && !isDopamineUnlocked) ||
    (rawVoiceGender === 'aatrox' && !isAatroxUnlocked);
  const voiceGender: VoiceGender = isSelectedCustomLocked ? 'female' : rawVoiceGender;
  const voiceRate = clampRate(
    user
      ? isSelectedCustomLocked
        ? DEFAULT_VOICE_RATE
        : (user.voiceRate ?? DEFAULT_VOICE_RATE)
      : anonVoice.rate,
  );

  const persistUserLocalOnly = useCallback((next: UserProfile | null) => {
    const normalized = next ? normalizeUserProfile(next) : null;
    userRef.current = normalized;
    setUser(normalized);
    try {
      if (!normalized) {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
        return;
      }
      // Keep ONLY the active user in USERS_MAP so previous users' profiles never linger on shared devices
      writeUsersMap({ [normalized.id]: normalized });
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, normalized.id);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistUserPreferences = useCallback(
    (next: UserProfile | null) => {
      persistUserLocalOnly(next);
      if (next && hasActiveSessionAuth()) {
        void apiSyncUserProfile(normalizeUserProfile(next)).then((serverUser) => {
          if (serverUser) {
            persistUserLocalOnly(serverUser);
          }
        });
      }
    },
    [persistUserLocalOnly],
  );

  // Hydrate latest profile from HttpOnly cookie session (`/api/db/me`), or bridge legacy guest session
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const remoteUser = await apiFetchCurrentUser();
      if (!cancelled && remoteUser) {
        const localCur = userRef.current;
        const merged =
          localCur?.id === remoteUser.id &&
          (localCur.voiceGender === 'mahiru' ||
            localCur.voiceGender === 'dopamine' ||
            localCur.voiceGender === 'aatrox')
            ? {
                ...remoteUser,
                voiceGender: localCur.voiceGender,
                voiceRate: localCur.voiceRate ?? 1.0,
              }
            : remoteUser;
        persistUserLocalOnly(merged);
        return;
      }

      const localProfile = userRef.current;
      if (!cancelled && localProfile) {
        if (localProfile.provider === 'password') {
          // Password session expired or revoked remotely -> clear stale local profile cleanly
          clearAllClientSessionStorage();
          persistUserLocalOnly(null);
          return;
        }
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

  // Auto-sync 1-Code-Per-Account voice unlock status (sets HttpOnly expiring grant cookies on server)
  useEffect(() => {
    const activeUserId = user?.id ?? null;
    if (!activeUserId) {
      setUnlockedVoices({ mahiru: false, dopamine: false, aatrox: false });
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const curProfile = userRef.current;
        if (!hasActiveSessionAuth() && curProfile && curProfile.id === activeUserId && curProfile.provider !== 'password') {
          await apiSyncLocalAccountSession(curProfile);
        }
        if (cancelled) return;

        const res = await fetch('/api/voice/status', {
          method: 'GET',
          credentials: 'same-origin',
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          userId?: string;
          unlockedVoices?: string[];
          grants?: Partial<Record<'mahiru' | 'dopamine' | 'aatrox', string>>;
        };
        if (cancelled || !data.ok || data.userId !== activeUserId) return;

        let hideMahiru = false;
        let hideDopamine = false;
        let hideAatrox = false;
        try {
          hideMahiru = localStorage.getItem(`${DEVICE_HIDE_PREFIX}mahiru_${activeUserId}`) === '1';
          hideDopamine =
            localStorage.getItem(`${DEVICE_HIDE_PREFIX}dopamine_${activeUserId}`) === '1';
          hideAatrox = localStorage.getItem(`${DEVICE_HIDE_PREFIX}aatrox_${activeUserId}`) === '1';
        } catch {
          // ignore
        }

        const list = Array.isArray(data.unlockedVoices) ? data.unlockedVoices : [];
        const hasM = !hideMahiru && (list.includes('mahiru') || Boolean(data.grants?.mahiru));
        const hasD = !hideDopamine && (list.includes('dopamine') || Boolean(data.grants?.dopamine));
        const hasA = !hideAatrox && (list.includes('aatrox') || Boolean(data.grants?.aatrox));

        setUnlockedVoices({
          mahiru: hasM,
          dopamine: hasD,
          aatrox: hasA,
        });
      } catch {
        // Offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const setVoiceVolume = useCallback(
    (rawVolume: number) => {
      const vol = clampVolume(rawVolume);
      if (vol > 0.02) {
        lastNonZeroVolumeRef.current = vol;
      }
      const nextMuted = vol <= 0.001;
      const cur = userRef.current;
      if (!cur) {
        setAnonVoice((prev) => ({ ...prev, volume: vol, muted: nextMuted }));
        return;
      }
      persistUserPreferences({
        ...cur,
        voiceVolume: vol,
        voiceMuted: nextMuted,
        voiceEnabled: !nextMuted,
      });
    },
    [persistUserPreferences],
  );

  const toggleVoiceMute = useCallback(() => {
    const cur = userRef.current;
    if (!cur) {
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

    const currentlyMuted = cur.voiceMuted ?? !cur.voiceEnabled;
    if (currentlyMuted || (cur.voiceVolume ?? 0.85) <= 0.001) {
      const restored = lastNonZeroVolumeRef.current > 0.05 ? lastNonZeroVolumeRef.current : 0.85;
      persistUserPreferences({
        ...cur,
        voiceMuted: false,
        voiceEnabled: true,
        voiceVolume: restored,
      });
    } else {
      const currentVol = cur.voiceVolume ?? 0.85;
      if (currentVol > 0.05) lastNonZeroVolumeRef.current = currentVol;
      persistUserPreferences({
        ...cur,
        voiceMuted: true,
        voiceEnabled: false,
      });
    }
  }, [persistUserPreferences]);

  const setVoiceGender = useCallback(
    (gender: VoiceGender) => {
      if (gender === 'mahiru' && !isMahiruUnlocked) return;
      if (gender === 'dopamine' && !isDopamineUnlocked) return;
      if (gender === 'aatrox' && !isAatroxUnlocked) return;
      const cur = userRef.current;
      if (!cur) {
        setAnonVoice((prev) => ({ ...prev, gender }));
        return;
      }
      persistUserPreferences({
        ...cur,
        voiceGender: gender,
      });
    },
    [isAatroxUnlocked, isDopamineUnlocked, isMahiruUnlocked, persistUserPreferences],
  );

  const unlockInternalVoice = useCallback(
    async (
      rawCode: string,
    ): Promise<{ ok: boolean; voiceId?: 'mahiru' | 'dopamine' | 'aatrox'; messageVi: string }> => {
      const cleaned = rawCode.trim().toLowerCase();
      if (!cleaned) {
        return { ok: false, messageVi: 'Vui lòng nhập mã truy cập nội bộ.' };
      }
      const cur = userRef.current;
      if (!cur) {
        return {
          ok: false,
          messageVi: 'Vui lòng đăng nhập tài khoản trước khi kích hoạt mã nội bộ.',
        };
      }
      if (cur.provider !== 'password') {
        return {
          ok: false,
          messageVi:
            'Vui lòng đặt mật khẩu bảo vệ tài khoản trong mục Hồ sơ (góc dưới bên trái) trước khi kích hoạt mã nội bộ dùng 1 lần, để không mất mã khi đăng xuất hoặc đổi máy.',
        };
      }
      try {
        const res = await fetch('/api/voice/unlock', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'web-v1',
          },
          body: JSON.stringify({ code: cleaned }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          voiceId?: 'mahiru' | 'dopamine' | 'aatrox';
          messageVi?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            messageVi: data.error || 'Mã nội bộ không hợp lệ hoặc đã được tài khoản khác sử dụng.',
          };
        }
        const unlockedVoiceId: 'mahiru' | 'dopamine' | 'aatrox' =
          data.voiceId === 'aatrox'
            ? 'aatrox'
            : data.voiceId === 'dopamine'
              ? 'dopamine'
              : 'mahiru';
        try {
          localStorage.removeItem(`${DEVICE_HIDE_PREFIX}${unlockedVoiceId}_${cur.id}`);
        } catch {
          // ignore
        }
        setUnlockedVoices((prev) => ({ ...prev, [unlockedVoiceId]: true }));
        syncSpeechPreferences({
          gender: unlockedVoiceId,
          rate: 1.0,
        });
        persistUserPreferences({
          ...cur,
          voiceGender: unlockedVoiceId,
          voiceRate: 1.0,
        });
        return {
          ok: true,
          voiceId: unlockedVoiceId,
          messageVi:
            data.messageVi ||
            'Đã kích hoạt thành công! Mã này đã được gắn vĩnh viễn cho riêng tài khoản của bạn.',
        };
      } catch {
        return {
          ok: false,
          messageVi: 'Không thể kết nối máy chủ để kiểm tra mã lúc này.',
        };
      }
    },
    [persistUserPreferences],
  );

  const lockInternalVoice = useCallback(
    (targetVoiceId?: 'mahiru' | 'dopamine' | 'aatrox') => {
      const cur = userRef.current;
      const targets: Array<'mahiru' | 'dopamine' | 'aatrox'> = targetVoiceId
        ? [targetVoiceId]
        : ['mahiru', 'dopamine', 'aatrox'];
      setUnlockedVoices((prev) => {
        const next = { ...prev };
        for (const vid of targets) {
          next[vid] = false;
          if (cur) {
            try {
              localStorage.setItem(`${DEVICE_HIDE_PREFIX}${vid}_${cur.id}`, '1');
            } catch {
              // ignore
            }
          }
        }
        return next;
      });

      if (cur && targets.includes(cur.voiceGender as 'mahiru' | 'dopamine' | 'aatrox')) {
        syncSpeechPreferences({ gender: 'female', rate: 1.3 });
        persistUserPreferences({
          ...cur,
          voiceGender: 'female',
          voiceRate: 1.3,
        });
      }
    },
    [persistUserPreferences],
  );

  const setVoiceRate = useCallback(
    (rawRate: number) => {
      const rate = clampRate(rawRate);
      const cur = userRef.current;
      if (!cur) {
        setAnonVoice((prev) => ({ ...prev, rate }));
        return;
      }
      persistUserPreferences({
        ...cur,
        voiceRate: rate,
      });
    },
    [persistUserPreferences],
  );

  const registerWithPassword = useCallback(
    async (payload: RegisterPayload) => {
      setAuthLoading(true);
      try {
        clearAllClientSessionStorage();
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
        clearAllClientSessionStorage();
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
      provider: 'guest',
      consent: ConsentFlags = { acceptTerms: true, acceptPrivacy: true },
    ) => {
      setAuthLoading(true);
      try {
        clearAllClientSessionStorage();
        const { user: remoteUser } = await apiLoginOAuthOrQuick({
          provider,
          acceptTerms: consent.acceptTerms,
          acceptPrivacy: consent.acceptPrivacy,
          consentVersion: CONSENT_VERSION_VN,
        });
        persistUserLocalOnly(remoteUser);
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
        clearAllClientSessionStorage();
        const cleanName = displayName.trim() || 'Kỳ Thủ Mới';
        const { user: remoteUser } = await apiLoginOAuthOrQuick({
          provider: 'quick',
          displayName: cleanName,
          acceptTerms: consent.acceptTerms,
          acceptPrivacy: consent.acceptPrivacy,
          consentVersion: CONSENT_VERSION_VN,
        });
        persistUserLocalOnly(remoteUser);
      } finally {
        setAuthLoading(false);
      }
    },
    [persistUserLocalOnly],
  );

  const updateAccountMeta = useCallback(
    async (params: {
      displayName?: string;
      bio?: string;
      username?: string;
      currentPassword?: string;
    }) => {
      if (!user) return;
      const updated = await apiUpdateAccountMeta(params);
      persistUserLocalOnly(updated);
    },
    [persistUserLocalOnly, user],
  );

  const changeAccountPassword = useCallback(
    async (params: { currentPassword?: string; newPassword: string }): Promise<string> => {
      const { user: updated, messageVi } = await apiChangePassword(params);
      persistUserLocalOnly(updated);
      return messageVi;
    },
    [persistUserLocalOnly],
  );

  const revokeOtherSessions = useCallback(
    async (keepCurrent = true): Promise<string> => {
      const { messageVi } = await apiRevokeAllSessions(keepCurrent);
      if (!keepCurrent) {
        clearAllClientSessionStorage();
        persistUserLocalOnly(null);
      }
      return messageVi;
    },
    [persistUserLocalOnly],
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
    clearAllClientSessionStorage();
    setUnlockedVoices({ mahiru: false, dopamine: false, aatrox: false });
    syncSpeechPreferences({
      internalVoiceCode: null,
      voiceGrants: { mahiru: null, dopamine: null, aatrox: null },
      gender: 'female',
      rate: 1.3,
    });
    void apiLogoutSession();
    persistUserLocalOnly(null);
  }, [persistUserLocalOnly]);

  const chooseZeroBeginnerTrack = useCallback(() => {
    if (!user) return;
    persistUserLocalOnly({
      ...user,
      onboardingCompleted: true,
      learnerTrack: 'zero',
      eloRating: 400,
      tier: 'beginner',
      recommendedStageId: 'stage-0',
      unlockedStageIds: ['stage-0'],
    });
    void apiApplyServerProgress({ action: 'choose_zero_track' }).then((srv) => {
      if (srv) persistUserLocalOnly(srv);
    });
  }, [persistUserLocalOnly, user]);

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

      const boundedElo = Math.max(250, Math.min(1650, Math.round(result.estimatedElo)));
      const { tier } = getTierByElo(boundedElo);
      persistUserLocalOnly({
        ...user,
        onboardingCompleted: true,
        learnerTrack: 'tested',
        eloRating: boundedElo,
        tier,
        recommendedStageId: result.recommendedStageId,
        unlockedStageIds: mergedUnlocked,
        lastSkillScores: result.skillScores,
        lastPillarScores: result.pillarScores ?? user.lastPillarScores ?? null,
        lastRatingDeviation: result.ratingDeviation ?? user.lastRatingDeviation,
        recentEloQuestionIds: mergedSeen,
        xp: user.xp + 60,
      });

      void apiApplyServerProgress({
        action: 'complete_elo_test',
        estimatedElo: boundedElo,
        skillScores: result.skillScores,
        pillarScores: result.pillarScores ?? null,
        ratingDeviation: result.ratingDeviation,
        recentEloQuestionIds: mergedSeen,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly, user],
  );

  const resetOnboardingToRetakeTest = useCallback(() => {
    if (!user) return;
    persistUserLocalOnly({
      ...user,
      onboardingCompleted: false,
    });
    void apiApplyServerProgress({ action: 'reset_onboarding' }).then((srv) => {
      if (srv) persistUserLocalOnly(srv);
    });
  }, [persistUserLocalOnly, user]);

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

      persistUserLocalOnly({
        ...user,
        completedLessonIds: nextCompleted,
        xp: alreadyDone ? user.xp : user.xp + xpReward,
        eloRating: nextElo,
        tier,
        unlockedStageIds: nextUnlocked,
      });

      void apiApplyServerProgress({
        action: 'complete_lesson',
        lessonId,
        stageId,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly, user],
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

      persistUserLocalOnly({
        ...user,
        completedBossStageIds: nextBoss,
        xp: alreadyBeat ? user.xp : user.xp + xpReward,
        eloRating: nextElo,
        tier,
        recommendedStageId: nextStageId ?? user.recommendedStageId,
        unlockedStageIds: Array.from(nextUnlocked),
      });

      void apiApplyServerProgress({
        action: 'complete_boss',
        stageId,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly, user],
  );

  const activateProKey = useCallback(
    (_rawKey: string) => {
      return {
        ok: true,
        messageVi: 'Toàn bộ 56 bài học và tính năng phân tích trên DuckChess hiện đang miễn phí 100%!',
      };
    },
    [],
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
      internalVoiceCode,
      voiceGrants,
      isMahiruUnlocked,
      isDopamineUnlocked,
      isAatroxUnlocked,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      unlockInternalVoice,
      lockInternalVoice,
      registerWithPassword,
      loginWithPassword,
      loginWithProvider,
      registerQuickAccount,
      updateAccountMeta,
      changeAccountPassword,
      revokeOtherSessions,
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
      internalVoiceCode,
      voiceGrants,
      isMahiruUnlocked,
      isDopamineUnlocked,
      isAatroxUnlocked,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      unlockInternalVoice,
      lockInternalVoice,
      registerWithPassword,
      loginWithPassword,
      loginWithProvider,
      registerQuickAccount,
      updateAccountMeta,
      changeAccountPassword,
      revokeOtherSessions,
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
