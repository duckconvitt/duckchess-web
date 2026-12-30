import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Music,
  Music2,
  ShieldAlert,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameIcon } from '@/components/GameIcon';
import { formatBossCooldownMmSs } from '@/components/LuffyBossRaidUI';
import { StrawHatMiniEmblem } from '@/components/StrawHatBoardWatermark';
import {
  LUFFY_GEAR_ORDER,
  LUFFY_GEAR_SPECS,
  LUFFY_TIER_LABELS,
  type LuffyDifficultyTier,
  type LuffyGearPhase,
} from '@/shared/luffyBossConfig';

interface GearVisualPalette {
  panelBorderHex: string;
  headerGradient: string;
  speechBg: string;
  speechBorderHex: string;
  progressGradient: string;
  badgeTextHex: string;
  ambientShadow: string;
}

const GEAR_PANEL_PALETTES: Record<LuffyGearPhase, GearVisualPalette> = {
  1: {
    panelBorderHex: '#B47824',
    headerGradient: 'linear-gradient(135deg, #302012 0%, #221A14 55%, #191512 100%)',
    speechBg: 'linear-gradient(145deg, #221B15 0%, #191512 100%)',
    speechBorderHex: '#D97706',
    progressGradient: 'linear-gradient(90deg, #D97706 0%, #F59E0B 60%, #FCD34D 100%)',
    badgeTextHex: '#FDE68A',
    ambientShadow: '0 18px 44px rgba(0,0,0,0.62), 0 0 26px rgba(245,158,11,0.16)',
  },
  3: {
    panelBorderHex: '#E11D48',
    headerGradient: 'linear-gradient(135deg, #36171E 0%, #241619 55%, #191415 100%)',
    speechBg: 'linear-gradient(145deg, #26181B 0%, #1A1416 100%)',
    speechBorderHex: '#FB7185',
    progressGradient: 'linear-gradient(90deg, #E11D48 0%, #FB7185 65%, #FDA4AF 100%)',
    badgeTextHex: '#FECDD3',
    ambientShadow: '0 18px 44px rgba(0,0,0,0.65), 0 0 28px rgba(251,113,133,0.22)',
  },
  4: {
    panelBorderHex: '#DC2626',
    headerGradient: 'linear-gradient(135deg, #3B1215 0%, #251315 55%, #181213 100%)',
    speechBg: 'linear-gradient(145deg, #281416 0%, #1A1213 100%)',
    speechBorderHex: '#EF4444',
    progressGradient: 'linear-gradient(90deg, #991B1B 0%, #EF4444 60%, #F87171 100%)',
    badgeTextHex: '#FECACA',
    ambientShadow: '0 18px 46px rgba(0,0,0,0.68), 0 0 32px rgba(239,68,68,0.26)',
  },
  5: {
    panelBorderHex: '#C084FC',
    headerGradient: 'linear-gradient(135deg, #2F1B47 0%, #221832 55%, #181521 100%)',
    speechBg: 'linear-gradient(145deg, #241B31 0%, #181521 100%)',
    speechBorderHex: '#D8B4FE',
    progressGradient: 'linear-gradient(90deg, #9333EA 0%, #C084FC 55%, #FDE68A 100%)',
    badgeTextHex: '#F3E8FF',
    ambientShadow: '0 18px 48px rgba(0,0,0,0.7), 0 0 36px rgba(192,132,252,0.34)',
  },
};

export interface LuffyBossRaidSidePanelProps {
  currentGear: LuffyGearPhase;
  difficultyTier: LuffyDifficultyTier;
  attemptNumber: number;
  gearElos: { 1: number; 3: number; 4: number; 5: number };
  fullMovesPlayed: number;
  movePairs: Array<{ num: number; white: string; black?: string }>;
  playerColor: 'w' | 'b';
  playerDisplayName: string;
  botThinking: boolean;
  bossSpeechVi: string;
  voiceMuted: boolean;
  onToggleVoiceMute: () => void;
  onReplayBossSpeech: () => void;
  drumsMuted: boolean;
  onToggleDrumsMute: () => void;
  onClickLockedAid: () => void;
  isLuffyVoiceUnlocked: boolean;
  hasFullPowerBadge: boolean;
  activePremove: { from: string; to: string } | null;
  gameOverText: string | null;
  isVictoryOutcome: boolean;
  remainingCooldownSec: number;
  lastCompletedPgn: string | null;
  copiedPgn: boolean;
  onCopyPgn: () => void;
  onReviewCompletedMatch?: () => void;
  onResignRaid: () => void;
  onExitRaidToNormal: () => void;
}

export const LuffyBossRaidSidePanel: React.FC<LuffyBossRaidSidePanelProps> = ({
  currentGear,
  difficultyTier,
  attemptNumber,
  gearElos,
  fullMovesPlayed,
  movePairs,
  playerColor,
  playerDisplayName,
  botThinking,
  bossSpeechVi,
  voiceMuted,
  onToggleVoiceMute,
  onReplayBossSpeech,
  drumsMuted,
  onToggleDrumsMute,
  onClickLockedAid,
  isLuffyVoiceUnlocked,
  hasFullPowerBadge,
  activePremove,
  gameOverText,
  isVictoryOutcome,
  remainingCooldownSec,
  lastCompletedPgn,
  copiedPgn,
  onCopyPgn,
  onReviewCompletedMatch,
  onResignRaid,
  onExitRaidToNormal,
}) => {
  const [confirmResignArmed, setConfirmResignArmed] = useState(false);
  const moveListRef = useRef<HTMLDivElement | null>(null);

  const activeSpec = LUFFY_GEAR_SPECS[currentGear];
  const palette = GEAR_PANEL_PALETTES[currentGear];
  const tierMeta = LUFFY_TIER_LABELS[difficultyTier];

  const nextGear: LuffyGearPhase | null =
    currentGear === 1 ? 3 : currentGear === 3 ? 4 : currentGear === 4 ? 5 : null;
  const movesUntilNext =
    nextGear !== null
      ? Math.max(1, LUFFY_GEAR_SPECS[nextGear].unlockMove - fullMovesPlayed)
      : 0;
  const evolutionPct =
    currentGear === 5
      ? 100
      : Math.min(100, Math.max(4, Math.round((fullMovesPlayed / 30) * 100)));

  useEffect(() => {
    if (!confirmResignArmed) return;
    const id = window.setTimeout(() => setConfirmResignArmed(false), 3800);
    return () => window.clearTimeout(id);
  }, [confirmResignArmed]);

  useEffect(() => {
    const el = moveListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [movePairs.length]);

  const shortPlayerLabel =
    playerDisplayName && playerDisplayName.trim().length <= 11
      ? playerDisplayName.trim()
      : 'Bạn';
  const whiteHeaderLabel = playerColor === 'w' ? `${shortPlayerLabel} (Trắng)` : 'Boss Luffy (Trắng)';
  const blackHeaderLabel = playerColor === 'b' ? `${shortPlayerLabel} (Đen)` : 'Boss Luffy (Đen)';

  return (
    <div
      data-testid="luffy-boss-raid-side-panel"
      className="flex shrink-0 flex-col rounded-2xl border-2 bg-[#1A1614] transition-all duration-500 chess-side-panel lg:h-[calc(var(--board-size)+68px)] lg:max-h-[calc(100vh-52px)] overflow-hidden"
      style={{
        borderColor: palette.panelBorderHex,
        boxShadow: palette.ambientShadow,
      }}
    >
      {/* 1. Raid Arena Top Banner */}
      <div
        className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5"
        style={{ background: palette.headerGradient }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border bg-black/35 shadow-inner"
            style={{ borderColor: `${activeSpec.accentHex}80` }}
          >
            <StrawHatMiniEmblem accentHex={activeSpec.accentHex} className="h-6 w-6" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span
                className="truncate text-[9.5px] font-black uppercase tracking-[0.1em]"
                style={{ color: activeSpec.accentHex }}
              >
                Raid Boss
              </span>
              <span className="shrink-0 rounded bg-white/10 px-1.5 py-[0.5px] font-mono text-[9px] font-extrabold text-[#E5E2DC]">
                #{attemptNumber}
              </span>
            </div>
            <div className="truncate text-[13px] font-black tracking-tight text-white">
              MONKEY D. LUFFY
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-extrabold"
            style={{
              borderColor: `${tierMeta.colorHex}66`,
              backgroundColor: 'rgba(0,0,0,0.38)',
              color: tierMeta.colorHex,
            }}
          >
            {difficultyTier === 1 ? 'Tứ Hoàng' : difficultyTier === 2 ? 'Lần 3+' : 'Lần 5+'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B]/45 bg-black/40 px-2 py-1 font-mono text-[10px] font-black text-[#FDE68A]">
            <Timer className="h-3 w-3 text-[#F59E0B]" />
            5P
          </span>
        </div>
      </div>

      {/* 2. Boss Luffy Hero Portrait & Live Pirate Dialogue Stage */}
      <div className="shrink-0 border-b border-white/[0.07] bg-[#1F1A17] px-3.5 py-3">
        <div className="flex items-start gap-3">
          {/* Dynamic Gear Portrait */}
          <div className="relative shrink-0">
            <div
              className="relative h-[74px] w-[74px] overflow-hidden rounded-2xl border-2 bg-[#14110F] transition-all duration-500"
              style={{
                borderColor: activeSpec.accentHex,
                boxShadow: `0 0 20px ${activeSpec.glowRgba}`,
              }}
            >
              <img
                src={activeSpec.avatarSrc}
                alt={activeSpec.nameVi}
                className="h-full w-full object-cover select-none"
              />
              {botThinking && !gameOverText && (
                <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5">
                  <span
                    className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-80"
                    style={{ backgroundColor: activeSpec.accentHex }}
                  />
                  <span
                    className="relative inline-flex h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeSpec.accentHex }}
                  />
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/75 to-transparent px-1 pb-1 pt-2.5 text-center">
                <span
                  className="font-mono text-[10px] font-black tracking-tight"
                  style={{ color: palette.badgeTextHex }}
                >
                  {gearElos[currentGear]} ELO
                </span>
              </div>
            </div>
          </div>

          {/* Boss Battle Speech Card */}
          <div
            className="relative flex-1 min-w-0 rounded-xl border px-3 py-2.5 shadow-md transition-all duration-300"
            style={{
              background: palette.speechBg,
              borderColor: `${palette.speechBorderHex}75`,
            }}
          >
            <div className="mb-1 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Swords className="h-3.5 w-3.5 shrink-0" style={{ color: activeSpec.accentHex }} />
                <span
                  className="truncate text-[11px] font-black uppercase tracking-wide"
                  style={{ color: activeSpec.accentHex }}
                >
                  {botThinking && !gameOverText
                    ? `${activeSpec.shortVi} đang ra đòn...`
                    : activeSpec.nameVi}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {currentGear === 5 && (
                  <button
                    type="button"
                    data-testid="boss-gear5-drums-toggle"
                    onClick={onToggleDrumsMute}
                    title={
                      drumsMuted
                        ? 'Bật nhạc Trống Giải Phóng Gear 5'
                        : 'Tắt nhạc Trống Giải Phóng Gear 5'
                    }
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold transition ${
                      !drumsMuted
                        ? 'border-[#C084FC] bg-[#3B1F54] text-[#F3E8FF]'
                        : 'border-[#3A3530] bg-[#24211E] text-[#8E8C88]'
                    }`}
                  >
                    {!drumsMuted ? (
                      <Music className="h-2.5 w-2.5 animate-pulse" />
                    ) : (
                      <Music2 className="h-2.5 w-2.5" />
                    )}
                    <span>Trống Nika</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReplayBossSpeech}
                  title="Phát lại câu thoại của Luffy"
                  className="rounded-md border border-white/10 bg-black/35 px-1.5 py-0.5 text-[9.5px] font-bold text-[#D6D2CA] transition hover:border-white/25 hover:text-white"
                >
                  Nghe lại
                </button>
                <button
                  type="button"
                  onClick={onToggleVoiceMute}
                  title={voiceMuted ? 'Bật âm thanh giọng Boss' : 'Tắt âm thanh giọng Boss'}
                  className="rounded-md border border-white/10 bg-black/35 p-1 text-[#D6D2CA] transition hover:border-white/25 hover:text-white"
                >
                  {voiceMuted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#EF4444]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#FCD34D]" />
                  )}
                </button>
              </div>
            </div>

            <p className="text-[12px] font-semibold leading-snug text-[#F4F1EA] line-clamp-3">
              “{bossSpeechVi}”
            </p>
          </div>
        </div>
      </div>

      {/* 3. Main Raid Dashboard Body */}
      <div className="flex flex-1 flex-col gap-2.5 p-3.5 min-h-0 overflow-hidden">
        {/* 4-Gear Power Evolution Timeline */}
        <div
          data-testid="luffy-boss-active-panel"
          className="shrink-0 rounded-xl border border-[#382F27] bg-[#151210] p-2.5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#D6CFC5]">
              <Sparkles className="h-3 w-3" style={{ color: activeSpec.accentHex }} />
              Tiến Trình Biến Hình 4 Gear
            </span>
            <span
              className="text-[10.5px] font-extrabold"
              style={{ color: nextGear ? '#FDE68A' : '#E9D5FF' }}
            >
              {nextGear
                ? `Còn ${movesUntilNext} nước → ${LUFFY_GEAR_SPECS[nextGear].shortVi} (${gearElos[nextGear]})`
                : '⚡ Đỉnh cao Thức Tỉnh Nika!'}
            </span>
          </div>

          {/* Smooth Evolution Progress Bar (0 -> 30 Moves) */}
          <div className="relative mb-2.5 h-2 w-full overflow-hidden rounded-full bg-[#29231E]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${evolutionPct}%`,
                background: palette.progressGradient,
              }}
            />
            {/* Milestone markers at Move 10 (33.3%) and Move 20 (66.6%) */}
            <span className="pointer-events-none absolute inset-y-0 left-1/3 w-[1.5px] bg-black/60" />
            <span className="pointer-events-none absolute inset-y-0 left-2/3 w-[1.5px] bg-black/60" />
          </div>

          {/* 4 Gear Cards */}
          <div className="grid grid-cols-4 gap-1.5">
            {LUFFY_GEAR_ORDER.map((g) => {
              const spec = LUFFY_GEAR_SPECS[g];
              const isCurrent = currentGear === g;
              const isPassed = currentGear > g;
              const milestoneVi =
                g === 1 ? 'Mở màn' : g === 3 ? 'Nước 10' : g === 4 ? 'Nước 20' : 'Nước 30';
              return (
                <div
                  key={g}
                  className={`relative flex flex-col items-center rounded-xl border px-1.5 py-1.5 text-center transition-all duration-300 ${
                    isCurrent
                      ? 'bg-white/[0.09] scale-[1.02]'
                      : isPassed
                        ? 'bg-white/[0.03] opacity-85'
                        : 'border-[#2B2622] bg-[#1A1714] opacity-50'
                  }`}
                  style={{
                    borderColor: isCurrent
                      ? spec.accentHex
                      : isPassed
                        ? `${spec.accentHex}55`
                        : undefined,
                    boxShadow: isCurrent ? `0 0 14px ${spec.glowRgba}` : undefined,
                  }}
                >
                  <div
                    className="relative mb-1 h-9 w-9 overflow-hidden rounded-lg border"
                    style={{
                      borderColor: isCurrent ? spec.accentHex : '#3A332D',
                    }}
                  >
                    <img
                      src={spec.avatarSrc}
                      alt={spec.shortVi}
                      className="h-full w-full object-cover select-none"
                    />
                    {isPassed && (
                      <span className="absolute bottom-0 right-0 flex h-3.5 w-3.5 items-center justify-center rounded-tl bg-black/80 text-[#81B64C]">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="w-full truncate text-[10px] font-black text-white leading-tight">
                    {spec.shortVi}
                  </div>
                  <div
                    className="font-mono text-[10px] font-extrabold leading-tight"
                    style={{ color: isCurrent ? spec.accentHex : '#C8C2B8' }}
                  >
                    {gearElos[g]}
                  </div>
                  <div className="text-[8.5px] font-semibold text-[#8E867B] leading-tight">
                    {milestoneVi}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Normal-looking Takeback & Hint Decoy Buttons (clicking does nothing on board & triggers Luffy's scold script) */}
        <div className="shrink-0 space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="boss-locked-undo-btn"
              disabled={Boolean(gameOverText)}
              onClick={onClickLockedAid}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3B3936] bg-[#262320] px-2.5 py-1.5 text-[11px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:text-white disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5 text-[#81B64C]" />
              <span>Đi lại 1 lượt</span>
            </button>
            <button
              type="button"
              data-testid="boss-locked-hint-btn"
              disabled={Boolean(gameOverText)}
              onClick={onClickLockedAid}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3B3936] bg-[#262320] px-2.5 py-1.5 text-[11px] font-bold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white disabled:opacity-40"
            >
              <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#F5C563]" />
              <span>Gợi ý nước đi</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/30 bg-gradient-to-r from-[#2A1F13] via-[#221B14] to-[#1A1613] px-3 py-1.5 text-[10.5px]">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-bold text-[#FDE68A]">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
              <span className="inline-flex items-center gap-1 truncate">
                {hasFullPowerBadge ? (
                  <span>Danh hiệu Tứ Hoàng • Voice Luffy</span>
                ) : isLuffyVoiceUnlocked ? (
                  <span>Đã nhận: Voice Luffy + 5 Gems</span>
                ) : (
                  <>
                    <span>Phần thưởng: Voice Luffy + 5</span>
                    <img
                      src="/assets/icons/gem.png"
                      alt="Gem"
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                    />
                  </>
                )}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[9.5px] font-bold text-[#B8AEA0]">
              Nước {fullMovesPlayed}
            </span>
          </div>
        </div>

        {activePremove && (
          <div className="shrink-0 flex items-center justify-between rounded-xl border border-[#EB4436]/55 bg-[#EB4436]/15 px-3 py-1.5 text-xs font-bold text-[#FFB4AD]">
            <span className="inline-flex items-center gap-1.5">
              <GameIcon name="power-lightning" className="h-3.5 w-3.5 text-[#F5C563]" />
              <span>
                Đặt trước:{' '}
                <span className="font-mono text-white">
                  {activePremove.from} → {activePremove.to}
                </span>
              </span>
            </span>
            <span className="text-[10px] text-[#FFB4AD]/80">Chuột phải / Esc hủy</span>
          </div>
        )}

        {/* Raid Battle Move Log (2-Column Pirate Ledger) */}
        <div className="flex flex-1 min-h-[105px] flex-col overflow-hidden rounded-xl border border-[#342B23] bg-[#141210]">
          <div className="grid shrink-0 grid-cols-12 border-b border-[#29221C] bg-[#1D1915] px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#9C9286]">
            <span className="col-span-2">#</span>
            <span className="col-span-5 truncate">{whiteHeaderLabel}</span>
            <span className="col-span-5 truncate">{blackHeaderLabel}</span>
          </div>

          <div ref={moveListRef} className="flex-1 overflow-y-auto p-2">
            {movePairs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
                <span className="text-xs font-bold text-[#CFC8BE]">
                  Kéo quân Trắng để khai chiến với Thuyền Trưởng Luffy!
                </span>
                <span className="text-[10.5px] text-[#8A8277]">
                  Đồng hồ 5:00 bắt đầu tính giờ ngay sau nước đi đầu tiên • Ăn quân lớn sớm có thể kích hoạt Boss lên Gear sớm.
                </span>
              </div>
            ) : (
              <div className="space-y-0.5 font-mono text-xs">
                {movePairs.map((p, idx) => {
                  const isLatestRow = idx === movePairs.length - 1;
                  return (
                    <div
                      key={p.num}
                      className={`grid grid-cols-12 items-center rounded-lg px-2 py-1 ${
                        isLatestRow
                          ? 'bg-[#2B231B] ring-1 ring-[#F59E0B]/30'
                          : 'odd:bg-[#1B1714]'
                      }`}
                    >
                      <span className="col-span-2 text-[#7D756B]">{p.num}.</span>
                      <span className="col-span-5 font-bold text-white">{p.white}</span>
                      <span className="col-span-5 font-bold text-[#FDE68A]">
                        {p.black ?? ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Post-Raid Outcome & Analysis Card */}
        {gameOverText && (
          <div
            className={`shrink-0 space-y-2 rounded-xl border p-3 text-center ${
              isVictoryOutcome
                ? 'border-[#F59E0B] bg-gradient-to-r from-[#2D2112] via-[#222817] to-[#1A2115]'
                : 'border-[#EF4444]/55 bg-[#261616]'
            }`}
          >
            <div className="text-xs font-black text-white sm:text-sm">{gameOverText}</div>
            {!isVictoryOutcome && remainingCooldownSec > 0 && (
              <div className="text-[10.5px] font-semibold text-[#D6CFC5]">
                Thời gian hồi sức trước lượt tái đấu kế tiếp:{' '}
                <span className="font-mono font-black text-[#FCD34D]">
                  {formatBossCooldownMmSs(remainingCooldownSec)}
                </span>
              </div>
            )}
            {lastCompletedPgn && (
              <div className="flex gap-2 pt-0.5">
                {onReviewCompletedMatch && (
                  <button
                    type="button"
                    data-testid="sparring-postgame-review-btn"
                    onClick={onReviewCompletedMatch}
                    className="btn-chess-primary flex-1 py-1.5 text-xs"
                  >
                    <GameIcon name="magnifying-glass" className="h-3.5 w-3.5" />
                    Phân tích ngay ván vừa đấu
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCopyPgn}
                  className="btn-chess-secondary px-2.5 py-1.5 text-xs"
                  title="Sao chép biên bản PGN"
                >
                  {copiedPgn ? (
                    <Check className="h-3.5 w-3.5 text-[#81B64C]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  PGN
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Raid Arena Footer */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-t border-white/10 bg-[#161311] px-3.5 py-3">
        {!gameOverText ? (
          <>
            <div className="flex items-center gap-1.5 min-w-0 text-[10.5px] font-semibold text-[#9E9589]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
              <span className="truncate">
                {confirmResignArmed
                  ? 'Rút lui sẽ kích hoạt 20 phút hồi lượt!'
                  : 'Bàn cờ Óc Chó · Băng Mũ Rơm'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {confirmResignArmed && (
                <button
                  type="button"
                  onClick={() => setConfirmResignArmed(false)}
                  className="rounded-xl border border-[#3A342E] bg-[#24201C] px-2.5 py-1.5 text-[11px] font-bold text-[#CFC8BE] transition hover:text-white"
                >
                  Hủy
                </button>
              )}
              <button
                type="button"
                data-testid="luffy-raid-resign-btn"
                onClick={() => {
                  if (!confirmResignArmed) {
                    setConfirmResignArmed(true);
                    return;
                  }
                  setConfirmResignArmed(false);
                  onResignRaid();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  confirmResignArmed
                    ? 'border-[#EF4444] bg-[#DC2626] text-white shadow-[0_0_14px_rgba(220,38,38,0.45)]'
                    : 'border-[#4A2E2B] bg-[#2A1B19] text-[#FCA5A5] hover:border-[#EF4444] hover:text-white'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{confirmResignArmed ? 'Xác nhận rút lui' : 'Xin thua / Rút lui'}</span>
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            data-testid="exit-luffy-raid-btn"
            onClick={onExitRaidToNormal}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-4 py-2.5 text-xs font-black text-[#14110E] shadow-[0_4px_14px_rgba(234,88,12,0.35)] transition hover:brightness-110"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay về Đấu Với Bot Gia Sư</span>
          </button>
        )}
      </div>
    </div>
  );
};
