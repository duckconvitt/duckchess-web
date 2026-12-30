import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Loader2, Lock, Play, RefreshCw, Sparkles, Zap } from 'lucide-react';
import { GemCrystalIcon } from '@/components/GemHubModal';
import {
  HeartLifeIcon,
  RatingTrophyIcon,
} from '@/components/ProfileStatIcons';
import {
  apiClaimPuzzleVoiceReward,
  apiFetchPuzzleLeaderboard,
} from '@/services/duckchessApi';
import type {
  PuzzleClaimVoiceRewardResponse,
  PuzzleLeaderboardEntry,
  PuzzleLeaderboardMetric,
  PuzzleLeaderboardPeriod,
  PuzzleLeaderboardResponse,
  PuzzleRankRewardBadge,
  SpecialVoiceId,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';

export interface PuzzleLeaderboardSectionProps {
  onStartSolving?: (mode: PuzzleLeaderboardMetric) => void;
}

const PERIOD_ORDER: PuzzleLeaderboardPeriod[] = ['day', 'month', 'total'];
const METRIC_ORDER: PuzzleLeaderboardMetric[] = ['blitz_3m', 'survival_3'];

const PERIOD_TABS: Array<{
  id: PuzzleLeaderboardPeriod;
  labelVi: string;
  descVi: string;
}> = [
  { id: 'day', labelVi: 'Ngày', descVi: 'Top 1–3 nhận +1 Gem lúc 00:00 mỗi ngày' },
  { id: 'month', labelVi: 'Tháng', descVi: 'Top 1 chọn 1 Voice · Top 2–3 +10 Gems · Top 4–10 +5 Gems' },
  { id: 'total', labelVi: 'Tổng', descVi: 'Bảng vàng kỷ lục toàn thời gian' },
];

const METRIC_OPTIONS: Array<{
  id: PuzzleLeaderboardMetric;
  labelVi: string;
  unitVi: string;
  renderIcon: (active: boolean) => React.ReactNode;
}> = [
  {
    id: 'blitz_3m',
    labelVi: 'Blitz 3 phút',
    unitVi: 'điểm',
    renderIcon: (active) => (
      <Zap
        className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#F5C563]' : 'text-[#9E9B95]'}`}
      />
    ),
  },
  {
    id: 'survival_3',
    labelVi: 'Sinh tồn 3 mạng',
    unitVi: 'điểm',
    renderIcon: (active) => (
      <HeartLifeIcon
        className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#FA412D]' : 'text-[#9E9B95]'}`}
      />
    ),
  },
];

const VOICE_CHOICE_OPTIONS: Array<{
  voiceId: SpecialVoiceId;
  nameVi: string;
  shortVi: string;
  colorHex: string;
  thumbSrc: string;
}> = [
  {
    voiceId: 'doraemon',
    nameVi: 'Mèo Ú Doraemon',
    shortVi: 'Doraemon',
    colorHex: '#38BDF8',
    thumbSrc: '/assets/chest/voices/doraemon.png',
  },
  {
    voiceId: 'dopamine',
    nameVi: 'Full Thanh Đôpamine',
    shortVi: 'Đôpamine',
    colorHex: '#A855F7',
    thumbSrc: '/assets/chest/voices/dopamine.png',
  },
  {
    voiceId: 'rem',
    nameVi: 'Hầu Gái Rem',
    shortVi: 'Hầu Gái Rem',
    colorHex: '#EC4899',
    thumbSrc: '/assets/chest/voices/rem.png',
  },
  {
    voiceId: 'aatrox',
    nameVi: 'Quỷ Kiếm Darking',
    shortVi: 'Darking',
    colorHex: '#EF4444',
    thumbSrc: '/assets/chest/voices/aatrox.png',
  },
  {
    voiceId: 'luffy',
    nameVi: 'Thuyền Trưởng Luffy',
    shortVi: 'Luffy',
    colorHex: '#F59E0B',
    thumbSrc: '/assets/chest/voices/luffy.png',
  },
  {
    voiceId: 'mahiru',
    nameVi: 'Trợ Lý Mahiru',
    shortVi: 'Mahiru',
    colorHex: '#F472B6',
    thumbSrc: '/assets/chest/voices/mahiru.png',
  },
];

function formatVnPeriodSubtitle(
  data: PuzzleLeaderboardResponse | null,
  period: PuzzleLeaderboardPeriod,
): string {
  if (!data) {
    if (period === 'day') return 'Đua kỷ lục trong ngày · Chốt thưởng 00:00 (giờ VN)';
    if (period === 'month') return 'Đua kỷ lục trong tháng · Chốt thưởng 00:00 đầu tháng';
    return 'Bảng vàng kỷ lục cao nhất mọi thời đại';
  }
  if (period === 'day') {
    const [y, m, d] = (data.todayDateVn || '').split('-');
    const dateFmt = d && m && y ? `${d}/${m}/${y}` : data.todayDateVn;
    return `Hôm nay ${dateFmt} · Chốt thưởng 00:00 mỗi ngày (giờ VN)`;
  }
  if (period === 'month') {
    const [y, m] = (data.monthKeyVn || '').split('-');
    const monthFmt = m && y ? `${m}/${y}` : data.monthKeyVn;
    return data.monthlyRewardActive
      ? `Tháng ${monthFmt} · Chốt thưởng 00:00 ngày 01 tháng sau`
      : `Tháng ${monthFmt} · Kỳ khởi động (Bắt đầu trao thưởng từ Tháng 01/2027)`;
  }
  return 'Bảng vàng kỷ lục cao nhất mọi thời đại';
}

function getInitials(displayName: string, username: string): string {
  const src = (displayName || username || 'K').trim();
  return src.slice(0, 1).toUpperCase();
}

const RewardPill: React.FC<{
  badge: PuzzleRankRewardBadge | null | undefined;
  compact?: boolean;
}> = ({ badge, compact = false }) => {
  if (!badge) return null;
  const mutedSeason = !badge.activeForPeriod;

  if (badge.rewardKind === 'voice_choice') {
    return (
      <span
        title={
          mutedSeason
            ? 'Áp dụng chính thức từ Tháng 01/2027 (tháng này chưa tính thưởng)'
            : 'Quán quân Tháng được tự chọn 1 Giọng Gia Sư bất kỳ'
        }
        className={`inline-flex items-center gap-1 rounded-md border font-extrabold whitespace-nowrap ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
        } ${
          mutedSeason
            ? 'border-[#F5C563]/30 bg-[#2A2418] text-[#D8B979] opacity-80'
            : 'border-[#F5C563]/60 bg-[#332915] text-[#FFE29A]'
        }`}
      >
        <Sparkles className="h-3 w-3 shrink-0 text-[#F5C563]" />
        <span>{badge.labelVi}</span>
      </span>
    );
  }

  return (
    <span
      title={
        mutedSeason
          ? 'Áp dụng chính thức từ Tháng 01/2027 (tháng này chưa tính thưởng)'
          : `Phần thưởng ${badge.labelVi} cộng tự động vào Ví Gem khi chốt kỳ`
      }
      className={`inline-flex items-center gap-1 rounded-md border font-mono font-extrabold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${
        mutedSeason
          ? 'border-[#3E3B36] bg-[#201E1B] text-[#A7A6A2] opacity-80'
          : 'border-[#81B64C]/45 bg-[#232B1D] text-[#D5F0B5]'
      }`}
    >
      <GemCrystalIcon className="h-3.5 w-3.5 shrink-0" />
      <span>+{badge.gemAmount}</span>
    </span>
  );
};

export const PuzzleLeaderboardSection: React.FC<PuzzleLeaderboardSectionProps> = ({
  onStartSolving,
}) => {
  const {
    user,
    isMahiruUnlocked,
    isDopamineUnlocked,
    isAatroxUnlocked,
    isRemUnlocked,
    isLuffyUnlocked,
    isDoraemonUnlocked,
    commitChestVoiceUnlock,
    refreshGemWalletStatus,
  } = useApp();

  const [period, setPeriod] = useState<PuzzleLeaderboardPeriod>('day');
  const [metric, setMetric] = useState<PuzzleLeaderboardMetric>('blitz_3m');
  const [slideDir, setSlideDir] = useState<'left' | 'right' | null>(null);

  const [data, setData] = useState<PuzzleLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorVi, setErrorVi] = useState<string | null>(null);

  const [selectedVoiceId, setSelectedVoiceId] = useState<SpecialVoiceId>('luffy');
  const [claimingVoice, setClaimingVoice] = useState<boolean>(false);
  const [claimResult, setClaimResult] = useState<PuzzleClaimVoiceRewardResponse | null>(null);
  const [claimErrorVi, setClaimErrorVi] = useState<string | null>(null);
  const [copiedGiftCode, setCopiedGiftCode] = useState<boolean>(false);

  const ownedVoiceMap: Record<SpecialVoiceId, boolean> = useMemo(
    () => ({
      mahiru: isMahiruUnlocked,
      dopamine: isDopamineUnlocked,
      aatrox: isAatroxUnlocked,
      rem: isRemUnlocked,
      luffy: isLuffyUnlocked,
      doraemon: isDoraemonUnlocked,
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

  const hasAnyUnownedVoice = useMemo(
    () => VOICE_CHOICE_OPTIONS.some((v) => !ownedVoiceMap[v.voiceId]),
    [ownedVoiceMap],
  );

  useEffect(() => {
    if (ownedVoiceMap[selectedVoiceId] && hasAnyUnownedVoice) {
      const firstUnowned = VOICE_CHOICE_OPTIONS.find((v) => !ownedVoiceMap[v.voiceId]);
      if (firstUnowned) {
        setSelectedVoiceId(firstUnowned.voiceId);
      }
    }
  }, [hasAnyUnownedVoice, ownedVoiceMap, selectedVoiceId]);

  const loadLeaderboard = useCallback(
    async (targetPeriod: PuzzleLeaderboardPeriod, targetMetric: PuzzleLeaderboardMetric) => {
      setLoading(true);
      setErrorVi(null);
      try {
        const res = await apiFetchPuzzleLeaderboard(targetPeriod, targetMetric);
        setData(res);
      } catch (err) {
        setErrorVi(
          err instanceof Error && err.message
            ? err.message
            : 'Không thể tải bảng xếp hạng lúc này. Vui lòng thử lại.',
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadLeaderboard(period, metric);
  }, [loadLeaderboard, period, metric]);

  const handleSelectPeriod = (next: PuzzleLeaderboardPeriod) => {
    if (next === period) return;
    const prevIdx = PERIOD_ORDER.indexOf(period);
    const nextIdx = PERIOD_ORDER.indexOf(next);
    setSlideDir(nextIdx > prevIdx ? 'right' : 'left');
    setPeriod(next);
  };

  const handleSelectMetric = (next: PuzzleLeaderboardMetric) => {
    if (next === metric) return;
    const prevIdx = METRIC_ORDER.indexOf(metric);
    const nextIdx = METRIC_ORDER.indexOf(next);
    setSlideDir(nextIdx > prevIdx ? 'right' : 'left');
    setMetric(next);
  };

  const handleClaimTop1Voice = async (grantId: number) => {
    if (claimingVoice) return;
    setClaimingVoice(true);
    setClaimErrorVi(null);
    try {
      const res = await apiClaimPuzzleVoiceReward({
        grantId,
        voiceId: selectedVoiceId,
      });
      setClaimResult(res);
      if (res.outcomeType === 'unlocked') {
        commitChestVoiceUnlock(res.voiceId, true);
      }
      void refreshGemWalletStatus();
      await loadLeaderboard(period, metric);
    } catch (err) {
      setClaimErrorVi(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể nhận phần thưởng Giọng Đọc lúc này.',
      );
    } finally {
      setClaimingVoice(false);
    }
  };

  const activePeriodIdx = Math.max(0, PERIOD_ORDER.indexOf(period));
  const activeMetricMeta = useMemo(
    () => METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0],
    [metric],
  );

  const entries = data?.entries ?? [];
  const podiumSlots: Array<{ rank: 1 | 2 | 3; entry: PuzzleLeaderboardEntry | null }> = [
    { rank: 1, entry: entries[0] ?? null },
    { rank: 2, entry: entries[1] ?? null },
    { rank: 3, entry: entries[2] ?? null },
  ];

  const isLocalAccountSecured = Boolean(
    data?.viewerSecured ||
      user?.hasPassword ||
      user?.provider === 'password' ||
      user?.provider === 'google',
  );

  const pendingVoiceGrant = data?.pendingVoiceRewards?.[0] ?? null;

  return (
    <div
      data-testid="puzzle-leaderboard-section"
      className="mx-auto max-w-5xl space-y-3"
    >
      {/* Top-1 Monthly Champion Voice Choice Banner */}
      {pendingVoiceGrant && (
        <div
          data-testid="puzzle-top1-voice-claim-card"
          className="rounded-xl border border-[#F5C563]/65 bg-gradient-to-b from-[#2E2617] to-[#211E18] p-4 shadow-xl space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C563] text-[#1A150B]">
                <RatingTrophyIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#FFE29A]">
                  Quán Quân {pendingVoiceGrant.metric === 'survival_3' ? 'Sinh Tồn' : 'Blitz 3 Phút'} Tháng{' '}
                  {pendingVoiceGrant.periodDisplayVi}!
                </h3>
                <p className="text-xs text-[#D6CFC2]">
                  Phần thưởng Hạng #1: Hãy chọn 1 Giọng Gia Sư bạn yêu thích để mở khóa ngay
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {VOICE_CHOICE_OPTIONS.map((v) => {
              const owned = ownedVoiceMap[v.voiceId];
              const blockedOwned = owned && hasAnyUnownedVoice;
              const selected = selectedVoiceId === v.voiceId;
              return (
                <button
                  key={v.voiceId}
                  type="button"
                  disabled={blockedOwned || claimingVoice}
                  data-testid={`puzzle-claim-voice-opt-${v.voiceId}`}
                  onClick={() => setSelectedVoiceId(v.voiceId)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition ${
                    selected
                      ? 'border-[#81B64C] bg-[#283121] text-white shadow'
                      : blockedOwned
                        ? 'cursor-not-allowed border-[#32302C] bg-[#1A1916] opacity-45'
                        : 'border-[#3B3832] bg-[#1D1B18] text-[#D4D2CE] hover:border-[#F5C563]/60 hover:text-white'
                  }`}
                >
                  <img
                    src={v.thumbSrc}
                    alt={v.nameVi}
                    className="h-11 w-11 rounded-full object-cover border border-white/15"
                  />
                  <span className="text-[11px] font-extrabold leading-tight">{v.shortVi}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                      owned
                        ? 'bg-[#2C2A26] text-[#9E9B95]'
                        : 'bg-[#81B64C]/20 text-[#B8E68B]'
                    }`}
                  >
                    {owned ? (hasAnyUnownedVoice ? 'Đã có' : 'Nhận Code') : 'Mở khóa'}
                  </span>
                </button>
              );
            })}
          </div>

          {claimErrorVi && (
            <div className="rounded-lg border border-[#EF4444]/45 bg-[#EF4444]/12 px-3 py-2 text-xs font-semibold text-[#FECACA]">
              {claimErrorVi}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={claimingVoice}
              data-testid="puzzle-confirm-claim-voice-btn"
              onClick={() => void handleClaimTop1Voice(pendingVoiceGrant.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-black text-[#141E0D] transition hover:bg-[#91C859] disabled:opacity-60"
            >
              {claimingVoice ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                Nhận Giọng{' '}
                {VOICE_CHOICE_OPTIONS.find((x) => x.voiceId === selectedVoiceId)?.nameVi}
              </span>
            </button>
          </div>
        </div>
      )}

      {claimResult && (
        <div
          data-testid="puzzle-voice-claimed-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#81B64C]/55 bg-[#222B1D] px-4 py-3 text-xs text-[#D5F0B5]"
        >
          <span className="font-bold">{claimResult.messageVi}</span>
          {claimResult.giftCode && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(claimResult.giftCode || '');
                setCopiedGiftCode(true);
                window.setTimeout(() => setCopiedGiftCode(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#81B64C]/50 bg-[#181E14] px-3 py-1.5 font-mono text-xs font-extrabold text-white"
            >
              <span>{claimResult.giftCode}</span>
              {copiedGiftCode ? (
                <Check className="h-3.5 w-3.5 text-[#81B64C]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#A7A6A2]" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Top Fixed-Geometry Control Card: Title + Ngày / Tháng / Tổng + Blitz 3m / Sinh tồn 3 mạng */}
      <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-4 shadow-lg space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C563]/30 bg-[#1B1A17] text-[#F5C563]">
              <RatingTrophyIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-white">
                Bảng Xếp Hạng Puzzle
              </h2>
              <p
                data-testid="puzzle-lb-period-subtitle"
                className="text-xs font-medium text-[#9E9B95]"
              >
                {formatVnPeriodSubtitle(data, period)}
              </p>
            </div>
          </div>

          {/* Sliding Green Pill Segmented Switcher: Ngày / Tháng / Tổng */}
          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Chu kỳ bảng xếp hạng"
              className="relative grid w-full sm:w-[258px] grid-cols-3 rounded-xl border border-[#32302C] bg-[#181715] p-1"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 top-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[#81B64C] shadow-sm transition-transform duration-200 ease-out"
                style={{ transform: `translateX(${activePeriodIdx * 100}%)` }}
              />
              {PERIOD_TABS.map((t) => {
                const active = period === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`puzzle-lb-period-${t.id}`}
                    onClick={() => handleSelectPeriod(t.id)}
                    title={t.descVi}
                    className={`relative z-10 rounded-lg py-1.5 text-center text-xs font-extrabold transition-colors ${
                      active
                        ? 'text-[#141E0D]'
                        : 'text-[#A7A6A2] hover:text-white'
                    }`}
                  >
                    {t.labelVi}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="puzzle-lb-refresh-btn"
              disabled={loading}
              onClick={() => void loadLeaderboard(period, metric)}
              title="Làm mới bảng xếp hạng"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#34322F] bg-[#181715] text-[#A7A6A2] transition hover:border-[#4E4B46] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Unified Fixed-Height Prize / Hall-of-Fame Strip (Always rendered on Ngày / Tháng / Tổng -> 0px vertical shift!) */}
        {period === 'day' ? (
          <div
            data-testid="puzzle-lb-daily-prize-strip"
            className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#33312D] bg-[#1C1B18] px-3.5 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-[#EBEBEB]">Thưởng Ngày ({activeMetricMeta.labelVi}):</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#81B64C]/40 bg-[#232B1D] px-2 py-0.5 font-bold text-[#D5F0B5]">
                <span>Top 1 · 2 · 3</span>
                <span className="text-[#81B64C]">→</span>
                <GemCrystalIcon className="h-3.5 w-3.5" />
                <span className="font-mono font-extrabold">+1 Gem</span>
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#9E9B95]">
              Tự động cộng vào Ví Gem lúc 00:00 (giờ VN)
            </span>
          </div>
        ) : period === 'month' ? (
          <div
            data-testid="puzzle-lb-monthly-prize-strip"
            className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#33312D] bg-[#1C1B18] px-3.5 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="font-extrabold text-[#EBEBEB]">Thưởng Tháng:</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#F5C563]/50 bg-[#2E2616] px-2 py-0.5 font-extrabold text-[#FFE29A]">
                <span>Top 1:</span>
                <Sparkles className="h-3 w-3 text-[#F5C563]" />
                <span>Tự chọn 1 Voice</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#81B64C]/40 bg-[#232B1D] px-2 py-0.5 font-bold text-[#D5F0B5]">
                <span>Top 2–3:</span>
                <GemCrystalIcon className="h-3.5 w-3.5" />
                <span className="font-mono font-extrabold">+10</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#3E3C37] bg-[#252320] px-2 py-0.5 font-bold text-[#E2DFD9]">
                <span>Top 4–10:</span>
                <GemCrystalIcon className="h-3.5 w-3.5" />
                <span className="font-mono font-extrabold">+5</span>
              </span>
            </div>

            {data && !data.monthlyRewardActive ? (
              <span
                data-testid="puzzle-lb-monthly-next-month-note"
                className="inline-flex items-center rounded-md border border-[#F5C563]/40 bg-[#2B2315] px-2 py-0.5 text-[11px] font-bold text-[#F5C563]"
              >
                Tháng này chưa có thưởng · Bắt đầu từ 01/2027
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[#9FD367]">
                Chốt 00:00 ngày 01 tháng sau
              </span>
            )}
          </div>
        ) : (
          <div
            data-testid="puzzle-lb-total-info-strip"
            className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#33312D] bg-[#1C1B18] px-3.5 py-2 text-xs"
          >
            <span className="font-extrabold text-[#EBEBEB]">
              Bảng Vàng Kỷ Lục · {activeMetricMeta.labelVi}
            </span>
            <span className="text-[11px] font-medium text-[#9E9B95]">
              Lưu giữ thành tích cao nhất mọi thời đại của từng kỳ thủ
            </span>
          </div>
        )}

        {/* Secondary Bar: Strictly 2 Competitive Modes (Blitz 3 phút & Sinh tồn 3 mạng) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#32302C] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {METRIC_OPTIONS.map((m) => {
              const active = metric === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`puzzle-lb-metric-${m.id}`}
                  onClick={() => handleSelectMetric(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? 'border-[#81B64C] bg-[#2F3528] text-white'
                      : 'border-[#34322F] bg-[#1C1B18] text-[#9E9B95] hover:border-[#4A4743] hover:text-white'
                  }`}
                >
                  {m.renderIcon(active)}
                  <span>{m.labelVi}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] font-semibold text-[#9E9B95]">
              {data ? `${data.totalParticipants} kỳ thủ` : '...'}
            </span>
            {onStartSolving && (
              <button
                type="button"
                data-testid="puzzle-lb-play-cta"
                onClick={() => onStartSolving(metric)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#141E0D] transition hover:bg-[#91C859]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Đua {activeMetricMeta.labelVi}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Unified Fixed-Height Viewer Rank Strip (Always rendered -> 0px vertical pop!) */}
      <div
        data-testid="puzzle-lb-my-rank-bar"
        className={`flex min-h-[56px] flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 ${
          data?.myEntry
            ? 'border-[#81B64C]/50 bg-[#23291E]'
            : 'border-[#34322F] bg-[#21201D]'
        }`}
      >
        {!data ? (
          <div className="flex items-center gap-2 text-xs font-medium text-[#9E9B95]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#81B64C]" />
            <span>Đang đồng bộ thứ hạng của bạn...</span>
          </div>
        ) : data.myEntry ? (
          <>
            <div className="flex items-center gap-3">
              <span className="inline-flex h-8 min-w-[2.25rem] items-center justify-center rounded-lg bg-[#81B64C] px-2 font-mono text-xs font-black text-[#141E0D]">
                #{data.myEntry.rank}
              </span>
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white"
                style={{ backgroundColor: data.myEntry.avatarColor }}
              >
                {getInitials(data.myEntry.displayName, data.myEntry.username)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-white">
                  <span>Thứ hạng của bạn: {data.myEntry.displayName}</span>
                  <span className="font-mono text-[11px] font-semibold text-[#9FD367]">
                    ({data.myEntry.publicCode})
                  </span>
                  <RewardPill badge={data.myEntry.rewardBadge} compact />
                </div>
                <div className="text-[11px] text-[#A7A6A2]">
                  Kỷ lục Blitz {data.myEntry.bestBlitz} · Sinh tồn {data.myEntry.bestSurvival}
                </div>
              </div>
            </div>
            <div className="text-right">
              <span className="font-mono text-lg font-black tabular-nums text-[#9FD367]">
                {data.myEntry.scoreValue}
              </span>
              <span className="ml-1 text-xs font-bold text-[#A7A6A2]">
                {activeMetricMeta.unitVi}
              </span>
            </div>
          </>
        ) : isLocalAccountSecured ? (
          <>
            <div className="text-xs font-semibold text-[#C8C6C1]">
              Bạn chưa có kỷ lục <strong className="text-white">{activeMetricMeta.labelVi}</strong> ở bảng{' '}
              <strong className="text-white">
                {PERIOD_TABS.find((p) => p.id === period)?.labelVi}
              </strong>
              . Chơi ngay 1 lượt để lên bảng xếp hạng!
            </div>
            {onStartSolving && (
              <button
                type="button"
                onClick={() => onStartSolving(metric)}
                className="rounded-lg border border-[#81B64C]/60 bg-[#2F3528] px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#3A4331]"
              >
                Chơi ngay
              </button>
            )}
          </>
        ) : (
          <div className="flex items-center gap-2.5 text-xs font-medium text-[#C8C6C1]">
            <Lock className="h-4 w-4 shrink-0 text-[#F5C563]" />
            <span>
              Chỉ tài khoản đã bảo mật (đặt mật khẩu hoặc đăng nhập Google trong mục{' '}
              <strong className="text-white">Hồ sơ</strong>) mới được ghi danh và nhận thưởng trên Bảng Xếp Hạng.
            </span>
          </div>
        )}
      </div>

      {/* Main Leaderboard Body (Unified min-h-[380px] + Smooth Horizontal Slide) */}
      <div
        key={`${period}:${metric}`}
        className={`min-h-[380px] transition-opacity duration-150 ${
          loading && data ? 'opacity-75' : 'opacity-100'
        } ${
          slideDir === 'right'
            ? 'animate-ct-tab-slide-right space-y-3'
            : slideDir === 'left'
              ? 'animate-ct-tab-slide-left space-y-3'
              : 'space-y-3'
        }`}
      >
        {loading && !data ? (
          <div
            data-testid="puzzle-lb-loading"
            className="flex min-h-[380px] flex-col items-center justify-center gap-2.5 rounded-xl border border-[#3B3936] bg-[#262421] text-[#A7A6A2]"
          >
            <Loader2 className="h-6 w-6 animate-spin text-[#81B64C]" />
            <span className="text-xs font-semibold">Đang tải bảng xếp hạng...</span>
          </div>
        ) : errorVi ? (
          <div
            data-testid="puzzle-lb-error"
            className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-xl border border-[#EF4444]/40 bg-[#262421] p-8 text-center"
          >
            <p className="text-xs font-semibold text-[#FECACA]">{errorVi}</p>
            <button
              type="button"
              onClick={() => void loadLeaderboard(period, metric)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A4743] bg-[#181715] px-3.5 py-1.5 text-xs font-bold text-white transition hover:border-[#81B64C]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử tải lại</span>
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div
            data-testid="puzzle-lb-empty"
            className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-xl border border-[#3B3936] bg-[#262421] px-6 py-12 text-center"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5C563]/30 bg-[#1B1A17] text-[#F5C563]">
              <RatingTrophyIcon className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-white">
                Chưa có kỷ lục {activeMetricMeta.labelVi} ở kỳ này
              </h3>
              <p className="max-w-md text-xs leading-relaxed text-[#9E9B95]">
                Hãy hoàn thành ngay một lượt <strong className="text-white">{activeMetricMeta.labelVi}</strong> để mở điểm chiếm vị trí{' '}
                <strong className="text-[#F5C563]">Top #1</strong>!
              </p>
            </div>
            {onStartSolving && (
              <button
                type="button"
                onClick={() => onStartSolving(metric)}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-extrabold text-[#141E0D] transition hover:bg-[#91C859]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Đua {activeMetricMeta.labelVi} ngay</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Top 3 Podium Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {podiumSlots.map(({ rank, entry }) => {
                const medalMeta =
                  rank === 1
                    ? {
                        border: 'border-[#F5C563]/55',
                        badgeBg: 'bg-[#F5C563] text-[#1A160C]',
                        scoreColor: 'text-[#F5C563]',
                      }
                    : rank === 2
                      ? {
                          border: 'border-[#CBD5E1]/40',
                          badgeBg: 'bg-[#CBD5E1] text-[#14171A]',
                          scoreColor: 'text-[#E2E8F0]',
                        }
                      : {
                          border: 'border-[#E09F67]/45',
                          badgeBg: 'bg-[#E09F67] text-[#1C120A]',
                          scoreColor: 'text-[#F0B98A]',
                        };

                if (!entry) {
                  return (
                    <div
                      key={rank}
                      className="flex min-h-[78px] items-center justify-between rounded-xl border border-dashed border-[#34322F] bg-[#201E1B] px-4 py-3.5 opacity-70"
                    >
                      <span className="font-mono text-xs font-bold text-[#7C7972]">
                        #{rank} · Đang chờ kỳ thủ
                      </span>
                      <span className="font-mono text-xs text-[#5C5954]">—</span>
                    </div>
                  );
                }

                return (
                  <div
                    key={rank}
                    data-testid={`puzzle-lb-podium-${rank}`}
                    className={`flex min-h-[78px] items-center justify-between gap-3 rounded-xl border ${medalMeta.border} bg-[#262421] px-4 py-3.5 shadow-md`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative shrink-0">
                        <div
                          className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-black text-white shadow"
                          style={{ backgroundColor: entry.avatarColor }}
                        >
                          {getInitials(entry.displayName, entry.username)}
                        </div>
                        <span
                          className={`absolute -bottom-1 -right-1 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 font-mono text-[10px] font-black shadow ${medalMeta.badgeBg}`}
                        >
                          #{rank}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-white">
                            {entry.displayName}
                          </span>
                          {entry.isMe && (
                            <span className="shrink-0 rounded bg-[#81B64C]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#9FD367]">
                              Bạn
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11px] text-[#9E9B95]">
                          @{entry.username} · {entry.eloRating} Elo
                        </div>
                        {entry.rewardBadge && (
                          <div className="pt-0.5">
                            <RewardPill badge={entry.rewardBadge} compact />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-xl font-black tabular-nums ${medalMeta.scoreColor}`}
                      >
                        {entry.scoreValue}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-[#8E8C88]">
                        {activeMetricMeta.unitVi}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Clean Ranked Table */}
            <div className="overflow-hidden rounded-xl border border-[#3B3936] bg-[#262421] shadow-lg">
              <div className="grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3.5rem_1fr_8.5rem_7.5rem_6.5rem] items-center border-b border-[#32302C] bg-[#1E1D1A] px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
                <span>Hạng</span>
                <span>Kỳ thủ</span>
                <span className="hidden sm:block text-right">Phần thưởng</span>
                <span className="hidden sm:block text-right">
                  {metric === 'blitz_3m' ? 'Sinh tồn' : 'Blitz 3p'}
                </span>
                <span className="text-right">{activeMetricMeta.labelVi}</span>
              </div>

              <div className="divide-y divide-[#2F2D2A]">
                {entries.map((entry) => {
                  const rankStyle =
                    entry.rank === 1
                      ? 'bg-[#F5C563]/20 text-[#F5C563] border-[#F5C563]/40'
                      : entry.rank === 2
                        ? 'bg-[#CBD5E1]/15 text-[#E2E8F0] border-[#CBD5E1]/35'
                        : entry.rank === 3
                          ? 'bg-[#E09F67]/15 text-[#F0B98A] border-[#E09F67]/35'
                          : 'bg-[#181715] text-[#A7A6A2] border-[#32302C]';

                  return (
                    <div
                      key={`${entry.publicCode}-${entry.rank}`}
                      data-testid={`puzzle-lb-row-${entry.rank}`}
                      className={`grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3.5rem_1fr_8.5rem_7.5rem_6.5rem] items-center gap-2 px-4 py-2.5 transition ${
                        entry.isMe
                          ? 'bg-[#81B64C]/12'
                          : 'hover:bg-[#2C2A26]'
                      }`}
                    >
                      <div>
                        <span
                          className={`inline-flex h-6 min-w-[1.75rem] items-center justify-center rounded-md border px-1.5 font-mono text-xs font-extrabold ${rankStyle}`}
                        >
                          #{entry.rank}
                        </span>
                      </div>

                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white"
                          style={{ backgroundColor: entry.avatarColor }}
                        >
                          {getInitials(entry.displayName, entry.username)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">
                              {entry.displayName}
                            </span>
                            {entry.isMe && (
                              <span className="shrink-0 rounded bg-[#81B64C] px-1.5 py-0.5 text-[10px] font-black text-[#141E0D]">
                                Bạn
                              </span>
                            )}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[#8E8C88]">
                            @{entry.username} · {entry.publicCode} · {entry.eloRating} Elo
                          </div>
                        </div>
                      </div>

                      <div className="hidden sm:flex justify-end">
                        {entry.rewardBadge ? (
                          <RewardPill badge={entry.rewardBadge} compact />
                        ) : (
                          <span className="font-mono text-[11px] text-[#5C5954]">—</span>
                        )}
                      </div>

                      <div className="hidden sm:block text-right font-mono text-[11px] text-[#A7A6A2]">
                        {metric === 'blitz_3m'
                          ? `${entry.bestSurvival} điểm`
                          : `${entry.bestBlitz} điểm`}
                      </div>

                      <div className="text-right">
                        <span className="font-mono text-sm font-black tabular-nums text-white">
                          {entry.scoreValue}
                        </span>
                        <span className="ml-1 text-[11px] font-semibold text-[#8E8C88]">
                          {activeMetricMeta.unitVi}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
