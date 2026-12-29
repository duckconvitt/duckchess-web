import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, LogIn, UserCheck, UserPlus } from 'lucide-react';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { InteractiveBoard } from '@/components/InteractiveBoard';
import { LegalTermsModal } from '@/components/LegalTermsModal';
import { useApp } from '@/state/AppContext';

const SHOWCASE_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5';
const INPUT_CLS =
  'w-full rounded-xl border border-slate-400/[0.18] bg-[#0E121B] px-3.5 py-2.5 text-sm text-[#F1F5F9] placeholder:text-slate-500 transition duration-150 focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25';

type PendingConsentAction = 'register' | 'quick' | 'guest' | null;

export const AuthView: React.FC = () => {
  const { authLoading, loginWithPassword, registerWithPassword, loginWithProvider, registerQuickAccount } = useApp();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [showQuickForm, setShowQuickForm] = useState(false);

  // Mandatory Vietnamese legal consent checkboxes — UNTICKED BY DEFAULT
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalInitialDoc, setLegalInitialDoc] = useState<'terms' | 'privacy'>('terms');
  const [pendingAction, setPendingAction] = useState<PendingConsentAction>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openLegalDoc = (doc: 'terms' | 'privacy') => {
    setPendingAction(null);
    setLegalInitialDoc(doc);
    setLegalModalOpen(true);
  };

  const executeRegister = async (consent: { acceptTerms: boolean; acceptPrivacy: boolean }) => {
    const cleanUser = regUsername.trim();
    try {
      await registerWithPassword({
        username: cleanUser,
        displayName: regDisplayName.trim() || cleanUser,
        password: regPassword,
        acceptTerms: consent.acceptTerms,
        acceptPrivacy: consent.acceptPrivacy,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    }
  };

  const executeQuick = async (consent: { acceptTerms: boolean; acceptPrivacy: boolean }) => {
    try {
      await registerQuickAccount(quickName, consent);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo tài khoản nhanh.');
    }
  };

  const executeGuest = async (consent: { acceptTerms: boolean; acceptPrivacy: boolean }) => {
    try {
      await loginWithProvider('guest', consent);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể vào chế độ khách lúc này.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setErrorMsg(null);
    if (!identifier.trim() || !loginPassword) {
      setErrorMsg('Vui lòng nhập đầy đủ Username / Mã ID và Mật khẩu.');
      return;
    }
    try {
      await loginWithPassword({ identifier: identifier.trim(), password: loginPassword, acceptTerms, acceptPrivacy });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập thất bại. Vui lòng thử lại.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setErrorMsg(null);
    const cleanUser = regUsername.trim();
    if (cleanUser.length < 3 || cleanUser.length > 24) {
      setErrorMsg('Tên đăng nhập (Username) cần từ 3 đến 24 ký tự.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (!acceptTerms || !acceptPrivacy) {
      setPendingAction('register');
      setLegalInitialDoc('terms');
      setLegalModalOpen(true);
      return;
    }
    await executeRegister({ acceptTerms: true, acceptPrivacy: true });
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setErrorMsg(null);
    if (!acceptTerms || !acceptPrivacy) {
      setPendingAction('quick');
      setLegalInitialDoc('terms');
      setLegalModalOpen(true);
      return;
    }
    await executeQuick({ acceptTerms: true, acceptPrivacy: true });
  };

  const handleGuestClick = async () => {
    if (authLoading) return;
    setErrorMsg(null);
    if (!acceptTerms || !acceptPrivacy) {
      setPendingAction('guest');
      setLegalInitialDoc('terms');
      setLegalModalOpen(true);
      return;
    }
    await executeGuest({ acceptTerms: true, acceptPrivacy: true });
  };

  const handleModalClose = () => {
    setLegalModalOpen(false);
    setPendingAction(null);
  };

  const handleModalAcceptBoth = () => {
    const actionToRun = pendingAction;
    setAcceptTerms(true);
    setAcceptPrivacy(true);
    setErrorMsg(null);
    setPendingAction(null);
    if (actionToRun === 'register') {
      void executeRegister({ acceptTerms: true, acceptPrivacy: true });
    } else if (actionToRun === 'quick') {
      void executeQuick({ acceptTerms: true, acceptPrivacy: true });
    } else if (actionToRun === 'guest') {
      void executeGuest({ acceptTerms: true, acceptPrivacy: true });
    }
  };

  const getTabClassName = (isActive: boolean) =>
    `flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs sm:text-sm font-extrabold transition duration-150 ${
      isActive
        ? 'bg-gradient-to-b from-[#253047] to-[#1B2335] text-white ring-1 ring-[#81B64C]/65 shadow-[0_4px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]'
        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
    }`;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0D1017] px-4 py-6 text-slate-100">
      {/* Pro Max Esports Chess Academy Radial Glow Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 14%, rgba(129, 182, 76, 0.13), transparent 44%), radial-gradient(circle at 85% 18%, rgba(139, 92, 246, 0.14), transparent 42%), radial-gradient(circle at 50% 96%, rgba(245, 158, 11, 0.07), transparent 46%)',
        }}
      />

      <div className="relative z-10 grid w-full max-w-7xl items-center gap-8 lg:grid-cols-12">
        {/* Left: Live Board Showcase */}
        <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:items-center">
          <div className="mb-3 flex w-full max-w-[655px] items-center justify-between rounded-xl border border-slate-400/[0.15] bg-[#171C28]/90 px-3.5 py-2 text-xs font-semibold text-slate-300 shadow-lg backdrop-blur-sm">
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-6 rounded-md border border-slate-400/25 bg-[#0E121B] p-0.5 shadow-inner">
                <ChessPieceSvg color="b" type="k" className="h-full w-full" />
              </div>
              <span className="font-bold text-slate-200">
                Bot Gia Sư DuckChess · <span className="font-display tabular-nums text-slate-300">1200 Elo</span>
              </span>
            </div>
            <span className="rounded-md border border-[#81B64C]/30 bg-[#81B64C]/15 px-2 py-0.5 font-display text-[11px] font-bold tracking-wide text-[#A7DC74]">
              Italian Game
            </span>
          </div>

          <div className="flex items-stretch gap-2.5">
            <EvalBar evalCp={45} className="h-[540px] xl:h-[600px]" />
            <InteractiveBoard
              fen={SHOWCASE_FEN}
              interactive={false}
              lastMoveUci="f1c4"
              arrowUci="c1g5"
              useViewportSizing={false}
              sizeClassName="w-[540px] xl:w-[600px]"
            />
          </div>

          <div className="mt-3 flex w-full max-w-[655px] items-center justify-between rounded-xl border border-slate-400/[0.15] bg-[#171C28]/90 px-3.5 py-2 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-sm">
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-6 rounded-md border border-slate-400/25 bg-[#0E121B] p-0.5 shadow-inner">
                <ChessPieceSvg color="w" type="k" className="h-full w-full" />
              </div>
              <span className="font-bold text-white">Bạn · Học viên DuckChess</span>
            </div>
            <span className="rounded-md border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 font-display text-[11px] font-extrabold tabular-nums text-amber-300">
              Từ 0 → 1650+ Elo
            </span>
          </div>
        </div>

        {/* Right: DuckChess Esports Chess Academy Auth Portal Card */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md">
            {/* Portal Brand Header Strip */}
            <div className="border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-4 sm:px-7 sm:py-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-slate-400/20 bg-[#0E121B]/90 p-1.5 shadow-[0_0_24px_rgba(129,182,76,0.18)]">
                  <img
                    src="/assets/icons/duckchess-logo.png"
                    alt="DuckChess"
                    className="h-10 w-10 object-contain drop-shadow"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-black tracking-tight text-white">
                      DuckChess
                    </h1>
                    <span className="rounded-full border border-[#81B64C]/35 bg-[#81B64C]/15 px-2 py-0.5 font-display text-[10px] font-extrabold uppercase tracking-wider text-[#A7DC74]">
                      Academy
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Học Viện Cờ Vua Tương Tác &amp; Phân Tích Chuyên Sâu
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {/* Unified Active Segmented Tab Bar */}
              <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-slate-400/[0.18] bg-[#0E121B] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setErrorMsg(null);
                  }}
                  className={getTabClassName(tab === 'login')}
                >
                  <LogIn className={`h-3.5 w-3.5 ${tab === 'login' ? 'text-[#9FD367]' : 'text-slate-400'}`} />
                  <span>Đăng nhập</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setErrorMsg(null);
                  }}
                  className={getTabClassName(tab === 'register')}
                >
                  <UserPlus className={`h-3.5 w-3.5 ${tab === 'register' ? 'text-[#9FD367]' : 'text-slate-400'}`} />
                  <span>Tạo tài khoản mới</span>
                </button>
              </div>

              {errorMsg && (
                <div className="mb-3.5 flex items-start gap-2.5 rounded-xl border border-rose-500/45 bg-rose-500/15 p-3 text-xs leading-relaxed text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="flex-1">
                    <span>{errorMsg}</span>
                  </div>
                </div>
              )}

              {tab === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-300">
                      Username hoặc Mã ID
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="VD: vit_ngao_nghe hoặc DC-100001"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-300">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Nhập mật khẩu tài khoản"
                        className={`${INPUT_CLS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-white"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={authLoading} className="btn-chess-primary w-full py-2.5">
                    {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                    {authLoading ? 'Đang xác thực...' : 'Đăng nhập vào DuckChess'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-300">
                        Tên đăng nhập (3–24 ký tự)
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="VD: minhquan_vn"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-300">
                        Tên hiển thị
                      </label>
                      <input
                        type="text"
                        maxLength={28}
                        value={regDisplayName}
                        onChange={(e) => setRegDisplayName(e.target.value)}
                        placeholder="VD: Minh Quân"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-300">
                      Mật khẩu (tối thiểu 6 ký tự)
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự (băm bảo mật PBKDF2 600k)"
                        className={`${INPUT_CLS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-white"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-xl border border-[#81B64C]/30 bg-[#81B64C]/10 px-3 py-2 text-[11px] leading-relaxed text-[#D8F0BE]">
                    <GameIcon name="sparkles" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9FD367]" />
                    <span>
                      Tài khoản có mật khẩu giúp bạn <strong>đăng nhập xuyên suốt điện thoại &amp; máy tính</strong>,
                      lưu trọn lịch sử đấu và kích hoạt mã giọng đọc nội bộ an toàn.
                    </span>
                  </div>
                  <button type="submit" disabled={authLoading} className="btn-chess-primary w-full py-2.5">
                    {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                    {authLoading ? 'Đang khởi tạo...' : 'Tạo tài khoản bảo mật'}
                  </button>
                </form>
              )}

              {/* Mandatory Vietnamese Legal Checkboxes */}
              <div className="mt-4 space-y-2 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-500 bg-[#171C28] accent-[#81B64C]"
                  />
                  <span>
                    Tôi đã đọc và đồng ý với{' '}
                    <button
                      type="button"
                      onClick={() => openLegalDoc('terms')}
                      className="font-bold text-[#9FD367] underline hover:text-[#B9E888]"
                    >
                      Điều khoản sử dụng dịch vụ DuckChess
                    </button>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-500 bg-[#171C28] accent-[#81B64C]"
                  />
                  <span>
                    Tôi đồng ý cho phép xử lý dữ liệu theo{' '}
                    <button
                      type="button"
                      onClick={() => openLegalDoc('privacy')}
                      className="font-bold text-amber-300 underline hover:text-amber-200"
                    >
                      Chính sách bảo vệ dữ liệu cá nhân
                    </button>
                  </span>
                </label>
              </div>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/[0.08]" />
                </div>
                <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-wider">
                  <span className="bg-[#171C28] px-2.5 text-slate-400">
                    Hoặc trải nghiệm nhanh không cần mật khẩu
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => setShowQuickForm((v) => !v)}
                  className="btn-chess-secondary py-2 text-xs"
                >
                  <GameIcon name="power-lightning" className="h-3.5 w-3.5 text-amber-400" />
                  <span>Tạo nhanh chỉ cần Tên</span>
                </button>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void handleGuestClick()}
                  className="btn-chess-secondary py-2 text-xs"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#9FD367]" />
                  <span>Khách trải nghiệm</span>
                </button>
              </div>

              {showQuickForm && (
                <form
                  onSubmit={handleQuickSubmit}
                  className="mt-2.5 flex gap-2 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-2.5"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={28}
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Nhập biệt danh (VD: Kỳ Thủ Vịt)..."
                    className="flex-1 rounded-lg border border-slate-400/[0.18] bg-[#141926] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder:text-slate-500 focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25"
                  />
                  <button type="submit" disabled={authLoading} className="btn-chess-primary px-3.5 py-1.5 text-xs">
                    Vào học
                  </button>
                </form>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-white/[0.07] pt-3 text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={() => openLegalDoc('terms')}
                  className="transition hover:text-slate-200 hover:underline"
                >
                  Điều khoản sử dụng
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => openLegalDoc('privacy')}
                  className="transition hover:text-slate-200 hover:underline"
                >
                  Chính sách bảo vệ dữ liệu cá nhân
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* White-paper Word-style Legal Consent Modal (bg-white text-neutral-900 kept 100% intact) */}
      <LegalTermsModal
        open={legalModalOpen}
        initialDoc={legalInitialDoc}
        onClose={handleModalClose}
        onAcceptBoth={handleModalAcceptBoth}
      />
    </div>
  );
};
