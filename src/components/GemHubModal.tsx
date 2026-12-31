import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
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
  GemMilestoneKey,
  GemWalletStatus,
  SpecialVoiceId,
  UserProfile,
  VoiceChestOpenResult,
} from '@/shared/types';
import { playMoveSound } from '@/utils/chessSounds';
import { VoiceChestRoulette } from '@/components/VoiceChestRoulette';

export type GemHubTabId = 'chest' | 'rewards' | 'donate';
const GEM_HUB_TAB_ORDER: GemHubTabId[] = ['chest', 'rewards', 'donate'];

export const GemCrystalIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <img
    src="/assets/icons/gem.png"
    alt="Gem"
    decoding="async"
    className={`object-contain select-none ${className}`}
  />
);

/**
 * Top-Right Game Currency HUD Bar: `[🏪 Shop] [🧰 Rương] [💎 Số lượng +]`
 */
export const GemBalancePill: React.FC<{
  balance: number;
  canCheckInToday: boolean;
  canClaimNewYearLixi?: boolean;
  compact?: boolean;
  onOpenNewYearLixi?: () => void;
  onOpenShop?: () => void;
  onOpenChest?: () => void;
  onOpenRewards: () => void;
  onOpenDonate: () => void;
}> = ({
  balance,
  canCheckInToday,
  canClaimNewYearLixi = false,
  compact = false,
  onOpenNewYearLixi,
  onOpenShop,
  onOpenChest,
  onOpenRewards,
  onOpenDonate,
}) => {
  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2">
      {canClaimNewYearLixi && onOpenNewYearLixi && (
        <button
          type="button"
          data-testid={compact ? 'mobile-newyear-lixi-trigger' : 'top-right-newyear-lixi-btn'}
          onClick={onOpenNewYearLixi}
          title="Mở Lì Xì Đầu Năm Mới 2027"
          className={`group relative inline-flex items-center rounded-full border border-[#F6C453]/75 bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#B91C1C] text-[#FFF7D6] shadow-[0_0_14px_rgba(239,68,68,0.45)] transition hover:scale-[1.03] hover:border-[#FDE68A] ${
            compact ? 'h-7 px-2 gap-1' : 'h-9 px-3 gap-1.5'
          }`}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-3.5 items-center justify-center rounded-[3px] border border-[#FDE68A] bg-[#991B1B] text-[9px] font-black leading-none text-[#FDE68A]"
          >
            福
          </span>
          <span className={`font-extrabold leading-none tracking-tight text-[#FFF7D6] ${compact ? 'text-[11px]' : 'text-xs'}`}>
            Lì Xì
          </span>
          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#FDE68A]" />
        </button>
      )}

      {onOpenShop && (
        <button
          type="button"
          data-testid={compact ? 'mobile-piece-shop-trigger' : 'top-right-piece-shop-btn'}
          onClick={onOpenShop}
          title="Cửa hàng giao diện quân cờ (10 Gems)"
          className={`group relative inline-flex items-center rounded-full border border-[#3B3834] bg-[#211F1C] text-[#F3EFEA] shadow-sm transition hover:border-[#81B64C]/65 hover:bg-[#282521] ${
            compact ? 'h-7 px-2 gap-1' : 'h-9 px-3 gap-1.5'
          }`}
        >
          <img
            src="/assets/icons/shop-store.png"
            alt=""
            aria-hidden="true"
            decoding="async"
            className={`object-contain select-none transition-transform duration-150 group-hover:scale-105 ${
              compact ? 'h-[18px] w-[18px]' : 'h-5 w-5'
            }`}
          />
          <span className={`font-bold leading-none text-[#EBEBEB] ${compact ? 'text-[11px]' : 'text-xs'}`}>
            Shop
          </span>
        </button>
      )}

      {onOpenChest && (
        <button
          type="button"
          data-testid={compact ? 'mobile-voice-chest-trigger' : 'top-right-voice-chest-btn'}
          onClick={onOpenChest}
          title="Mở Rương Giọng Đọc (10 Gems)"
          className={`group relative inline-flex items-center rounded-full border border-[#3B3834] bg-[#211F1C] text-[#F3EFEA] shadow-sm transition hover:border-[#F59E0B]/60 hover:bg-[#282521] ${
            compact ? 'h-7 px-2 gap-1' : 'h-9 px-3 gap-1.5'
          }`}
        >
          <img
            src="/assets/chest/voice-chest.png"
            alt=""
            aria-hidden="true"
            className={`object-contain select-none transition-transform duration-150 group-hover:scale-105 ${
              compact ? 'h-[18px] w-[18px]' : 'h-5 w-5'
            }`}
          />
          <span className={`font-bold leading-none text-[#EBEBEB] ${compact ? 'text-[11px]' : 'text-xs'}`}>
            Rương
          </span>
          {balance >= 10 && (
            <span className="h-1.5 w-1.5 rounded-full bg-[#81B64C]" />
          )}
        </button>
      )}

      <div
        data-testid={compact ? 'mobile-gem-balance-pill' : 'top-right-gem-balance-pill'}
        className={`inline-flex items-center rounded-full border border-[#3B3834] bg-[#211F1C] shadow-sm transition hover:border-[#524E48] ${
          compact ? 'h-7 pl-2 pr-1 gap-1.5' : 'h-9 pl-3 pr-1.5 gap-2'
        }`}
      >
        <button
          type="button"
          data-testid={compact ? 'mobile-gem-checkin-trigger' : 'gem-checkin-trigger'}
          onClick={onOpenRewards}
          title={
            canCheckInToday
              ? 'Hôm nay chưa điểm danh! Bấm để nhận +1 Gem'
              : 'Điểm danh hằng ngày & Nhiệm vụ nhận Gem'
          }
          className="group relative inline-flex h-full items-center gap-1.5 rounded-full text-left transition"
        >
          <span className="relative shrink-0">
            <GemCrystalIcon className={compact ? 'h-[18px] w-[18px]' : 'h-5 w-5'} />
            {canCheckInToday && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#211F1C] bg-[#F59E0B]" />
            )}
          </span>

          <span
            data-testid={compact ? 'mobile-gem-balance-count' : 'gem-balance-count'}
            className={`min-w-[1rem] text-center font-mono font-extrabold leading-none tabular-nums text-white ${
              compact ? 'text-xs' : 'text-[13px]'
            }`}
          >
            {balance.toLocaleString('vi-VN')}
          </span>
        </button>

        <button
          type="button"
          data-testid={compact ? 'mobile-gem-plus-donate-btn' : 'gem-plus-donate-btn'}
          onClick={onOpenDonate}
          aria-label="Ủng hộ nhận thêm Gem"
          title="Ủng hộ qua SePay nhận thêm Gem (10.000đ = +10 Gems)"
          className={`shrink-0 inline-flex items-center justify-center rounded-full bg-[#81B64C] text-[#141E0D] transition hover:bg-[#91C859] active:scale-95 ${
            compact ? 'h-5 w-5' : 'h-6 w-6'
          }`}
        >
          <Plus className="h-3 w-3 stroke-[3]" />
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
  onClaimMilestone: (milestone: GemMilestoneKey) => Promise<{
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
  const [slideDir, setSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; textVi: string } | null>(null);

  const [guestUsername, setGuestUsername] = useState<string>(user.username ?? '');
  const [guestPassword, setGuestPassword] = useState<string>('');
  const [showGuestPwd, setShowGuestPwd] = useState<boolean>(false);

  const [selectedVnd, setSelectedVnd] = useState<number>(10_000);
  const [customVndText, setCustomVndText] = useState<string>('10000');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [liveDonationBanner, setLiveDonationBanner] = useState<string | null>(null);
  const prevBalanceRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSlideDir('none');
      setFeedback(null);
      setLiveDonationBanner(null);
      setGuestUsername(user.username ?? '');
      setGuestPassword('');
      prevBalanceRef.current = status?.balance ?? null;
      void onRefreshStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || !status) return;
    if (prevBalanceRef.current !== null && status.balance > prevBalanceRef.current) {
      const diff = status.balance - prevBalanceRef.current;
      if (tab === 'donate') {
        playMoveSound('victory');
        setLiveDonationBanner(
          `Đã nhận +${diff} Gems tự động qua SePay! Cảm ơn bạn đã ủng hộ DuckChess.`,
        );
      }
    }
    prevBalanceRef.current = status.balance;
  }, [open, status, tab]);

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

  const selectTab = (nextTab: GemHubTabId, keepFeedback = false) => {
    if (nextTab !== tab) {
      const prevIdx = GEM_HUB_TAB_ORDER.indexOf(tab);
      const nextIdx = GEM_HUB_TAB_ORDER.indexOf(nextTab);
      setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
      setTab(nextTab);
    }
    if (!keepFeedback) {
      setFeedback(null);
    }
  };

  const activeTabIndex = Math.max(0, GEM_HUB_TAB_ORDER.indexOf(tab));

  const requireAccountSecurityFirst = () => {
    selectTab('donate', true);
    setFeedback({
      ok: false,
      textVi:
        'Vui lòng đặt Tên đăng nhập & Mật khẩu bên dưới để lưu ví Gem trước khi điểm danh hoặc mở Rương.',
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

  const handleClaimMilestoneClick = async (key: GemMilestoneKey) => {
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
        textVi: err instanceof Error ? err.message : 'Chưa đủ điều kiện nhận thưởng.',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[488px] max-h-[calc(100vh-24px)] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-[#383531] bg-[#1F1D1A] text-[#EBEBEB] shadow-2xl"
      >
        {/* Clean Single-Row Top Bar: [Sliding Green Active Tab Pill] ... [Gem Balance] [X] */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#2F2D29] bg-[#181715] px-3.5 py-2.5 sm:px-4">
          <div className="relative grid grid-cols-3 rounded-xl border border-[#2A2824] bg-[#121110] p-1">
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`,
              }}
              className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc((100%-8px)/3)] rounded-lg bg-[#81B64C] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            />

            <button
              type="button"
              data-testid="gem-tab-chest"
              aria-selected={tab === 'chest'}
              onClick={() => selectTab('chest')}
              className={`relative z-10 inline-flex min-w-[76px] items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:min-w-[88px] ${
                tab === 'chest'
                  ? 'text-[#131D0C]'
                  : 'text-[#A3A09A] hover:text-white'
              }`}
            >
              Rương
            </button>

            <button
              type="button"
              data-testid="gem-tab-rewards"
              aria-selected={tab === 'rewards'}
              onClick={() => selectTab('rewards')}
              className={`relative z-10 inline-flex min-w-[76px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:min-w-[88px] ${
                tab === 'rewards'
                  ? 'text-[#131D0C]'
                  : 'text-[#A3A09A] hover:text-white'
              }`}
            >
              <span>Điểm danh</span>
              {!checkedInToday && (
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    tab === 'rewards' ? 'bg-[#131D0C]' : 'bg-[#F59E0B]'
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              data-testid="gem-tab-donate"
              aria-selected={tab === 'donate'}
              onClick={() => selectTab('donate')}
              className={`relative z-10 inline-flex min-w-[76px] items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:min-w-[88px] ${
                tab === 'donate'
                  ? 'text-[#131D0C]'
                  : 'text-[#A3A09A] hover:text-white'
              }`}
            >
              Ủng hộ
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#32302C] bg-[#23211E] px-2.5 py-1">
              <GemCrystalIcon className="h-4 w-4 shrink-0" />
              <span
                data-testid="gem-modal-balance"
                className="font-mono text-xs font-extrabold tabular-nums text-white"
              >
                {balance.toLocaleString('vi-VN')}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#9E9B95] transition hover:bg-[#2A2825] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Unified Fixed-Height Modal Body with Smooth Directional Tab Slide */}
        <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto p-4 sm:p-5">
          {feedback && (
            <div
              className={`mb-3.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.ok
                  ? 'border-[#81B64C]/45 bg-[#81B64C]/12 text-[#D5F0B5]'
                  : 'border-[#EF4444]/45 bg-[#EF4444]/12 text-[#FECACA]'
              }`}
            >
              {feedback.textVi}
            </div>
          )}

          {liveDonationBanner && (
            <div className="mb-3.5 flex items-center gap-2 rounded-xl border border-[#81B64C]/50 bg-[#81B64C]/15 px-3.5 py-2.5 text-xs font-bold text-[#D5F0B5]">
              <Sparkles className="h-4 w-4 shrink-0 text-[#9FD367]" />
              <span>{liveDonationBanner}</span>
            </div>
          )}

          <div
            key={tab}
            className={
              slideDir === 'right'
                ? 'animate-ct-tab-slide-right'
                : slideDir === 'left'
                  ? 'animate-ct-tab-slide-left'
                  : ''
            }
          >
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
                selectTab(!checkedInToday ? 'rewards' : 'donate');
              }}
            />
          ) : tab === 'rewards' ? (
            <div className="space-y-4">
              {/* 1. Minimal 7-Day Daily Check-In (Balanced to match Rương frame height) */}
              <div className="rounded-xl border border-[#32302C] bg-[#171614] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-white">Điểm danh hằng ngày</span>
                  {streak > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F59E0B]">
                      <Flame className="h-3.5 w-3.5" />
                      {streak} ngày
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 7 }, (_, idx) => {
                    const dayNum = idx + 1;
                    const activeCount = streak === 0 ? 0 : ((streak - 1) % 7) + 1;
                    const filled = checkedInToday
                      ? dayNum <= activeCount
                      : dayNum <= (streak % 7);
                    const isTodaySlot = !checkedInToday && dayNum === (streak % 7) + 1;

                    return (
                      <div
                        key={dayNum}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border py-2.5 text-center transition ${
                          filled
                            ? 'border-[#81B64C]/40 bg-[#81B64C]/12 text-[#9FD367]'
                            : isTodaySlot
                              ? 'border-[#F59E0B] bg-[#F59E0B]/12 text-white'
                              : 'border-[#2A2825] bg-[#1E1C1A] text-[#787570]'
                        }`}
                      >
                        {filled ? (
                          <div className="flex h-4 w-4 items-center justify-center rounded-full bg-[#81B64C]/25">
                            <Check className="h-3 w-3 stroke-[2.75] text-[#9FD367]" />
                          </div>
                        ) : (
                          <GemCrystalIcon className={`h-4 w-4 ${isTodaySlot ? '' : 'opacity-55'}`} />
                        )}
                        <span className="font-mono text-[10px] font-bold">
                          {filled ? `N${dayNum}` : '+1'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {checkedInToday ? (
                  <div
                    data-testid="claim-daily-gem-btn"
                    className="mt-3.5 flex h-10 items-center justify-between rounded-xl border border-[#81B64C]/25 bg-[#81B64C]/10 px-3.5 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#9FD367]">
                      <Check className="h-3.5 w-3.5" />
                      Đã nhận +1 Gem hôm nay
                    </span>
                    <span className="text-[11px] text-[#8E8C88]">Làm mới 00:00</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="claim-daily-gem-btn"
                    disabled={busyAction === 'checkin'}
                    onClick={() => void handleDailyCheckinClick()}
                    className="mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#81B64C] px-4 text-xs font-extrabold text-[#131D0C] shadow transition hover:bg-[#8FC657] disabled:opacity-60"
                  >
                    {busyAction === 'checkin' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Đang nhận...</span>
                      </>
                    ) : (
                      <span>Điểm danh nhận +1 Gem</span>
                    )}
                  </button>
                )}
              </div>

              {/* 2. Clean 2-Row Milestone Quests */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#8E8C88]">Nhiệm vụ nhận Gem</div>

                <div className="divide-y divide-[#2B2926] rounded-xl border border-[#32302C] bg-[#171614]">
                  {/* Row A: Học Vượt Ải */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#252320] text-[#56B4E9]">
                        <GraduationCap className="h-[18px] w-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          Hoàn tất Học Vượt Ải
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8E8C88]">
                          <span className="font-mono">
                            {campaign.completedTiles}/{campaign.totalTiles} ải
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#EBEBEB]">
                            +5 <GemCrystalIcon className="h-3 w-3" />
                          </span>
                        </div>
                      </div>
                    </div>

                    {campaign.claimed ? (
                      <span className="shrink-0 text-xs font-bold text-[#9FD367]">Đã nhận</span>
                    ) : campaign.eligible ? (
                      <button
                        type="button"
                        disabled={busyAction === 'campaign_full'}
                        onClick={() => void handleClaimMilestoneClick('campaign_full')}
                        className="shrink-0 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657]"
                      >
                        Nhận +5
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToLearn();
                        }}
                        className="shrink-0 rounded-lg border border-[#36332F] bg-[#252320] px-2.5 py-1.5 text-xs font-bold text-[#CFCBC4] transition hover:border-[#4E4A44] hover:text-white"
                      >
                        Vào học
                      </button>
                    )}
                  </div>

                  {/* Row B: Boss Luffy */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src="/assets/bosses/luffy/luffy-split-avatar.png"
                        alt="Boss Luffy"
                        className="h-11 w-11 shrink-0 object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          Đánh thắng Boss Luffy
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8E8C88]">
                          <span>Thưởng 1 lần</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#EBEBEB]">
                            +5 <GemCrystalIcon className="h-3 w-3" />
                          </span>
                        </div>
                      </div>
                    </div>

                    {luffyMile.claimed ? (
                      <span className="shrink-0 text-xs font-bold text-[#9FD367]">Đã nhận</span>
                    ) : luffyMile.eligible ? (
                      <button
                        type="button"
                        disabled={busyAction === 'luffy_win'}
                        onClick={() => void handleClaimMilestoneClick('luffy_win')}
                        className="shrink-0 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657]"
                      >
                        Nhận +5
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToBossLuffy();
                        }}
                        className="shrink-0 rounded-lg border border-[#36332F] bg-[#252320] px-2.5 py-1.5 text-xs font-bold text-[#CFCBC4] transition hover:border-[#4E4A44] hover:text-white"
                      >
                        Khiêu chiến
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : !isAccountSecured ? (
            /* Guest -> Password Protection Gate */
            <form
              data-testid="guest-upgrade-before-donate-form"
              onSubmit={(e) => void handleSecureGuestSubmit(e)}
              className="space-y-3.5 rounded-xl border border-[#383531] bg-[#171614] p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F59E0B]/15 text-[#FBBF24]">
                  <Lock className="h-[18px] w-[18px]" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Lưu tài khoản trước khi dùng ví Gem
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#9E9B95]">
                    Đặt nhanh Tên đăng nhập và Mật khẩu để lưu Gem & giọng đọc vĩnh viễn trên mọi thiết bị.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#CFCBC4]">
                    Tên đăng nhập
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={guestUsername}
                    onChange={(e) => setGuestUsername(e.target.value)}
                    placeholder="vd: kythuduckchess"
                    className="w-full rounded-lg border border-[#34312D] bg-[#121110] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#CFCBC4]">
                    Mật khẩu (tối thiểu 6 ký tự)
                  </label>
                  <div className="relative">
                    <input
                      type={showGuestPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={guestPassword}
                      onChange={(e) => setGuestPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      className="w-full rounded-lg border border-[#34312D] bg-[#121110] py-2 pl-3 pr-9 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGuestPwd((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E8C88] hover:text-white"
                    >
                      {showGuestPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction === 'upgrade'}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#81B64C] px-4 py-2.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657] disabled:opacity-50"
              >
                {busyAction === 'upgrade' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Lưu Tài Khoản</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Clean SePay Donate Panel */
            <div data-testid="sepay-donate-panel" className="space-y-3">
              <div className="rounded-xl border border-[#32302C] bg-[#171614] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">Ủng hộ duy trì máy chủ</span>
                  <span className="font-mono text-[11px] font-bold text-[#9FD367]">
                    1.000đ = +1 Gem
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1.5">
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
                        className={`flex flex-col items-center rounded-lg border py-2 text-center transition ${
                          active
                            ? 'border-[#81B64C] bg-[#81B64C]/15 text-white'
                            : 'border-[#2D2B27] bg-[#1E1C1A] text-[#A7A6A2] hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-white">
                          +{gems} <GemCrystalIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] text-[#8E8C88]">
                          {(amt / 1000).toFixed(0)}k
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customVndText}
                      onChange={(e) => setCustomVndText(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Số tiền VNĐ (tối thiểu 10000)"
                      className="w-full rounded-lg border border-[#34312D] bg-[#121110] py-2 pl-3 pr-11 font-mono text-xs font-bold text-white focus:border-[#81B64C] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-[#8E8C88]">
                      VNĐ
                    </span>
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#32302C] bg-[#22201D] px-3 py-2 font-mono text-xs font-extrabold tabular-nums text-white">
                    <span>+{isCustomBelowMin ? 0 : previewDonateGems}</span>
                    <GemCrystalIcon className="h-3.5 w-3.5 shrink-0" />
                  </div>
                </div>
                {isCustomBelowMin && (
                  <p className="mt-1 text-[10.5px] font-semibold text-[#FCA5A5]">
                    Tối thiểu 10.000đ (+10 Gems).
                  </p>
                )}
              </div>

              {donateCfg?.configured ? (
                <div className="rounded-xl border border-[#32302C] bg-[#171614] p-3.5">
                  <div className="flex flex-col items-center gap-3.5 sm:flex-row sm:items-start">
                    <div className="shrink-0 rounded-xl bg-white p-1.5 shadow">
                      <img
                        src={qrUrl}
                        alt="Mã VietQR SePay"
                        className="h-36 w-36 object-contain"
                      />
                    </div>

                    <div className="w-full flex-1 space-y-2 text-xs">
                      <div className="rounded-lg border border-[#2C2A27] bg-[#1E1C1A] px-3 py-2">
                        <div className="text-[10px] text-[#8E8C88]">Ngân hàng & Số TK</div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-white">
                            {donateCfg.bankCode} · {donateCfg.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('acc', donateCfg.accountNumber)}
                            className="inline-flex items-center gap-1 rounded bg-[#2C2A26] px-2 py-0.5 text-[10px] font-bold text-[#EBEBEB] hover:bg-[#3A3732]"
                          >
                            {copiedField === 'acc' ? (
                              <Check className="h-3 w-3 text-[#81B64C]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Chép
                          </button>
                        </div>
                        {donateCfg.accountHolder && (
                          <div className="mt-0.5 text-[10.5px] text-[#9E9B95]">
                            {donateCfg.accountHolder}
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2">
                        <div className="text-[10px] font-bold text-[#FBBF24]">
                          Nội dung chuyển khoản (giữ nguyên)
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-extrabold text-white">
                            {donateCfg.transferMemo}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('memo', donateCfg.transferMemo)}
                            className="inline-flex items-center gap-1 rounded bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-bold text-[#FDE68A] hover:bg-[#F59E0B]/30"
                          >
                            {copiedField === 'memo' ? (
                              <Check className="h-3 w-3 text-[#81B64C]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Chép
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
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#34312D] bg-[#24221F] px-3 py-2 text-[11px] font-bold text-[#CFCBC4] transition hover:text-white"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            busyAction === 'refresh_donate' ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Kiểm tra giao dịch ngay</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#36332F] bg-[#171614] p-4 text-center">
                  <Trophy className="mx-auto h-6 w-6 text-[#9E9B95]" />
                  <div className="mt-1.5 text-xs font-bold text-white">
                    Cổng QR đang tạm bảo trì
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
