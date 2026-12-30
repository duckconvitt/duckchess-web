import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Gift,
  History,
  KeyRound,
  Loader2,
  Sparkles,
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
  VoiceChestPoolItem & { sampleLineVi: string }
> = [
  {
    voiceId: 'doraemon',
    nameVi: 'Mèo Ú Doraemon',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 24,
    thumbSrc: '/assets/chest/voices/doraemon.png',
    taglineVi: 'Giọng Mèo Ú thế kỷ 22 lanh lảnh, vui nhộn kèm túi bảo bối chiến thuật',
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

function formatChestTimestampVi(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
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
  const [phase, setPhase] = useState<'idle' | 'unlocking' | 'spinning' | 'revealed'>('idle');
  const [stripItems, setStripItems] = useState<Array<(typeof CLIENT_VOICE_CHEST_POOL)[number]>>(
    () => buildIdleStrip(),
  );
  const [wonResult, setWonResult] = useState<VoiceChestOpenResult | null>(null);
  const [errorVi, setErrorVi] = useState<string | null>(null);
  const [chestMuted, setChestMuted] = useState<boolean>(() => isBoardSfxMuted());
  const [equippedNow, setEquippedNow] = useState<boolean>(false);
  const [copiedCodeKey, setCopiedCodeKey] = useState<string | null>(null);

  // Freeze pre-spin owned & history state during the 5.25s CS2 roulette animation so nothing spoils the winner early!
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

  const ownedCount = useMemo(
    () => CLIENT_VOICE_CHEST_POOL.filter((i) => displayedOwned[i.voiceId]).length,
    [displayedOwned],
  );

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
            setFrozenHistorySnapshot(null);
            setWonResult(result);
            setPhase('revealed');
          }, 240);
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

  const renderHistoryRow = (h: VoiceChestHistoryItem, compact = false) => {
    const isDupCode = h.outcomeType === 'duplicate_code' && Boolean(h.giftCode);
    const copyKey = `hist_${h.id}`;
    return (
      <div
        key={h.id}
        data-testid="chest-history-item"
        style={{ borderLeftColor: h.colorHex }}
        className="rounded-xl border border-white/[0.08] border-l-[3.5px] bg-[#0E121B] p-2.5 transition hover:border-white/[0.15]"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={h.thumbSrc}
              alt={h.voiceNameVi}
              className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-white">
                  {h.voiceNameVi}
                </span>
                <span
                  style={{
                    color: h.colorHex,
                    backgroundColor: `${h.colorHex}1C`,
                  }}
                  className="rounded-full px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider"
                >
                  {h.rarityLabelVi}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                {formatChestTimestampVi(h.createdAt)} • -{h.spentGems} Gems
              </div>
            </div>
          </div>

          {isDupCode ? (
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                h.codeRedeemed
                  ? 'border-slate-500/35 bg-slate-500/15 text-slate-300'
                  : 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FDE68A]'
              }`}
            >
              <KeyRound className="h-3 w-3" />
              {h.codeRedeemed ? 'Code đã nạp' : 'Code chưa dùng'}
            </span>
          ) : (
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#B8E986]">
              <Check className="h-3 w-3" />
              Đã mở khóa
            </span>
          )}
        </div>

        {isDupCode && h.giftCode && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/30 bg-[#080B12] px-2.5 py-1.5">
            <code
              data-testid="history-gift-code-value"
              className={`min-w-0 flex-1 truncate font-mono text-[11px] font-bold ${
                h.codeRedeemed ? 'text-slate-400 line-through' : 'text-[#FDE68A]'
              }`}
            >
              {h.giftCode}
            </code>
            <button
              type="button"
              data-testid="copy-history-gift-code-btn"
              onClick={() => handleCopyCode(copyKey, h.giftCode!)}
              className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-2 py-1 text-[10px] font-extrabold text-[#FEF3C7] transition hover:bg-[#F59E0B]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              {copiedCodeKey === copyKey ? (
                <>
                  <Check className="h-3 w-3 text-[#A7DC74]" />
                  <span>Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>{compact ? 'Chép' : 'Sao chép mã'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="voice-chest-roulette-panel" className="space-y-3.5">
      {/* 1. Arcane Treasure Chest Hero Banner + Sub-Navigation (Vòng Quay | Lịch Sử Mở Rương) */}
      <div className="relative overflow-hidden rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-br from-[#211838] via-[#171C2B] to-[#121522] p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#F59E0B]/10 blur-2xl" />
        <div className="flex items-center gap-3.5">
          <div
            className={`relative flex shrink-0 items-center justify-center rounded-2xl border border-[#F59E0B]/35 bg-[#0D1018]/80 p-1.5 shadow-inner ${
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
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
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
              Quay ngẫu nhiên 1 trong 5 Giọng Gia Sư Đặc Biệt — nếu quay trùng giọng đã có sẽ nhận{' '}
              <span className="font-bold text-[#FDE68A]">Mã Code 1 lần</span> để tặng bạn bè!
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#FDE68A]">
                <Gift className="h-3 w-3" />
                Trùng → Nhận Code tặng bạn
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0E121B] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-300">
                Đã sở hữu: {ownedCount}/{CLIENT_VOICE_CHEST_POOL.length}
              </span>
            </div>
          </div>
        </div>

        {/* Sub-view Switcher inside Rương: [Vòng Quay Rương] | [Lịch Sử Mở Rương (N)] */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.07] bg-[#0A0D15]/90 p-1">
          <button
            type="button"
            data-testid="chest-subtab-spin"
            disabled={isBusy}
            onClick={() => setSubView('spin')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
              subView === 'spin'
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Vòng Quay Rương</span>
          </button>

          <button
            type="button"
            data-testid="chest-subtab-history"
            disabled={isBusy}
            onClick={() => setSubView('history')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
              subView === 'history'
                ? 'bg-gradient-to-r from-[#D97706] to-[#9333EA] text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Lịch Sử & Mã Code ({displayedHistory.length})
            </span>
            {unusedGiftCodesCount > 0 && (
              <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.2 font-mono text-[9.5px] font-black tabular-nums text-[#141008]">
                {unusedGiftCodesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {errorVi && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/15 px-3.5 py-2.5 text-xs font-bold text-[#FECACA]">
          {errorVi}
        </div>
      )}

      {subView === 'history' ? (
        /* Dedicated Chest Opening History & Gift Code Vault */
        <div data-testid="voice-chest-history-panel" className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/[0.08] bg-[#0E121B] px-3 py-2 text-center">
              <div className="font-mono text-base font-black tabular-nums text-white">
                {displayedHistory.length}
              </div>
              <div className="text-[10px] font-bold text-slate-400">Lượt mở rương</div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0E121B] px-3 py-2 text-center">
              <div className="font-mono text-base font-black tabular-nums text-[#B8E986]">
                {ownedCount}/{CLIENT_VOICE_CHEST_POOL.length}
              </div>
              <div className="text-[10px] font-bold text-slate-400">Giọng sở hữu</div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0E121B] px-3 py-2 text-center">
              <div className="font-mono text-base font-black tabular-nums text-[#FDE68A]">
                {unusedGiftCodesCount}
              </div>
              <div className="text-[10px] font-bold text-slate-400">Code chưa dùng</div>
            </div>
          </div>

          {displayedHistory.length === 0 ? (
            <div
              data-testid="chest-history-empty-state"
              className="rounded-2xl border border-dashed border-slate-500/30 bg-[#0E121B] px-4 py-7 text-center"
            >
              <img
                src="/assets/chest/voice-chest.png"
                alt=""
                aria-hidden="true"
                className="mx-auto h-14 w-14 object-contain opacity-85"
              />
              <div className="mt-2 font-display text-sm font-bold text-white">
                Chưa có lịch sử mở rương nào
              </div>
              <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-400">
                Mọi lượt mở Rương Giọng Đọc và các Mã Code quay trùng chưa sử dụng sẽ được lưu giữ
                tại đây để bạn sao chép bất cứ lúc nào.
              </p>
              <button
                type="button"
                onClick={() => setSubView('spin')}
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#EC4899] px-4 py-2 text-xs font-extrabold text-white shadow transition hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Quay Rương Ngay</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                <span>Lịch Sử Mở Rương & Kho Mã Code</span>
                <span className="text-[10px] font-semibold normal-case text-slate-400">
                  Nhập mã tại Cài Đặt → Mã mở khóa
                </span>
              </div>
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
                {displayedHistory.map((item) => renderHistoryRow(item, false))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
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

          {/* 3. Grand Prize Reveal Banner (Direct Unlock OR Duplicate 1-Time Gift Code!) */}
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
                  {wonResult.outcomeType === 'duplicate_code' ? (
                    <div className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#FDE68A]">
                      <Gift className="h-3 w-3 text-[#FCD34D]" />
                      Quay Trùng Đã Có • Nhận Mã Code 1 Lần
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#FDE68A]">
                      <Sparkles className="h-3 w-3 text-[#FCD34D]" />
                      Mở Khóa Vĩnh Viễn • {wonMeta.rarityLabelVi}
                    </div>
                  )}
                  <div className="mt-1 font-display text-base font-bold text-white">
                    {wonMeta.nameVi}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {wonResult.outcomeType === 'duplicate_code'
                      ? 'Bạn đã sở hữu giọng này — gửi Mã Code bên dưới để bạn bè mở khóa vĩnh viễn!'
                      : wonMeta.taglineVi}
                  </p>
                </div>

                {wonResult.outcomeType !== 'duplicate_code' && (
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
                )}
              </div>

              {wonResult.outcomeType === 'duplicate_code' && wonResult.giftCode && (
                <div
                  data-testid="duplicate-gift-code-box"
                  className="mt-3 space-y-1.5 rounded-xl border border-[#F59E0B]/45 bg-[#0A0D15] p-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <code
                      data-testid="won-gift-code-value"
                      className="select-all break-all font-mono text-xs font-black tracking-wide text-[#FDE68A]"
                    >
                      {wonResult.giftCode}
                    </code>
                    <button
                      type="button"
                      data-testid="copy-won-gift-code-btn"
                      onClick={() => handleCopyCode('won_reveal', wonResult.giftCode!)}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#EA580C] px-3 py-1.5 text-xs font-black text-[#140F07] shadow transition hover:brightness-110"
                    >
                      {copiedCodeKey === 'won_reveal' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Đã sao chép mã!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Sao chép Mã Code</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    Nhập tại <b>Cài Đặt → Mã mở khóa gói giọng nội bộ</b> (1 mã / 1 tài khoản • đã
                    tự động lưu vào mục <b>Lịch Sử & Mã Code</b>).
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Primary Spin / Unlock Action Button (Always spin-ready whenever balance >= 10!) */}
          {balance < VOICE_CHEST_COST_GEMS && !isBusy ? (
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

          {/* 5. Case Contents & Fixed Base Drop Rates (Owned voices show "Đã có • Nhận Code") */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span>Vật Phẩm Trong Rương (5 Giọng Đọc)</span>
              <span className="text-[10px] font-semibold normal-case text-slate-400">
                Quay trùng giọng đã có → Nhận Code 1 lần
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {poolWithOdds.map((item) => (
                <div
                  key={item.voiceId}
                  style={{
                    borderLeftColor: item.colorHex,
                  }}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] border-l-[3.5px] bg-[#0E121B] px-2.5 py-2 transition hover:bg-[#151B28]"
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
                      <div className="flex items-center gap-1.5">
                        <span
                          style={{ color: item.colorHex }}
                          className="font-display text-[10px] font-bold uppercase tracking-wide"
                        >
                          {item.rarityLabelVi}
                        </span>
                        {item.owned && (
                          <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.2 text-[9px] font-extrabold text-[#FDE68A]">
                            Đã có → Code
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-200">
                    {item.dropChancePct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 6. Inline Recent Chest History Preview right below Case Contents */}
          {displayedHistory.length > 0 && (
            <div
              data-testid="chest-inline-recent-history"
              className="space-y-2 border-t border-white/[0.07] pt-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                  <History className="h-3.5 w-3.5 text-[#F59E0B]" />
                  Lịch Sử Mở Rương Gần Đây
                </span>
                <button
                  type="button"
                  onClick={() => setSubView('history')}
                  className="text-[11px] font-bold text-[#C4B5FD] transition hover:text-white"
                >
                  Xem tất cả ({displayedHistory.length}) →
                </button>
              </div>
              <div className="space-y-1.5">
                {displayedHistory.slice(0, 3).map((item) => renderHistoryRow(item, true))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
