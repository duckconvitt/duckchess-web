import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Loader2,
  LogOut,
  Palette,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameIcon, type GameIconName } from './components/GameIcon';
import { BOARD_THEMES, buildMahiruFeedbackFormUrl } from './shared/constants';
import type {
  AppTab,
  BoardThemeId,
  BotPersonalityId,
  ExternalSparringRequest,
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
    reviewRewardToast,
    dismissReviewRewardToast,
    logout,
  } = useApp();

  // Always open on "Đấu Bot" ('sparring') on initial visit, reload, and fresh login
  const [activeTab, setActiveTab] = useState<AppTab>('sparring');
  const [previousNonLearnTab, setPreviousNonLearnTab] =
    useState<Exclude<AppTab, 'learn'>>('sparring');
  const [hasOpenedLearn, setHasOpenedLearn] = useState<boolean>(false);
  const [externalReviewReq, setExternalReviewReq] = useState<ExternalReviewRequest | null>(null);
  const [externalSparringReq, setExternalSparringReq] =
    useState<ExternalSparringRequest | null>(null);
  const lastUserIdRef = useRef<string | null>(user?.id ?? null);

  useEffect(() => {
    const curId = user?.id ?? null;
    if (curId !== lastUserIdRef.current) {
      lastUserIdRef.current = curId;
      stopSpeech();
      setActiveTab('sparring');
      setPreviousNonLearnTab('sparring');
      setHasOpenedLearn(false);
    }
  }, [user?.id]);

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
      label: 'Luyện Tập',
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

  const todayUtc = new Date().toISOString().slice(0, 10);
  const dailyQ =
    user.dailyQuestProgress?.dateUtc === todayUtc
      ? user.dailyQuestProgress
      : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
  const completedQuestsCount =
    (dailyQ.puzzlesSolved >= 5 ? 1 : 0) +
    (dailyQ.gamesOrClinicsDone >= 1 ? 1 : 0) +
    (dailyQ.lessonsOrOpeningsDone >= 1 ? 1 : 0);

  const userInitial = (user.displayName?.trim().charAt(0) || 'K').toUpperCase();
  const isProfileActive = activeTab === 'profile';
  const isSettingsActive = activeTab === 'settings';
  const feedbackFormUrl = buildMahiruFeedbackFormUrl(user);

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
                    Quỷ Kiếm Aatrox
                  </div>
                )}
              </div>
            </button>
          </nav>

          {/* Compact Daily Quests Widget */}
          <button
            type="button"
            onClick={() => switchTab(completedQuestsCount < 3 ? 'practice' : 'profile')}
            className="w-full rounded-xl border border-[#2A2825] bg-[#1F1D1B] p-2.5 text-left transition hover:border-[#3E3B37]"
          >
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1.5 text-[#9fd367]">
                <GameIcon name="bullseye" className="h-3.5 w-3.5 text-[#81B64C]" />
                Nhiệm Vụ Ngày
              </span>
              <span className="font-mono text-[#F5C563]">{completedQuestsCount}/3</span>
            </div>
            <div className="space-y-1 text-[10px] text-[#B8B6B1]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 truncate">
                  {dailyQ.puzzlesSolved >= 5 && <CheckCircle2 className="h-2.5 w-2.5 text-[#81B64C]" />}
                  Giải 5 đố chiến thuật
                </span>
                <span className="font-mono">{Math.min(5, dailyQ.puzzlesSolved)}/5</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 truncate">
                  {dailyQ.gamesOrClinicsDone >= 1 && (
                    <CheckCircle2 className="h-2.5 w-2.5 text-[#81B64C]" />
                  )}
                  Đấu Bot / Sửa sai ván
                </span>
                <span className="font-mono">{Math.min(1, dailyQ.gamesOrClinicsDone)}/1</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 truncate">
                  {dailyQ.lessonsOrOpeningsDone >= 1 && (
                    <CheckCircle2 className="h-2.5 w-2.5 text-[#81B64C]" />
                  )}
                  Bài học / Khai cuộc
                </span>
                <span className="font-mono">{Math.min(1, dailyQ.lessonsOrOpeningsDone)}/1</span>
              </div>
            </div>
          </button>

          {/* Compact Board Theme & Board SFX Switcher */}
          <div className="rounded-xl border border-[#2A2825] bg-[#1F1D1B] p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8E8C88]">
                <Palette className="h-3 w-3 text-[#81B64C]" />
                Màu Bàn Cờ
              </div>
              <button
                type="button"
                onClick={toggleSfxMute}
                title={sfxMuted ? 'Bật tiếng gõ quân cờ' : 'Tắt tiếng gõ quân cờ'}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                  !sfxMuted
                    ? 'bg-[#81B64C]/15 text-[#9fd367]'
                    : 'bg-[#2A2825] text-[#787570]'
                }`}
              >
                {sfxMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                SFX
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                const t = BOARD_THEMES[id];
                const active = boardTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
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
                    <span>{id === 'chesscom' ? 'Xanh' : id === 'lichess' ? 'Gỗ' : 'Băng'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom-Left Review Gift (Pen Icon) & Account Entry */}
        <div className="border-t border-[#24221F] bg-[#141311] p-3 space-y-2">
          <a
            href={feedbackFormUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bottom-left-review-mahiru-link"
            title="Mở Google Form viết đánh giá nhận tặng mã mở khóa Voice Mahiru"
            className="group flex w-full items-center gap-2.5 rounded-xl border border-[#E5B869]/40 bg-gradient-to-r from-[#2A2318] via-[#221D16] to-[#1C1A16] px-2.5 py-2 text-left shadow-sm transition hover:border-[#E5B869]/85 hover:from-[#352C1D] hover:to-[#252019]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E5B869]/20 text-[#F5CE7E] ring-1 ring-[#E5B869]/35 transition group-hover:bg-[#E5B869]/30 group-hover:text-[#FFE3A8]">
              <GameIcon name="quill-ink" className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11.5px] font-extrabold leading-tight text-[#F8E2AF] group-hover:text-white">
                Viết đánh giá
              </div>
              <div className="truncate text-[10.5px] font-bold text-[#E5B869]">
                {isMahiruUnlocked ? 'Đã nhận Mahiru' : 'Tặng Voice Mahiru'}
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A89F8D] transition group-hover:translate-x-0.5 group-hover:text-[#F5CE7E]" />
          </a>

          <button
            type="button"
            onClick={() => switchTab('profile')}
            className={`group w-full rounded-xl border p-2.5 text-left transition ${
              isProfileActive
                ? 'border-[#81B64C] bg-[#262421] ring-1 ring-[#81B64C]/40 shadow-md'
                : 'border-[#2A2825] bg-[#1F1D1B] hover:border-[#3E3B37] hover:bg-[#252320]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="relative shrink-0">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-black text-white shadow-inner"
                  style={{ backgroundColor: user.avatarColor || '#81B64C' }}
                >
                  {userInitial}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#1F1D1B] bg-[#81B64C]" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-extrabold text-white">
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
                <div className="truncate font-mono text-[10px] text-[#8E8C88]">
                  @{user.username ?? 'kythu'} {user.publicCode ? `· ${user.publicCode}` : ''}
                </div>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-[#2C2A27] pt-1.5 font-mono text-[10px]">
              <span className="font-bold text-[#F5C563]">{user.eloRating} Elo</span>
              <span className="inline-flex items-center gap-1 text-[#FFA459]">
                <GameIcon name="flame" className="h-3 w-3" /> {user.streak}
              </span>
              <span className="inline-flex items-center gap-1 text-[#81B64C]">
                <GameIcon name="emerald" className="h-3 w-3" /> {user.xp}
              </span>
            </div>

            <div
              className={`mt-1.5 text-[10px] font-bold ${
                isProfileActive
                  ? 'text-[#9fd367]'
                  : 'text-[#8E8C88] group-hover:text-[#EBEBEB]'
              }`}
            >
              Hồ sơ & Lịch sử đấu
            </div>
          </button>

          <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] text-[#787570]">
            <span className="truncate font-mono">{user.publicCode ?? 'DuckChess ID'}</span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#A7A6A2] transition hover:bg-[#2A2825] hover:text-white"
              title="Đăng xuất tài khoản"
            >
              <LogOut className="h-3 w-3" />
              Thoát
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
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
              className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-black text-white">DuckChess</span>
                <span className="rounded bg-[#2A2825] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F5C563]">
                  {user.eloRating}
                </span>
              </div>
              <div className="hidden text-[10px] font-medium text-[#8E8C88] sm:block">
                Học Viện Cờ Vua
              </div>
            </div>
          </button>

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
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-[#2A2825] ring-1 ring-white/15 shadow-inner'
                      : 'opacity-80 hover:bg-[#22201D] hover:opacity-100'
                  }`}
                  style={{ color: tab.accentColor }}
                >
                  <GameIcon name={tab.iconName} className="h-5 w-5" />
                </button>
              );
            })}

            <a
              href={feedbackFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="mobile-review-mahiru-link"
              title="Viết đánh giá tặng Voice Mahiru"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5B869]/35 bg-[#2A2318] text-[#F5CE7E] transition hover:border-[#E5B869]/75 hover:text-white"
            >
              <GameIcon name="quill-ink" className="h-4 w-4" />
            </a>

            <button
              type="button"
              data-testid="mobile-nav-tab-settings"
              onClick={() => switchTab('settings')}
              title="Cài đặt giọng đọc & giao diện"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                isSettingsActive
                  ? 'bg-[#2A2825] text-[#E5B869] ring-1 ring-[#E5B869]/40 shadow-inner'
                  : 'text-[#CFCBC4] opacity-85 hover:bg-[#22201D] hover:opacity-100'
              }`}
            >
              <GameIcon name="cog" className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => switchTab('profile')}
              title="Hồ sơ & Lịch sử đấu"
              className={`ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white transition ${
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

      {/* Main Workspace — Full Viewport Responsive Stage */}
      <main className="relative flex-1 min-w-0 px-2 py-2 sm:px-3 lg:px-4 flex items-center justify-center">
        {reviewRewardToast && (
          <div
            data-testid="review-reward-toast"
            className="fixed right-4 top-4 z-50 flex max-w-md items-start gap-3 rounded-2xl border border-[#E5B869]/70 bg-[#221D15]/95 px-4 py-3 text-xs text-[#FDF1D6] shadow-2xl backdrop-blur"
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
        <div className="w-full max-w-[1960px]">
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
              <PracticeArenaView onPlayPositionVsBot={handlePlayPositionVsBot} />
            )}
            {activeTab === 'doctor' && (
              <GameDoctorView
                externalReviewRequest={externalReviewReq}
                onPlayPositionVsBot={handlePlayPositionVsBot}
              />
            )}
            {activeTab === 'profile' && (
              <ProfileView onReviewMatchPgn={handleLaunchGameReview} />
            )}
            {activeTab === 'settings' && <SettingsView />}
          </Suspense>
        </div>
      </main>
    </div>
  );
}

export default App;
