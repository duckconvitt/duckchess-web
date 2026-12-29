import React from 'react';
import { Flame, Music, Music2, Sparkles, Timer, Trophy, Undo2, Volume2 } from 'lucide-react';
import { GameIcon } from '@/components/GameIcon';
import {
  LUFFY_GEAR_ORDER,
  LUFFY_GEAR_SPECS,
  LUFFY_TIER_GEAR_ELOS,
  LUFFY_TIER_LABELS,
  type LuffyDifficultyTier,
  type LuffyGearPhase,
} from '@/shared/luffyBossConfig';
import type { LuffyBossRaidStatus } from '@/shared/types';

export function formatBossCooldownMmSs(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export const LuffyBossChallengeCard: React.FC<{
  status: LuffyBossRaidStatus | null;
  liveCooldownSec: number;
  isRaidActive: boolean;
  startingRaid: boolean;
  isLuffyVoiceUnlocked: boolean;
  onStartRaid: () => void;
  errorTextVi?: string | null;
}> = ({
  status,
  liveCooldownSec,
  isRaidActive,
  startingRaid,
  isLuffyVoiceUnlocked,
  onStartRaid,
  errorTextVi,
}) => {
  const tier: LuffyDifficultyTier = status?.difficultyTier ?? 1;
  const tierMeta = LUFFY_TIER_LABELS[tier];
  const elos = status?.gearElos ?? LUFFY_TIER_GEAR_ELOS[tier];
  const coolingDown = liveCooldownSec > 0 && !isRaidActive;
  const attemptNo = status?.nextAttemptNumber ?? 1;

  return (
    <div
      data-testid="luffy-boss-challenge-card"
      className={`shrink-0 rounded-xl border p-2.5 transition-all ${
        isRaidActive
          ? 'border-[#F59E0B] bg-gradient-to-br from-[#2B1F14] via-[#211A16] to-[#1A1614] shadow-[0_0_20px_rgba(245,158,11,0.22)]'
          : 'border-[#3E352B] bg-gradient-to-br from-[#25201B] via-[#1E1C19] to-[#181715] hover:border-[#F59E0B]/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#F59E0B]/70 shadow-md">
            <img
              src={
                isLuffyVoiceUnlocked
                  ? '/assets/bosses/luffy/gear5-avatar.jpg'
                  : '/assets/bosses/luffy/gear1-avatar.jpg'
              }
              alt="Boss Monkey D. Luffy"
              className="h-full w-full object-cover select-none"
            />
            <span className="absolute bottom-0 inset-x-0 bg-black/75 py-[0.5px] text-center font-mono text-[8.5px] font-black text-[#FCD34D]">
              4 GEAR
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-black tracking-tight text-white">
                BOSS TIẾN HÓA · LUFFY
              </span>
              {status?.fullPowerWin ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F59E0B]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/50">
                  <Trophy className="h-2.5 w-2.5" />
                  Tứ Hoàng
                </span>
              ) : isLuffyVoiceUnlocked ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#81B64C]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#A7DC74] ring-1 ring-[#81B64C]/40">
                  Đã thu phục Voice
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EF4444]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FCA5A5] ring-1 ring-[#EF4444]/40">
                  <Volume2 className="h-2.5 w-2.5" />
                  Thắng tặng Voice Luffy
                </span>
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
              <span style={{ color: tierMeta.colorHex }}>{tierMeta.badgeVi}</span>
              <span className="text-[#787570]">•</span>
              <span className="font-mono text-[#D4D2CE]">
                {elos[1]}→{elos[3]}→{elos[4]}→{elos[5]}
              </span>
            </div>
          </div>
        </div>

        {!isRaidActive && (
          <button
            type="button"
            data-testid="start-luffy-boss-raid-btn"
            disabled={coolingDown || startingRaid}
            onClick={onStartRaid}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black transition ${
              coolingDown
                ? 'cursor-not-allowed border border-[#3A3632] bg-[#1A1917] text-[#9E9B95]'
                : 'bg-gradient-to-r from-[#EA580C] to-[#F59E0B] text-[#14110E] shadow-[0_3px_12px_rgba(234,88,12,0.4)] hover:brightness-110'
            }`}
          >
            {coolingDown ? (
              <>
                <Timer className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span className="font-mono">{formatBossCooldownMmSs(liveCooldownSec)}</span>
              </>
            ) : startingRaid ? (
              <span>Đang mở...</span>
            ) : (
              <>
                <Flame className="h-3.5 w-3.5 fill-current" />
                <span>Khiêu Chiến</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Rules & Pity hint line */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 border-t border-white/5 pt-1.5 text-[10px] text-[#A7A6A2]">
        <span>5 phút • Cấm đi lại & gợi ý • 10p hồi lượt</span>
        <span className="font-semibold text-[#D4D2CE]">
          {tier === 1
            ? `Lượt chiến #${attemptNo} (Lần 3 & Lần 5 Boss giảm Elo)`
            : tier === 2
              ? `Lượt chiến #${attemptNo} (Đã giảm sức mạnh mốc Lần 3)`
              : `Lượt chiến #${attemptNo} (Mốc Lần 5 · Khởi đầu 1000 Elo)`}
        </span>
      </div>

      {errorTextVi && (
        <p className="mt-1.5 rounded-lg bg-[#EF4444]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#FCA5A5]">
          {errorTextVi}
        </p>
      )}
    </div>
  );
};

export const LuffyBossActivePanel: React.FC<{
  currentGear: LuffyGearPhase;
  gearElos: { 1: number; 3: number; 4: number; 5: number };
  fullMovesPlayed: number;
  drumsMuted: boolean;
  onToggleDrumsMute: () => void;
  onClickLockedAid: () => void;
}> = ({
  currentGear,
  gearElos,
  fullMovesPlayed,
  drumsMuted,
  onToggleDrumsMute,
  onClickLockedAid,
}) => {
  const activeSpec = LUFFY_GEAR_SPECS[currentGear];
  const nextGear: LuffyGearPhase | null =
    currentGear === 1 ? 3 : currentGear === 3 ? 4 : currentGear === 4 ? 5 : null;
  const movesUntilNext =
    nextGear !== null
      ? Math.max(1, LUFFY_GEAR_SPECS[nextGear].unlockMove - fullMovesPlayed)
      : 0;

  return (
    <div
      data-testid="luffy-boss-active-panel"
      className="shrink-0 space-y-2 rounded-xl border p-2.5 transition-all"
      style={{
        borderColor: activeSpec.accentHex,
        backgroundColor: '#1B1816',
        boxShadow: `0 0 18px ${activeSpec.glowRgba}`,
      }}
    >
      {/* 4 Gear Nodes Evolution Track */}
      <div className="flex items-center justify-between gap-1">
        <span
          className="text-[10.5px] font-black uppercase tracking-wider"
          style={{ color: activeSpec.accentHex }}
        >
          {activeSpec.nameVi} • {gearElos[currentGear]} Elo
        </span>
        <span className="text-[10px] font-bold text-[#CFCBC4]">
          {nextGear
            ? `Còn ${movesUntilNext} nước → ${LUFFY_GEAR_SPECS[nextGear].shortVi} (${gearElos[nextGear]})`
            : 'Đỉnh cao Thức Tỉnh Nika!'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {LUFFY_GEAR_ORDER.map((g) => {
          const spec = LUFFY_GEAR_SPECS[g];
          const reached = currentGear >= g;
          const isCurrent = currentGear === g;
          return (
            <div
              key={g}
              className={`relative flex items-center gap-1.5 rounded-lg border px-1.5 py-1 transition-all ${
                isCurrent
                  ? 'bg-white/10 scale-[1.02]'
                  : reached
                    ? 'bg-white/5 opacity-85'
                    : 'border-[#2E2C29] bg-[#141311] opacity-45'
              }`}
              style={{
                borderColor: isCurrent ? spec.accentHex : reached ? `${spec.accentHex}66` : undefined,
              }}
            >
              <img
                src={spec.avatarSrc}
                alt={spec.shortVi}
                className="h-6 w-6 shrink-0 rounded-md object-cover"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[9.5px] font-black text-white">{spec.shortVi}</div>
                <div className="font-mono text-[8.5px] font-bold text-[#CFCBC4]">{gearElos[g]}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hardcore Boss Locked Aids + Gear 5 Drums Toggle */}
      <div className="flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          data-testid="boss-locked-undo-btn"
          onClick={onClickLockedAid}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#262320] px-2 py-1.5 text-[10.5px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:text-white"
        >
          <Undo2 className="h-3 w-3 text-[#81B64C]" />
          <span>Đi lại 1 lượt</span>
        </button>
        <button
          type="button"
          data-testid="boss-locked-hint-btn"
          onClick={onClickLockedAid}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#262320] px-2 py-1.5 text-[10.5px] font-bold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white"
        >
          <GameIcon name="light-bulb" className="h-3 w-3 text-[#F5C563]" />
          <span>Gợi ý nước đi</span>
        </button>

        {currentGear === 5 && (
          <button
            type="button"
            data-testid="boss-gear5-drums-toggle"
            onClick={onToggleDrumsMute}
            title={drumsMuted ? 'Bật nhạc Trống Giải Phóng Gear 5' : 'Tắt nhạc Trống Giải Phóng Gear 5'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold transition ${
              !drumsMuted
                ? 'border-[#C084FC] bg-[#3B1F54] text-[#F3E8FF]'
                : 'border-[#3A3530] bg-[#24211E] text-[#8E8C88]'
            }`}
          >
            {!drumsMuted ? <Music className="h-3 w-3 animate-pulse" /> : <Music2 className="h-3 w-3" />}
            <span>Trống Nika</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const LuffyGearTransformOverlay: React.FC<{
  gear: LuffyGearPhase;
  prevElo: number;
  nextElo: number;
}> = ({ gear, prevElo, nextElo }) => {
  const spec = LUFFY_GEAR_SPECS[gear];
  const isGear5 = gear === 5;
  const isGear4 = gear === 4;

  return (
    <div
      data-testid={`luffy-gear-transform-overlay-${gear}`}
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-xl p-4"
    >
      {/* Flash backdrop */}
      <div
        className="absolute inset-0 animate-pulse"
        style={{
          background: isGear5
            ? 'radial-gradient(circle at center, rgba(216,180,254,0.42) 0%, rgba(30,18,48,0.84) 75%)'
            : isGear4
              ? 'radial-gradient(circle at center, rgba(239,68,68,0.40) 0%, rgba(28,10,12,0.84) 75%)'
              : 'radial-gradient(circle at center, rgba(251,113,133,0.36) 0%, rgba(32,16,14,0.82) 75%)',
        }}
      />

      {/* Cinematic Center Banner */}
      <div
        className="relative flex max-w-md flex-col items-center rounded-2xl border-2 bg-[#161312]/95 px-6 py-4 text-center shadow-2xl backdrop-blur-md animate-bounce"
        style={{
          animationDuration: '1.4s',
          borderColor: spec.accentHex,
          boxShadow: `0 0 42px ${spec.glowRgba}`,
        }}
      >
        <span
          className="mb-1.5 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#14110E]"
          style={{ backgroundColor: spec.accentHex }}
        >
          <Sparkles className="h-3 w-3" />
          BOSS TIẾN HÓA SỨC MẠNH • ĐỒNG HỒ TẠM DỪNG
        </span>

        <div
          className="my-1.5 h-32 w-32 overflow-hidden rounded-2xl border-2 shadow-xl"
          style={{ borderColor: spec.accentHex }}
        >
          <img
            src={spec.bannerSrc}
            alt={spec.nameVi}
            className="h-full w-full object-cover select-none"
          />
        </div>

        <h3 className="text-xl font-black tracking-tight text-white drop-shadow">
          {spec.nameVi.toUpperCase()}
        </h3>
        <p className="text-xs font-bold" style={{ color: spec.accentHex }}>
          {spec.titleVi}
        </p>

        <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/60 px-3.5 py-1 font-mono text-sm font-black text-white">
          <span className="text-[#9E9B95] line-through">{prevElo}</span>
          <span style={{ color: spec.accentHex }}>⚡ {nextElo} ELO</span>
        </div>
      </div>
    </div>
  );
};

export const LuffyVictoryRewardModal: React.FC<{
  earnedFullPowerBadge: boolean;
  messageVi: string;
  onEquipLuffyVoiceNow: () => void;
  onClose: () => void;
}> = ({ earnedFullPowerBadge, messageVi, onEquipLuffyVoiceNow, onClose }) => {
  return (
    <div
      data-testid="luffy-victory-reward-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#F59E0B] bg-gradient-to-b from-[#2C1F14] via-[#1F1A16] to-[#161412] p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.35)]">
        <div className="mx-auto mb-3 flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#FCD34D] shadow-xl">
          <img
            src="/assets/bosses/luffy/gear5-avatar.jpg"
            alt="Thuyền Trưởng Luffy"
            className="h-full w-full object-cover"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/20 px-3 py-1 text-xs font-black text-[#FDE68A] ring-1 ring-[#F59E0B]/50">
          <GameIcon name="trophy-cup" className="h-3.5 w-3.5 text-[#FCD34D]" />
          {earnedFullPowerBadge ? 'CHIẾN TÍCH TỨ HOÀNG • 100% SỨC MẠNH' : 'ĐÃ THU PHỤC BOSS LUFFY'}
        </div>

        <h2 className="mt-2.5 text-xl font-black text-white">
          Mở Khóa Vĩnh Viễn Giọng Gia Sư Luffy!
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#D4D2CE]">{messageVi}</p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-testid="equip-luffy-voice-now-btn"
            onClick={onEquipLuffyVoiceNow}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-4 py-2.5 text-xs font-black text-[#14110E] shadow-lg transition hover:brightness-110"
          >
            <Volume2 className="h-4 w-4" />
            Bật Giọng Gia Sư Luffy Ngay
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#3E3A35] bg-[#24211E] px-4 py-2.5 text-xs font-bold text-[#CFCBC4] transition hover:text-white"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
