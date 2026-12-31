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
  apiBuyPieceTheme,
  apiChangePassword,
  apiClaimDailyGemCheckin,
  apiClaimGemMilestone,
  apiFetchCurrentUser,
  apiFetchGemWalletStatus,
  apiLoginAccount,
  apiLoginOAuthOrQuick,
  apiLogoutSession,
  apiOpenVoiceChest,
  apiRecordMatch,
  apiRegisterAccount,
  apiRevokeAllSessions,
  apiSyncLocalAccountSession,
  apiSyncUserProfile,
  apiUpdateAccountMeta,
  apiUpgradeGuestAccount,
  clearAllClientSessionStorage,
  getStoredSessionToken,
  hasActiveSessionAuth,
  type CreateMatchPayload,
  type LoginPayload,
  type RegisterPayload,
} from '@/services/duckchessApi';
import {
  BOARD_THEMES,
  CONSENT_VERSION_VN,
  getTierByElo,
  PIECE_THEMES,
  STORAGE_KEYS,
} from '@/shared/constants';
import {
  isPaidShopPieceTheme,
  setActivePieceTheme,
  setVerifiedOwnedShopPieceThemes,
} from '@/components/ChessPieces';
import { isBoardSfxMuted, setBoardSfxMuted } from '@/utils/chessSounds';
import { speakVietnamese, syncSpeechPreferences } from '@/utils/speech';
import type {
  BoardThemeId,
  EloPlacementResult,
  GemMilestoneKey,
  GemWalletStatus,
  PieceThemeId,
  PieceThemePurchaseResult,
  ShopPieceThemeId,
  SpecialVoiceId,
  UserProfile,
  VoiceChestOpenResult,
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
  pieceTheme: PieceThemeId;
  setPieceTheme: (theme: PieceThemeId) => void;
  voiceVolume: number;
  voiceMuted: boolean;
  voiceGender: VoiceGender;
  voiceRate: number;
  sfxMuted: boolean;
  toggleSfxMute: () => void;
  internalVoiceCode: string | null;
  voiceGrants: {
    mahiru: string | null;
    dopamine: string | null;
    aatrox: string | null;
    rem: string | null;
    luffy: string | null;
    doraemon: string | null;
  };
  isMahiruUnlocked: boolean;
  isDopamineUnlocked: boolean;
  isAatroxUnlocked: boolean;
  isRemUnlocked: boolean;
  isLuffyUnlocked: boolean;
  isDoraemonUnlocked: boolean;
  isVoiceStatusPending: boolean;
  setVoiceVolume: (volume: number) => void;
  toggleVoiceMute: () => void;
  setVoiceGender: (gender: VoiceGender) => void;
  setVoiceRate: (rate: number) => void;
  unlockInternalVoice: (
    rawCode: string,
  ) => Promise<{
    ok: boolean;
    voiceId?: SpecialVoiceId;
    messageVi: string;
  }>;
  lockInternalVoice: (voiceId?: SpecialVoiceId) => void;
  markLuffyVoiceUnlockedFromBoss: (autoEquip?: boolean) => void;
  refreshVoiceStatus: (options?: {
    forceFormSync?: boolean;
  }) => Promise<{ mahiruUnlocked: boolean; newlyGranted: boolean }>;
  reviewRewardToast: string | null;
  dismissReviewRewardToast: () => void;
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
    avatarColor?: string;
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
  recordPracticeSession: (params: {
    mode: 'blitz_3m' | 'survival_3' | 'themed' | 'coord_60s' | 'endgame';
    score: number;
    puzzlesSolved?: number;
    endgameId?: string;
  }) => void;
  completeOpeningDrill: (openingId: string) => void;
  completeMistakeClinic: (mistakesFixed: number) => void;
  activateProKey: (rawKey: string) => { ok: boolean; messageVi: string };
  toggleVoice: () => void;
  gemWalletStatus: GemWalletStatus | null;
  refreshGemWalletStatus: () => Promise<GemWalletStatus | null>;
  claimDailyGemCheckin: () => Promise<{
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
  }>;
  claimGemMilestone: (milestone: GemMilestoneKey) => Promise<{
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
  }>;
  openVoiceChest: () => Promise<VoiceChestOpenResult>;
  commitChestVoiceUnlock: (voiceId: SpecialVoiceId, autoEquip?: boolean) => void;
  ownedPieceThemes: ShopPieceThemeId[];
  isPieceThemeOwned: (themeId: PieceThemeId) => boolean;
  buyPieceTheme: (themeId: ShopPieceThemeId) => Promise<PieceThemePurchaseResult>;
  pieceShopOpen: boolean;
  openPieceShop: () => void;
  closePieceShop: () => void;
  pieceSpawnNonce: number;
  triggerPieceSpawnCascade: () => void;
  upgradeGuestAccount: (params: {
    username: string;
    newPassword: string;
    displayName?: string;
  }) => Promise<string>;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_VOICE_RATE = 1.3;
const RATE_MIGRATION_KEY = 'chesstutor_rate_migrated_v23';
const DEVICE_HIDE_PREFIX = 'duckchess_voice_hidden_';
const UNLOCKED_VOICES_HINT_PREFIX = 'duckchess_unlocked_voices_hint_';

type UnlockedVoicesFlags = Record<SpecialVoiceId, boolean>;

const EMPTY_UNLOCKED_VOICES: UnlockedVoicesFlags = {
  mahiru: false,
  dopamine: false,
  aatrox: false,
  rem: false,
  luffy: false,
  doraemon: false,
};

function clearStaleDeviceVoiceHideKeys(userId: string | null): void {
  if (!userId) return;
  try {
    for (const vid of ['mahiru', 'dopamine', 'aatrox', 'rem', 'luffy', 'doraemon'] as const) {
      localStorage.removeItem(`${DEVICE_HIDE_PREFIX}${vid}_${userId}`);
    }
  } catch {
    // Ignore storage errors
  }
}

function readUnlockedVoicesHint(userId: string | null): UnlockedVoicesFlags {
  if (!userId) {
    return { ...EMPTY_UNLOCKED_VOICES };
  }
  clearStaleDeviceVoiceHideKeys(userId);
  try {
    const raw = localStorage.getItem(`${UNLOCKED_VOICES_HINT_PREFIX}${userId}`);
    if (!raw) {
      return { ...EMPTY_UNLOCKED_VOICES };
    }
    const parsed = JSON.parse(raw) as Partial<Record<SpecialVoiceId, boolean>>;
    return {
      mahiru: Boolean(parsed.mahiru),
      dopamine: Boolean(parsed.dopamine),
      aatrox: Boolean(parsed.aatrox),
      rem: Boolean(parsed.rem),
      luffy: Boolean(parsed.luffy),
      doraemon: Boolean(parsed.doraemon),
    };
  } catch {
    return { ...EMPTY_UNLOCKED_VOICES };
  }
}

function writeUnlockedVoicesHint(
  userId: string | null,
  flags: UnlockedVoicesFlags,
): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${UNLOCKED_VOICES_HINT_PREFIX}${userId}`, JSON.stringify(flags));
  } catch {
    // Ignore storage errors
  }
}

function normalizeVoiceGender(v?: string): VoiceGender {
  if (
    v === 'mahiru' ||
    v === 'dopamine' ||
    v === 'aatrox' ||
    v === 'rem' ||
    v === 'luffy' ||
    v === 'doraemon' ||
    v === 'male' ||
    v === 'female'
  ) {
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
  const isCustomVoice =
    gender === 'mahiru' ||
    gender === 'dopamine' ||
    gender === 'aatrox' ||
    gender === 'rem' ||
    gender === 'luffy' ||
    gender === 'doraemon';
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
    sfxMuted: typeof raw.sfxMuted === 'boolean' ? raw.sfxMuted : false,
    completedBossStageIds: raw.completedBossStageIds ?? [],
    masteredOpeningIds: raw.masteredOpeningIds ?? [],
    completedEndgameIds: raw.completedEndgameIds ?? [],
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

const VALID_SHOP_PIECE_THEMES = new Set<ShopPieceThemeId>(['sweet', 'wizard']);

function isUserAccountSecured(u: UserProfile | null | undefined): boolean {
  return Boolean(u && (u.hasPassword || u.provider === 'password' || u.provider === 'google'));
}

function clearOwnedPieceThemesHint(userId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      localStorage.removeItem(`${STORAGE_KEYS.OWNED_PIECE_THEMES_HINT}_${userId}`);
    }
  } catch {
    // Ignore storage errors
  }
}

function writeOwnedPieceThemesHint(userId: string | null, list: ShopPieceThemeId[]): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    if (list.length === 0) {
      localStorage.removeItem(`${STORAGE_KEYS.OWNED_PIECE_THEMES_HINT}_${userId}`);
      return;
    }
    localStorage.setItem(`${STORAGE_KEYS.OWNED_PIECE_THEMES_HINT}_${userId}`, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOARD_THEME);
      if (saved && Object.prototype.hasOwnProperty.call(BOARD_THEMES, saved)) {
        return saved as BoardThemeId;
      }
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

  const pendingSavedShopThemeRef = useRef<ShopPieceThemeId | null>((() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PIECE_THEME);
      if (saved && isPaidShopPieceTheme(saved)) {
        return saved as ShopPieceThemeId;
      }
    } catch {
      // Ignore
    }
    return null;
  })());

  const [pieceTheme, setPieceThemeState] = useState<PieceThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PIECE_THEME);
      if (saved && Object.prototype.hasOwnProperty.call(PIECE_THEMES, saved)) {
        if (isPaidShopPieceTheme(saved)) {
          setActivePieceTheme('neo');
          return 'neo';
        }
        setActivePieceTheme(saved as PieceThemeId);
        return saved as PieceThemeId;
      }
    } catch {
      // Ignore
    }
    setActivePieceTheme('neo');
    return 'neo';
  });

  const pieceThemeRef = useRef<PieceThemeId>(pieceTheme);
  pieceThemeRef.current = pieceTheme;
  const ownedPieceThemesRef = useRef<ShopPieceThemeId[]>([]);

  const downgradePaidPieceThemeToNeo = useCallback(() => {
    pendingSavedShopThemeRef.current = null;
    setActivePieceTheme('neo');
    if (isPaidShopPieceTheme(pieceThemeRef.current)) {
      pieceThemeRef.current = 'neo';
      setPieceThemeState('neo');
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PIECE_THEME);
      if (saved && isPaidShopPieceTheme(saved)) {
        localStorage.setItem(STORAGE_KEYS.PIECE_THEME, 'neo');
      }
    } catch {
      // Ignore
    }
  }, []);

  const setPieceTheme = useCallback(
    (nextTheme: PieceThemeId) => {
      if (
        isPaidShopPieceTheme(nextTheme) &&
        !ownedPieceThemesRef.current.includes(nextTheme as ShopPieceThemeId)
      ) {
        downgradePaidPieceThemeToNeo();
        return;
      }
      pendingSavedShopThemeRef.current = null;
      pieceThemeRef.current = nextTheme;
      setPieceThemeState(nextTheme);
      setActivePieceTheme(nextTheme);
      try {
        localStorage.setItem(STORAGE_KEYS.PIECE_THEME, nextTheme);
      } catch {
        // Ignore
      }
      const pairedBoard = PIECE_THEMES[nextTheme]?.autoBoardTheme;
      if (pairedBoard && Object.prototype.hasOwnProperty.call(BOARD_THEMES, pairedBoard)) {
        setBoardTheme(pairedBoard);
      }
      if (nextTheme === 'sweet' || nextTheme === 'wizard') {
        if (pieceShopOpenRef.current) {
          pendingBoardSpawnOnShopCloseRef.current = true;
        } else {
          setPieceSpawnNonce((n) => n + 1);
        }
      }
    },
    [downgradePaidPieceThemeToNeo, setBoardTheme],
  );

  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [matchHistoryVersion, setMatchHistoryVersion] = useState<number>(0);
  const [gemWalletStatus, setGemWalletStatus] = useState<GemWalletStatus | null>(null);
  const [pieceShopOpen, setPieceShopOpen] = useState<boolean>(false);
  const [pieceSpawnNonce, setPieceSpawnNonce] = useState<number>(0);
  const pieceShopOpenRef = useRef<boolean>(false);
  pieceShopOpenRef.current = pieceShopOpen;
  const pendingBoardSpawnOnShopCloseRef = useRef<boolean>(false);

  const triggerPieceSpawnCascade = useCallback(() => {
    setPieceSpawnNonce((n) => n + 1);
  }, []);

  const openPieceShop = useCallback(() => {
    pendingBoardSpawnOnShopCloseRef.current = false;
    setPieceShopOpen(true);
  }, []);

  const closePieceShop = useCallback(() => {
    setPieceShopOpen(false);
    if (pendingBoardSpawnOnShopCloseRef.current) {
      pendingBoardSpawnOnShopCloseRef.current = false;
      setPieceSpawnNonce((n) => n + 1);
    }
  }, []);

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

  // Unlocked internal voice UI flags (actual audio & assets remain strictly gated by HttpOnly session + D1 on server)
  const [unlockedVoices, setUnlockedVoices] = useState<UnlockedVoicesFlags>(() =>
    readUnlockedVoicesHint(user?.id ?? null),
  );
  const [voiceStatusResolvedUserId, setVoiceStatusResolvedUserId] = useState<string | null>(null);
  const [ownedPieceThemes, setOwnedPieceThemes] = useState<ShopPieceThemeId[]>([]);
  const [, setGemStatusResolvedUserId] = useState<string | null>(null);

  const isPieceThemeOwned = useCallback(
    (themeId: PieceThemeId): boolean => {
      if (!isPaidShopPieceTheme(themeId)) return true;
      return Boolean(
        isUserAccountSecured(user) && ownedPieceThemes.includes(themeId as ShopPieceThemeId),
      );
    },
    [ownedPieceThemes, user],
  );

  // Reset verified shop piece themes synchronously on user switch & whenever account is missing or unsecured
  useEffect(() => {
    ownedPieceThemesRef.current = [];
    setOwnedPieceThemes([]);
    setVerifiedOwnedShopPieceThemes([]);
    setGemStatusResolvedUserId(null);
  }, [user?.id]);

  useEffect(() => {
    if (!user || !isUserAccountSecured(user)) {
      ownedPieceThemesRef.current = [];
      setOwnedPieceThemes([]);
      setVerifiedOwnedShopPieceThemes([]);
      clearOwnedPieceThemesHint(user?.id ?? null);
      downgradePaidPieceThemeToNeo();
    }
  }, [downgradePaidPieceThemeToNeo, user]);

  const isMahiruUnlocked = Boolean(user && unlockedVoices.mahiru);
  const isDopamineUnlocked = Boolean(user && unlockedVoices.dopamine);
  const isAatroxUnlocked = Boolean(user && unlockedVoices.aatrox);
  const isRemUnlocked = Boolean(user && unlockedVoices.rem);
  const isLuffyUnlocked = Boolean(user && unlockedVoices.luffy);
  const isDoraemonUnlocked = Boolean(user && unlockedVoices.doraemon);
  const unlockedVoicesRef = useRef(unlockedVoices);
  unlockedVoicesRef.current = unlockedVoices;
  const [reviewRewardToast, setReviewRewardToast] = useState<string | null>(null);
  const dismissReviewRewardToast = useCallback(() => setReviewRewardToast(null), []);

  const voiceGrants = useMemo(
    () => ({
      mahiru: isMahiruUnlocked ? 'cookie-bound' : null,
      dopamine: isDopamineUnlocked ? 'cookie-bound' : null,
      aatrox: isAatroxUnlocked ? 'cookie-bound' : null,
      rem: isRemUnlocked ? 'cookie-bound' : null,
      luffy: isLuffyUnlocked ? 'cookie-bound' : null,
      doraemon: isDoraemonUnlocked ? 'cookie-bound' : null,
    }),
    [
      isAatroxUnlocked,
      isDopamineUnlocked,
      isDoraemonUnlocked,
      isLuffyUnlocked,
      isMahiruUnlocked,
      isRemUnlocked,
    ],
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

  const [anonSfxMuted, setAnonSfxMuted] = useState<boolean>(() => isBoardSfxMuted());
  const sfxMuted = user ? Boolean(user.sfxMuted ?? isBoardSfxMuted()) : anonSfxMuted;

  useEffect(() => {
    setBoardSfxMuted(sfxMuted);
  }, [sfxMuted]);

  const voiceVolume = clampVolume(user ? (user.voiceVolume ?? 0.85) : anonVoice.volume);
  const voiceMuted = user ? (user.voiceMuted ?? !user.voiceEnabled) : anonVoice.muted;
  const rawVoiceGender: VoiceGender = user
    ? normalizeVoiceGender(user.voiceGender)
    : anonVoice.gender;
  const isCustomRawVoice =
    rawVoiceGender === 'mahiru' ||
    rawVoiceGender === 'dopamine' ||
    rawVoiceGender === 'aatrox' ||
    rawVoiceGender === 'rem' ||
    rawVoiceGender === 'luffy' ||
    rawVoiceGender === 'doraemon';
  const hasCachedCustomUnlock =
    (rawVoiceGender === 'mahiru' && isMahiruUnlocked) ||
    (rawVoiceGender === 'dopamine' && isDopamineUnlocked) ||
    (rawVoiceGender === 'aatrox' && isAatroxUnlocked) ||
    (rawVoiceGender === 'rem' && isRemUnlocked) ||
    (rawVoiceGender === 'luffy' && isLuffyUnlocked) ||
    (rawVoiceGender === 'doraemon' && isDoraemonUnlocked);
  // Only pending when a custom voice is selected without a warm cache hint yet while /api/voice/status is in flight
  const isVoiceStatusPending = Boolean(
    user && isCustomRawVoice && !hasCachedCustomUnlock && voiceStatusResolvedUserId !== user.id,
  );
  // Do NOT prematurely downgrade a saved custom voice to 'female' during the brief F5 /api/voice/status check;
  // server /api/tts strictly enforces HttpOnly session + D1 ownership, and once status resolves, locked voices revert cleanly.
  const isSelectedCustomLocked =
    !isVoiceStatusPending &&
    ((rawVoiceGender === 'mahiru' && !isMahiruUnlocked) ||
      (rawVoiceGender === 'dopamine' && !isDopamineUnlocked) ||
      (rawVoiceGender === 'aatrox' && !isAatroxUnlocked) ||
      (rawVoiceGender === 'rem' && !isRemUnlocked) ||
      (rawVoiceGender === 'luffy' && !isLuffyUnlocked) ||
      (rawVoiceGender === 'doraemon' && !isDoraemonUnlocked));
  const voiceGender: VoiceGender = isSelectedCustomLocked ? 'female' : rawVoiceGender;
  const voiceRate = clampRate(
    user
      ? isSelectedCustomLocked
        ? DEFAULT_VOICE_RATE
        : (user.voiceRate ?? (isCustomRawVoice ? 1.0 : DEFAULT_VOICE_RATE))
      : anonVoice.rate,
  );

  // Synchronously keep speech.ts livePrefs aligned BEFORE any child component's mount useEffect runs!
  syncSpeechPreferences({
    gender: voiceGender,
    rate: voiceRate,
    volume: voiceVolume,
    muted: voiceMuted,
    internalVoiceCode,
    voiceGrants,
  });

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

  const toggleSfxMute = useCallback(() => {
    const nextMuted = !sfxMuted;
    setBoardSfxMuted(nextMuted);
    setAnonSfxMuted(nextMuted);
    const cur = userRef.current;
    if (cur) {
      persistUserPreferences({
        ...cur,
        sfxMuted: nextMuted,
      });
    }
  }, [persistUserPreferences, sfxMuted]);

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
            localCur.voiceGender === 'aatrox' ||
            localCur.voiceGender === 'rem' ||
            localCur.voiceGender === 'luffy' ||
            localCur.voiceGender === 'doraemon')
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

  const refreshVoiceStatus = useCallback(
    async (options?: {
      forceFormSync?: boolean;
    }): Promise<{ mahiruUnlocked: boolean; newlyGranted: boolean }> => {
      const curProfile = userRef.current;
      const activeUserId = curProfile?.id ?? null;
      if (!activeUserId) {
        setUnlockedVoices({ ...EMPTY_UNLOCKED_VOICES });
        setVoiceStatusResolvedUserId(null);
        setGemWalletStatus(null);
        return { mahiruUnlocked: false, newlyGranted: false };
      }

      try {
        if (
          !hasActiveSessionAuth() &&
          curProfile &&
          curProfile.id === activeUserId &&
          curProfile.provider !== 'password'
        ) {
          await apiSyncLocalAccountSession(curProfile);
        }

        const endpoint = options?.forceFormSync
          ? '/api/voice/status?syncForm=1'
          : '/api/voice/status';
        const bearerToken = getStoredSessionToken();
        const res = await fetch(endpoint, {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-DuckChess-Client': 'web-v1',
            ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
          },
        });
        if (!res.ok) {
          setVoiceStatusResolvedUserId(activeUserId);
          return {
            mahiruUnlocked: unlockedVoicesRef.current.mahiru,
            newlyGranted: false,
          };
        }
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          userId?: string;
          newlyGrantedFromReview?: boolean;
          unlockedVoices?: string[];
          grants?: Partial<Record<SpecialVoiceId, string>>;
        };
        if (!data.ok || data.userId !== activeUserId) {
          setVoiceStatusResolvedUserId(activeUserId);
          return {
            mahiruUnlocked: unlockedVoicesRef.current.mahiru,
            newlyGranted: false,
          };
        }

        clearStaleDeviceVoiceHideKeys(activeUserId);

        const list = Array.isArray(data.unlockedVoices) ? data.unlockedVoices : [];
        const hasM = list.includes('mahiru') || Boolean(data.grants?.mahiru);
        const hasD = list.includes('dopamine') || Boolean(data.grants?.dopamine);
        const hasA = list.includes('aatrox') || Boolean(data.grants?.aatrox);
        const hasR = list.includes('rem') || Boolean(data.grants?.rem);
        const hasL = list.includes('luffy') || Boolean(data.grants?.luffy);
        const hasDor = list.includes('doraemon') || Boolean(data.grants?.doraemon);
        const wasM = unlockedVoicesRef.current.mahiru;
        const newlyGranted = Boolean(data.newlyGrantedFromReview || (!wasM && hasM && options?.forceFormSync));

        const nextFlags: UnlockedVoicesFlags = {
          mahiru: hasM,
          dopamine: hasD,
          aatrox: hasA,
          rem: hasR,
          luffy: hasL,
          doraemon: hasDor,
        };
        setUnlockedVoices(nextFlags);
        writeUnlockedVoicesHint(activeUserId, nextFlags);
        setVoiceStatusResolvedUserId(activeUserId);

        if (newlyGranted && userRef.current?.id === activeUserId) {
          const latest = userRef.current;
          persistUserPreferences({
            ...latest,
            voiceGender: 'mahiru',
            voiceRate: 1.0,
          });
          setReviewRewardToast(
            `Đã tự động mở khóa và bật giọng Trợ lý Mahiru cho tài khoản ${
              latest.publicCode ?? `@${latest.username ?? 'của bạn'}`
            }! Cảm ơn đánh giá của bạn.`,
          );
          syncSpeechPreferences({
            gender: 'mahiru',
            rate: 1.0,
            volume: latest.voiceVolume && latest.voiceVolume > 0.02 ? latest.voiceVolume : 0.85,
            muted: false,
            internalVoiceCode: 'cookie-bound',
            voiceGrants: {
              mahiru: 'cookie-bound',
              dopamine: hasD ? 'cookie-bound' : null,
              aatrox: hasA ? 'cookie-bound' : null,
              rem: hasR ? 'cookie-bound' : null,
              luffy: hasL ? 'cookie-bound' : null,
              doraemon: hasDor ? 'cookie-bound' : null,
            },
          });
          speakVietnamese(
            'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
            {
              gender: 'mahiru',
              rate: 1.0,
              volume: latest.voiceVolume && latest.voiceVolume > 0.02 ? latest.voiceVolume : 0.85,
              muted: false,
              force: true,
              mood: 'celebrate',
            },
          );
        }

        return { mahiruUnlocked: hasM, newlyGranted };
      } catch {
        setVoiceStatusResolvedUserId(activeUserId);
        return {
          mahiruUnlocked: unlockedVoicesRef.current.mahiru,
          newlyGranted: false,
        };
      }
    },
    [persistUserPreferences],
  );

  // Auto-sync voice unlock status on login/mount AND whenever user returns from Google Form tab
  useEffect(() => {
    const activeUserId = user?.id ?? null;
    if (!activeUserId) {
      setUnlockedVoices({ ...EMPTY_UNLOCKED_VOICES });
      setVoiceStatusResolvedUserId(null);
      setGemWalletStatus(null);
      return;
    }

    setUnlockedVoices(readUnlockedVoicesHint(activeUserId));
    void refreshVoiceStatus();

    const handleTabReturn = () => {
      if (document.visibilityState === 'hidden') return;
      if (!unlockedVoicesRef.current.mahiru) {
        void refreshVoiceStatus({ forceFormSync: true });
      }
    };

    window.addEventListener('focus', handleTabReturn);
    document.addEventListener('visibilitychange', handleTabReturn);
    return () => {
      window.removeEventListener('focus', handleTabReturn);
      document.removeEventListener('visibilitychange', handleTabReturn);
    };
  }, [refreshVoiceStatus, user?.id]);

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
      if (gender === 'rem' && !isRemUnlocked) return;
      if (gender === 'luffy' && !isLuffyUnlocked) return;
      if (gender === 'doraemon' && !isDoraemonUnlocked) return;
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
    [
      isAatroxUnlocked,
      isDopamineUnlocked,
      isDoraemonUnlocked,
      isLuffyUnlocked,
      isMahiruUnlocked,
      isRemUnlocked,
      persistUserPreferences,
    ],
  );

  const markLuffyVoiceUnlockedFromBoss = useCallback(
    (autoEquip = false) => {
      const cur = userRef.current;
      if (!cur) return;
      setUnlockedVoices((prev) => {
        const next = { ...prev, luffy: true };
        writeUnlockedVoicesHint(cur.id, next);
        return next;
      });
      syncSpeechPreferences({
        voiceGrants: { luffy: 'cookie-bound' },
        ...(autoEquip ? { gender: 'luffy', rate: 1.0, muted: false } : {}),
      });
      if (autoEquip) {
        persistUserPreferences({
          ...cur,
          voiceGender: 'luffy',
          voiceRate: 1.0,
          voiceMuted: false,
          voiceEnabled: true,
        });
      }
    },
    [persistUserPreferences],
  );

  const unlockInternalVoice = useCallback(
    async (
      rawCode: string,
    ): Promise<{
      ok: boolean;
      voiceId?: SpecialVoiceId;
      messageVi: string;
    }> => {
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
      if (cur.provider !== 'password' && cur.provider !== 'google' && !cur.hasPassword) {
        return {
          ok: false,
          messageVi:
            'Vui lòng đặt mật khẩu bảo vệ tài khoản trong mục Hồ sơ (góc dưới bên trái) hoặc đăng nhập Google trước khi kích hoạt mã nội bộ dùng 1 lần, để không mất mã khi đăng xuất hoặc đổi máy.',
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
          voiceId?: SpecialVoiceId;
          messageVi?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            messageVi: data.error || 'Mã nội bộ không hợp lệ hoặc đã được tài khoản khác sử dụng.',
          };
        }
        const unlockedVoiceId: SpecialVoiceId =
          data.voiceId === 'doraemon'
            ? 'doraemon'
            : data.voiceId === 'luffy'
              ? 'luffy'
              : data.voiceId === 'rem'
                ? 'rem'
                : data.voiceId === 'aatrox'
                  ? 'aatrox'
                  : data.voiceId === 'dopamine'
                    ? 'dopamine'
                    : 'mahiru';
        try {
          localStorage.removeItem(`${DEVICE_HIDE_PREFIX}${unlockedVoiceId}_${cur.id}`);
        } catch {
          // ignore
        }
        setUnlockedVoices((prev) => {
          const next = { ...prev, [unlockedVoiceId]: true };
          writeUnlockedVoicesHint(cur.id, next);
          return next;
        });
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
    (targetVoiceId?: SpecialVoiceId) => {
      const cur = userRef.current;
      const targets: SpecialVoiceId[] = targetVoiceId
        ? [targetVoiceId]
        : ['mahiru', 'dopamine', 'aatrox', 'rem', 'luffy', 'doraemon'];

      if (!cur) {
        setAnonVoice((prev) =>
          targets.includes(prev.gender as SpecialVoiceId)
            ? { ...prev, gender: 'female', rate: DEFAULT_VOICE_RATE }
            : prev,
        );
        return;
      }

      if (targets.includes(cur.voiceGender as SpecialVoiceId)) {
        syncSpeechPreferences({ gender: 'female', rate: DEFAULT_VOICE_RATE });
        persistUserPreferences({
          ...cur,
          voiceGender: 'female',
          voiceRate: DEFAULT_VOICE_RATE,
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
      avatarColor?: string;
      username?: string;
      currentPassword?: string;
    }) => {
      if (!user) return;
      const updated = await apiUpdateAccountMeta(params);
      persistUserLocalOnly(updated);
    },
    [persistUserLocalOnly, user],
  );

  const applyServerGemStatus = useCallback(
    (uid: string | null, st: GemWalletStatus | null) => {
      if (!uid || !st || !st.accountSecured) {
        setGemWalletStatus(uid && st ? st : null);
        ownedPieceThemesRef.current = [];
        setOwnedPieceThemes([]);
        setVerifiedOwnedShopPieceThemes([]);
        writeOwnedPieceThemesHint(uid, []);
        clearOwnedPieceThemesHint(uid);
        if (uid) {
          setGemStatusResolvedUserId(uid);
        }
        downgradePaidPieceThemeToNeo();
        return;
      }

      setGemWalletStatus(st);
      const owned = (st.ownedPieceThemes ?? []).filter((x): x is ShopPieceThemeId =>
        VALID_SHOP_PIECE_THEMES.has(x),
      );
      ownedPieceThemesRef.current = owned;
      setOwnedPieceThemes(owned);
      setVerifiedOwnedShopPieceThemes(owned);
      writeOwnedPieceThemesHint(uid, owned);
      setGemStatusResolvedUserId(uid);

      const pendingSaved = pendingSavedShopThemeRef.current;
      if (pendingSaved) {
        pendingSavedShopThemeRef.current = null;
        if (owned.includes(pendingSaved)) {
          setPieceTheme(pendingSaved);
          return;
        }
      }

      if (
        isPaidShopPieceTheme(pieceThemeRef.current) &&
        !owned.includes(pieceThemeRef.current as ShopPieceThemeId)
      ) {
        downgradePaidPieceThemeToNeo();
        return;
      }

      try {
        const rawSaved = localStorage.getItem(STORAGE_KEYS.PIECE_THEME);
        if (
          rawSaved &&
          isPaidShopPieceTheme(rawSaved) &&
          !owned.includes(rawSaved as ShopPieceThemeId)
        ) {
          localStorage.setItem(STORAGE_KEYS.PIECE_THEME, 'neo');
        }
      } catch {
        // Ignore
      }
    },
    [downgradePaidPieceThemeToNeo, setPieceTheme],
  );

  const changeAccountPassword = useCallback(
    async (params: { currentPassword?: string; newPassword: string }): Promise<string> => {
      const { user: updated, messageVi } = await apiChangePassword(params);
      persistUserLocalOnly(updated);
      const st = await apiFetchGemWalletStatus();
      applyServerGemStatus(updated.id, st);
      return messageVi;
    },
    [applyServerGemStatus, persistUserLocalOnly],
  );

  const upgradeGuestAccount = useCallback(
    async (params: {
      username: string;
      newPassword: string;
      displayName?: string;
    }): Promise<string> => {
      const { user: updated, messageVi } = await apiUpgradeGuestAccount(params);
      persistUserLocalOnly(updated);
      const st = await apiFetchGemWalletStatus();
      applyServerGemStatus(updated.id, st);
      return messageVi;
    },
    [applyServerGemStatus, persistUserLocalOnly],
  );

  const refreshGemWalletStatus = useCallback(async (): Promise<GemWalletStatus | null> => {
    const curUid = userRef.current?.id ?? null;
    if (!curUid) {
      applyServerGemStatus(null, null);
      return null;
    }
    const st = await apiFetchGemWalletStatus();
    applyServerGemStatus(curUid, st);
    return st;
  }, [applyServerGemStatus]);

  useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) {
      applyServerGemStatus(null, null);
      return;
    }
    let cancelled = false;
    void apiFetchGemWalletStatus().then((st) => {
      if (!cancelled) {
        applyServerGemStatus(uid, st);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyServerGemStatus, user?.id]);

  const buyPieceTheme = useCallback(
    async (themeId: ShopPieceThemeId): Promise<PieceThemePurchaseResult> => {
      const out = await apiBuyPieceTheme(themeId);
      const curUid = userRef.current?.id ?? null;
      applyServerGemStatus(curUid, out.status);
      setPieceTheme(out.themeId);
      return out;
    },
    [applyServerGemStatus, setPieceTheme],
  );

  const claimDailyGemCheckin = useCallback(async () => {
    const out = await apiClaimDailyGemCheckin();
    const curUid = userRef.current?.id ?? null;
    applyServerGemStatus(curUid, out.status);
    return {
      newlyClaimed: out.newlyClaimed,
      addedGems: out.addedGems,
      messageVi: out.messageVi,
    };
  }, [applyServerGemStatus]);

  const claimGemMilestone = useCallback(
    async (milestone: GemMilestoneKey) => {
      const out = await apiClaimGemMilestone(milestone);
      const curUid = userRef.current?.id ?? null;
      applyServerGemStatus(curUid, out.status);
      return {
        newlyClaimed: out.newlyClaimed,
        addedGems: out.addedGems,
        messageVi: out.messageVi,
      };
    },
    [applyServerGemStatus],
  );

  const openVoiceChest = useCallback(async (): Promise<VoiceChestOpenResult> => {
    const out = await apiOpenVoiceChest();
    const curUid = userRef.current?.id ?? null;
    applyServerGemStatus(curUid, out.status);
    return out;
  }, [applyServerGemStatus]);

  const commitChestVoiceUnlock = useCallback(
    (voiceId: SpecialVoiceId, autoEquip = false) => {
      const cur = userRef.current;
      if (cur) {
        try {
          localStorage.removeItem(`${DEVICE_HIDE_PREFIX}${voiceId}_${cur.id}`);
        } catch {
          // ignore
        }
      }
      setUnlockedVoices((prev) => {
        const next = { ...prev, [voiceId]: true };
        if (cur) {
          writeUnlockedVoicesHint(cur.id, next);
        }
        return next;
      });
      void refreshVoiceStatus();
      if (autoEquip && cur) {
        const vol = cur.voiceVolume && cur.voiceVolume > 0.02 ? cur.voiceVolume : 0.85;
        syncSpeechPreferences({
          gender: voiceId,
          rate: 1.0,
          volume: vol,
          muted: false,
          internalVoiceCode: 'cookie-bound',
        });
        persistUserPreferences({
          ...cur,
          voiceGender: voiceId,
          voiceRate: 1.0,
          voiceMuted: false,
          voiceVolume: vol,
        });
      }
    },
    [persistUserPreferences, refreshVoiceStatus],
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
      const cur = userRef.current;
      const effectiveId = cur?.id ?? user?.id ?? 'local_user';
      await apiRecordMatch(match, effectiveId);
      setMatchHistoryVersion((v) => v + 1);
      if (cur) {
        const todayUtc = new Date().toISOString().slice(0, 10);
        const prevQ =
          cur.dailyQuestProgress?.dateUtc === todayUtc
            ? cur.dailyQuestProgress
            : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
        persistUserLocalOnly({
          ...cur,
          dailyQuestProgress: {
            ...prevQ,
            gamesOrClinicsDone: prevQ.gamesOrClinicsDone + 1,
          },
        });
      }
    },
    [persistUserLocalOnly, user?.id],
  );

  const logout = useCallback(() => {
    const prevId = userRef.current?.id ?? null;
    if (prevId) {
      try {
        localStorage.removeItem(`${UNLOCKED_VOICES_HINT_PREFIX}${prevId}`);
        localStorage.removeItem(`${STORAGE_KEYS.OWNED_PIECE_THEMES_HINT}_${prevId}`);
      } catch {
        // ignore
      }
    }
    clearAllClientSessionStorage();
    setUnlockedVoices({ ...EMPTY_UNLOCKED_VOICES });
    setVoiceStatusResolvedUserId(null);
    setGemWalletStatus(null);
    ownedPieceThemesRef.current = [];
    setOwnedPieceThemes([]);
    setVerifiedOwnedShopPieceThemes([]);
    setGemStatusResolvedUserId(null);
    setPieceShopOpen(false);
    downgradePaidPieceThemeToNeo();
    syncSpeechPreferences({
      internalVoiceCode: null,
      voiceGrants: {
        mahiru: null,
        dopamine: null,
        aatrox: null,
        rem: null,
        luffy: null,
        doraemon: null,
      },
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
        if (nextCompleted.length >= 56) {
          void refreshGemWalletStatus();
        }
      });
    },
    [persistUserLocalOnly, refreshGemWalletStatus, user],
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
        void refreshGemWalletStatus();
      });
    },
    [persistUserLocalOnly, refreshGemWalletStatus, user],
  );

  const recordPracticeSession = useCallback(
    (params: {
      mode: 'blitz_3m' | 'survival_3' | 'themed' | 'coord_60s' | 'endgame';
      score: number;
      puzzlesSolved?: number;
      endgameId?: string;
    }) => {
      const cur = userRef.current;
      if (!cur) return;
      const todayUtc = new Date().toISOString().slice(0, 10);
      const prevQ =
        cur.dailyQuestProgress?.dateUtc === todayUtc
          ? cur.dailyQuestProgress
          : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
      const solvedInc = Math.max(0, Math.round(params.puzzlesSolved ?? 0));
      const xpGain = params.score > 0 ? Math.min(35, Math.max(5, params.score * 3)) : 0;
      const nextEndgames =
        params.mode === 'endgame' && params.score > 0 && params.endgameId
          ? Array.from(new Set([...(cur.completedEndgameIds ?? []), params.endgameId]))
          : (cur.completedEndgameIds ?? []);

      persistUserLocalOnly({
        ...cur,
        xp: cur.xp + xpGain,
        puzzleBestBlitz:
          params.mode === 'blitz_3m'
            ? Math.max(cur.puzzleBestBlitz ?? 0, params.score)
            : cur.puzzleBestBlitz,
        puzzleBestSurvival:
          params.mode === 'survival_3'
            ? Math.max(cur.puzzleBestSurvival ?? 0, params.score)
            : cur.puzzleBestSurvival,
        coordBest60s:
          params.mode === 'coord_60s'
            ? Math.max(cur.coordBest60s ?? 0, params.score)
            : cur.coordBest60s,
        completedEndgameIds: nextEndgames,
        dailyQuestProgress: {
          ...prevQ,
          puzzlesSolved: prevQ.puzzlesSolved + solvedInc,
          gamesOrClinicsDone:
            params.mode === 'endgame' && params.score > 0
              ? prevQ.gamesOrClinicsDone + 1
              : prevQ.gamesOrClinicsDone,
        },
      });

      void apiApplyServerProgress({
        action: 'record_practice_session',
        ...params,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly],
  );

  const completeOpeningDrill = useCallback(
    (openingId: string) => {
      const cur = userRef.current;
      if (!cur) return;
      const todayUtc = new Date().toISOString().slice(0, 10);
      const prevQ =
        cur.dailyQuestProgress?.dateUtc === todayUtc
          ? cur.dailyQuestProgress
          : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
      const curMastered = cur.masteredOpeningIds ?? [];
      const firstTime = !curMastered.includes(openingId);

      persistUserLocalOnly({
        ...cur,
        xp: cur.xp + (firstTime ? 25 : 5),
        masteredOpeningIds: firstTime ? [...curMastered, openingId] : curMastered,
        dailyQuestProgress: {
          ...prevQ,
          lessonsOrOpeningsDone: prevQ.lessonsOrOpeningsDone + 1,
        },
      });

      void apiApplyServerProgress({
        action: 'complete_opening_drill',
        openingId,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly],
  );

  const completeMistakeClinic = useCallback(
    (mistakesFixed: number) => {
      const cur = userRef.current;
      if (!cur) return;
      const todayUtc = new Date().toISOString().slice(0, 10);
      const prevQ =
        cur.dailyQuestProgress?.dateUtc === todayUtc
          ? cur.dailyQuestProgress
          : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
      const xpGain = Math.min(30, 10 + Math.max(1, mistakesFixed) * 4);

      persistUserLocalOnly({
        ...cur,
        xp: cur.xp + xpGain,
        dailyQuestProgress: {
          ...prevQ,
          gamesOrClinicsDone: prevQ.gamesOrClinicsDone + 1,
        },
      });

      void apiApplyServerProgress({
        action: 'complete_mistake_clinic',
        mistakesFixed,
      }).then((srv) => {
        if (srv) persistUserLocalOnly(srv);
      });
    },
    [persistUserLocalOnly],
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
      pieceTheme,
      setPieceTheme,
      voiceVolume,
      voiceMuted,
      voiceGender,
      voiceRate,
      sfxMuted,
      toggleSfxMute,
      internalVoiceCode,
      voiceGrants,
      isMahiruUnlocked,
      isDopamineUnlocked,
      isAatroxUnlocked,
      isRemUnlocked,
      isLuffyUnlocked,
      isDoraemonUnlocked,
      isVoiceStatusPending,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      unlockInternalVoice,
      lockInternalVoice,
      markLuffyVoiceUnlockedFromBoss,
      refreshVoiceStatus,
      reviewRewardToast,
      dismissReviewRewardToast,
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
      recordPracticeSession,
      completeOpeningDrill,
      completeMistakeClinic,
      activateProKey,
      toggleVoice,
      gemWalletStatus,
      refreshGemWalletStatus,
      claimDailyGemCheckin,
      claimGemMilestone,
      openVoiceChest,
      commitChestVoiceUnlock,
      ownedPieceThemes,
      isPieceThemeOwned,
      buyPieceTheme,
      pieceShopOpen,
      openPieceShop,
      closePieceShop,
      pieceSpawnNonce,
      triggerPieceSpawnCascade,
      upgradeGuestAccount,
    }),
    [
      user,
      authLoading,
      boardTheme,
      setBoardTheme,
      pieceTheme,
      setPieceTheme,
      voiceVolume,
      voiceMuted,
      voiceGender,
      voiceRate,
      sfxMuted,
      toggleSfxMute,
      internalVoiceCode,
      voiceGrants,
      isMahiruUnlocked,
      isDopamineUnlocked,
      isAatroxUnlocked,
      isRemUnlocked,
      isLuffyUnlocked,
      isDoraemonUnlocked,
      isVoiceStatusPending,
      setVoiceVolume,
      toggleVoiceMute,
      setVoiceGender,
      setVoiceRate,
      unlockInternalVoice,
      lockInternalVoice,
      markLuffyVoiceUnlockedFromBoss,
      refreshVoiceStatus,
      reviewRewardToast,
      dismissReviewRewardToast,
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
      recordPracticeSession,
      completeOpeningDrill,
      completeMistakeClinic,
      activateProKey,
      toggleVoice,
      gemWalletStatus,
      refreshGemWalletStatus,
      claimDailyGemCheckin,
      claimGemMilestone,
      openVoiceChest,
      commitChestVoiceUnlock,
      ownedPieceThemes,
      isPieceThemeOwned,
      buyPieceTheme,
      pieceShopOpen,
      openPieceShop,
      closePieceShop,
      pieceSpawnNonce,
      triggerPieceSpawnCascade,
      upgradeGuestAccount,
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
