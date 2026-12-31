import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Loader2, Lock, Play, RefreshCw, Sparkles, Volume2, Zap } from 'lucide-react';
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
  PuzzleLeaderboardResponse,
  PuzzleRankRewardBadge,
  SpecialVoiceId,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playChestSfx, preloadChestSfx } from '@/utils/chestSfx';

export interface PuzzleLeaderboardSectionProps {
  onStartSolving?: (mode: PuzzleLeaderboardMetric) => void;
}

const METRIC_ORDER: PuzzleLeaderboardMetric[] = ['blitz_3m', 'survival_3'];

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

function formatVnMonthlySubtitle(data: PuzzleLeaderboardResponse | null): string {
  if (!data) {
    return 'Đua kỷ lục trong tháng · Chốt thưởng 00:00 ngày 01 tháng sau';
  }
  const [y, m] = (data.monthKeyVn || '').split('-');
  const monthFmt = m && y ? `${m}/${y}` : data.monthKeyVn;
  return data.monthlyRewardActive
    ? `Tháng ${monthFmt} · Chốt thưởng 00:00 ngày 01 tháng sau`
    : `Tháng ${monthFmt} · Kỳ khởi động (Bắt đầu trao thưởng từ Tháng 01/2027)`;
}

function formatMonthBadgeLabel(data: PuzzleLeaderboardResponse | null): string {
  if (!data?.monthKeyVn) return 'BXH Tháng';
  const [y, m] = data.monthKeyVn.split('-');
  return m && y ? `Tháng ${m}/${y}` : `Tháng ${data.monthKeyVn}`;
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
            : 'Quán quân Tháng nhận Rương Tự Chọn Voice — mở khóa 1 Giọng Gia Sư bất kỳ'
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border font-extrabold whitespace-nowrap ${
          compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          mutedSeason
            ? 'border-[#F5C563]/30 bg-[#2A2418] text-[#D8B979] opacity-85'
            : 'border-[#F5C563]/65 bg-gradient-to-r from-[#362A14] to-[#261E10] text-[#FFE59E] shadow-[0_0_12px_rgba(245,197,99,0.16)]'
        }`}
      >
        <img
          src="/assets/chest/voice-chest.png"
          alt=""
          aria-hidden="true"
          className="h-4 w-4 shrink-0 object-contain drop-shadow-[0_1px_4px_rgba(245,197,99,0.45)]"
        />
        <span>Rương Tự Chọn Voice</span>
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
  const [voiceChestPreviewOpen, setVoiceChestPreviewOpen] = useState<boolean>(false);
  const [chestPulseKey, setChestPulseKey] = useState<number>(0);

  useEffect(() => {
    preloadChestSfx();
  }, []);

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
    async (targetMetric: PuzzleLeaderboardMetric) => {
      setLoading(true);
      setErrorVi(null);
      try {
        const res = await apiFetchPuzzleLeaderboard('month', targetMetric);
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
    void loadLeaderboard(metric);
  }, [loadLeaderboard, metric]);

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
      playChestSfx('reveal', { volume: 0.7 });
      if (res.outcomeType === 'unlocked') {
        commitChestVoiceUnlock(res.voiceId, true);
      }
      void refreshGemWalletStatus();
      await loadLeaderboard(metric);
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
            <div className="flex items-center gap-3">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F5C563]/55 bg-[#1B160C] shadow-[0_0_16px_rgba(245,197,99,0.28)]">
                <img
                  src="/assets/chest/voice-chest.png"
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 object-contain"
                />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#FFE29A]">
                  Rương Tự Chọn Voice · Quán Quân{' '}
                  {pendingVoiceGrant.metric === 'survival_3' ? 'Sinh Tồn' : 'Blitz 3 Phút'} Tháng{' '}
                  {pendingVoiceGrant.periodDisplayVi}!
                </h3>
                <p className="text-xs text-[#D6CFC2]">
                  Phần thưởng Hạng #1: Chọn 1 Giọng Gia Sư bạn yêu thích trong rương để mở khóa ngay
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

      {/* Top Fixed-Geometry Control Card: Monthly Championship Header + Blitz 3m / Sinh tồn 3 mạng */}
      <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-4 shadow-lg space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C563]/30 bg-[#1B1A17] text-[#F5C563]">
              <RatingTrophyIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-white">
                Bảng Xếp Hạng Tháng
              </h2>
              <p
                data-testid="puzzle-lb-period-subtitle"
                className="text-xs font-medium text-[#9E9B95]"
              >
                {formatVnMonthlySubtitle(data)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data && !data.monthlyRewardActive && (
              <span
                data-testid="puzzle-lb-monthly-next-month-note"
                className="inline-flex h-9 items-center rounded-xl border border-[#F5C563]/40 bg-[#2B2315] px-3 text-[11px] font-bold text-[#F5C563]"
              >
                Khởi động · Trao thưởng từ 01/2027
              </span>
            )}
            <span
              data-testid="puzzle-lb-period-month"
              className="inline-flex h-9 items-center rounded-xl border border-[#81B64C]/45 bg-[#232B1D] px-3.5 text-xs font-extrabold text-[#D5F0B5]"
            >
              {formatMonthBadgeLabel(data)}
            </span>

            <button
              type="button"
              data-testid="puzzle-lb-refresh-btn"
              disabled={loading}
              onClick={() => void loadLeaderboard(metric)}
              title="Làm mới bảng xếp hạng tháng"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#34322F] bg-[#181715] text-[#A7A6A2] transition hover:border-[#4E4B46] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Monthly Bento Prize Showcase: Hero "Rương Tự Chọn Voice" (with Chest Asset & SFX) + Top 2-3 + Top 4-10 */}
        <div
          data-testid="puzzle-lb-monthly-prize-strip"
          className="space-y-2"
        >
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            {/* Hero Tier: Top 1 — Rương Tự Chọn Voice (Interactive Chest + SFX) */}
            <button
              type="button"
              data-testid="puzzle-lb-voice-chest-showcase"
              aria-expanded={voiceChestPreviewOpen}
              onClick={() => {
                playChestSfx(voiceChestPreviewOpen ? 'tick' : 'unlock', {
                  volume: voiceChestPreviewOpen ? 0.35 : 0.6,
                });
                setChestPulseKey((k) => k + 1);
                setVoiceChestPreviewOpen((prev) => !prev);
              }}
              className="group relative flex min-h-[68px] items-center justify-between gap-3 overflow-hidden rounded-xl border border-[#F5C563]/55 bg-gradient-to-r from-[#2D2312] via-[#251E12] to-[#1D1A15] px-3.5 py-2.5 text-left shadow-[0_6px_20px_rgba(0,0,0,0.28)] transition duration-200 hover:border-[#F8D57E] hover:shadow-[0_0_22px_rgba(245,197,99,0.2)] md:col-span-6"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-6 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full bg-[#F5C563]/18 blur-2xl transition-opacity duration-200 group-hover:opacity-100"
              />
              <div className="relative flex min-w-0 items-center gap-3">
                <div
                  key={chestPulseKey}
                  className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F5C563]/40 bg-[#18130B]/90 shadow-inner transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
                >
                  <img
                    src="/assets/chest/voice-chest.png"
                    alt=""
                    aria-hidden="true"
                    className="h-10 w-10 select-none object-contain drop-shadow-[0_3px_10px_rgba(245,197,99,0.5)]"
                  />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-md bg-[#F5C563] px-1.5 py-0.5 font-mono text-[10px] font-black uppercase tracking-wide text-[#1A1306]">
                      TOP 1
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#E6C77B]">
                      <Volume2 className="h-3 w-3 shrink-0 text-[#F5C563]" />
                      <span>Quán Quân Tháng</span>
                    </span>
                  </div>
                  <div className="truncate text-sm font-black tracking-tight text-[#FFF0C2]">
                    Rương Tự Chọn Voice
                  </div>
                  <div className="truncate text-[11px] font-medium text-[#C8BEA8]">
                    Mở rương chọn 1 trong 6 Giọng Gia Sư yêu thích
                  </div>
                </div>
              </div>

              <span className="relative hidden shrink-0 items-center gap-1 rounded-lg border border-[#F5C563]/35 bg-[#19150E]/85 px-2.5 py-1 text-[11px] font-bold text-[#FFE39A] transition group-hover:border-[#F5C563]/70 sm:inline-flex">
                <span>6 Voice</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    voiceChestPreviewOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {/* Tier 2: Top 2–3 (+10 Gems) */}
            <div className="flex min-h-[68px] items-center justify-between gap-2.5 rounded-xl border border-[#81B64C]/40 bg-gradient-to-br from-[#232C1D] to-[#1B2017] px-3.5 py-2.5 md:col-span-3">
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center rounded-md border border-[#81B64C]/45 bg-[#81B64C]/18 px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wide text-[#C4ECA0]">
                  TOP 2 – 3
                </span>
                <div className="flex items-center gap-1.5">
                  <GemCrystalIcon className="h-5 w-5 shrink-0" />
                  <span className="font-mono text-base font-black tabular-nums text-[#E5FAD1]">
                    +10 Gems
                  </span>
                </div>
              </div>
              <span className="text-right text-[11px] font-semibold leading-tight text-[#A5BC93]">
                Á quân &amp;
                <br />
                Hạng 3
              </span>
            </div>

            {/* Tier 3: Top 4–10 (+5 Gems) */}
            <div className="flex min-h-[68px] items-center justify-between gap-2.5 rounded-xl border border-[#3C3934] bg-[#1C1B18] px-3.5 py-2.5 md:col-span-3">
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center rounded-md border border-[#4A4741] bg-[#282622] px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wide text-[#D5D2CB]">
                  TOP 4 – 10
                </span>
                <div className="flex items-center gap-1.5">
                  <GemCrystalIcon className="h-5 w-5 shrink-0" />
                  <span className="font-mono text-base font-black tabular-nums text-white">
                    +5 Gems
                  </span>
                </div>
              </div>
              <span className="text-right text-[11px] font-semibold leading-tight text-[#9B9890]">
                Top 10
                <br />
                cao thủ
              </span>
            </div>
          </div>

          {/* Expandable 6-Voice Chest Contents Preview Drawer */}
          {voiceChestPreviewOpen && (
            <div
              data-testid="puzzle-lb-voice-chest-preview-drawer"
              className="rounded-xl border border-[#F5C563]/35 bg-[#1A1814] p-3 animate-ct-tab-slide-right"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-extrabold text-[#FFE39A]">
                  Danh sách 6 Giọng Gia Sư trong Rương Tự Chọn Voice (Hạng #1 được chọn 1):
                </span>
                <span className="text-[#9E9B95]">
                  Nếu đã sở hữu đủ 6 giọng sẽ nhận Giftcode tặng bạn bè
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {VOICE_CHOICE_OPTIONS.map((v) => {
                  const owned = ownedVoiceMap[v.voiceId];
                  return (
                    <div
                      key={v.voiceId}
                      onMouseEnter={() => playChestSfx('tick', { volume: 0.2, playbackRate: 1.08 })}
                      className="flex items-center gap-2 rounded-lg border border-[#322F2A] bg-[#22201C] px-2.5 py-2 transition hover:border-[#F5C563]/50"
                    >
                      <img
                        src={v.thumbSrc}
                        alt={v.nameVi}
                        className="h-8 w-8 shrink-0 rounded-full border border-white/15 object-cover"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-extrabold text-white">
                          {v.shortVi}
                        </div>
                        <div
                          className={`text-[9.5px] font-bold ${
                            owned ? 'text-[#9E9B95]' : 'text-[#9FD367]'
                          }`}
                        >
                          {owned ? 'Đã sở hữu' : 'Có thể chọn'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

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
              Bạn chưa có kỷ lục <strong className="text-white">{activeMetricMeta.labelVi}</strong> ở{' '}
              <strong className="text-white">BXH Tháng</strong>. Chơi ngay 1 lượt để lên bảng xếp hạng!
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
        key={`month:${metric}`}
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
              onClick={() => void loadLeaderboard(metric)}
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
              <div className="grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3.5rem_1fr_11.5rem_7rem_6.5rem] items-center border-b border-[#32302C] bg-[#1E1D1A] px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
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
                      className={`grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3.5rem_1fr_11.5rem_7rem_6.5rem] items-center gap-2 px-4 py-2.5 transition ${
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
