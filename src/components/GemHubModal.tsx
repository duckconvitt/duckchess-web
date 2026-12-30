import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  Copy,
  Eye,
  EyeOff,
  Flame,
  HeartHandshake,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type {
  GemWalletStatus,
  SpecialVoiceId,
  UserProfile,
  VoiceChestOpenResult,
} from '@/shared/types';
import { playMoveSound } from '@/utils/chessSounds';
import { VoiceChestRoulette } from '@/components/VoiceChestRoulette';

export type GemHubTabId = 'chest' | 'rewards' | 'donate';

export const GemCrystalIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <img
    src="/assets/icons/gem.png"
    alt="Gem"
    decoding="async"
    className={`object-contain select-none drop-shadow-[0_2px_6px_rgba(168,85,247,0.45)] ${className}`}
  />
);

/**
 * Compact `[Gem Icon] [Count] [+]` currency widget with 2 distinct actions:
 * - Clicking `[Gem Icon] [Count]` opens Daily Check-in & Milestones (`rewards` tab)
 * - Clicking `[+]` opens SePay Donate (`donate` tab)
 */
/**
 * Top-Right Game Currency HUD Bar: `[🧰 Rương] [💎 Số lượng +]`
 * - Clicking `[🧰 Rương]` opens the 10-Gem CS2 Voice Chest Roulette (`chest` tab)
 * - Clicking `[💎 Số lượng]` opens Daily Check-in & Milestones (`rewards` tab)
 * - Clicking `[+]` opens SePay Donate (`donate` tab)
 */
export const GemBalancePill: React.FC<{
  balance: number;
  canCheckInToday: boolean;
  compact?: boolean;
  onOpenChest?: () => void;
  onOpenRewards: () => void;
  onOpenDonate: () => void;
}> = ({
  balance,
  canCheckInToday,
  compact = false,
  onOpenChest,
  onOpenRewards,
  onOpenDonate,
}) => {
  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2">
      {onOpenChest && (
        <button
          type="button"
          data-testid={compact ? 'mobile-voice-chest-trigger' : 'top-right-voice-chest-btn'}
          onClick={onOpenChest}
          title="Mở Rương Kho Báu Giọng Đọc (10 Gems • Quay trùng nhận Mã Code tặng bạn bè)"
          className={`group relative inline-flex items-center rounded-full border border-[#F59E0B]/45 bg-gradient-to-r from-[#281E17]/95 via-[#211A2B]/95 to-[#181523]/95 text-[#FDE68A] shadow-[0_6px_18px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition duration-150 hover:border-[#FBBF24] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
            compact ? 'px-2 py-0.5 gap-1' : 'px-2.5 py-1 gap-1.5'
          }`}
        >
          <img
            src="/assets/chest/voice-chest.png"
            alt=""
            aria-hidden="true"
            className={`object-contain select-none transition-transform duration-150 group-hover:scale-110 ${
              compact ? 'h-5 w-5' : 'h-6 w-6'
            }`}
          />
          <span
            className={`font-display font-bold tracking-wide text-[#FEF3C7] ${
              compact ? 'text-[11px]' : 'text-xs'
            }`}
          >
            Rương
          </span>
          {balance >= 10 && (
            <span className="h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
          )}
        </button>
      )}

      <div
        data-testid={compact ? 'mobile-gem-balance-pill' : 'top-right-gem-balance-pill'}
        className={`inline-flex items-center rounded-full border border-[#6D4AFF]/50 bg-gradient-to-r from-[#1E1933]/95 via-[#181629]/95 to-[#141320]/95 shadow-[0_6px_18px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition hover:border-[#A855F7]/85 ${
          compact ? 'px-1.5 py-0.5 gap-1.5' : 'pl-2.5 pr-1.5 py-1 gap-2.5'
        }`}
      >
        <button
          type="button"
          data-testid={compact ? 'mobile-gem-checkin-trigger' : 'gem-checkin-trigger'}
          onClick={onOpenRewards}
          title={
            canCheckInToday
              ? 'Hôm nay chưa điểm danh! Bấm để nhận +1 Gem miễn phí'
              : 'Điểm danh hằng ngày & Thành tựu nhận Gem'
          }
          className="group relative inline-flex items-center gap-2 rounded-full py-0.5 text-left transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
        >
          <span className="relative shrink-0">
            <GemCrystalIcon className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
            {canCheckInToday && (
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F59E0B] opacity-85" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-[#121621] bg-[#FCD34D]" />
              </span>
            )}
          </span>

          <span
            data-testid={compact ? 'mobile-gem-balance-count' : 'gem-balance-count'}
            className={`min-w-[1.25rem] text-center font-mono font-black tabular-nums tracking-tight text-white ${
              compact ? 'text-xs' : 'text-[14px]'
            }`}
          >
            {balance.toLocaleString('vi-VN')}
          </span>

          {!compact && canCheckInToday && (
            <span className="rounded-full bg-[#F59E0B]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/45">
              +1
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid={compact ? 'mobile-gem-plus-donate-btn' : 'gem-plus-donate-btn'}
          onClick={onOpenDonate}
          aria-label="Ủng hộ nhận thêm Gem"
          title="Ủng hộ qua SePay nhận thêm Gem (Tối thiểu 10.000đ = +10 Gems)"
          className={`shrink-0 inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-white shadow-[0_2px_10px_rgba(139,92,246,0.5)] transition hover:scale-105 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] active:scale-95 ${
            compact ? 'h-5 w-5' : 'h-6 w-6'
          }`}
        >
          <Plus className={compact ? 'h-3 w-3 stroke-[3]' : 'h-3.5 w-3.5 stroke-[3]'} />
        </button>
      </div>
    </div>
  );
};

function buildClientSepayQrUrl(params: {
  bankCode: string;
  accountNumber: string;
  amountVnd: number;
  transferMemo: string;
}): string {
  const bank = params.bankCode.trim();
  const acc = params.accountNumber.trim();
  if (!bank || !acc) return '';
  const amt = Math.max(10_000, Math.floor(params.amountVnd || 10_000));
  const qs = new URLSearchParams({
    acc,
    bank,
    amount: String(amt),
    des: params.transferMemo.trim(),
    template: 'compact',
  });
  return `https://qr.sepay.vn/img?${qs.toString()}`;
}

export const GemHubModal: React.FC<{
  open: boolean;
  initialTab: GemHubTabId;
  user: UserProfile;
  status: GemWalletStatus | null;
  ownedVoices: Record<SpecialVoiceId, boolean>;
  activeVoiceGender: string;
  voiceVolume: number;
  onClose: () => void;
  onRefreshStatus: () => Promise<GemWalletStatus | null>;
  onClaimDailyCheckin: () => Promise<{
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
  }>;
  onClaimMilestone: (milestone: 'campaign_full' | 'luffy_win') => Promise<{
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
  }>;
  onOpenVoiceChest: () => Promise<VoiceChestOpenResult>;
  onCommitChestUnlock: (voiceId: SpecialVoiceId, autoEquip?: boolean) => void;
  onUpgradeGuestAccount: (params: {
    username: string;
    newPassword: string;
    displayName?: string;
  }) => Promise<string>;
  onNavigateToLearn: () => void;
  onNavigateToBossLuffy: () => void;
}> = ({
  open,
  initialTab,
  user,
  status,
  ownedVoices,
  activeVoiceGender,
  voiceVolume,
  onClose,
  onRefreshStatus,
  onClaimDailyCheckin,
  onClaimMilestone,
  onOpenVoiceChest,
  onCommitChestUnlock,
  onUpgradeGuestAccount,
  onNavigateToLearn,
  onNavigateToBossLuffy,
}) => {
  const [tab, setTab] = useState<GemHubTabId>(initialTab);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; textVi: string } | null>(null);

  // Guest Account Upgrade Inline Form State
  const [guestUsername, setGuestUsername] = useState<string>(user.username ?? '');
  const [guestPassword, setGuestPassword] = useState<string>('');
  const [showGuestPwd, setShowGuestPwd] = useState<boolean>(false);

  // SePay Donate Amount Selection State (min 10,000 VND = 10 Gems)
  const [selectedVnd, setSelectedVnd] = useState<number>(10_000);
  const [customVndText, setCustomVndText] = useState<string>('10000');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [liveDonationBanner, setLiveDonationBanner] = useState<string | null>(null);
  const prevBalanceRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback(null);
      setLiveDonationBanner(null);
      setGuestUsername(user.username ?? '');
      setGuestPassword('');
      prevBalanceRef.current = status?.balance ?? null;
      void onRefreshStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  // Detect live incoming SePay webhook gem balance jumps while modal is open
  useEffect(() => {
    if (!open || !status) return;
    if (prevBalanceRef.current !== null && status.balance > prevBalanceRef.current) {
      const diff = status.balance - prevBalanceRef.current;
      if (tab === 'donate') {
        playMoveSound('victory');
        setLiveDonationBanner(
          `Hệ thống SePay vừa ghi nhận khoản ủng hộ của bạn — Đã cộng tự động +${diff} Gems vào ví! Cảm ơn bạn rất nhiều!`,
        );
      }
    }
    prevBalanceRef.current = status.balance;
  }, [open, status, tab]);

  // Poll `/api/db/gems/status` every 4s ONLY while user is actively viewing the configured SePay QR screen
  const isAccountSecured = Boolean(
    status?.accountSecured || user.hasPassword || user.provider === 'password' || user.provider === 'google',
  );
  useEffect(() => {
    if (!open || tab !== 'donate' || !isAccountSecured || !status?.donate?.configured) {
      return;
    }
    const id = window.setInterval(() => {
      void onRefreshStatus();
    }, 4000);
    return () => window.clearInterval(id);
  }, [open, tab, isAccountSecured, status?.donate?.configured, onRefreshStatus]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const effectiveAmountVnd = useMemo(() => {
    const parsed = Math.floor(Number(customVndText.replace(/[^0-9]/g, '')) || 0);
    return parsed >= 10_000 ? parsed : selectedVnd;
  }, [customVndText, selectedVnd]);

  const previewDonateGems = Math.floor(effectiveAmountVnd / 1000);
  const isCustomBelowMin =
    customVndText.trim() !== '' &&
    Math.floor(Number(customVndText.replace(/[^0-9]/g, '')) || 0) < 10_000;

  if (!open) return null;

  const balance = status?.balance ?? 0;
  const checkedInToday = Boolean(status?.checkedInToday);
  const streak = status?.checkinStreak ?? 0;
  const campaign = status?.milestones?.campaignFull ?? {
    completedTiles: 0,
    totalTiles: 64,
    eligible: false,
    claimed: false,
    rewardGems: 5,
  };
  const luffyMile = status?.milestones?.luffyWin ?? {
    eligible: false,
    claimed: false,
    rewardGems: 5,
  };
  const donateCfg = status?.donate;
  const qrUrl =
    donateCfg?.configured && isAccountSecured
      ? buildClientSepayQrUrl({
          bankCode: donateCfg.bankCode,
          accountNumber: donateCfg.accountNumber,
          amountVnd: effectiveAmountVnd,
          transferMemo: donateCfg.transferMemo,
        })
      : '';

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(key);
    window.setTimeout(() => setCopiedField((cur) => (cur === key ? null : cur)), 1800);
  };

  const requireAccountSecurityFirst = () => {
    setTab('donate');
    setFeedback({
      ok: false,
      textVi:
        'Vui lòng đặt nhanh Tên đăng nhập & Mật khẩu bên dưới để bảo vệ tài khoản trước khi điểm danh nhận Gem và mở Rương Giọng Đọc.',
    });
  };

  const handleDailyCheckinClick = async () => {
    if (busyAction || checkedInToday) return;
    if (!isAccountSecured) {
      requireAccountSecurityFirst();
      return;
    }
    setBusyAction('checkin');
    setFeedback(null);
    try {
      const res = await onClaimDailyCheckin();
      if (res.newlyClaimed) {
        playMoveSound('victory');
      }
      setFeedback({ ok: true, textVi: res.messageVi });
    } catch (err) {
      setFeedback({
        ok: false,
        textVi: err instanceof Error ? err.message : 'Không thể điểm danh lúc này.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimMilestoneClick = async (key: 'campaign_full' | 'luffy_win') => {
    if (busyAction) return;
    if (!isAccountSecured) {
      requireAccountSecurityFirst();
      return;
    }
    setBusyAction(key);
    setFeedback(null);
    try {
      const res = await onClaimMilestone(key);
      if (res.newlyClaimed) {
        playMoveSound('victory');
      }
      setFeedback({ ok: true, textVi: res.messageVi });
    } catch (err) {
      setFeedback({
        ok: false,
        textVi: err instanceof Error ? err.message : 'Chưa đủ điều kiện nhận mốc thưởng này.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSecureGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('upgrade');
    setFeedback(null);
    try {
      const msg = await onUpgradeGuestAccount({
        username: guestUsername.trim(),
        newPassword: guestPassword,
      });
      playMoveSound('success');
      setFeedback({ ok: true, textVi: msg });
    } catch (err) {
      setFeedback({
        ok: false,
        textVi:
          err instanceof Error
            ? err.message
            : 'Không thể lưu tài khoản lúc này. Vui lòng kiểm tra tên đăng nhập và mật khẩu.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      data-testid="gem-hub-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#141824] text-[#EEF2F6] shadow-[0_24px_64px_rgba(0,0,0,0.82),0_0_44px_rgba(139,92,246,0.22)]"
      >
        {/* Top Modal Header */}
        <div className="shrink-0 border-b border-white/[0.08] bg-gradient-to-r from-[#1E2238] via-[#191D2E] to-[#141724] px-5 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#8B5CF6]/45 bg-[#0D1018] p-1.5 shadow-inner">
                <GemCrystalIcon className="h-9 w-9" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                  Kho Ngọc & Rương Báu DuckChess
                </div>
                <div className="flex items-baseline gap-2">
                  <span
                    data-testid="gem-modal-balance"
                    className="font-mono text-2xl font-black tabular-nums text-white"
                  >
                    {balance.toLocaleString('vi-VN')}
                  </span>
                  <span className="text-xs font-bold text-slate-300">Gems hiện có</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ Gem"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3-Tab Navigation: Rương Voice (10 Gems) | Điểm Danh & Thưởng | Donate (+Gem) */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.06] bg-[#0D1018] p-1">
            <button
              type="button"
              data-testid="gem-tab-chest"
              onClick={() => {
                setTab('chest');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11.5px] font-extrabold transition ${
                tab === 'chest'
                  ? 'bg-gradient-to-r from-[#D97706] via-[#9333EA] to-[#7C3AED] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <img
                src="/assets/chest/voice-chest.png"
                alt=""
                aria-hidden="true"
                className="h-4 w-4 shrink-0 object-contain"
              />
              <span className="truncate">Rương (10</span>
              <GemCrystalIcon className="h-3.5 w-3.5 shrink-0" />
              <span>)</span>
            </button>

            <button
              type="button"
              data-testid="gem-tab-rewards"
              onClick={() => {
                setTab('rewards');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px] font-extrabold transition ${
                tab === 'rewards'
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Điểm Danh</span>
              {!checkedInToday && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#FCD34D]" />
              )}
            </button>

            <button
              type="button"
              data-testid="gem-tab-donate"
              onClick={() => {
                setTab('donate');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px] font-extrabold transition ${
                tab === 'donate'
                  ? 'bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Donate (+Gem)</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                feedback.ok
                  ? 'border-[#81B64C]/55 bg-[#81B64C]/15 text-[#D8F5B8]'
                  : 'border-[#EF4444]/55 bg-[#EF4444]/15 text-[#FECACA]'
              }`}
            >
              {feedback.textVi}
            </div>
          )}

          {liveDonationBanner && (
            <div className="rounded-xl border-2 border-[#F59E0B] bg-gradient-to-r from-[#312211] to-[#231B2E] px-3.5 py-3 text-xs font-extrabold text-[#FDE68A] shadow-lg">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#FCD34D]" />
                <span>{liveDonationBanner}</span>
              </div>
            </div>
          )}

          {tab === 'chest' ? (
            <VoiceChestRoulette
              balance={balance}
              isAccountSecured={isAccountSecured}
              ownedVoices={ownedVoices}
              chestHistory={status?.chestHistory ?? []}
              activeVoiceGender={activeVoiceGender}
              voiceVolume={voiceVolume}
              onOpenVoiceChest={onOpenVoiceChest}
              onCommitUnlock={onCommitChestUnlock}
              onRequireAccountSecurity={requireAccountSecurityFirst}
              onRequestMoreGems={() => {
                if (!isAccountSecured) {
                  requireAccountSecurityFirst();
                  return;
                }
                setFeedback(null);
                setTab(!checkedInToday ? 'rewards' : 'donate');
              }}
            />
          ) : tab === 'rewards' ? (
            <>
              {/* 1. Daily Check-in Card (+1 Gem / day) */}
              <div className="rounded-2xl border border-[#4C386E] bg-gradient-to-br from-[#251C34] to-[#191521] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-black text-white">
                      <span>Điểm Danh Mỗi Ngày</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#A855F7]/25 px-2 py-0.5 font-mono text-[10.5px] font-black text-[#E9D5FF]">
                        +1 Gem
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#B8B0C8]">
                      Làm mới lúc 00:00 mỗi ngày (giờ Việt Nam)
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#FCD34D]">
                    <Flame className="h-3.5 w-3.5 text-[#F59E0B]" />
                    <span>{streak} ngày</span>
                  </div>
                </div>

                {/* 7-day visual streak crystals */}
                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 7 }, (_, idx) => {
                    const dayNum = idx + 1;
                    const activeCount = streak === 0 ? 0 : ((streak - 1) % 7) + 1;
                    const filled = checkedInToday
                      ? dayNum <= activeCount
                      : dayNum <= (streak % 7);
                    const isTodaySlot =
                      !checkedInToday && dayNum === (streak % 7) + 1;
                    return (
                      <div
                        key={dayNum}
                        className={`flex flex-col items-center rounded-xl border py-1.5 text-center transition ${
                          filled
                            ? 'border-[#81B64C]/60 bg-[#81B64C]/15'
                            : isTodaySlot
                              ? 'border-[#F59E0B] bg-[#F59E0B]/15 ring-1 ring-[#F59E0B]/40'
                              : 'border-white/10 bg-black/25 opacity-60'
                        }`}
                      >
                        <GemCrystalIcon className="h-4 w-4" />
                        <span className="mt-0.5 font-mono text-[9.5px] font-extrabold text-white">
                          {filled ? '✓' : '+1'}
                        </span>
                        <span className="text-[8.5px] font-semibold text-[#A8A2B8]">
                          N{dayNum}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid="claim-daily-gem-btn"
                  disabled={checkedInToday || busyAction === 'checkin'}
                  onClick={() => void handleDailyCheckinClick()}
                  className={`mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition ${
                    checkedInToday
                      ? 'cursor-default border border-[#81B64C]/40 bg-[#81B64C]/15 text-[#A7DC74]'
                      : 'bg-gradient-to-r from-[#F59E0B] via-[#EA580C] to-[#EC4899] text-white shadow-[0_4px_16px_rgba(234,88,12,0.4)] hover:brightness-110'
                  }`}
                >
                  {busyAction === 'checkin' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang nhận Gem...</span>
                    </>
                  ) : checkedInToday ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Đã điểm danh hôm nay (+1 Gem)</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Điểm Danh Nhận Ngay +1 Gem</span>
                    </>
                  )}
                </button>
              </div>

              {/* 2. One-Time Achievement Milestones (+5 Gems Full Campaign & +5 Gems Boss Luffy) */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#A8A2B8]">
                  Thành Tựu Thưởng Gem
                </div>

                {/* Milestone A: Full Học Vượt Ải (+5 Gems) */}
                <div className="rounded-xl border border-white/10 bg-[#141119] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-white">
                          Hoàn tất Full Học Vượt Ải
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#A855F7]/20 px-2 py-0.5 font-mono text-[10px] font-black text-[#E9D5FF]">
                          <GemCrystalIcon className="h-3 w-3" />
                          +5
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#9E97B0]">
                        Vượt qua trọn bộ {campaign.totalTiles} ải bài học & Boss giữ cửa ({campaign.completedTiles}/{campaign.totalTiles} ải)
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#272231]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#56B4E9] to-[#A855F7] transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (campaign.completedTiles / Math.max(1, campaign.totalTiles)) * 100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    {campaign.claimed ? (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#81B64C]/40 bg-[#81B64C]/15 px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#A7DC74]">
                        <Check className="h-3.5 w-3.5" />
                        Đã nhận +5
                      </span>
                    ) : campaign.eligible ? (
                      <button
                        type="button"
                        disabled={busyAction === 'campaign_full'}
                        onClick={() => void handleClaimMilestoneClick('campaign_full')}
                        className="shrink-0 rounded-xl bg-gradient-to-r from-[#81B64C] to-[#10B981] px-3 py-1.5 text-[11px] font-black text-[#111910] shadow hover:brightness-110"
                      >
                        Nhận +5 Gems
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToLearn();
                        }}
                        className="shrink-0 rounded-xl border border-white/15 bg-[#221E2B] px-2.5 py-1.5 text-[11px] font-bold text-[#D8D3E4] transition hover:border-[#A855F7] hover:text-white"
                      >
                        Vào Vượt Ải
                      </button>
                    )}
                  </div>
                </div>

                {/* Milestone B: Defeat Boss Luffy (+5 Gems) */}
                <div className="rounded-xl border border-white/10 bg-[#141119] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src="/assets/bosses/luffy/gear5-avatar.jpg"
                        alt="Boss Luffy"
                        className="h-10 w-10 shrink-0 rounded-xl border border-[#F59E0B]/60 object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-black text-white">
                            Đánh thắng Boss Luffy
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2 py-0.5 font-mono text-[10px] font-black text-[#FDE68A]">
                            <GemCrystalIcon className="h-3 w-3" />
                            +5
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#9E97B0]">
                          Mở khóa Voice Luffy kèm thưởng thêm +5 Gems (1 lần)
                        </p>
                      </div>
                    </div>

                    {luffyMile.claimed ? (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#81B64C]/40 bg-[#81B64C]/15 px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#A7DC74]">
                        <Check className="h-3.5 w-3.5" />
                        Đã nhận +5
                      </span>
                    ) : luffyMile.eligible ? (
                      <button
                        type="button"
                        disabled={busyAction === 'luffy_win'}
                        onClick={() => void handleClaimMilestoneClick('luffy_win')}
                        className="shrink-0 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-3 py-1.5 text-[11px] font-black text-[#14110E] shadow hover:brightness-110"
                      >
                        Nhận +5 Gems
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToBossLuffy();
                        }}
                        className="shrink-0 rounded-xl border border-[#F59E0B]/40 bg-[#271F18] px-2.5 py-1.5 text-[11px] font-bold text-[#FDE68A] transition hover:border-[#F59E0B] hover:text-white"
                      >
                        Khiêu chiến
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Recent Gem History */}
              {status && status.recentTransactions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Biến Động Ví Gem Gần Đây
                  </div>
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-[#0D1018] p-2">
                    {status.recentTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate font-medium text-slate-200">{tx.noteVi}</span>
                        <span
                          className={`shrink-0 font-mono font-black tabular-nums ${
                            tx.deltaGems >= 0 ? 'text-[#A7DC74]' : 'text-[#FCA5A5]'
                          }`}
                        >
                          {tx.deltaGems >= 0 ? `+${tx.deltaGems}` : tx.deltaGems} Gem
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : !isAccountSecured ? (
            /* Step A: Mandatory Quick Guest -> Password Protection Gate before SePay Donate */
            <form
              data-testid="guest-upgrade-before-donate-form"
              onSubmit={(e) => void handleSecureGuestSubmit(e)}
              className="space-y-3.5 rounded-2xl border border-[#F59E0B]/45 bg-gradient-to-b from-[#271E19] to-[#17141D] p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B]/20 text-[#FCD34D]">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    Đặt Mật Khẩu Bảo Vệ Ví Gem & Rương Giọng Đọc
                  </h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#CFC8DC]">
                    Bạn đang dùng tài khoản khách tạm thời. Hãy đặt nhanh <b>Tên đăng nhập</b> và{' '}
                    <b>Mật khẩu</b> để mở khóa Điểm danh nhận Gem, Rương Giọng Đọc và lưu số Gem vĩnh viễn trên mọi điện thoại & máy tính.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#CFC8DC]">
                    Tên đăng nhập (@username)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={guestUsername}
                    onChange={(e) => setGuestUsername(e.target.value)}
                    placeholder="vd: kythuduckchess"
                    className="w-full rounded-xl border border-white/15 bg-[#120F17] px-3 py-2 text-xs font-bold text-white focus:border-[#A855F7] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#CFC8DC]">
                    Mật khẩu bảo vệ (tối thiểu 6 ký tự)
                  </label>
                  <div className="relative">
                    <input
                      type={showGuestPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={guestPassword}
                      onChange={(e) => setGuestPassword(e.target.value)}
                      placeholder="Nhập mật khẩu bảo vệ tài khoản..."
                      className="w-full rounded-xl border border-white/15 bg-[#120F17] py-2 pl-3 pr-9 text-xs font-bold text-white focus:border-[#A855F7] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGuestPwd((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9E97B0] hover:text-white"
                    >
                      {showGuestPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction === 'upgrade'}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                {busyAction === 'upgrade' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang lưu bảo mật...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Lưu Tài Khoản & Mở Mã QR Donate</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Step B: SePay Dynamic VietQR Donate Panel */
            <div data-testid="sepay-donate-panel" className="space-y-3.5">
              <div className="rounded-2xl border border-[#A855F7]/40 bg-gradient-to-br from-[#271C38] to-[#171320] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black text-white">
                    Ủng Hộ Duy Trì Máy Chủ DuckChess (SePay)
                  </div>
                  <span className="rounded-full bg-[#A855F7]/25 px-2.5 py-0.5 font-mono text-[10.5px] font-black text-[#E9D5FF]">
                    10.000đ = +10 Gems
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#C2BBD1]">
                  Mức ủng hộ tối thiểu <b>10.000đ</b> tặng ngay <b>10 Gems</b> tri ân (chuyển cao hơn tự động cộng theo tỷ lệ <b>1.000đ = 1 Gem</b> sau vài giây).
                </p>

                {/* Preset Amount Buttons */}
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {(donateCfg?.presetAmountsVnd ?? [10_000, 20_000, 50_000, 100_000]).map((amt) => {
                    const active = effectiveAmountVnd === amt && !isCustomBelowMin;
                    const gems = Math.floor(amt / 1000);
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setSelectedVnd(amt);
                          setCustomVndText(String(amt));
                        }}
                        className={`flex flex-col items-center rounded-xl border py-2 text-center transition ${
                          active
                            ? 'border-[#EC4899] bg-[#EC4899]/20 shadow-[0_0_12px_rgba(236,72,153,0.3)]'
                            : 'border-white/10 bg-black/25 hover:border-[#A855F7]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-black text-white">
                          <GemCrystalIcon className="h-3.5 w-3.5" />+{gems}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] font-bold text-[#D8B4FE]">
                          {(amt / 1000).toFixed(0)}k
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Amount Input */}
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customVndText}
                      onChange={(e) => setCustomVndText(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Nhập số tiền VNĐ (tối thiểu 10000)"
                      className="w-full rounded-xl border border-white/15 bg-[#120F17] py-2 pl-3 pr-12 font-mono text-xs font-bold text-white focus:border-[#A855F7] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10.5px] font-bold text-[#9E97B0]">
                      VNĐ
                    </span>
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#A855F7]/40 bg-[#1B1427] px-3 py-2 font-mono text-xs font-black tabular-nums text-[#FDE68A]">
                    <span>= +{isCustomBelowMin ? 0 : previewDonateGems}</span>
                    <GemCrystalIcon className="h-3.5 w-3.5 shrink-0" />
                  </div>
                </div>
                {isCustomBelowMin && (
                  <p className="mt-1 text-[10.5px] font-bold text-[#FCA5A5]">
                    Mức ủng hộ tối thiểu là 10.000đ (+10 Gems).
                  </p>
                )}
              </div>

              {donateCfg?.configured ? (
                <div className="rounded-2xl border border-white/10 bg-[#14111A] p-4">
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    <div className="shrink-0 overflow-hidden rounded-2xl border-2 border-white/90 bg-white p-2 shadow-xl">
                      <img
                        src={qrUrl}
                        alt="Mã VietQR SePay"
                        className="h-44 w-44 object-contain"
                      />
                    </div>

                    <div className="w-full flex-1 space-y-2 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase text-[#9E97B0]">
                          Ngân hàng & Số tài khoản
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-mono font-black text-white">
                            {donateCfg.bankCode} · {donateCfg.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('acc', donateCfg.accountNumber)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#E9D5FF] hover:bg-white/20"
                          >
                            {copiedField === 'acc' ? (
                              <Check className="h-3 w-3 text-[#81B64C]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Sao chép
                          </button>
                        </div>
                        {donateCfg.accountHolder && (
                          <div className="mt-0.5 text-[10.5px] font-semibold text-[#C2BBD1]">
                            Chủ TK: {donateCfg.accountHolder}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-3 py-2">
                        <div className="text-[10px] font-extrabold uppercase text-[#FCD34D]">
                          Nội dung chuyển khoản tự động (Giữ nguyên)
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-black text-white">
                            {donateCfg.transferMemo}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('memo', donateCfg.transferMemo)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B]/25 px-2 py-0.5 text-[10px] font-extrabold text-[#FDE68A] hover:bg-[#F59E0B]/35"
                          >
                            {copiedField === 'memo' ? (
                              <Check className="h-3 w-3 text-[#81B64C]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Sao chép
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction === 'refresh_donate'}
                        onClick={async () => {
                          setBusyAction('refresh_donate');
                          try {
                            await onRefreshStatus();
                          } finally {
                            setBusyAction(null);
                          }
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#A855F7]/45 bg-[#241A33] px-3 py-2 text-[11px] font-extrabold text-[#E9D5FF] transition hover:bg-[#2F2242]"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            busyAction === 'refresh_donate' ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Đang tự động chờ SePay (Bấm kiểm tra ngay)</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#A855F7]/40 bg-[#14111A] p-4 text-center">
                  <Trophy className="mx-auto h-7 w-7 text-[#D8B4FE]" />
                  <div className="mt-1.5 text-xs font-black text-white">
                    Cổng VietQR SePay đang chờ kết nối Số Tài Khoản Nhận
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#A8A2B8]">
                    Mã định danh nhận Gem tự động của bạn đã sẵn sàng:{' '}
                    <span className="font-mono font-bold text-[#FDE68A]">
                      {donateCfg?.transferMemo || `DCGEM${(user.publicCode || '').toUpperCase().replace(/^DC-?/, '')}`}
                    </span>
                    . Trong lúc chờ mở cổng QR, bạn có thể nhận Gem miễn phí mỗi ngày ở mục{' '}
                    <b>Điểm Danh & Thưởng</b>!
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
