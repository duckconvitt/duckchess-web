import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Flame,
  LogOut,
  Palette,
  Sparkles,
} from 'lucide-react';
import { BOARD_THEMES } from './shared/constants';
import type { AppTab, BoardThemeId } from './shared/types';
import { useApp } from './state/AppContext';
import { stopSpeech, syncSpeechPreferences } from './utils/speech';
import { AuthView } from './views/AuthView';
import { EloTestView } from './views/EloTestView';
import { GameDoctorView, type ExternalReviewRequest } from './views/GameDoctorView';
import { LearnAdventureView } from './views/LearnAdventureView';
import { ProfileView } from './views/ProfileView';
import { SparringView } from './views/SparringView';

export function App() {
  const {
    user,
    boardTheme,
    setBoardTheme,
    voiceVolume,
    voiceMuted,
    voiceGender,
    voiceRate,
    logout,
  } = useApp();
  // Always open on "Đấu Bot" ('sparring') on initial visit, reload, and fresh login
  const [activeTab, setActiveTab] = useState<AppTab>('sparring');
  const [previousNonLearnTab, setPreviousNonLearnTab] =
    useState<Exclude<AppTab, 'learn'>>('sparring');
  const [externalReviewReq, setExternalReviewReq] = useState<ExternalReviewRequest | null>(null);
  const lastUserIdRef = useRef<string | null>(user?.id ?? null);

  useEffect(() => {
    const curId = user?.id ?? null;
    if (curId !== lastUserIdRef.current) {
      lastUserIdRef.current = curId;
      stopSpeech();
      setActiveTab('sparring');
      setPreviousNonLearnTab('sparring');
    }
  }, [user?.id]);

  const switchTab = (nextTab: AppTab) => {
    if (nextTab !== activeTab) {
      stopSpeech();
    }
    if (nextTab !== 'learn') {
      setPreviousNonLearnTab(nextTab);
    }
    setActiveTab(nextTab);
  };

  useEffect(() => {
    syncSpeechPreferences({
      gender: voiceGender,
      rate: voiceRate,
      volume: voiceVolume,
      muted: voiceMuted,
    });
  }, [voiceGender, voiceRate, voiceVolume, voiceMuted]);

  if (!user) {
    return <AuthView />;
  }

  const navItems = [
    {
      id: 'learn' as const,
      label: 'Học Vượt Ải',
      iconSrc: '/assets/icons/hoc.png',
      accentColor: '#56B4E9',
    },
    {
      id: 'sparring' as const,
      label: 'Đấu Bot',
      iconSrc: '/assets/icons/bot.png',
      accentColor: '#81B64C',
    },
    {
      id: 'doctor' as const,
      label: 'Phân Tích Ván',
      iconSrc: '/assets/icons/phantich.png',
      accentColor: '#E58F2A',
    },
  ];

  const userInitial = (user.displayName?.trim().charAt(0) || 'K').toUpperCase();
  const isProfileActive = activeTab === 'profile';

  return (
    <div className="min-h-screen bg-[#302E2B] text-[#EBEBEB] lg:flex">
      {/* Sleek Modern Game Rail Sidebar (Left) */}
      <aside className="hidden lg:flex lg:w-[232px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[#24221F] lg:bg-[#181715] lg:sticky lg:top-0 lg:h-screen">
        <div className="p-3.5 space-y-4">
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

          {/* 3 Main Nav Items with Custom Transparent 3D PNG Icons */}
          <nav className="space-y-1.5">
            {navItems.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[14px] font-bold transition ${
                    isActive
                      ? 'bg-[#2A2825] text-white shadow-inner ring-1 ring-white/5'
                      : 'text-[#A7A6A2] hover:bg-[#22201D] hover:text-white'
                  }`}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition"
                    style={{
                      backgroundColor: isActive ? `${tab.accentColor}24` : 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <img
                      src={tab.iconSrc}
                      alt={tab.label}
                      className="h-8 w-8 object-contain drop-shadow-sm"
                    />
                  </span>
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Board Theme Switcher */}
          <div className="rounded-xl border border-[#2A2825] bg-[#1F1D1B] p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8E8C88]">
              <Palette className="h-3 w-3 text-[#81B64C]" />
              Màu Bàn Cờ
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

        {/* Bottom-Left Account Entry -> Profile & Match History */}
        <div className="border-t border-[#24221F] bg-[#141311] p-3 space-y-2.5">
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
              <span className="inline-flex items-center gap-0.5 text-[#FFA459]">
                <Flame className="h-3 w-3" /> {user.streak}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#81B64C]">
                <Sparkles className="h-3 w-3" /> {user.xp}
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
              className="h-11 w-11 shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)]"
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
                  onClick={() => switchTab(tab.id)}
                  title={tab.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-[#2A2825] ring-1 ring-white/15 shadow-inner'
                      : 'opacity-80 hover:bg-[#22201D] hover:opacity-100'
                  }`}
                >
                  <img
                    src={tab.iconSrc}
                    alt={tab.label}
                    className="h-8 w-8 object-contain drop-shadow-sm"
                  />
                </button>
              );
            })}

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
      <main className="flex-1 min-w-0 px-2 py-2 sm:px-3 lg:px-4 flex items-center justify-center">
        <div className="w-full max-w-[1960px]">
          {!user.onboardingCompleted && (
            <div className={activeTab === 'learn' ? 'block' : 'hidden'}>
              <EloTestView
                isVisible={activeTab === 'learn'}
                onDefer={() => switchTab(previousNonLearnTab)}
                onFinished={() => switchTab('learn')}
              />
            </div>
          )}
          {user.onboardingCompleted && activeTab === 'learn' && <LearnAdventureView />}
          {activeTab === 'sparring' && <SparringView />}
          {activeTab === 'doctor' && (
            <GameDoctorView externalReviewRequest={externalReviewReq} />
          )}
          {activeTab === 'profile' && (
            <ProfileView
              onReviewMatchPgn={(pgn, side) => {
                setExternalReviewReq({ requestId: Date.now(), pgn, playerSide: side });
                switchTab('doctor');
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
