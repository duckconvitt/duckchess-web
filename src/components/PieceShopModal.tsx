import React, { useEffect, useState } from 'react';
import type { PieceSymbol } from 'chess.js';
import { Check, Eye, EyeOff, Loader2, Plus, ShieldCheck, X } from 'lucide-react';
import {
  ChessPieceSvg,
  PieceThemeBadge,
  preloadImagePieceTheme,
} from '@/components/ChessPieces';
import { GemCrystalIcon } from '@/components/GemHubModal';
import { PIECE_THEMES } from '@/shared/constants';
import type {
  GemWalletStatus,
  PieceThemeId,
  PieceThemePurchaseResult,
  ShopPieceThemeId,
  UserProfile,
} from '@/shared/types';
import { playPieceSpawnCascadeSound } from '@/utils/chessSounds';

const SHOP_THEME_IDS: ShopPieceThemeId[] = ['sweet', 'wizard'];
const PREVIEW_PIECE_TYPES: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export const PieceShopModal: React.FC<{
  open: boolean;
  user: UserProfile;
  status: GemWalletStatus | null;
  activePieceTheme: PieceThemeId;
  isPieceThemeOwned: (themeId: PieceThemeId) => boolean;
  onSelectPieceTheme: (themeId: PieceThemeId) => void;
  onBuyPieceTheme: (themeId: ShopPieceThemeId) => Promise<PieceThemePurchaseResult>;
  onRefreshStatus: () => Promise<GemWalletStatus | null>;
  onUpgradeGuestAccount: (params: {
    username: string;
    newPassword: string;
    displayName?: string;
  }) => Promise<string>;
  onOpenGemRewards: () => void;
  onOpenGemDonate: () => void;
  onClose: () => void;
}> = ({
  open,
  user,
  status,
  activePieceTheme,
  isPieceThemeOwned,
  onSelectPieceTheme,
  onBuyPieceTheme,
  onRefreshStatus,
  onUpgradeGuestAccount,
  onOpenGemRewards,
  onOpenGemDonate,
  onClose,
}) => {
  const [confirmThemeId, setConfirmThemeId] = useState<ShopPieceThemeId | null>(null);
  const [buyingThemeId, setBuyingThemeId] = useState<ShopPieceThemeId | null>(null);
  const [previewSpawnAnim, setPreviewSpawnAnim] = useState<{
    themeId: ShopPieceThemeId;
    key: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    textVi: string;
    showGemShortcuts?: boolean;
  } | null>(null);
  const [showGuestProtect, setShowGuestProtect] = useState<boolean>(false);
  const [guestUsername, setGuestUsername] = useState<string>(user.username ?? '');
  const [guestPassword, setGuestPassword] = useState<string>('');
  const [showPwd, setShowPwd] = useState<boolean>(false);
  const [upgradingGuest, setUpgradingGuest] = useState<boolean>(false);

  const isAccountSecured = Boolean(
    status?.accountSecured ||
      user.hasPassword ||
      user.provider === 'password' ||
      user.provider === 'google',
  );

  useEffect(() => {
    if (!open) return;
    setConfirmThemeId(null);
    setBuyingThemeId(null);
    setFeedback(null);
    setShowGuestProtect(false);
    setGuestUsername(user.username ?? '');
    setGuestPassword('');
    preloadImagePieceTheme('sweet');
    preloadImagePieceTheme('wizard');
    void onRefreshStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const balance = status?.balance ?? 0;

  const handleInitiatePurchase = (themeId: ShopPieceThemeId) => {
    if (buyingThemeId) return;
    const price = PIECE_THEMES[themeId].shopPriceGems ?? 10;
    if (!isAccountSecured) {
      setConfirmThemeId(null);
      setShowGuestProtect(true);
      setFeedback({
        ok: false,
        textVi: 'Vui lòng đặt Tên đăng nhập & Mật khẩu bên dưới để bảo vệ giao diện sau khi mua.',
      });
      return;
    }
    if (balance < price) {
      setConfirmThemeId(null);
      setFeedback({
        ok: false,
        textVi: `Bạn đang có ${balance}/${price} Gems — cần thêm ${price - balance} Gems để mua bộ ${PIECE_THEMES[themeId].labelVi}.`,
        showGemShortcuts: true,
      });
      return;
    }
    setFeedback(null);
    setShowGuestProtect(false);
    setConfirmThemeId(themeId);
  };

  const triggerCardPreviewCascade = (themeId: ShopPieceThemeId) => {
    setPreviewSpawnAnim((prev) => ({ themeId, key: (prev?.key ?? 0) + 1 }));
    // 12 pieces on 6x2 mini board: diagonal wave col + (1 - row)*0.72
    const impacts: number[] = [];
    for (let rowIdx = 0; rowIdx < 2; rowIdx += 1) {
      for (let colIdx = 0; colIdx < 6; colIdx += 1) {
        const delayMs = Math.round((colIdx + (1 - rowIdx) * 0.72) * 58);
        impacts.push((delayMs + 95) / 1000);
      }
    }
    playPieceSpawnCascadeSound(impacts, themeId);
  };

  const handleConfirmPurchase = async (themeId: ShopPieceThemeId) => {
    if (buyingThemeId) return;
    setBuyingThemeId(themeId);
    setFeedback(null);
    try {
      const res = await onBuyPieceTheme(themeId);
      setConfirmThemeId(null);
      setFeedback({ ok: true, textVi: res.messageVi });
      triggerCardPreviewCascade(themeId);
    } catch (err) {
      setFeedback({
        ok: false,
        textVi: err instanceof Error ? err.message : 'Không thể mua giao diện lúc này.',
      });
    } finally {
      setBuyingThemeId(null);
    }
  };

  const handleSaveGuestProtection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (upgradingGuest) return;
    setUpgradingGuest(true);
    setFeedback(null);
    try {
      const msg = await onUpgradeGuestAccount({
        username: guestUsername.trim(),
        newPassword: guestPassword,
      });
      setShowGuestProtect(false);
      setGuestPassword('');
      setFeedback({ ok: true, textVi: msg });
    } catch (err) {
      setFeedback({
        ok: false,
        textVi: err instanceof Error ? err.message : 'Không thể lưu tài khoản lúc này.',
      });
    } finally {
      setUpgradingGuest(false);
    }
  };

  return (
    <div
      data-testid="piece-shop-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <div className="relative w-full max-w-[700px] overflow-hidden rounded-2xl border border-[#2F2D29] bg-[#181715] text-[#F3EFEA] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Clean Minimal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#262420] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/icons/shop-store.png"
              alt=""
              aria-hidden="true"
              className="h-6 w-6 shrink-0 object-contain select-none"
            />
            <h2 className="text-[15px] font-extrabold tracking-tight text-white">
              Cửa Hàng Quân Cờ
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#34312C] bg-[#211F1C] py-1 pl-2.5 pr-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGemRewards();
                }}
                title="Điểm danh nhận Gem"
                className="inline-flex items-center gap-1.5"
              >
                <GemCrystalIcon className="h-4 w-4" />
                <span
                  data-testid="piece-shop-gem-balance"
                  className="font-mono text-xs font-extrabold tabular-nums text-white"
                >
                  {balance.toLocaleString('vi-VN')}
                </span>
              </button>
              <button
                type="button"
                data-testid="piece-shop-topup-btn"
                onClick={() => {
                  onClose();
                  onOpenGemDonate();
                }}
                title="Ủng hộ nhận thêm Gem"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#81B64C] text-[#141E0D] transition hover:bg-[#91C859]"
              >
                <Plus className="h-3 w-3 stroke-[3]" />
              </button>
            </div>

            <button
              type="button"
              data-testid="piece-shop-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa hàng"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9E9B95] transition hover:bg-[#252320] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2-Card Minimalist Grid */}
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5">
          {SHOP_THEME_IDS.map((themeId) => {
            const spec = PIECE_THEMES[themeId];
            const price = spec.shopPriceGems ?? 10;
            const owned = isPieceThemeOwned(themeId);
            const equipped = owned && activePieceTheme === themeId;
            const isConfirming = confirmThemeId === themeId && !owned;
            const isBuying = buyingThemeId === themeId;
            const lightSq = spec.showcaseLightHex ?? '#EEEED2';
            const darkSq = spec.showcaseDarkHex ?? '#769656';

            return (
              <div
                key={themeId}
                data-testid={`shop-card-${themeId}`}
                className={`flex flex-col justify-between gap-3.5 rounded-xl border p-4 transition ${
                  equipped
                    ? 'border-[#81B64C]/70 bg-[#1F211B]'
                    : 'border-[#2C2A26] bg-[#1E1C19] hover:border-[#3A3731]'
                }`}
              >
                {/* Card Top: Official Badge + Name + Price/Owned Pill */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PieceThemeBadge
                      themeId={themeId}
                      boxClassName="h-10 w-10 rounded-xl"
                      pieceClassName="h-7 w-7"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-white">
                        {spec.labelVi}
                      </div>
                      <div className="truncate text-[11.5px] text-[#9E9B95]">
                        {spec.subtitleVi}
                      </div>
                    </div>
                  </div>

                  {owned ? (
                    <span className="shrink-0 rounded-full bg-[#81B64C]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#A7DC74]">
                      Đã mở
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#34312C] bg-[#151412] px-2.5 py-1 font-mono text-xs font-extrabold text-white">
                      <GemCrystalIcon className="h-3.5 w-3.5" />
                      <span>{price}</span>
                    </span>
                  )}
                </div>

                {/* Card Center: Full 12-Piece (6 White + 6 Black) 6x2 Mini Chessboard */}
                <div
                  data-testid={`shop-preview-board-${themeId}`}
                  className="grid grid-cols-6 overflow-hidden rounded-lg border border-black/35 shadow-inner"
                >
                  {(['w', 'b'] as const).map((color, rowIdx) =>
                    PREVIEW_PIECE_TYPES.map((type, colIdx) => {
                      const isLight = (rowIdx + colIdx) % 2 === 0;
                      const isCascading = previewSpawnAnim?.themeId === themeId;
                      const pieceDelayMs = Math.round((colIdx + (1 - rowIdx) * 0.72) * 58);
                      return (
                        <div
                          key={`${color}${type}-${isCascading ? previewSpawnAnim.key : 0}`}
                          style={{ backgroundColor: isLight ? lightSq : darkSq }}
                          className="flex aspect-square items-center justify-center p-0.5"
                        >
                          <div
                            style={
                              isCascading
                                ? { animationDelay: `${pieceDelayMs}ms` }
                                : undefined
                            }
                            className={`flex h-full w-full items-center justify-center ${
                              isCascading ? 'animate-ct-shop-piece-spawn' : ''
                            }`}
                          >
                            <ChessPieceSvg
                              color={color}
                              type={type}
                              themeOverride={themeId}
                              className="h-[88%] w-[88%]"
                            />
                          </div>
                        </div>
                      );
                    }),
                  )}
                </div>

                {/* Card Bottom: Single Clean Action Slot */}
                <div className="flex min-h-[42px] items-center gap-2">
                  {equipped ? (
                    <button
                      type="button"
                      disabled
                      data-testid={`shop-equipped-btn-${themeId}`}
                      className="inline-flex h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#81B64C]/40 bg-[#81B64C]/15 px-3 text-xs font-extrabold text-[#B6E685]"
                    >
                      <Check className="h-4 w-4" />
                      <span>Đang sử dụng</span>
                    </button>
                  ) : owned ? (
                    <button
                      type="button"
                      data-testid={`shop-equip-btn-${themeId}`}
                      onClick={() => {
                        onSelectPieceTheme(themeId);
                        triggerCardPreviewCascade(themeId);
                      }}
                      className="inline-flex h-[42px] w-full items-center justify-center rounded-xl border border-[#3B3833] bg-[#272521] px-3 text-xs font-extrabold text-white transition hover:border-[#81B64C] hover:bg-[#2F2D28]"
                    >
                      Trang bị ngay
                    </button>
                  ) : isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isBuying}
                        data-testid={`shop-confirm-buy-btn-${themeId}`}
                        onClick={() => void handleConfirmPurchase(themeId)}
                        className="inline-flex h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#81B64C] px-3 text-xs font-extrabold text-[#141E0D] transition hover:bg-[#91C859] disabled:opacity-60"
                      >
                        {isBuying ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <span>Xác nhận · {price}</span>
                            <GemCrystalIcon className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBuying}
                        data-testid={`shop-cancel-buy-btn-${themeId}`}
                        onClick={() => setConfirmThemeId(null)}
                        className="inline-flex h-[42px] items-center justify-center rounded-xl border border-[#383530] bg-[#262420] px-3 text-xs font-bold text-[#CFCBC4] transition hover:text-white"
                      >
                        Huỷ
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid={`shop-buy-btn-${themeId}`}
                      onClick={() => handleInitiatePurchase(themeId)}
                      className="inline-flex h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#81B64C] px-3 text-xs font-extrabold text-[#141E0D] shadow-sm transition hover:bg-[#91C859] active:scale-[0.99]"
                    >
                      <span>Mua giao diện · {price}</span>
                      <GemCrystalIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* On-Demand Feedback / Low-Gem Shortcut / Guest Protection (Zero clutter when idle) */}
        {(feedback || showGuestProtect) && (
          <div className="space-y-3 border-t border-[#262420] bg-[#151412] px-4 py-3.5 sm:px-5">
            {feedback && (
              <div
                data-testid="piece-shop-feedback"
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  feedback.ok
                    ? 'border-[#81B64C]/40 bg-[#81B64C]/10 text-[#C8EE9E]'
                    : 'border-[#E5B869]/35 bg-[#241E15] text-[#F5D99E]'
                }`}
              >
                <span>{feedback.textVi}</span>
                {feedback.showGemShortcuts && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenGemRewards();
                      }}
                      className="rounded-lg border border-[#3E3A33] bg-[#22201C] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#81B64C]"
                    >
                      Điểm danh +1 Gem
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenGemDonate();
                      }}
                      className="rounded-lg bg-[#81B64C] px-2.5 py-1 text-[11px] font-extrabold text-[#141E0D] hover:bg-[#91C859]"
                    >
                      Ủng hộ nhận Gem
                    </button>
                  </div>
                )}
              </div>
            )}

            {showGuestProtect && !isAccountSecured && (
              <form
                onSubmit={(e) => void handleSaveGuestProtection(e)}
                className="flex flex-col gap-2 rounded-xl border border-[#32302B] bg-[#1C1B18] p-3 sm:flex-row sm:items-center"
              >
                <div className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#9FD367]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Lưu tài khoản:</span>
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={guestUsername}
                  onChange={(e) => setGuestUsername(e.target.value)}
                  placeholder="Tên đăng nhập"
                  className="min-w-0 flex-1 rounded-lg border border-[#34312C] bg-[#141311] px-2.5 py-1.5 text-xs text-white placeholder-[#74716B] focus:border-[#81B64C] focus:outline-none"
                />
                <div className="relative min-w-0 flex-1">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={guestPassword}
                    onChange={(e) => setGuestPassword(e.target.value)}
                    placeholder="Mật khẩu (≥ 6 ký tự)"
                    className="w-full rounded-lg border border-[#34312C] bg-[#141311] py-1.5 pl-2.5 pr-8 text-xs text-white placeholder-[#74716B] focus:border-[#81B64C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E8C88] hover:text-white"
                  >
                    {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={upgradingGuest}
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#141E0D] hover:bg-[#91C859] disabled:opacity-60"
                >
                  {upgradingGuest ? 'Đang lưu...' : 'Lưu'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
