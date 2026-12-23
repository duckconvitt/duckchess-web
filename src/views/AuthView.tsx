import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, LogIn, UserCheck, UserPlus } from 'lucide-react';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { InteractiveBoard } from '@/components/InteractiveBoard';
import { LegalTermsModal } from '@/components/LegalTermsModal';
import { useApp } from '@/state/AppContext';

const SHOWCASE_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5';
const INPUT_CLS = 'w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3.5 py-2 text-sm text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none';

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

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#302E2B] px-4 py-6 text-[#EBEBEB]">
      <div className="grid w-full max-w-7xl items-center gap-8 lg:grid-cols-12">
        {/* Left: Live Board Showcase */}
        <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:items-center">
          <div className="mb-3 flex w-full max-w-[655px] items-center justify-between text-xs font-semibold text-[#A7A6A2]">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded border border-[#3B3936] bg-[#262421] p-0.5"><ChessPieceSvg color="b" type="k" className="h-full w-full" /></div>
              <span>Bot Gia Sư DuckChess · 1200 Elo</span>
            </div>
            <span className="font-mono text-[#81B64C]">Italian Game</span>
          </div>
          <div className="flex items-stretch gap-2.5">
            <EvalBar evalCp={45} className="h-[540px] xl:h-[600px]" />
            <InteractiveBoard fen={SHOWCASE_FEN} interactive={false} lastMoveUci="f1c4" arrowUci="c1g5" useViewportSizing={false} sizeClassName="w-[540px] xl:w-[600px]" />
          </div>
          <div className="mt-3 flex w-full max-w-[655px] items-center justify-between text-xs font-semibold text-[#EBEBEB]">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded border border-[#3B3936] bg-[#262421] p-0.5"><ChessPieceSvg color="w" type="k" className="h-full w-full" /></div>
              <span>Bạn · Học viên DuckChess</span>
            </div>
            <span className="rounded bg-[#262421] px-2 py-0.5 text-[11px] text-[#F5C563]">Từ 0 → 1650+ Elo</span>
          </div>
        </div>

        {/* Right: DuckChess Auth Card */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-5 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center gap-3.5">
              <img src="/assets/icons/duckchess-logo.png" alt="DuckChess" className="h-12 w-12 object-contain drop-shadow" />
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white">DuckChess</h1>
                <p className="text-xs text-[#A7A6A2]">Học Viện Cờ Vua Tương Tác & Phân Tích Chuyên Sâu</p>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 rounded-lg border border-[#3B3936] bg-[#21201D] p-1">
              <button type="button" onClick={() => { setTab('login'); setErrorMsg(null); }} className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs sm:text-sm font-bold transition ${tab === 'login' ? 'bg-[#3C3A37] text-white shadow' : 'text-[#A7A6A2] hover:text-white'}`}>
                <LogIn className="h-3.5 w-3.5 text-[#81B64C]" /> Đăng nhập
              </button>
              <button type="button" onClick={() => { setTab('register'); setErrorMsg(null); }} className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs sm:text-sm font-bold transition ${tab === 'register' ? 'bg-[#81B64C] text-white shadow' : 'text-[#A7A6A2] hover:text-white'}`}>
                <UserPlus className="h-3.5 w-3.5" /> Tạo tài khoản mới
              </button>
            </div>

            {errorMsg && (
              <div className="mb-3.5 flex items-start gap-2.5 rounded-lg border border-[#FA412D]/50 bg-[#FA412D]/15 p-3 text-xs leading-relaxed text-[#ff8b7e]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">
                  <span>{errorMsg}</span>
                </div>
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Username hoặc Mã ID</label>
                  <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="VD: vit_ngao_nghe hoặc DC-100001" className={INPUT_CLS} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Mật khẩu</label>
                  <div className="relative">
                    <input type={showPw ? 'text' : 'password'} value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Nhập mật khẩu tài khoản" className={`${INPUT_CLS} pr-10`} />
                    <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A7A6A2] hover:text-white">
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
              <form onSubmit={handleRegisterSubmit} className="space-y-2.5">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Tên đăng nhập (3–24 ký tự)</label>
                    <input type="text" maxLength={24} value={regUsername} onChange={(e) => setRegUsername(e.target.value)} placeholder="VD: minhquan_vn" className={INPUT_CLS} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Tên hiển thị</label>
                    <input type="text" maxLength={28} value={regDisplayName} onChange={(e) => setRegDisplayName(e.target.value)} placeholder="VD: Minh Quân" className={INPUT_CLS} />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Mật khẩu (tối thiểu 6 ký tự)</label>
                  <div className="relative">
                    <input type={showPw ? 'text' : 'password'} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Tối thiểu 6 ký tự (băm bảo mật PBKDF2 600k)" className={`${INPUT_CLS} pr-10`} />
                    <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A7A6A2] hover:text-white">
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-[#81B64C]/30 bg-[#81B64C]/10 px-3 py-2 text-[11px] leading-relaxed text-[#CFE5B9]">
                  <GameIcon name="sparkles" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#81B64C]" />
                  <span>Tài khoản có mật khẩu giúp bạn <strong>đăng nhập xuyên suốt điện thoại &amp; máy tính</strong>, lưu trọn lịch sử đấu và kích hoạt mã giọng đọc nội bộ an toàn.</span>
                </div>
                <button type="submit" disabled={authLoading} className="btn-chess-primary w-full py-2.5">
                  {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  {authLoading ? 'Đang khởi tạo...' : 'Tạo tài khoản bảo mật'}
                </button>
              </form>
            )}

            {/* Mandatory Vietnamese Legal Checkboxes */}
            <div className="mt-3.5 space-y-2 rounded-xl border border-[#3B3936] bg-[#21201D]/80 p-3 text-xs">
              <label className="flex cursor-pointer items-start gap-2.5 text-[#D4D3CF]">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-[#565352] bg-[#302E2B] accent-[#81B64C]" />
                <span>Tôi đã đọc và đồng ý với <button type="button" onClick={() => openLegalDoc('terms')} className="font-bold text-[#81B64C] underline">Điều khoản sử dụng dịch vụ DuckChess</button></span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 text-[#D4D3CF]">
                <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-[#565352] bg-[#302E2B] accent-[#81B64C]" />
                <span>Tôi đồng ý cho phép xử lý dữ liệu theo <button type="button" onClick={() => openLegalDoc('privacy')} className="font-bold text-[#F5C563] underline">Chính sách bảo vệ dữ liệu cá nhân</button></span>
              </label>
            </div>

            <div className="relative my-3.5">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-[#3B3936]" /></div>
              <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-[#262421] px-2.5 text-[#8E8C88]">Hoặc trải nghiệm nhanh không cần mật khẩu</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={authLoading} onClick={() => setShowQuickForm((v) => !v)} className="btn-chess-secondary py-2 text-xs">
                <GameIcon name="power-lightning" className="h-3.5 w-3.5 text-[#F5C563]" /> Tạo nhanh chỉ cần Tên
              </button>
              <button type="button" disabled={authLoading} onClick={() => void handleGuestClick()} className="btn-chess-secondary py-2 text-xs">
                <UserCheck className="h-3.5 w-3.5 text-[#81B64C]" /> Khách trải nghiệm
              </button>
            </div>

            {showQuickForm && (
              <form onSubmit={handleQuickSubmit} className="mt-2.5 flex gap-2 rounded-lg border border-[#3B3936] bg-[#21201D] p-2.5">
                <input type="text" autoFocus maxLength={28} value={quickName} onChange={(e) => setQuickName(e.target.value)} placeholder="Nhập biệt danh (VD: Kỳ Thủ Vịt)..." className="flex-1 rounded-md border border-[#3B3936] bg-[#302E2B] px-3 py-1.5 text-xs text-white focus:border-[#81B64C] focus:outline-none" />
                <button type="submit" disabled={authLoading} className="btn-chess-primary px-3 py-1.5 text-xs">Vào học</button>
              </form>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-[#3B3936]/70 pt-3 text-[11px] text-[#8E8C88]">
              <button type="button" onClick={() => openLegalDoc('terms')} className="hover:text-[#EBEBEB] hover:underline">Điều khoản sử dụng</button>
              <span>•</span>
              <button type="button" onClick={() => openLegalDoc('privacy')} className="hover:text-[#EBEBEB] hover:underline">Chính sách bảo vệ dữ liệu cá nhân</button>
            </div>
          </div>
        </div>
      </div>

      <LegalTermsModal
        open={legalModalOpen}
        initialDoc={legalInitialDoc}
        onClose={handleModalClose}
        onAcceptBoth={handleModalAcceptBoth}
      />
    </div>
  );
};
