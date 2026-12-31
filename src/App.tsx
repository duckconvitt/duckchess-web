import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Palette,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PieceThemeBadge } from './components/ChessPieces';
import { GameIcon, type GameIconName } from './components/GameIcon';
import {
  GemBalancePill,
  GemHubModal,
  type GemHubTabId,
} from './components/GemHubModal';
import { NewYear2027LixiModal } from './components/NewYear2027LixiModal';
import { PieceShopModal } from './components/PieceShopModal';
import { RatingTrophyIcon, StreakFlameIcon } from './components/ProfileStatIcons';
import { BOARD_THEMES, buildMahiruFeedbackFormUrl, PIECE_THEMES } from './shared/constants';
import type {
  AppTab,
  BoardThemeId,
  BotPersonalityId,
  ExternalSparringRequest,
  PieceThemeId,
} from './shared/types';
import { useApp } from './state/AppContext';
import { stopSpeech, syncSpeechPreferences } from './utils/speech';
import { AuthView } from './views/AuthView';
import type { ExternalReviewRequest } from './views/GameDoctorView';
import { SparringView } from './views/SparringView';

const EloTestView = lazy(() =>
  import('./views/EloTestView').then((m) => ({ default: m.EloTestView })),
);
const LearnAdventureView = lazy(() =>
  import('./views/LearnAdventureView').then((m) => ({ default: m.LearnAdventureView })),
);
const PracticeArenaView = lazy(() =>
  import('./views/PracticeArenaView').then((m) => ({ default: m.PracticeArenaView })),
);
const GameDoctorView = lazy(() =>
  import('./views/GameDoctorView').then((m) => ({ default: m.GameDoctorView })),
);
const ProfileView = lazy(() =>
  import('./views/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({ default: m.SettingsView })),
);

function StageSuspenseFallback() {
  return (
    <div className="flex min-h-[55vh] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-[#3B3936] bg-[#262421]/80 p-8 text-[#D4D2CE]">
      <Loader2 className="h-8 w-8 animate-spin text-[#81B64C]" />
      <p className="text-xs font-bold tracking-wide text-[#A7A6A2]">
        Đang tải phân hệ học viện DuckChess...
      </p>
    </div>
  );
}

export function App() {
  const {
    user,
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
    reviewRewardToast,
    dismissReviewRewardToast,
    logout,
    gemWalletStatus,
    refreshGemWalletStatus,
    claimDailyGemCheckin,
    claimGemMilestone,
    openVoiceChest,
    commitChestVoiceUnlock,
    isPieceThemeOwned,
    buyPieceTheme,
    pieceShopOpen,
    openPieceShop,
    closePieceShop,
    upgradeGuestAccount,
  } = useApp();

  // Always open on "Đấu Bot" ('sparring') on initial visit, reload, and fresh login
  const [activeTab, setActiveTab] = useState<AppTab>('sparring');
  const [gemModalOpen, setGemModalOpen] = useState<boolean>(false);
  const [gemModalTab, setGemModalTab] = useState<GemHubTabId>('rewards');
  const [previousNonLearnTab, setPreviousNonLearnTab] =
    useState<Exclude<AppTab, 'learn'>>('sparring');
  const [hasOpenedLearn, setHasOpenedLearn] = useState<boolean>(false);
  const [externalReviewReq, setExternalReviewReq] = useState<ExternalReviewRequest | null>(null);
  const [externalSparringReq, setExternalSparringReq] =
    useState<ExternalSparringRequest | null>(null);
  const [reviewFabDismissed, setReviewFabDismissed] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [copiedSidebarId, setCopiedSidebarId] = useState(false);
  const [lixiModalOpen, setLixiModalOpen] = useState(false);
  const autoPromptedLixiUserRef = useRef<string | null>(null);
  const lastUserIdRef = useRef<string | null>(user?.id ?? null);

  const newYearLixiInfo = gemWalletStatus?.milestones?.newYear2027Lixi;
  const canClaimNewYearLixi = Boolean(newYearLixiInfo?.activeToday && !newYearLixiInfo?.claimed);

  useEffect(() => {
    const curId = user?.id ?? null;
    if (curId !== lastUserIdRef.current) {
      lastUserIdRef.current = curId;
      autoPromptedLixiUserRef.current = null;
      setLixiModalOpen(false);
      stopSpeech();
      setActiveTab('sparring');
      setPreviousNonLearnTab('sparring');
      setHasOpenedLearn(false);
      setReviewFabDismissed(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || !canClaimNewYearLixi) return;
    if (autoPromptedLixiUserRef.current === user.id) return;
    autoPromptedLixiUserRef.current = user.id;
    stopSpeech();
    setLixiModalOpen(true);
  }, [canClaimNewYearLixi, user?.id]);

  const switchTab = (nextTab: AppTab) => {
    if (nextTab !== activeTab) {
      stopSpeech();
    }
    if (nextTab === 'learn') {
      setHasOpenedLearn(true);
    } else {
      setPreviousNonLearnTab(nextTab);
    }
    setActiveTab(nextTab);
  };

  const handleLaunchGameReview = (pgn: string, playerSide: 'w' | 'b') => {
    setExternalReviewReq({ requestId: Date.now(), pgn, playerSide });
    switchTab('doctor');
  };

  const handlePlayPositionVsBot = (params: {
    fen: string;
    labelVi: string;
    playerColor?: 'w' | 'b';
    botElo?: number;
    personality?: BotPersonalityId;
  }) => {
    setExternalSparringReq({
      requestId: Date.now(),
      fen: params.fen,
      labelVi: params.labelVi,
      playerColor: params.playerColor,
      botElo: params.botElo,
      personality: params.personality,
    });
    switchTab('sparring');
  };

  useEffect(() => {
    syncSpeechPreferences({
      gender: voiceGender,
      rate: voiceRate,
      volume: voiceVolume,
      muted: voiceMuted,
      internalVoiceCode,
      voiceGrants,
    });
  }, [voiceGender, voiceRate, voiceVolume, voiceMuted, internalVoiceCode, voiceGrants]);

  if (!user) {
    return <AuthView />;
  }

  const navItems: Array<{
    id: 'learn' | 'sparring' | 'practice' | 'doctor';
    label: string;
    iconName: GameIconName;
    accentColor: string;
  }> = [
    {
      id: 'learn',
      label: 'Học Vượt Ải',
      iconName: 'graduate-cap',
      accentColor: '#56B4E9',
    },
    {
      id: 'sparring',
      label: 'Đấu Bot',
      iconName: 'robot-antennas',
      accentColor: '#81B64C',
    },
    {
      id: 'practice',
      label: 'Puzzle',
      iconName: 'chess-knight',
      accentColor: '#A855F7',
    },
    {
      id: 'doctor',
      label: 'Phân Tích Ván',
      iconName: 'magnifying-glass',
      accentColor: '#E58F2A',
    },
  ];

  const userInitial = (user.displayName?.trim().charAt(0) || 'K').toUpperCase();
  const isProfileActive = activeTab === 'profile';
  const isSettingsActive = activeTab === 'settings';
  const feedbackFormUrl = buildMahiruFeedbackFormUrl(user);

  const desktopGemHudPill = (
    <GemBalancePill
      balance={gemWalletStatus?.balance ?? 0}
      canCheckInToday={Boolean(gemWalletStatus && !gemWalletStatus.checkedInToday)}
      canClaimNewYearLixi={canClaimNewYearLixi}
      onOpenNewYearLixi={() => {
        stopSpeech();
        setLixiModalOpen(true);
      }}
      onOpenShop={openPieceShop}
      onOpenChest={() => {
        setGemModalTab('chest');
        setGemModalOpen(true);
      }}
      onOpenRewards={() => {
        setGemModalTab('rewards');
        setGemModalOpen(true);
      }}
      onOpenDonate={() => {
        setGemModalTab('donate');
        setGemModalOpen(true);
      }}
    />
  );

  return (
    <div className="min-h-screen bg-[#302E2B] text-[#EBEBEB] lg:flex">
      {/* Sleek Modern Game Rail Sidebar (Left) */}
      <aside className="hidden lg:flex lg:w-[232px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[#24221F] lg:bg-[#181715] lg:sticky lg:top-0 lg:h-screen">
        <div className="min-h-0 flex-1 p-3.5 space-y-3 overflow-y-auto">
          {/* DuckChess Brand */}
          <button
            type="button"
            onClick={() => switchTab('sparring')}
            className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition hover:bg-[#22201D]/60"
          >
            <img
              src="/assets/icons/duckchess-logo.png"
              alt="DuckChess"
              className="h-11 w-11 shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[16px] font-black tracking-tight text-white">
                <span className="truncate">DuckChess</span>
              </div>
              <div className="text-[11px] font-medium text-[#8E8C88]">Học Viện Cờ Vua</div>
            </div>
          </button>

          {/* 4 Main Nav Items with Cohesive Game-Icons.net Vector Badges */}
          <nav className="space-y-1">
            {navItems.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`nav-tab-${tab.id}`}
                  onClick={() => switchTab(tab.id)}
                  className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[14px] font-bold transition ${
                    isActive
                      ? 'bg-[#2A2825] text-white shadow-inner ring-1 ring-white/10'
                      : 'text-[#A7A6A2] hover:bg-[#22201D] hover:text-white'
                  }`}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition"
                    style={{
                      backgroundColor: isActive ? `${tab.accentColor}22` : 'rgba(255,255,255,0.03)',
                      borderColor: isActive ? `${tab.accentColor}55` : 'rgba(255,255,255,0.05)',
                      color: isActive ? tab.accentColor : '#C7C3BC',
                      boxShadow: isActive ? `0 0 12px ${tab.accentColor}2E` : undefined,
                    }}
                  >
                    <GameIcon
                      name={tab.iconName}
                      className="h-5 w-5 transition-transform duration-150 group-hover:scale-105"
                      style={!isActive ? { color: tab.accentColor, opacity: 0.85 } : undefined}
                    />
                  </span>
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}

            {/* Gear Settings Tab (Cài Đặt Giọng Đọc & Giao Diện) */}
            <button
              type="button"
              data-testid="nav-tab-settings"
              onClick={() => switchTab('settings')}
              className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[14px] font-bold transition ${
                isSettingsActive
                  ? 'bg-[#2A2825] text-white shadow-inner ring-1 ring-white/10'
                  : 'text-[#A7A6A2] hover:bg-[#22201D] hover:text-white'
              }`}
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition"
                style={{
                  backgroundColor: isSettingsActive
                    ? 'rgba(229,184,105,0.18)'
                    : 'rgba(255,255,255,0.03)',
                  borderColor: isSettingsActive
                    ? 'rgba(229,184,105,0.45)'
                    : 'rgba(255,255,255,0.05)',
                  boxShadow: isSettingsActive ? '0 0 12px rgba(229,184,105,0.22)' : undefined,
                }}
              >
                <GameIcon
                  name="cog"
                  className={`h-5 w-5 transition-transform duration-300 ${
                    isSettingsActive
                      ? 'rotate-45 text-[#E5B869]'
                      : 'text-[#CFCBC4] group-hover:text-[#E5B869]'
                  }`}
                />
              </span>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate">Cài Đặt</div>
                {isMahiruUnlocked && voiceGender === 'mahiru' && (
                  <div className="truncate text-[10px] font-semibold text-[#E5B869]">
                    Trợ lý Mahiru
                  </div>
                )}
                {isDopamineUnlocked && voiceGender === 'dopamine' && (
                  <div className="truncate text-[10px] font-semibold text-[#FF9F43]">
                    Full Thanh Đôpamine
                  </div>
                )}
                {isAatroxUnlocked && voiceGender === 'aatrox' && (
                  <div className="truncate text-[10px] font-semibold text-[#F87171]">
                    Quỷ Kiếm Darking
                  </div>
                )}
                {isRemUnlocked && voiceGender === 'rem' && (
                  <div className="truncate text-[10px] font-semibold text-[#60A5FA]">
                    Hầu Gái Rem
                  </div>
                )}
                {isLuffyUnlocked && voiceGender === 'luffy' && (
                  <div className="truncate text-[10px] font-semibold text-[#F59E0B]">
                    Thuyền Trưởng Luffy
                  </div>
                )}
                {isDoraemonUnlocked && voiceGender === 'doraemon' && (
                  <div className="truncate text-[10px] font-semibold text-[#38BDF8]">
                    Mèo Ú Doraemon
                  </div>
                )}
              </div>
            </button>
          </nav>

          {/* Collapsible "Giao Diện" Drawer (Board Theme + Piece Style + Quick SFX) */}
          <div
            data-testid="sidebar-appearance-widget"
            className="rounded-xl border border-[#2A2825] bg-[#1F1D1B] transition-colors"
          >
            <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
              <button
                type="button"
                data-testid="sidebar-appearance-toggle"
                aria-expanded={appearanceOpen}
                onClick={() => setAppearanceOpen((prev) => !prev)}
                className="group flex min-w-0 flex-1 items-center justify-between gap-2 text-left focus:outline-none"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-[#81B64C] transition group-hover:border-[#81B64C]/40 group-hover:bg-[#81B64C]/12">
                    <Palette className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-[#D6D4CF] transition group-hover:text-white">
                      Giao Diện
                    </div>
                    <div className="truncate text-[10px] font-medium text-[#8E8C88]">
                      {BOARD_THEMES[boardTheme].shortVi} · Quân {PIECE_THEMES[pieceTheme].shortVi}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#8E8C88] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-white ${
                    appearanceOpen ? 'rotate-180 text-[#9FD367]' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={toggleSfxMute}
                title={sfxMuted ? 'Bật tiếng gõ quân cờ' : 'Tắt tiếng gõ quân cờ'}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-bold transition ${
                  !sfxMuted
                    ? 'bg-[#81B64C]/15 text-[#9fd367] hover:bg-[#81B64C]/25'
                    : 'bg-[#2A2825] text-[#787570] hover:text-white'
                }`}
              >
                {sfxMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                SFX
              </button>
            </div>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                appearanceOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="space-y-2.5 border-t border-[#2A2825] px-2.5 pb-2.5 pt-2">
                  {/* 1. Mẫu Bàn Cờ */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8E8C88]">
                      <span>Mẫu Bàn Cờ</span>
                      <span className="font-semibold normal-case text-[#A7A6A2]">
                        {BOARD_THEMES[boardTheme].shortVi}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                        const t = BOARD_THEMES[id];
                        const active = boardTheme === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            data-testid={`sidebar-board-theme-${id}`}
                            onClick={() => setBoardTheme(id)}
                            title={t.labelVi}
                            className={`flex flex-col items-center gap-1 rounded-lg border p-1 text-[10px] font-bold transition ${
                              active
                                ? 'border-[#81B64C] bg-[#2D2B28] text-white'
                                : 'border-transparent bg-[#252320] text-[#8E8C88] hover:text-white'
                            }`}
                          >
                            <div className="grid h-4 w-4 grid-cols-2 overflow-hidden rounded-[2px]">
                              <div style={{ backgroundColor: t.lightHex }} />
                              <div style={{ backgroundColor: t.darkHex }} />
                              <div style={{ backgroundColor: t.darkHex }} />
                              <div style={{ backgroundColor: t.lightHex }} />
                            </div>
                            <span className="max-w-full truncate">{t.shortVi}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Quân Cờ */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8E8C88]">
                      <span>Quân Cờ</span>
                      <span className="font-semibold normal-case text-[#A7A6A2]">
                        {PIECE_THEMES[pieceTheme].shortVi}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(PIECE_THEMES) as PieceThemeId[])
                        .filter((id) => isPieceThemeOwned(id))
                        .map((id) => {
                          const p = PIECE_THEMES[id];
                          const active = pieceTheme === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              data-testid={`sidebar-piece-theme-${id}`}
                              onClick={() => setPieceTheme(id)}
                              title={p.labelVi}
                              className={`flex flex-col items-center gap-1 rounded-lg border p-1 text-[10px] font-bold transition ${
                                active
                                  ? 'border-[#81B64C] bg-[#2D2B28] text-white'
                                  : 'border-transparent bg-[#252320] text-[#8E8C88] hover:text-white'
                              }`}
                            >
                              <PieceThemeBadge
                                themeId={id}
                                boxClassName="h-5 w-5 rounded-[3px]"
                                pieceClassName="h-4 w-4"
                              />
                              <span className="max-w-full truncate">{p.shortVi}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Discord / Chess.com Style Bottom-Left Account Dock */}
        <div className="border-t border-[#24221F] bg-[#141311] p-2.5 space-y-1.5">
          <button
            type="button"
            data-testid="sidebar-profile-card-btn"
            onClick={() => switchTab('profile')}
            className={`group w-full rounded-xl border px-2.5 py-2 text-left transition ${
              isProfileActive
                ? 'border-[#81B64C] bg-[#252320] shadow-sm'
                : 'border-[#282623] bg-[#1D1B19] hover:border-[#3A3733] hover:bg-[#23211E]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="relative shrink-0">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-black text-white shadow-inner"
                  style={{ backgroundColor: user.avatarColor || '#81B64C' }}
                >
                  {userInitial}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#1D1B19] bg-[#81B64C]" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[13px] font-extrabold leading-tight text-white">
                    {user.displayName}
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isProfileActive
                        ? 'translate-x-0.5 text-[#81B64C]'
                        : 'text-[#787570] group-hover:translate-x-0.5 group-hover:text-white'
                    }`}
                  />
                </div>
                <div className="truncate font-mono text-[10.5px] text-[#8E8C88]">
                  @{user.username ?? 'kythu'}
                </div>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#151412] px-2 py-1 font-mono text-[10.5px] font-bold text-[#F5C563]">
                <RatingTrophyIcon className="h-3.5 w-3.5 text-[#F5C563]" />
                <span>{user.eloRating}</span>
              </div>
              <div className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#151412] px-2 py-1 font-mono text-[10.5px] font-bold text-[#EBEBEB]">
                <StreakFlameIcon className="h-3.5 w-3.5" />
                <span>{user.streak} ngày</span>
              </div>
            </div>
          </button>

          <div className="flex items-center justify-between gap-1.5 px-0.5 text-[10.5px]">
            {user.publicCode ? (
              <button
                type="button"
                data-testid="sidebar-copy-public-id-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(user.publicCode!).catch(() => {});
                  setCopiedSidebarId(true);
                  window.setTimeout(() => setCopiedSidebarId(false), 1800);
                }}
                title="Bấm để sao chép Mã ID kết bạn"
                className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 font-mono font-semibold text-[#8E8C88] transition hover:bg-[#22201D] hover:text-[#EBEBEB]"
              >
                {copiedSidebarId ? (
                  <>
                    <Check className="h-3 w-3 shrink-0 text-[#81B64C]" />
                    <span className="truncate text-[#9FD367]">Đã chép ID</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 shrink-0 text-[#6E6C68]" />
                    <span className="truncate">{user.publicCode}</span>
                  </>
                )}
              </button>
            ) : (
              <span className="px-2 font-mono text-[#787570]">DuckChess</span>
            )}

            <button
              type="button"
              onClick={logout}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#9E9B95] transition hover:bg-[#262421] hover:text-white"
              title="Đăng xuất tài khoản"
            >
              <LogOut className="h-3 w-3" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header (Gem Currency HUD pinned cleanly at Top-Right Corner) */}
      <header className="sticky top-0 z-30 border-b border-[#24221F] bg-[#181715] px-3 py-2 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => switchTab('sparring')}
            className="flex min-w-0 items-center gap-2 text-left"
          >
            <img
              src="/assets/icons/duckchess-logo.png"
              alt="DuckChess"
              className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-black text-white">DuckChess</span>
                <span className="rounded bg-[#2A2825] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F5C563]">
                  {user.eloRating}
                </span>
              </div>
            </div>
          </button>

          {/* Mobile Top-Right Corner: [Shop] [Rương] [Gem] [Count] [+] */}
          <GemBalancePill
            compact
            balance={gemWalletStatus?.balance ?? 0}
            canCheckInToday={Boolean(gemWalletStatus && !gemWalletStatus.checkedInToday)}
            canClaimNewYearLixi={canClaimNewYearLixi}
            onOpenNewYearLixi={() => {
              stopSpeech();
              setLixiModalOpen(true);
            }}
            onOpenShop={openPieceShop}
            onOpenChest={() => {
              setGemModalTab('chest');
              setGemModalOpen(true);
            }}
            onOpenRewards={() => {
              setGemModalTab('rewards');
              setGemModalOpen(true);
            }}
            onOpenDonate={() => {
              setGemModalTab('donate');
              setGemModalOpen(true);
            }}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-[#24221F] pt-1.5">
          <div className="flex items-center gap-1">
            {navItems.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`mobile-nav-tab-${tab.id}`}
                  onClick={() => switchTab(tab.id)}
                  title={tab.label}
                  className={`flex h-8 w-9 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-[#2A2825] ring-1 ring-white/15 shadow-inner'
                      : 'opacity-80 hover:bg-[#22201D] hover:opacity-100'
                  }`}
                  style={{ color: tab.accentColor }}
                >
                  <GameIcon name={tab.iconName} className="h-4.5 w-4.5" />
                </button>
              );
            })}

            <button
              type="button"
              data-testid="mobile-nav-tab-settings"
              onClick={() => switchTab('settings')}
              title="Cài đặt giọng đọc & giao diện"
              className={`flex h-8 w-9 items-center justify-center rounded-xl transition ${
                isSettingsActive
                  ? 'bg-[#2A2825] text-[#E5B869] ring-1 ring-[#E5B869]/40 shadow-inner'
                  : 'text-[#CFCBC4] opacity-85 hover:bg-[#22201D] hover:opacity-100'
              }`}
            >
              <GameIcon name="cog" className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => switchTab('profile')}
              title="Hồ sơ & Lịch sử đấu"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black text-white transition ${
                isProfileActive
                  ? 'ring-2 ring-[#81B64C] ring-offset-1 ring-offset-[#181715]'
                  : 'opacity-90 hover:opacity-100'
              }`}
              style={{ backgroundColor: user.avatarColor || '#81B64C' }}
            >
              {userInitial}
            </button>

            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-1.5 text-[#A7A6A2] hover:bg-[#2A2825] hover:text-white"
              title="Đăng xuất"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace — Top-Right Game HUD Row + Full Viewport Responsive Stage */}
      <main className="relative flex flex-1 min-w-0 flex-col px-2 py-2 sm:px-3 lg:px-4">
        {/* Desktop Top-Right Game Currency HUD Bar (on Puzzle tab it shares the single top row with PracticeArenaView's 4-tab bar) */}
        {activeTab !== 'practice' && (
          <div
            data-testid="desktop-top-right-gem-hud"
            className="mx-auto hidden h-9 w-full max-w-[1960px] shrink-0 items-center justify-end mb-1.5 lg:flex"
          >
            {desktopGemHudPill}
          </div>
        )}

        {reviewRewardToast && (
          <div
            data-testid="review-reward-toast"
            className="fixed right-4 top-14 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#E5B869]/70 bg-[#221D15]/95 px-4 py-3 text-xs text-[#FDF1D6] shadow-2xl backdrop-blur"
          >
            <GameIcon name="sparkles" className="mt-0.5 h-5 w-5 shrink-0 text-[#F5CE7E]" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-extrabold text-[#FFE3A8]">Quà Tặng Đánh Giá DuckChess</div>
              <p className="leading-relaxed text-[#E7DFCE]">{reviewRewardToast}</p>
            </div>
            <button
              type="button"
              onClick={dismissReviewRewardToast}
              className="rounded-lg px-2 py-0.5 text-[11px] font-bold text-[#BFB8A8] hover:bg-[#332C20] hover:text-white"
            >
              Đóng
            </button>
          </div>
        )}
        <div
          className={`mx-auto flex w-full max-w-[1960px] flex-1 justify-center ${
            activeTab === 'practice' ? 'items-start' : 'items-center'
          }`}
        >
          <div className="w-full">
            <Suspense fallback={<StageSuspenseFallback />}>
              {!user.onboardingCompleted && (hasOpenedLearn || activeTab === 'learn') && (
                <div className={activeTab === 'learn' ? 'block' : 'hidden'}>
                  <EloTestView
                    isVisible={activeTab === 'learn'}
                    onDefer={() => switchTab(previousNonLearnTab)}
                    onFinished={() => switchTab('learn')}
                  />
                </div>
              )}
              {user.onboardingCompleted && activeTab === 'learn' && <LearnAdventureView />}
              {activeTab === 'sparring' && (
                <SparringView
                  externalSparringRequest={externalSparringReq}
                  onReviewCompletedMatch={handleLaunchGameReview}
                />
              )}
              {activeTab === 'practice' && (
                <PracticeArenaView
                  onPlayPositionVsBot={handlePlayPositionVsBot}
                  desktopRightHud={desktopGemHudPill}
                />
              )}
              {activeTab === 'doctor' && (
                <GameDoctorView
                  externalReviewRequest={externalReviewReq}
                  onPlayPositionVsBot={handlePlayPositionVsBot}
                />
              )}
              {activeTab === 'profile' && (
                <ProfileView
                  onReviewMatchPgn={handleLaunchGameReview}
                  onNavigateTab={switchTab}
                />
              )}
              {activeTab === 'settings' && <SettingsView />}
            </Suspense>
          </div>
        </div>

        {/* Bottom-Right Floating Review & Red Gift Box Button (auto-hidden once Mahiru is unlocked or dismissed) */}
        {!isMahiruUnlocked && !reviewFabDismissed && (
          <div className="pointer-events-none fixed bottom-3 right-3 z-40 select-none">
            <div className="pointer-events-auto relative inline-flex flex-col items-center">
              <button
                type="button"
                aria-label="Ẩn nút đánh giá tạm thời"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setReviewFabDismissed(true);
                }}
                className="absolute -right-1.5 -top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[#3E3B37] bg-[#181715]/95 text-[#BFB8A8] shadow-md transition hover:border-[#8E8C88] hover:bg-[#2A2825] hover:text-white"
                title="Ẩn nút đánh giá tạm thời"
              >
                <X className="h-3 w-3" strokeWidth={2.75} />
              </button>

              <a
                href={feedbackFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="bottom-right-review-mahiru-fab"
                aria-label="Viết đánh giá nhận quà tặng Voice Mahiru"
                className="group relative inline-flex flex-col items-center"
              >
                {/* Hover callout positioned above button with zero layout/pointer footprint */}
                <div className="pointer-events-none invisible absolute bottom-full right-0 mb-2.5 hidden w-max flex-col items-end rounded-xl border border-[#3E3B37] bg-[#181715]/95 px-3 py-2 text-right opacity-0 translate-y-1 shadow-2xl backdrop-blur transition-all duration-150 sm:flex group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                    Viết đánh giá DuckChess
                    <ExternalLink className="h-3 w-3 text-[#9FD367]" />
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#FF7A7A]">
                    <GameIcon name="present" className="h-3 w-3 text-[#EF4444]" />
                    Tặng miễn phí Voice Mahiru
                  </span>
                </div>

                {/* Green Circular Icon + Top-Left Red Gift Box */}
                <div
                  className="relative flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#B9EC87]/65 bg-gradient-to-br from-[#8CC652] via-[#78AE40] to-[#548526] text-white shadow-[0_8px_22px_rgba(0,0,0,0.6),0_0_18px_rgba(129,182,76,0.42)] transition-all duration-200 group-hover:scale-105 group-hover:border-[#D7F9B4] group-hover:shadow-[0_10px_28px_rgba(0,0,0,0.7),0_0_24px_rgba(140,198,82,0.65)]"
                  style={{ width: '52px', height: '52px' }}
                >
                  <GameIcon
                    name="pencil"
                    className="h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:-rotate-6"
                  />

                  {/* Red Gift Box Badge on Top-Left Corner */}
                  <span className="absolute -left-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-lg border-2 border-[#181715] bg-gradient-to-br from-[#FF5252] to-[#D61F1F] text-white shadow-[0_4px_12px_rgba(239,68,68,0.65)] ring-1 ring-[#FCA5A5]/55 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110">
                    <GameIcon
                      name="present"
                      className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                    />
                  </span>
                </div>

                {/* Always-visible "Viết đánh giá" description pill */}
                <span className="-mt-1.5 relative z-10 whitespace-nowrap rounded-full border border-[#81B64C]/70 bg-[#161513]/95 px-2.5 py-0.5 text-[10px] font-extrabold tracking-tight text-[#F3F8EC] shadow-[0_4px_10px_rgba(0,0,0,0.65)] transition-colors duration-200 group-hover:border-[#B9EC87] group-hover:bg-[#1E2616] group-hover:text-white">
                  Viết đánh giá
                </span>
              </a>
            </div>
          </div>
        )}
      </main>

      <GemHubModal
        open={gemModalOpen}
        initialTab={gemModalTab}
        user={user}
        status={gemWalletStatus}
        ownedVoices={{
          mahiru: isMahiruUnlocked,
          dopamine: isDopamineUnlocked,
          aatrox: isAatroxUnlocked,
          rem: isRemUnlocked,
          luffy: isLuffyUnlocked,
          doraemon: isDoraemonUnlocked,
        }}
        activeVoiceGender={voiceGender}
        voiceVolume={voiceVolume}
        onClose={() => setGemModalOpen(false)}
        onRefreshStatus={refreshGemWalletStatus}
        onClaimDailyCheckin={claimDailyGemCheckin}
        onClaimMilestone={claimGemMilestone}
        onOpenVoiceChest={openVoiceChest}
        onCommitChestUnlock={commitChestVoiceUnlock}
        onUpgradeGuestAccount={upgradeGuestAccount}
        onNavigateToLearn={() => switchTab('learn')}
        onNavigateToBossLuffy={() => switchTab('sparring')}
      />

      <PieceShopModal
        open={pieceShopOpen}
        user={user}
        status={gemWalletStatus}
        activePieceTheme={pieceTheme}
        isPieceThemeOwned={isPieceThemeOwned}
        onSelectPieceTheme={setPieceTheme}
        onBuyPieceTheme={buyPieceTheme}
        onRefreshStatus={refreshGemWalletStatus}
        onUpgradeGuestAccount={upgradeGuestAccount}
        onOpenGemRewards={() => {
          setGemModalTab('rewards');
          setGemModalOpen(true);
        }}
        onOpenGemDonate={() => {
          setGemModalTab('donate');
          setGemModalOpen(true);
        }}
        onClose={closePieceShop}
      />

      <NewYear2027LixiModal
        open={lixiModalOpen}
        user={user}
        status={gemWalletStatus}
        onClaimMilestone={claimGemMilestone}
        onUpgradeGuestAccount={upgradeGuestAccount}
        onClose={() => setLixiModalOpen(false)}
      />
    </div>
  );
}

export default App;
