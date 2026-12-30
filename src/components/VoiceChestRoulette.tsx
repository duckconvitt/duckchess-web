import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  History,
  KeyRound,
  Loader2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  SpecialVoiceId,
  VoiceChestHistoryItem,
  VoiceChestOpenResult,
  VoiceChestPoolItem,
} from '@/shared/types';
import { isBoardSfxMuted } from '@/utils/chessSounds';
import { playChestSfx, preloadChestSfx } from '@/utils/chestSfx';
import { speakVietnamese } from '@/utils/speech';

export const VOICE_CHEST_COST_GEMS = 10;

export const CLIENT_VOICE_CHEST_POOL: Array<
  VoiceChestPoolItem & { shortNameVi: string; sampleLineVi: string }
> = [
  {
    voiceId: 'doraemon',
    nameVi: 'Mèo Ú Doraemon',
    shortNameVi: 'Doraemon',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 24,
    thumbSrc: '/assets/chest/voices/doraemon.png',
    taglineVi: 'Giọng Mèo Ú thế kỷ 22 lanh lảnh, vui nhộn',
    sampleLineVi:
      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  },
  {
    voiceId: 'dopamine',
    nameVi: 'Full Thanh Đôpamine',
    shortNameVi: 'Đôpamine',
    rarity: 'restricted',
    rarityLabelVi: 'Cực Phẩm',
    colorHex: '#A855F7',
    weight: 22,
    thumbSrc: '/assets/chest/voices/dopamine.png',
    taglineVi: 'Giọng bình luận bùng nổ năng lượng',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
  {
    voiceId: 'rem',
    nameVi: 'Hầu Gái Rem',
    shortNameVi: 'Rem',
    rarity: 'classified',
    rarityLabelVi: 'Tuyệt Sắc',
    colorHex: '#EC4899',
    weight: 22,
    thumbSrc: '/assets/chest/voices/rem.png',
    taglineVi: 'Giọng hầu gái trong trẻo, ngọt ngào cổ vũ bạn',
    sampleLineVi:
      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  },
  {
    voiceId: 'aatrox',
    nameVi: 'Quỷ Kiếm Darking',
    shortNameVi: 'Darking',
    rarity: 'covert',
    rarityLabelVi: 'Thần Thoại',
    colorHex: '#EF4444',
    weight: 20,
    thumbSrc: '/assets/chest/voices/aatrox.png',
    taglineVi: 'Giọng chiến tướng trầm hùng, đanh thép',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
  {
    voiceId: 'luffy',
    nameVi: 'Thuyền Trưởng Luffy',
    shortNameVi: 'Luffy',
    rarity: 'gold',
    rarityLabelVi: 'Hoàng Kim',
    colorHex: '#F59E0B',
    weight: 12,
    thumbSrc: '/assets/chest/voices/luffy.png',
    taglineVi: 'Giọng thuyền trưởng máu lửa kèm điệu cười Shishishi',
    sampleLineVi:
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
];

const CARD_W = 118;
const CARD_GAP = 10;
const STRIDE = CARD_W + CARD_GAP; // 128px per card slot
const WINNER_SLOT_INDEX = 38;
const TOTAL_STRIP_CARDS = 45;
const SPIN_DURATION_MS = 5100;

function easeOutQuinticCase(t: number): number {
  return 1 - Math.pow(1 - t, 4.35);
}

function formatChestTimestampVi(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

function pickWeightedVisualCard(
  excludeId?: SpecialVoiceId,
): (typeof CLIENT_VOICE_CHEST_POOL)[number] {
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
  isAccountSecured?: boolean;
  ownedVoices: Record<SpecialVoiceId, boolean>;
  chestHistory?: VoiceChestHistoryItem[];
  activeVoiceGender: string;
  voiceVolume: number;
  onOpenVoiceChest: () => Promise<VoiceChestOpenResult>;
  onCommitUnlock: (voiceId: SpecialVoiceId, autoEquip?: boolean) => void;
  onRequestMoreGems: () => void;
  onRequireAccountSecurity?: () => void;
}

export const VoiceChestRoulette: React.FC<VoiceChestRouletteProps> = ({
  balance,
  isAccountSecured = true,
  ownedVoices,
  chestHistory = [],
  activeVoiceGender,
  voiceVolume,
  onOpenVoiceChest,
  onCommitUnlock,
  onRequestMoreGems,
  onRequireAccountSecurity,
}) => {
  const [subView, setSubView] = useState<'spin' | 'history'>('spin');
  const [subSlideDir, setSubSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [phase, setPhase] = useState<'idle' | 'unlocking' | 'spinning' | 'revealed'>('idle');
  const [stripItems, setStripItems] = useState<Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]>>(
    () => buildIdleStrip(),
  );
  const [wonResult, setWonResult] = useState<VoiceChestOpenResult | null>(null);
  const [errorVi, setErrorVi] = useState<string | null>(null);
  const [chestMuted, setChestMuted] = useState<boolean>(() => isBoardSfxMuted());
  const [equippedNow, setEquippedNow] = useState<boolean>(false);
  const [copiedCodeKey, setCopiedCodeKey] = useState<string | null>(null);

  const [frozenOwnedSnapshot, setFrozenOwnedSnapshot] = useState<Record<
    SpecialVoiceId,
    boolean
  > | null>(null);
  const [frozenHistorySnapshot, setFrozenHistorySnapshot] = useState<
    VoiceChestHistoryItem[] | null
  >(null);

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
  const displayedHistory = frozenHistorySnapshot ?? chestHistory;

  const poolWithOdds = useMemo(() => {
    const totalWeight = CLIENT_VOICE_CHEST_POOL.reduce((sum, item) => sum + item.weight, 0);
    return CLIENT_VOICE_CHEST_POOL.map((item) => {
      const isOwned = Boolean(displayedOwned[item.voiceId]);
      const pct =
        totalWeight <= 0
          ? 0
          : Math.round(((item.weight / totalWeight) * 100) * 10) / 10;
      return {
        ...item,
        owned: isOwned,
        dropChancePct: pct,
      };
    });
  }, [displayedOwned]);

  const unusedGiftCodesCount = useMemo(
    () =>
      displayedHistory.filter(
        (h) => h.outcomeType === 'duplicate_code' && Boolean(h.giftCode) && !h.codeRedeemed,
      ).length,
    [displayedHistory],
  );

  const isBusy = phase === 'unlocking' || phase === 'spinning';

  const handleCopyCode = (key: string, code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCodeKey(key);
    window.setTimeout(() => {
      setCopiedCodeKey((cur) => (cur === key ? null : cur));
    }, 2000);
  };

  const handleStartSpin = async () => {
    if (isBusy) return;
    if (!isAccountSecured && onRequireAccountSecurity) {
      onRequireAccountSecurity();
      return;
    }
    if (balance < VOICE_CHEST_COST_GEMS) {
      onRequestMoreGems();
      return;
    }

    setSubView('spin');
    setErrorVi(null);
    setWonResult(null);
    setEquippedNow(false);
    setFrozenOwnedSnapshot({ ...ownedVoices });
    setFrozenHistorySnapshot([...chestHistory]);
    setPhase('unlocking');

    if (!chestMutedRef.current) {
      playChestSfx('unlock', { force: true, volume: 0.85 });
    }

    try {
      const result = await onOpenVoiceChest();
      if (result.outcomeType === 'unlocked') {
        pendingUncommittedVoiceRef.current = result.wonVoiceId;
      }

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
        : (Math.random() - 0.5) * (CARD_W * 0.54);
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
            setFrozenHistorySnapshot(null);
            setWonResult(result);
            setPhase('revealed');
          }, 220);
        }
      };

      rafIdRef.current = window.requestAnimationFrame(step);
    } catch (err) {
      setFrozenOwnedSnapshot(null);
      setFrozenHistorySnapshot(null);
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
      {/* 1. Minimal Single-Line Toolbar */}
      <div className="flex items-center justify-between gap-2">
        {subView === 'history' ? (
          <button
            type="button"
            data-testid="chest-subtab-spin"
            onClick={() => {
              setSubSlideDir('left');
              setSubView('spin');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#36332F] bg-[#252320] px-2.5 py-1.5 text-xs font-bold text-[#E5E4E0] transition hover:border-[#4E4A44] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại rương</span>
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/assets/chest/voice-chest.png"
              alt=""
              aria-hidden="true"
              className="h-6 w-6 shrink-0 object-contain"
            />
            <div className="flex min-w-0 items-baseline gap-1.5">
              <span className="shrink-0 text-sm font-extrabold text-white">Rương Giọng Đọc</span>
              <span className="hidden truncate text-xs text-[#8E8C88] sm:inline">
                · Trùng nhận Code tặng bạn
              </span>
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {subView === 'spin' && (
            <button
              type="button"
              data-testid="chest-subtab-history"
              disabled={isBusy}
              onClick={() => {
                setSubSlideDir('right');
                setSubView('history');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#36332F] bg-[#252320] px-2.5 py-1.5 text-xs font-bold text-[#CFCBC4] transition hover:border-[#4E4A44] hover:text-white disabled:opacity-50"
            >
              <History className="h-3.5 w-3.5 text-[#A7A6A2]" />
              <span>Lịch sử</span>
              {unusedGiftCodesCount > 0 && (
                <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 font-mono text-[10px] font-black leading-none tabular-nums text-[#18140C]">
                  {unusedGiftCodesCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setChestMuted((m) => !m)}
            title={chestMuted ? 'Bật âm thanh mở rương' : 'Tắt âm thanh mở rương'}
            aria-label={chestMuted ? 'Bật âm thanh mở rương' : 'Tắt âm thanh mở rương'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              !chestMuted
                ? 'border-[#36332F] bg-[#252320] text-[#EBEBEB] hover:border-[#4E4A44]'
                : 'border-[#2C2A27] bg-[#1A1917] text-[#787570] hover:text-white'
            }`}
          >
            {chestMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {errorVi && (
        <div className="rounded-xl border border-[#EF4444]/45 bg-[#EF4444]/12 px-3.5 py-2.5 text-xs font-semibold text-[#FECACA]">
          {errorVi}
        </div>
      )}

      {subView === 'history' ? (
        /* Clean History & Gift Code Vault */
        <div
          data-testid="voice-chest-history-panel"
          className={`space-y-2.5 ${subSlideDir === 'right' ? 'animate-ct-tab-slide-right' : ''}`}
        >
          {displayedHistory.length === 0 ? (
            <div
              data-testid="chest-history-empty-state"
              className="flex h-[336px] flex-col items-center justify-center rounded-xl border border-[#302E2A] bg-[#171614] px-4 text-center"
            >
              <div className="text-xs font-bold text-[#CFCBC4]">Chưa có lịch sử mở rương</div>
              <p className="mt-1 text-[11px] text-[#8E8C88]">
                Các giọng đã mở và mã code quay trùng chưa dùng sẽ lưu tại đây.
              </p>
            </div>
          ) : (
            <div className="h-[336px] divide-y divide-[#2B2926] overflow-y-auto rounded-xl border border-[#32302C] bg-[#171614]">
              {displayedHistory.map((h) => {
                const isDupCode = h.outcomeType === 'duplicate_code' && Boolean(h.giftCode);
                const copyKey = `hist_${h.id}`;
                return (
                  <div
                    key={h.id}
                    data-testid="chest-history-item"
                    className="px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={h.thumbSrc}
                          alt={h.voiceNameVi}
                          className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">
                            {h.voiceNameVi}
                          </div>
                          <div className="font-mono text-[10px] tabular-nums text-[#8E8C88]">
                            {formatChestTimestampVi(h.createdAt)}
                          </div>
                        </div>
                      </div>

                      {isDupCode ? (
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            h.codeRedeemed
                              ? 'bg-[#252320] text-[#8E8C88]'
                              : 'bg-[#F59E0B]/15 text-[#FDE68A]'
                          }`}
                        >
                          <KeyRound className="h-3 w-3" />
                          {h.codeRedeemed ? 'Đã dùng' : 'Chưa dùng'}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] font-bold text-[#9FD367]">
                          Đã mở khóa
                        </span>
                      )}
                    </div>

                    {isDupCode && h.giftCode && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#302E2A] bg-[#121110] px-2.5 py-1.5">
                        <code
                          data-testid="history-gift-code-value"
                          className={`min-w-0 flex-1 truncate font-mono text-[11px] font-semibold ${
                            h.codeRedeemed ? 'text-[#787570] line-through' : 'text-[#FDE68A]'
                          }`}
                        >
                          {h.giftCode}
                        </code>
                        <button
                          type="button"
                          data-testid="copy-history-gift-code-btn"
                          onClick={() => handleCopyCode(copyKey, h.giftCode!)}
                          className="shrink-0 inline-flex items-center gap-1 rounded bg-[#2A2824] px-2 py-1 text-[10px] font-bold text-white transition hover:bg-[#383530]"
                        >
                          {copiedCodeKey === copyKey ? (
                            <>
                              <Check className="h-3 w-3 text-[#9FD367]" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div
          className={`space-y-3.5 ${subSlideDir === 'left' ? 'animate-ct-tab-slide-left' : ''}`}
        >
          {/* 2. Clean CS2 Case Roulette Track */}
          <div
            data-testid="csgo-roulette-viewport"
            className="relative h-[132px] w-full overflow-hidden rounded-xl border border-[#34312D] bg-[#121110] shadow-inner select-none"
          >
            {/* Soft Left/Right Edge Fade */}
            <div
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(18,17,16,0.95) 0%, rgba(18,17,16,0) 15%, rgba(18,17,16,0) 85%, rgba(18,17,16,0.95) 100%)',
              }}
            />

            {/* Minimal Center Gold Indicator Line */}
            <div className="pointer-events-none absolute inset-y-0 left-1/2 z-30 -translate-x-1/2">
              <div className="h-full w-[2px] bg-[#F59E0B] shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
              <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 border-x-[5px] border-t-[7px] border-x-transparent border-t-[#FBBF24]" />
              <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 border-x-[5px] border-b-[7px] border-x-transparent border-b-[#FBBF24]" />
            </div>

            {/* Scrolling Item Strip */}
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
                  const isWinnerCard = phase === 'revealed' && idx === WINNER_SLOT_INDEX;
                  const isDimmedOther = phase === 'revealed' && idx !== WINNER_SLOT_INDEX;

                  return (
                    <div
                      key={`${item.voiceId}-${idx}`}
                      style={{
                        width: `${CARD_W}px`,
                        minWidth: `${CARD_W}px`,
                        borderColor: isWinnerCard ? item.colorHex : 'rgba(255,255,255,0.07)',
                      }}
                      className={`relative flex h-[106px] shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg border bg-[#1B1A18] px-2 pb-2.5 pt-2 transition-all duration-300 ${
                        isWinnerCard
                          ? 'z-10 scale-105 bg-[#23211E]'
                          : isDimmedOther
                            ? 'opacity-30'
                            : ''
                      }`}
                    >
                      <img
                        src={item.thumbSrc}
                        alt={item.nameVi}
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <div className="w-full truncate text-center text-[11px] font-bold text-[#EBEBEB]">
                        {item.shortNameVi}
                      </div>
                      <span
                        style={{ backgroundColor: item.colorHex }}
                        className="absolute inset-x-0 bottom-0 h-[3px]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Clean Result Bar (Only visible right after landing) */}
          {phase === 'revealed' && wonResult && wonMeta && (
            <div
              data-testid="voice-chest-win-card"
              style={{ borderLeftColor: wonMeta.colorHex }}
              className="rounded-xl border border-[#36332F] border-l-[3px] bg-[#171614] p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={wonMeta.thumbSrc}
                    alt={wonMeta.nameVi}
                    className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-white">
                      {wonMeta.nameVi}
                    </div>
                    <div className="text-[11px] text-[#9E9B95]">
                      {wonResult.outcomeType === 'duplicate_code'
                        ? 'Đã sở hữu · Nhận mã tặng bạn bè bên dưới'
                        : 'Đã mở khóa vĩnh viễn vào tài khoản'}
                    </div>
                  </div>
                </div>

                {wonResult.outcomeType !== 'duplicate_code' && (
                  <button
                    type="button"
                    data-testid="equip-won-voice-btn"
                    onClick={handleEquipAndSpeak}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#81B64C] px-3 py-2 text-xs font-extrabold text-[#141E0D] transition hover:bg-[#91C859]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>
                      {equippedNow || activeVoiceGender === wonResult.wonVoiceId
                        ? 'Nghe lại'
                        : 'Trang bị'}
                    </span>
                  </button>
                )}
              </div>

              {wonResult.outcomeType === 'duplicate_code' && wonResult.giftCode && (
                <div
                  data-testid="duplicate-gift-code-box"
                  className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#32302C] bg-[#11100F] px-3 py-2"
                >
                  <code
                    data-testid="won-gift-code-value"
                    className="min-w-0 flex-1 select-all truncate font-mono text-xs font-bold text-[#FDE68A]"
                  >
                    {wonResult.giftCode}
                  </code>
                  <button
                    type="button"
                    data-testid="copy-won-gift-code-btn"
                    onClick={() => handleCopyCode('won_reveal', wonResult.giftCode!)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-2.5 py-1 text-[11px] font-extrabold text-[#181208] transition hover:brightness-110"
                  >
                    {copiedCodeKey === 'won_reveal' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. Single Primary Action Button */}
          {balance < VOICE_CHEST_COST_GEMS && !isBusy ? (
            <button
              type="button"
              data-testid="voice-chest-need-gems-btn"
              onClick={onRequestMoreGems}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3C3934] bg-[#262421] px-4 py-2.5 text-xs font-bold text-[#EBEBEB] transition hover:border-[#81B64C]/60 hover:text-white"
            >
              <img
                src="/assets/icons/gem.png"
                alt=""
                aria-hidden="true"
                className="h-4 w-4 object-contain"
              />
              <span>
                Cần {VOICE_CHEST_COST_GEMS} Gems (Thiếu {VOICE_CHEST_COST_GEMS - balance}) · Nhận thêm Gem
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="spin-voice-chest-btn"
              disabled={isBusy}
              onClick={() => void handleStartSpin()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#81B64C] px-5 py-2.5 text-sm font-extrabold text-[#131D0C] shadow transition hover:bg-[#8FC657] active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{phase === 'unlocking' ? 'Đang mở...' : 'Đang quay...'}</span>
                </>
              ) : (
                <>
                  <span>{phase === 'revealed' ? 'Mở tiếp rương khác' : 'Mở Rương'}</span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-black/15 px-2 py-0.5 font-mono text-xs font-black">
                    <img
                      src="/assets/icons/gem.png"
                      alt=""
                      aria-hidden="true"
                      className="h-3.5 w-3.5 object-contain"
                    />
                    {VOICE_CHEST_COST_GEMS}
                  </span>
                </>
              )}
            </button>
          )}

          {/* 5. Minimal CS2 5-Slot Horizontal Container Drops Strip */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8E8C88]">
              <span>Vật phẩm trong rương</span>
              <span>Tỷ lệ rơi</span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {poolWithOdds.map((item) => (
                <div
                  key={item.voiceId}
                  title={`${item.nameVi} (${item.dropChancePct}%)${item.owned ? ' · Đã sở hữu' : ''}`}
                  className="relative flex flex-col items-center overflow-hidden rounded-lg border border-[#2F2D29] bg-[#171614] px-1.5 pb-2 pt-2 text-center"
                >
                  <div className="relative">
                    <img
                      src={item.thumbSrc}
                      alt={item.nameVi}
                      className="h-10 w-10 rounded-md object-cover sm:h-11 sm:w-11"
                    />
                    {item.owned && (
                      <span
                        title="Đã sở hữu"
                        className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#171614] bg-[#81B64C] text-[#111A0B]"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <span className="mt-1.5 w-full truncate text-[10.5px] font-bold text-[#E5E4E0]">
                    {item.shortNameVi}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[#8E8C88]">
                    {item.dropChancePct}%
                  </span>

                  <span
                    style={{ backgroundColor: item.colorHex }}
                    className="absolute inset-x-0 bottom-0 h-[2.5px]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
