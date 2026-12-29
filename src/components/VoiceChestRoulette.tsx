import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Loader2,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  SpecialVoiceId,
  VoiceChestOpenResult,
  VoiceChestPoolItem,
} from '@/shared/types';
import { isBoardSfxMuted } from '@/utils/chessSounds';
import { playChestSfx, preloadChestSfx } from '@/utils/chestSfx';
import { speakVietnamese } from '@/utils/speech';

export const VOICE_CHEST_COST_GEMS = 10;

export const CLIENT_VOICE_CHEST_POOL: Array<
  VoiceChestPoolItem & { sampleLineVi: string }
> = [
  {
    voiceId: 'mahiru',
    nameVi: 'Trợ Lý Mahiru',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 24,
    thumbSrc: '/assets/chest/voices/mahiru.png',
    taglineVi: 'Giọng trợ lý học đường dịu dàng, chuẩn mực và rõ chữ',
    sampleLineVi:
      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  },
  {
    voiceId: 'dopamine',
    nameVi: 'Full Thanh Đôpamine',
    rarity: 'restricted',
    rarityLabelVi: 'Cực Phẩm',
    colorHex: '#A855F7',
    weight: 22,
    thumbSrc: '/assets/chest/voices/dopamine.png',
    taglineVi: 'Giọng bình luận bùng nổ năng lượng trên từng pha phối hợp',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
  {
    voiceId: 'rem',
    nameVi: 'Hầu Gái Rem',
    rarity: 'classified',
    rarityLabelVi: 'Tuyệt Sắc',
    colorHex: '#EC4899',
    weight: 22,
    thumbSrc: '/assets/chest/voices/rem.png',
    taglineVi: 'Giọng hầu gái trong trẻo, ngọt ngào tận tụy cổ vũ bạn',
    sampleLineVi:
      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  },
  {
    voiceId: 'aatrox',
    nameVi: 'Quỷ Kiếm Aatrox',
    rarity: 'covert',
    rarityLabelVi: 'Thần Thoại',
    colorHex: '#EF4444',
    weight: 20,
    thumbSrc: '/assets/chest/voices/aatrox.png',
    taglineVi: 'Giọng chiến tướng trầm hùng, đanh thép và uy lực',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
  {
    voiceId: 'luffy',
    nameVi: 'Thuyền Trưởng Luffy',
    rarity: 'gold',
    rarityLabelVi: 'Hoàng Kim ★',
    colorHex: '#F59E0B',
    weight: 12,
    thumbSrc: '/assets/chest/voices/luffy.png',
    taglineVi: 'Giọng gia sư nhiệt huyết máu lửa kèm điệu cười Shishishi',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
];

const CARD_W = 138;
const CARD_GAP = 10;
const STRIDE = CARD_W + CARD_GAP; // 148px per card slot
const WINNER_SLOT_INDEX = 38;
const TOTAL_STRIP_CARDS = 45;
const SPIN_DURATION_MS = 5250;

function easeOutQuinticCase(t: number): number {
  return 1 - Math.pow(1 - t, 4.35);
}

function pickWeightedVisualCard(excludeId?: SpecialVoiceId): (typeof CLIENT_VOICE_CHEST_POOL)[number] {
  const pool = excludeId
    ? CLIENT_VOICE_CHEST_POOL.filter((x) => x.voiceId !== excludeId)
    : CLIENT_VOICE_CHEST_POOL;
  const total = pool.reduce((s, item) => s + item.weight, 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return pool[pool.length - 1];
}

function buildIdleStrip(): Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]> {
  const out: Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]> = [];
  for (let i = 0; i < 15; i += 1) {
    out.push(CLIENT_VOICE_CHEST_POOL[i % CLIENT_VOICE_CHEST_POOL.length]);
  }
  return out;
}

function buildSpinStrip(
  winnerVoiceId: SpecialVoiceId,
): Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]> {
  const winnerItem =
    CLIENT_VOICE_CHEST_POOL.find((p) => p.voiceId === winnerVoiceId) ??
    CLIENT_VOICE_CHEST_POOL[0];
  const strip: Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]> = [];
  let prevId: SpecialVoiceId | undefined;

  for (let i = 0; i < TOTAL_STRIP_CARDS; i += 1) {
    if (i === WINNER_SLOT_INDEX) {
      strip.push(winnerItem);
      prevId = winnerItem.voiceId;
    } else if (i === WINNER_SLOT_INDEX - 1) {
      // Place a distinct high-tier decoy adjacent to the winner for authentic CS2 near-miss tension
      const picked = pickWeightedVisualCard(winnerItem.voiceId);
      strip.push(picked);
      prevId = picked.voiceId;
    } else {
      const picked =
        Math.random() < 0.72 ? pickWeightedVisualCard(prevId) : pickWeightedVisualCard();
      strip.push(picked);
      prevId = picked.voiceId;
    }
  }
  return strip;
}

export interface VoiceChestRouletteProps {
  balance: number;
  ownedVoices: Record<SpecialVoiceId, boolean>;
  activeVoiceGender: string;
  voiceVolume: number;
  onOpenVoiceChest: () => Promise<VoiceChestOpenResult>;
  onCommitUnlock: (voiceId: SpecialVoiceId, autoEquip?: boolean) => void;
  onRequestMoreGems: () => void;
}

export const VoiceChestRoulette: React.FC<VoiceChestRouletteProps> = ({
  balance,
  ownedVoices,
  activeVoiceGender,
  voiceVolume,
  onOpenVoiceChest,
  onCommitUnlock,
  onRequestMoreGems,
}) => {
  const [phase, setPhase] = useState<'idle' | 'unlocking' | 'spinning' | 'revealed'>('idle');
  const [stripItems, setStripItems] = useState<Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]>>(
    () => buildIdleStrip(),
  );
  const [wonResult, setWonResult] = useState<VoiceChestOpenResult | null>(null);
  const [errorVi, setErrorVi] = useState<string | null>(null);
  const [chestMuted, setChestMuted] = useState<boolean>(() => isBoardSfxMuted());
  const [equippedNow, setEquippedNow] = useState<boolean>(false);

  // Freeze owned-voices display while roulette is spinning so Case Contents never spoils the prize early!
  const [frozenOwnedSnapshot, setFrozenOwnedSnapshot] = useState<Record<
    SpecialVoiceId,
    boolean
  > | null>(null);

  const trackWrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const pendingUncommittedVoiceRef = useRef<SpecialVoiceId | null>(null);
  const chestMutedRef = useRef<boolean>(chestMuted);
  chestMutedRef.current = chestMuted;

  useEffect(() => {
    preloadChestSfx();
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
      if (pendingUncommittedVoiceRef.current) {
        onCommitUnlock(pendingUncommittedVoiceRef.current, false);
        pendingUncommittedVoiceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayedOwned = frozenOwnedSnapshot ?? ownedVoices;

  const poolWithOdds = useMemo(() => {
    const unownedWeight = CLIENT_VOICE_CHEST_POOL.reduce(
      (sum, item) => sum + (displayedOwned[item.voiceId] ? 0 : item.weight),
      0,
    );
    return CLIENT_VOICE_CHEST_POOL.map((item) => {
      const isOwned = Boolean(displayedOwned[item.voiceId]);
      const pct =
        isOwned || unownedWeight <= 0
          ? 0
          : Math.round(((item.weight / unownedWeight) * 100) * 10) / 10;
      return {
        ...item,
        owned: isOwned,
        dropChancePct: pct,
      };
    });
  }, [displayedOwned]);

  const ownedCount = useMemo(
    () => CLIENT_VOICE_CHEST_POOL.filter((i) => displayedOwned[i.voiceId]).length,
    [displayedOwned],
  );
  const allVoicesOwned = ownedCount >= CLIENT_VOICE_CHEST_POOL.length;
  const isBusy = phase === 'unlocking' || phase === 'spinning';

  const handleStartSpin = async () => {
    if (isBusy || allVoicesOwned) return;
    if (balance < VOICE_CHEST_COST_GEMS) {
      onRequestMoreGems();
      return;
    }

    setErrorVi(null);
    setWonResult(null);
    setEquippedNow(false);
    setFrozenOwnedSnapshot({ ...ownedVoices });
    setPhase('unlocking');

    if (!chestMutedRef.current) {
      playChestSfx('unlock', { force: true, volume: 0.85 });
    }

    try {
      const result = await onOpenVoiceChest();
      pendingUncommittedVoiceRef.current = result.wonVoiceId;

      const nextStrip = buildSpinStrip(result.wonVoiceId);
      setStripItems(nextStrip);

      const wrapWidth = trackWrapRef.current?.clientWidth || 432;
      const startX = 16;
      const exactWinnerCenterX =
        wrapWidth / 2 - (WINNER_SLOT_INDEX * STRIDE + CARD_W / 2);
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const subCardJitter = reducedMotion
        ? 0
        : (Math.random() - 0.5) * (CARD_W * 0.58);
      const endX = exactWinnerCenterX + subCardJitter;

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${startX}px, 0, 0)`;
      }

      setPhase('spinning');

      const duration = reducedMotion ? 650 : SPIN_DURATION_MS;
      const t0 = performance.now();
      let lastNeedleSlot = -1;

      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = easeOutQuinticCase(p);
        const curX = startX + (endX - startX) * eased;

        if (trackRef.current) {
          trackRef.current.style.transform = `translate3d(${curX}px, 0, 0)`;
        }

        const needleTrackOffset = wrapWidth / 2 - curX;
        const currentSlot = Math.floor(needleTrackOffset / STRIDE);
        if (currentSlot !== lastNeedleSlot && currentSlot >= 0) {
          lastNeedleSlot = currentSlot;
          if (!chestMutedRef.current) {
            playChestSfx('tick', {
              force: true,
              playbackRate: 1.07 - 0.15 * p,
              volume: 0.72,
            });
          }
        }

        if (p < 1) {
          rafIdRef.current = window.requestAnimationFrame(step);
        } else {
          rafIdRef.current = null;
          if (trackRef.current) {
            trackRef.current.style.transform = `translate3d(${endX}px, 0, 0)`;
          }
          if (!chestMutedRef.current) {
            playChestSfx('land', { force: true, volume: 0.88 });
          }

          revealTimerRef.current = window.setTimeout(() => {
            if (!chestMutedRef.current) {
              playChestSfx('reveal', { force: true, volume: 0.9 });
            }
            if (pendingUncommittedVoiceRef.current) {
              onCommitUnlock(pendingUncommittedVoiceRef.current, false);
              pendingUncommittedVoiceRef.current = null;
            }
            setFrozenOwnedSnapshot(null);
            setWonResult(result);
            setPhase('revealed');
          }, 240);
        }
      };

      rafIdRef.current = window.requestAnimationFrame(step);
    } catch (err) {
      setFrozenOwnedSnapshot(null);
      setPhase('idle');
      setErrorVi(
        err instanceof Error
          ? err.message
          : 'Không thể mở rương lúc này. Vui lòng thử lại.',
      );
    }
  };

  const wonMeta = useMemo(
    () =>
      wonResult
        ? CLIENT_VOICE_CHEST_POOL.find((p) => p.voiceId === wonResult.wonVoiceId) ?? null
        : null,
    [wonResult],
  );

  const handleEquipAndSpeak = () => {
    if (!wonResult || !wonMeta) return;
    onCommitUnlock(wonResult.wonVoiceId, true);
    setEquippedNow(true);
    speakVietnamese(wonMeta.sampleLineVi, {
      gender: wonResult.wonVoiceId,
      rate: 1.0,
      volume: voiceVolume > 0.02 ? voiceVolume : 0.85,
      muted: false,
      force: true,
      mood: 'celebrate',
    });
  };

  return (
    <div data-testid="voice-chest-roulette-panel" className="space-y-3.5">
      {/* 1. Arcane Treasure Chest Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-br from-[#211838] via-[#171C2B] to-[#121522] p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#F59E0B]/10 blur-2xl" />
        <div className="flex items-center gap-3.5">
          <div
            className={`relative flex h-18 w-18 shrink-0 items-center justify-center rounded-2xl border border-[#F59E0B]/35 bg-[#0D1018]/80 p-1.5 shadow-inner ${
              phase === 'unlocking' ? 'animate-shake' : 'animate-pawn-bob'
            }`}
            style={{ width: '72px', height: '72px' }}
          >
            <img
              src="/assets/chest/voice-chest.png"
              alt="Rương Kho Báu Giọng Đọc"
              className="h-full w-full object-contain select-none drop-shadow-[0_4px_12px_rgba(245,158,11,0.42)]"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-wide text-white">
                RƯƠNG KHO BÁU GIỌNG ĐỌC
              </h3>
              <button
                type="button"
                onClick={() => setChestMuted((m) => !m)}
                title={chestMuted ? 'Bật âm thanh mở rương' : 'Tắt âm thanh mở rương'}
                aria-label={chestMuted ? 'Bật âm thanh mở rương' : 'Tắt âm thanh mở rương'}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition ${
                  !chestMuted
                    ? 'border-[#8B5CF6]/45 bg-[#8B5CF6]/18 text-[#DDD6FE]'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                {chestMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                SFX
              </button>
            </div>

            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
              Quay vòng quay mở khóa vĩnh viễn 1 trong 5 Giọng Gia Sư Đặc Biệt.
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#B8E986]">
                <ShieldCheck className="h-3 w-3" />
                Cam kết 100% không trùng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0E121B] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-300">
                Đã sưu tầm: {ownedCount}/{CLIENT_VOICE_CHEST_POOL.length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {errorVi && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/15 px-3.5 py-2.5 text-xs font-bold text-[#FECACA]">
          {errorVi}
        </div>
      )}

      {/* 2. CS2 / CS:GO Case Roulette Viewport */}
      <div
        data-testid="csgo-roulette-viewport"
        className="relative h-[148px] w-full overflow-hidden rounded-2xl border-2 border-[#2A334B] bg-[#080B12] shadow-[inset_0_0_40px_rgba(0,0,0,0.85),0_10px_28px_rgba(0,0,0,0.5)] select-none"
      >
        {/* Subtle CS2 scanline texture */}
        <div
          className="pointer-events-none absolute inset-0 z-10 opacity-25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(255,255,255,0.03) 3px, rgba(255,255,255,0.03) 4px)',
          }}
        />

        {/* Edge Vignette Shadows */}
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,11,18,0.92) 0%, rgba(8,11,18,0) 14%, rgba(8,11,18,0) 86%, rgba(8,11,18,0.92) 100%)',
          }}
        />

        {/* Center Golden Laser Needle + Top/Bottom Pointers */}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-30 -translate-x-1/2">
          <div className="h-full w-[2.5px] bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#FDE68A] shadow-[0_0_14px_rgba(245,158,11,0.95)]" />
          <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-[#FCD34D] drop-shadow-[0_2px_6px_rgba(245,158,11,0.9)]" />
          <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 border-x-[7px] border-b-[9px] border-x-transparent border-b-[#FCD34D] drop-shadow-[0_-2px_6px_rgba(245,158,11,0.9)]" />
        </div>

        {/* Scrolling Track */}
        <div ref={trackWrapRef} className="relative h-full w-full overflow-hidden">
          <div
            ref={trackRef}
            className="flex h-full items-center will-change-transform"
            style={{
              gap: `${CARD_GAP}px`,
              transform: 'translate3d(16px, 0, 0)',
            }}
          >
            {stripItems.map((item, idx) => {
              const isWinnerCard =
                phase === 'revealed' && idx === WINNER_SLOT_INDEX;
              const isDimmedOther =
                phase === 'revealed' && idx !== WINNER_SLOT_INDEX;

              return (
                <div
                  key={`${item.voiceId}-${idx}`}
                  style={{
                    width: `${CARD_W}px`,
                    minWidth: `${CARD_W}px`,
                    borderColor: isWinnerCard
                      ? item.colorHex
                      : `${item.colorHex}44`,
                    background: `radial-gradient(circle at 50% 32%, ${item.colorHex}26 0%, rgba(18,22,34,0.96) 74%)`,
                    boxShadow: isWinnerCard
                      ? `0 0 28px ${item.colorHex}80, inset 0 0 20px ${item.colorHex}2E`
                      : undefined,
                  }}
                  className={`relative flex h-[120px] shrink-0 flex-col items-center justify-between overflow-hidden rounded-xl border p-2 transition-all duration-300 ${
                    isWinnerCard
                      ? 'z-10 scale-105'
                      : isDimmedOther
                        ? 'opacity-25 grayscale-[55%]'
                        : ''
                  }`}
                >
                  <span
                    style={{
                      color: item.colorHex,
                      backgroundColor: `${item.colorHex}1C`,
                    }}
                    className="rounded-full px-2 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider"
                  >
                    {item.rarityLabelVi}
                  </span>

                  <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0C0F17]/75 p-0.5 shadow-md">
                    <img
                      src={item.thumbSrc}
                      alt={item.nameVi}
                      className="h-full w-full rounded-[9px] object-cover"
                    />
                  </div>

                  <div className="w-full truncate text-center text-[11px] font-extrabold text-white">
                    {item.nameVi}
                  </div>

                  {/* CS2 Bottom Rarity Bar */}
                  <span
                    style={{
                      backgroundColor: item.colorHex,
                      boxShadow: `0 0 10px ${item.colorHex}`,
                    }}
                    className="absolute inset-x-0 bottom-0 h-[4px]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Grand Prize Reveal Banner (appears when needle lands!) */}
      {phase === 'revealed' && wonResult && wonMeta && (
        <div
          data-testid="voice-chest-win-card"
          style={{
            borderColor: wonMeta.colorHex,
            boxShadow: `0 0 36px ${wonMeta.colorHex}33`,
          }}
          className="animate-badge-pop relative overflow-hidden rounded-2xl border-2 bg-gradient-to-br from-[#1E2235] via-[#171B2A] to-[#111420] p-4"
        >
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <div
              style={{ borderColor: wonMeta.colorHex }}
              className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 bg-[#0C0F17] p-0.5 shadow-xl"
            >
              <img
                src={wonMeta.thumbSrc}
                alt={wonMeta.nameVi}
                className="h-full w-full rounded-[12px] object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#FDE68A]">
                <Sparkles className="h-3 w-3 text-[#FCD34D]" />
                Mở Khóa Vĩnh Viễn • {wonMeta.rarityLabelVi}
              </div>
              <div className="mt-1 font-display text-base font-bold text-white">
                {wonMeta.nameVi}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">{wonMeta.taglineVi}</p>
            </div>

            <button
              type="button"
              data-testid="equip-won-voice-btn"
              onClick={handleEquipAndSpeak}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#81B64C] to-[#10B981] px-3.5 py-2.5 text-xs font-black text-[#0D150A] shadow-lg transition hover:brightness-110"
            >
              <Volume2 className="h-4 w-4" />
              {equippedNow || activeVoiceGender === wonResult.wonVoiceId
                ? 'Đang trang bị • Nghe lại'
                : 'Trang bị & Nghe thử'}
            </button>
          </div>
        </div>
      )}

      {/* 4. Primary Spin / Unlock Action Button */}
      {allVoicesOwned ? (
        <div
          data-testid="voice-chest-all-owned-banner"
          className="flex items-center justify-center gap-2 rounded-xl border border-[#81B64C]/45 bg-[#81B64C]/15 px-4 py-3 text-xs font-extrabold text-[#B8E986]"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>Bạn đã sưu tầm trọn bộ 5/5 Giọng Đọc Đặc Biệt!</span>
        </div>
      ) : balance < VOICE_CHEST_COST_GEMS && !isBusy ? (
        <button
          type="button"
          data-testid="voice-chest-need-gems-btn"
          onClick={onRequestMoreGems}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#F59E0B]/45 bg-gradient-to-r from-[#2D2115] via-[#261B2E] to-[#23192D] px-4 py-3 text-xs font-extrabold text-[#FDE68A] shadow-lg transition hover:border-[#F59E0B] hover:brightness-110"
        >
          <Coins className="h-4 w-4 text-[#F59E0B]" />
          <span>
            Cần {VOICE_CHEST_COST_GEMS} Gems để mở rương (Thiếu{' '}
            {VOICE_CHEST_COST_GEMS - balance} Gems) • Nhận / Nạp thêm ngay
          </span>
        </button>
      ) : (
        <button
          type="button"
          data-testid="spin-voice-chest-btn"
          disabled={isBusy}
          onClick={() => void handleStartSpin()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#9333EA] to-[#EC4899] px-5 py-3 font-display text-sm font-bold uppercase tracking-wider text-white shadow-[0_8px_24px_rgba(147,51,234,0.45),inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:brightness-110 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {phase === 'unlocking' ? 'Đang mở khóa rương...' : 'Đang quay vật phẩm...'}
              </span>
            </>
          ) : (
            <>
              <img
                src="/assets/icons/gem.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-5 object-contain"
              />
              <span>
                {phase === 'revealed'
                  ? `Mở Tiếp Rương Khác • ${VOICE_CHEST_COST_GEMS} Gems`
                  : `Mở Rương Giọng Đọc • ${VOICE_CHEST_COST_GEMS} Gems`}
              </span>
            </>
          )}
        </button>
      )}

      {/* 5. Case Contents & Transparent Knockout Drop Rates */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>Vật Phẩm Trong Rương (5 Giọng Đọc)</span>
          <span className="text-[10px] font-semibold normal-case text-slate-400">
            Tỷ lệ tự động tăng khi đã sở hữu
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {poolWithOdds.map((item) => (
            <div
              key={item.voiceId}
              style={{
                borderLeftColor: item.colorHex,
              }}
              className={`flex items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] border-l-[3.5px] bg-[#0E121B] px-2.5 py-2 transition ${
                item.owned ? 'opacity-75' : 'hover:bg-[#151B28]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={item.thumbSrc}
                  alt={item.nameVi}
                  className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-white">
                    {item.nameVi}
                  </div>
                  <div
                    style={{ color: item.colorHex }}
                    className="font-display text-[10px] font-bold uppercase tracking-wide"
                  >
                    {item.rarityLabelVi}
                  </div>
                </div>
              </div>

              {item.owned ? (
                <span className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#A7DC74]">
                  <Check className="h-3 w-3" />
                  Đã có
                </span>
              ) : (
                <span className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-200">
                  {item.dropChancePct}%
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
