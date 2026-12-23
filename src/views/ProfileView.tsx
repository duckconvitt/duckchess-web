import React, { useCallback, useEffect, useState } from 'react';
import {
  Check, CheckCircle2, Copy, Edit3, KeyRound, Loader2, LogOut, RefreshCw,
  Search, Send, UserCheck, UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import { GameIcon, SideColorChip, VietnamFlagBadge } from '@/components/GameIcon';
import {
  apiFetchFriendsOverview, apiFetchMatchHistory, apiRespondFriendRequest,
  apiSearchUsersForFriend, apiSendFriendRequest,
} from '@/services/duckchessApi';
import { getTierByElo } from '@/shared/constants';
import type { FriendshipOverview, FriendUserSummary, MatchHistoryRecord } from '@/shared/types';
import { useApp } from '@/state/AppContext';

export interface ProfileViewProps {
  onReviewMatchPgn: (pgn: string, playerSide: 'w' | 'b') => void;
}

const formatViDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Hôm nay' : `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
};

const formatScoreLines = (result: string): [string, string] => {
  const clean = result.replace(/\s+/g, '');
  if (clean === '1-0') return ['1', '0'];
  if (clean === '0-1') return ['0', '1'];
  if (clean === '1/2-1/2' || clean === '½-½') return ['½', '½'];
  return [result || '—', ''];
};

export const ProfileView: React.FC<ProfileViewProps> = ({ onReviewMatchPgn }) => {
  const { user, updateAccountMeta, changeAccountPassword, revokeOtherSessions, matchHistoryVersion } = useApp();
  const [subTab, setSubTab] = useState<'overview' | 'friends'>('overview');
  const [copiedId, setCopiedId] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityMsg, setSecurityMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editForm, setEditForm] = useState({
    displayName: '',
    username: '',
    bio: '',
    currentPassword: '',
  });
  const [savingMeta, setSavingMeta] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [matches, setMatches] = useState<MatchHistoryRecord[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const [overview, setOverview] = useState<FriendshipOverview>({ friends: [], incoming: [], outgoing: [] });
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [friendQuery, setFriendQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendUserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadMatches = useCallback(async () => {
    if (!user) return;
    setMatchesLoading(true); setMatchesError(null);
    try { setMatches(await apiFetchMatchHistory(user.id)); }
    catch (err) { setMatchesError(err instanceof Error ? err.message : 'Không thể tải lịch sử ván đấu.'); }
    finally { setMatchesLoading(false); }
  }, [user]);

  const loadFriends = useCallback(async () => {
    setFriendsLoading(true);
    try { setOverview(await apiFetchFriendsOverview()); } finally { setFriendsLoading(false); }
  }, []);

  useEffect(() => { void loadMatches(); }, [loadMatches, matchHistoryVersion]);
  useEffect(() => { void loadFriends(); }, [loadFriends]);
  useEffect(() => {
    if (!editOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setEditOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editOpen]);

  if (!user) return null;

  const tierInfo = getTierByElo(user.eloRating);
  const wins = matches.filter((m) => m.outcome === 'win').length;
  const draws = matches.filter((m) => m.outcome === 'draw').length;
  const losses = matches.filter((m) => m.outcome === 'loss').length;
  const winRate = matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  const todayUtc = new Date().toISOString().slice(0, 10);
  const dailyQ =
    user.dailyQuestProgress?.dateUtc === todayUtc
      ? user.dailyQuestProgress
      : { dateUtc: todayUtc, puzzlesSolved: 0, gamesOrClinicsDone: 0, lessonsOrOpeningsDone: 0 };
  const dailyQuestsList = [
    {
      id: 'puzzles',
      labelVi: 'Giải 5 câu đố chiến thuật',
      current: Math.min(5, dailyQ.puzzlesSolved),
      target: 5,
    },
    {
      id: 'games',
      labelVi: 'Đấu 1 ván Bot hoặc Sửa sai ván đấu',
      current: Math.min(1, dailyQ.gamesOrClinicsDone),
      target: 1,
    },
    {
      id: 'lessons',
      labelVi: 'Học 1 bài Vượt Ải hoặc thuộc 1 Khai cuộc',
      current: Math.min(1, dailyQ.lessonsOrOpeningsDone),
      target: 1,
    },
  ];

  const handleCopyPublicCode = async () => {
    if (!user.publicCode) return;
    try { await navigator.clipboard.writeText(user.publicCode); } catch { /* ignore */ }
    setCopiedId(true); setTimeout(() => setCopiedId(false), 2000);
  };

  const openEditProfile = () => {
    setEditForm({
      displayName: user.displayName,
      username: user.username || '',
      bio: user.bio || '',
      currentPassword: '',
    });
    setEditError(null); setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMeta) return;
    setSavingMeta(true); setEditError(null);
    try {
      await updateAccountMeta({
        displayName: editForm.displayName.trim(),
        username: editForm.username.trim(),
        bio: editForm.bio.trim(),
        ...(editForm.currentPassword ? { currentPassword: editForm.currentPassword } : {}),
      });
      setEditOpen(false);
    } catch (err) { setEditError(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.'); }
    finally { setSavingMeta(false); }
  };

  const openSecurityModal = () => {
    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setSecurityMsg(null);
    setSecurityOpen(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (securityBusy) return;
    if (pwdForm.newPassword.length < 6) {
      setSecurityMsg({ ok: false, text: 'Mật khẩu mới cần tối thiểu 6 ký tự.' });
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setSecurityMsg({ ok: false, text: 'Mật khẩu xác nhận không trùng khớp.' });
      return;
    }
    setSecurityBusy(true);
    setSecurityMsg(null);
    try {
      const msg = await changeAccountPassword({
        ...(user.provider === 'password' ? { currentPassword: pwdForm.currentPassword } : {}),
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSecurityMsg({ ok: true, text: msg });
    } catch (err) {
      setSecurityMsg({ ok: false, text: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.' });
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleRevokeOtherDevices = async () => {
    if (securityBusy) return;
    setSecurityBusy(true);
    setSecurityMsg(null);
    try {
      const msg = await revokeOtherSessions(true);
      setSecurityMsg({ ok: true, text: msg });
    } catch (err) {
      setSecurityMsg({ ok: false, text: err instanceof Error ? err.message : 'Không thể thu hồi phiên đăng nhập.' });
    } finally {
      setSecurityBusy(false);
    }
  };

  const refreshSearch = async () => {
    if (friendQuery.trim()) setSearchResults(await apiSearchUsersForFriend(friendQuery.trim()).catch(() => []));
  };

  const handleSearchFriends = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = friendQuery.trim();
    if (!q || searching) return;
    setSearching(true); setFriendFeedback(null);
    try {
      const results = await apiSearchUsersForFriend(q);
      setSearchResults(results);
      if (results.length === 0) setFriendFeedback({ ok: false, text: `Không tìm thấy kỳ thủ nào khớp với "${q}".` });
    } catch (err) { setFriendFeedback({ ok: false, text: err instanceof Error ? err.message : 'Tìm kiếm thất bại.' }); }
    finally { setSearching(false); }
  };

  const handleDirectSendRequest = async (target: string) => {
    const clean = target.trim();
    if (!clean || friendBusy) return;
    setFriendBusy(true); setFriendFeedback(null);
    try {
      const res = await apiSendFriendRequest(clean);
      setOverview(res.overview); setFriendFeedback({ ok: true, text: res.messageVi });
      await refreshSearch();
    } catch (err) { setFriendFeedback({ ok: false, text: err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.' }); }
    finally { setFriendBusy(false); }
  };

  const handleRespondFriend = async (targetUserId: string, action: 'accept' | 'decline' | 'remove') => {
    if (friendBusy) return;
    setFriendBusy(true); setFriendFeedback(null);
    try {
      const res = await apiRespondFriendRequest(targetUserId, action);
      setOverview(res.overview); setFriendFeedback({ ok: true, text: res.messageVi });
      await refreshSearch();
    } catch (err) { setFriendFeedback({ ok: false, text: err instanceof Error ? err.message : 'Thao tác kết bạn thất bại.' }); }
    finally { setFriendBusy(false); }
  };

  const renderFriendsPanel = (expanded: boolean) => (
    <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#81B64C]" />
          <h3 className="text-base font-extrabold text-white">Bạn bè <span className="ml-1 text-sm text-[#A7A6A2]">{overview.friends.length}</span></h3>
        </div>
        {user.publicCode && (
          <button type="button" onClick={() => void handleCopyPublicCode()} className="rounded border border-[#3B3936] bg-[#21201D] px-2 py-1 font-mono text-[11px] font-bold text-[#F5C563] hover:border-[#F5C563]/60">
            ID: {user.publicCode}
          </button>
        )}
      </div>

      <form onSubmit={(e) => void handleSearchFriends(e)} className="space-y-2">
        <div className="flex gap-1.5">
          <input type="text" value={friendQuery} onChange={(e) => setFriendQuery(e.target.value)} placeholder="Nhập @username hoặc Mã ID (VD: DC-100001, minhquan)..." className="flex-1 rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-xs text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none" />
          <button type="submit" disabled={searching || !friendQuery.trim()} className="btn-chess-secondary px-3 py-1.5 text-xs">
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />} Tìm
          </button>
        </div>
        <button type="button" disabled={friendBusy || !friendQuery.trim()} onClick={() => void handleDirectSendRequest(friendQuery)} className="btn-chess-primary w-full py-2 text-xs">
          <Send className="h-3.5 w-3.5" /> Gửi lời mời
        </button>
      </form>

      {friendFeedback && (
        <div className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${friendFeedback.ok ? 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#b8e68b]' : 'border-[#FA412D]/40 bg-[#FA412D]/15 text-[#ff8f82]'}`}>
          {friendFeedback.text}
        </div>
      )}

      {searchResults.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-lg border border-[#3B3936] bg-[#21201D] p-2.5">
          <p className="text-[11px] font-bold uppercase text-[#8E8C88]">Kết quả tìm kiếm</p>
          {searchResults.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#262421] px-2.5 py-2 text-xs">
              <div className="min-w-0">
                <p className="truncate font-bold text-white">{u.displayName}</p>
                <p className="truncate font-mono text-[11px] text-[#A7A6A2]">@{u.username} · {u.publicCode} · <span className="text-[#F5C563]">{u.eloRating} Elo</span></p>
              </div>
              {u.relationStatus === 'friends' ? (
                <span className="shrink-0 rounded bg-[#81B64C]/20 px-2 py-1 text-[11px] font-bold text-[#81B64C]">Đã là bạn bè</span>
              ) : u.relationStatus === 'outgoing_pending' ? (
                <span className="shrink-0 rounded bg-[#3C3A37] px-2 py-1 text-[11px] font-semibold text-[#A7A6A2]">Đã gửi lời mời</span>
              ) : u.relationStatus === 'incoming_pending' ? (
                <button type="button" disabled={friendBusy} onClick={() => void handleRespondFriend(u.id, 'accept')} className="btn-chess-primary shrink-0 px-2.5 py-1 text-[11px]">Chấp nhận</button>
              ) : u.relationStatus === 'self' ? (
                <span className="shrink-0 text-[11px] text-[#8E8C88]">Là bạn</span>
              ) : (
                <button type="button" disabled={friendBusy} onClick={() => void handleDirectSendRequest(u.publicCode || u.username)} className="btn-chess-primary shrink-0 px-2.5 py-1 text-[11px]"><UserPlus className="h-3 w-3" /> Kết bạn</button>
              )}
            </div>
          ))}
        </div>
      )}

      {overview.incoming.length > 0 && (
        <div className="mt-3.5 space-y-2 rounded-lg border border-[#F5C563]/40 bg-[#F5C563]/10 p-3">
          <p className="text-xs font-extrabold text-[#F5C563]">Lời mời kết bạn đến ({overview.incoming.length})</p>
          {overview.incoming.map((req) => (
            <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#262421] p-2.5 text-xs">
              <div>
                <p className="font-bold text-white">{req.displayName}</p>
                <p className="font-mono text-[11px] text-[#A7A6A2]">@{req.username} · {req.publicCode} · {req.eloRating} Elo</p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" disabled={friendBusy} onClick={() => void handleRespondFriend(req.id, 'accept')} className="btn-chess-primary px-2.5 py-1 text-[11px]">Chấp nhận</button>
                <button type="button" disabled={friendBusy} onClick={() => void handleRespondFriend(req.id, 'decline')} className="btn-chess-secondary px-2.5 py-1 text-[11px]">Từ chối</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-[#3B3936] pt-3">
        {friendsLoading ? (
          <div className="flex items-center justify-center py-6 text-xs text-[#A7A6A2]"><Loader2 className="mr-2 h-4 w-4 animate-spin text-[#81B64C]" /> Đang tải danh sách bạn bè...</div>
        ) : overview.friends.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#8E8C88]">Chưa có bạn bè. Chia sẻ Mã ID <strong className="text-[#F5C563]">{user.publicCode}</strong> hoặc nhập @username để kết bạn!</p>
        ) : (
          <div className={expanded ? 'grid gap-2.5 sm:grid-cols-2' : 'space-y-2'}>
            {overview.friends.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2.5 rounded-lg border border-[#3B3936] bg-[#21201D] p-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold text-white" style={{ backgroundColor: f.avatarColor || '#81B64C' }}>
                    {(f.displayName || 'K').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-white">{f.displayName}</p>
                      <span className="inline-flex items-center gap-1 rounded bg-[#81B64C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9fd367]">Bạn bè</span>
                    </div>
                    <p className="truncate font-mono text-[11px] text-[#A7A6A2]">@{f.username} · {f.publicCode} · <span className="text-[#F5C563]">{f.eloRating} Elo</span></p>
                  </div>
                </div>
                <button type="button" disabled={friendBusy} onClick={() => void handleRespondFriend(f.id, 'remove')} className="shrink-0 rounded-md border border-[#3B3936] bg-[#262421] px-2 py-1 text-[11px] font-semibold text-[#A7A6A2] hover:border-[#FA412D]/60 hover:text-[#FA412D]">
                  <UserMinus className="mr-1 inline h-3 w-3" /> Hủy kết bạn
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 text-[#EBEBEB]">
      <div className="overflow-hidden rounded-xl border border-[#3B3936] bg-[#262421] shadow-xl">
        <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-start sm:p-6">
          <div className="flex items-start gap-4 sm:gap-5">
            <div className="relative flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-xl border-2 border-[#3B3936] text-3xl sm:text-4xl font-black text-white shadow-inner" style={{ backgroundColor: user.avatarColor || '#81B64C' }}>
              {(user.displayName || 'D').charAt(0).toUpperCase()}
              <img src="/assets/icons/duckchess-logo.png" alt="DuckChess" className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-full border border-[#3B3936] bg-[#21201D] p-0.5 object-contain" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white">{user.displayName}</h1>
                <VietnamFlagBadge />
                <span className="inline-flex items-center gap-1 rounded border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-0.5 text-[11px] font-bold text-[#9fd367]">Kỳ thủ DuckChess</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A7A6A2]">
                <span className="font-mono font-semibold text-[#D4D3CF]">@{user.username}</span>
                <span>•</span>
                <button type="button" onClick={() => void handleCopyPublicCode()} className="inline-flex items-center gap-1.5 rounded-md border border-[#3B3936] bg-[#21201D] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F5C563] hover:border-[#81B64C]">
                  <span>ID: {user.publicCode}</span>
                  {copiedId ? <span className="inline-flex items-center gap-0.5 text-[#81B64C]"><Check className="h-3 w-3" /> Đã sao chép!</span> : <Copy className="h-3 w-3 text-[#A7A6A2]" />}
                </button>
              </div>
              <p className="text-xs italic text-[#A7A6A2]">{user.bio || 'Chưa cập nhật trạng thái — bấm Chỉnh sửa hồ sơ'}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[#A7A6A2]">
                <span><strong className="text-[#EBEBEB]">{formatViDate(user.createdAt)}</strong> Đã tham gia</span>
                <span><strong className="text-[#EBEBEB]">{overview.friends.length}</strong> Bạn bè</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#81B64C]"><span className="h-2 w-2 rounded-full bg-[#81B64C]" /> Đang trực tuyến</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0 self-start">
            <button type="button" onClick={openSecurityModal} className="btn-chess-secondary text-xs sm:text-sm">
              <KeyRound className="h-3.5 w-3.5 text-[#F5C563]" />
              {user.provider === 'password' ? 'Bảo mật & Mật khẩu' : 'Đặt mật khẩu bảo vệ'}
            </button>
            <button type="button" onClick={openEditProfile} className="btn-chess-secondary text-xs sm:text-sm"><Edit3 className="h-3.5 w-3.5" /> Chỉnh sửa hồ sơ</button>
          </div>
        </div>

        <div className="flex gap-6 border-t border-[#3B3936] bg-[#21201D]/70 px-6">
          <button type="button" onClick={() => setSubTab('overview')} className={`border-b-2 py-3 text-xs sm:text-sm font-bold transition ${subTab === 'overview' ? 'border-[#81B64C] text-white' : 'border-transparent text-[#A7A6A2] hover:text-white'}`}>Tổng quan & Ván đấu</button>
          <button type="button" onClick={() => setSubTab('friends')} className={`flex items-center gap-2 border-b-2 py-3 text-xs sm:text-sm font-bold transition ${subTab === 'friends' ? 'border-[#81B64C] text-white' : 'border-transparent text-[#A7A6A2] hover:text-white'}`}>
            <span>Bạn bè & Kết bạn (ID / Username)</span>
            {overview.incoming.length > 0 && <span className="rounded-full bg-[#FA412D] px-1.5 py-0.5 text-[10px] font-extrabold text-white">{overview.incoming.length}</span>}
          </button>
        </div>
      </div>

      {securityOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setSecurityOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-xl border border-[#3B3936] bg-[#262421] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#3B3936] pb-2.5">
              <h3 className="text-base font-extrabold text-white">
                {user.provider === 'password' ? 'Bảo mật tài khoản & Phiên đăng nhập' : 'Đặt mật khẩu bảo vệ tài khoản'}
              </h3>
              <button type="button" onClick={() => setSecurityOpen(false)} className="text-[#A7A6A2] hover:text-white"><X className="h-4 w-4" /></button>
            </div>

            {securityMsg && (
              <p className={`rounded-lg border px-3 py-2 text-xs ${securityMsg.ok ? 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#b8e68b]' : 'border-[#FA412D]/40 bg-[#FA412D]/15 text-[#ff8f82]'}`}>
                {securityMsg.text}
              </p>
            )}

            <form onSubmit={(e) => void handleChangePasswordSubmit(e)} className="space-y-3">
              {user.provider === 'password' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    required
                    maxLength={128}
                    value={pwdForm.currentPassword}
                    onChange={(e) => setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    placeholder="Nhập mật khẩu hiện tại..."
                    className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>
              ) : (
                <p className="rounded-lg border border-[#F5C563]/30 bg-[#F5C563]/10 px-3 py-2 text-xs text-[#F5C563]">
                  Tài khoản <strong>@{user.username}</strong> hiện chưa có mật khẩu. Đặt mật khẩu giúp bạn đăng nhập lại trên mọi thiết bị và mở khóa mã giọng đọc nội bộ an toàn.
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Nhập mật khẩu mới..."
                  className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                  placeholder="Nhập lại mật khẩu mới..."
                  className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
                />
              </div>

              <button type="submit" disabled={securityBusy} className="btn-chess-primary w-full py-2 text-xs">
                {securityBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                {user.provider === 'password' ? 'Cập nhật mật khẩu & Thu hồi phiên cũ' : 'Lưu mật khẩu bảo vệ tài khoản'}
              </button>
            </form>

            <div className="border-t border-[#3B3936] pt-3">
              <button
                type="button"
                disabled={securityBusy}
                onClick={() => void handleRevokeOtherDevices()}
                className="btn-chess-secondary w-full py-2 text-xs text-[#ff958a] hover:border-[#FA412D]/60"
              >
                <LogOut className="h-3.5 w-3.5" /> Đăng xuất khỏi toàn bộ thiết bị khác
              </button>
            </div>
          </div>
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setEditOpen(false)}>
          <form onSubmit={(e) => void handleSaveProfile(e)} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-xl border border-[#3B3936] bg-[#262421] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#3B3936] pb-2.5">
              <h3 className="text-base font-extrabold text-white">Chỉnh sửa hồ sơ DuckChess</h3>
              <button type="button" onClick={() => setEditOpen(false)} className="text-[#A7A6A2] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            {editError && <p className="rounded-lg border border-[#FA412D]/40 bg-[#FA412D]/15 px-3 py-2 text-xs text-[#ff8f82]">{editError}</p>}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Tên hiển thị</label>
              <input type="text" maxLength={28} value={editForm.displayName} onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))} className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Username (@)</label>
              <input type="text" maxLength={24} value={editForm.username} onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))} className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 font-mono text-sm text-white focus:border-[#81B64C] focus:outline-none" />
            </div>
            {user.provider === 'password' &&
              editForm.username.trim().toLowerCase() !== (user.username || '').toLowerCase() && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#F5C563]">
                    Mật khẩu hiện tại (xác nhận đổi @username)
                  </label>
                  <input
                    type="password"
                    required
                    maxLength={128}
                    value={editForm.currentPassword}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, currentPassword: e.target.value }))
                    }
                    placeholder="Nhập mật khẩu để xác nhận..."
                    className="w-full rounded-lg border border-[#F5C563]/50 bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>
              )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#D4D3CF]">Trạng thái / Tiểu sử</label>
              <input type="text" maxLength={120} value={editForm.bio} onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))} placeholder="Đăng trạng thái học cờ của bạn..." className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditOpen(false)} className="btn-chess-secondary text-xs">Hủy</button>
              <button type="submit" disabled={savingMeta} className="btn-chess-primary text-xs">{savingMeta ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />} Lưu thay đổi</button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'friends' ? renderFriendsPanel(true) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A7A6A2]"><GameIcon name="trophy-cup" className="h-4 w-4 text-[#81B64C]" /> Elo Hiện Tại</div>
                <p className="mt-1 text-2xl font-black text-white">{user.eloRating}</p>
                <p className="text-[11px] font-semibold text-[#81B64C]">{tierInfo.labelVi}</p>
              </div>
              <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A7A6A2]"><GameIcon name="flame" className="h-4 w-4 text-[#FFA459]" /> Chuỗi & Kinh Nghiệm</div>
                <p className="mt-1 text-xl font-black text-white">{user.streak} ngày · <span className="text-[#F5C563]">{user.xp} XP</span></p>
                <p className="text-[11px] text-[#A7A6A2]">Hạng: {user.tier.toUpperCase()}</p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#3B3936] bg-[#262421] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#A7A6A2]"><GameIcon name="open-book" className="h-4 w-4 text-[#56B4E9]" /> Bài Học & Tỉ Lệ Thắng</div>
                <p className="mt-1 text-xl font-black text-white">{user.completedLessonIds.length} <span className="text-sm text-[#A7A6A2]">/ 56 bài</span></p>
                <p className="text-[11px] font-semibold text-[#D4D3CF]"><span className="text-[#81B64C]">{wins}T</span> / {draws}H / <span className="text-[#FA412D]">{losses}B</span> ({winRate}%)</p>
              </div>
            </div>

            {/* Practice Arena Records & Daily Quests */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F5C563]">
                    <GameIcon name="power-lightning" className="h-4 w-4 text-[#F5C563]" /> Kỷ Lục Phòng Tập
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#A7A6A2]">
                    {(user.masteredOpeningIds ?? []).length}/8 Khai cuộc · {(user.completedEndgameIds ?? []).length}/6 Tàn cuộc
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                  <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                    <p className="text-[10px] font-bold text-[#A7A6A2]">Blitz 3 Phút</p>
                    <p className="mt-0.5 font-mono text-lg font-black text-white">{user.puzzleBestBlitz ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                    <p className="inline-flex items-center justify-center text-[10px] font-bold text-[#A7A6A2]">
                      Sinh Tồn 3
                      <GameIcon name="hearts" className="inline h-3 w-3 text-[#FA412D] ml-0.5" />
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-black text-white">{user.puzzleBestSurvival ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                    <p className="text-[10px] font-bold text-[#A7A6A2]">Tọa Độ 60s</p>
                    <p className="mt-0.5 font-mono text-lg font-black text-white">{user.coordBest60s ?? 0}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#3B3936] bg-[#262421] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#9fd367]">
                    <GameIcon name="bullseye" className="h-4 w-4 text-[#81B64C]" /> Nhiệm Vụ Hôm Nay
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#81B64C]">
                    {dailyQuestsList.filter((q) => q.current >= q.target).length}/3 hoàn tất
                  </span>
                </div>
                <div className="space-y-2">
                  {dailyQuestsList.map((q) => {
                    const done = q.current >= q.target;
                    return (
                      <div key={q.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`inline-flex items-center gap-1 font-semibold ${done ? 'text-[#B8E68B]' : 'text-[#D4D3CF]'}`}>
                            {done && <CheckCircle2 className="h-3.5 w-3.5 text-[#81B64C]" />}
                            {q.labelVi}
                          </span>
                          <span className="font-mono font-bold text-[#A7A6A2]">
                            {q.current}/{q.target}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181715]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${done ? 'bg-[#81B64C]' : 'bg-[#F5C563]'}`}
                            style={{ width: `${Math.round((q.current / q.target) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#3B3936] bg-[#262421]">
              <div className="flex items-center justify-between border-b border-[#3B3936] px-5 py-3.5">
                <h2 className="text-base font-extrabold text-white">Lịch sử ván đấu <span className="text-[#A7A6A2]">({matches.length})</span></h2>
                <button type="button" onClick={() => void loadMatches()} className="inline-flex items-center gap-1 text-xs font-semibold text-[#A7A6A2] hover:text-white"><RefreshCw className="h-3.5 w-3.5" /> Làm mới</button>
              </div>

              {matchesLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-[#A7A6A2]"><Loader2 className="mr-2 h-5 w-5 animate-spin text-[#81B64C]" /> Đang tải lịch sử ván đấu...</div>
              ) : matchesError ? (
                <div className="space-y-2 p-8 text-center">
                  <p className="text-sm text-[#ff8f82]">{matchesError}</p>
                  <button type="button" onClick={() => void loadMatches()} className="btn-chess-secondary text-xs">Thử lại</button>
                </div>
              ) : matches.length === 0 ? (
                <div className="space-y-2 px-6 py-10 text-center">
                  <GameIcon name="crossed-swords" className="mx-auto h-8 w-8 text-[#81B64C]" />
                  <p className="text-sm font-bold text-white">Chưa có ván đấu nào được ghi nhận</p>
                  <p className="text-xs text-[#A7A6A2]">Hãy vào mục <strong>Luyện Đấu Bot</strong> hoặc <strong>Bác Sĩ Cờ (Phân tích PGN)</strong> để hoàn thành ván cờ đầu tiên và xem lại đánh giá độ chính xác tại đây!</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#3B3936] bg-[#21201D] text-[11px] font-bold text-[#A7A6A2]">
                      <tr><th className="px-4 py-2.5">Chế độ</th><th className="px-3 py-2.5">Các kỳ thủ</th><th className="px-3 py-2.5 text-center">Kết quả</th><th className="px-3 py-2.5 text-center">Độ chính xác</th><th className="px-3 py-2.5 text-center">Các nước đi</th><th className="px-4 py-2.5 text-right">Ngày</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#3B3936]/70">
                      {matches.map((m) => {
                        const [topScore, botScore] = formatScoreLines(m.result);
                        const modeVi = m.mode === 'boss' ? 'Đấu Trùm' : m.mode === 'review' ? 'Phân tích' : 'Đấu Bot';
                        const badgeCls = m.outcome === 'win' ? 'bg-[#81B64C]' : m.outcome === 'loss' ? 'bg-[#FA412D]' : 'bg-[#787570]';
                        const badgeSym = m.outcome === 'win' ? '+' : m.outcome === 'loss' ? '−' : '=';
                        return (
                          <tr key={m.id} className="transition hover:bg-[#2C2A27]">
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#D4D3CF]">
                              <div className="flex items-center gap-2">{m.mode === 'boss' ? <GameIcon name="crowned-skull" className="h-4 w-4 text-[#F5C563]" /> : m.mode === 'review' ? <GameIcon name="magnifying-glass" className="h-4 w-4 text-[#56B4E9]" /> : <GameIcon name="crossed-swords" className="h-4 w-4 text-[#81B64C]" />}<span>{modeVi}</span></div>
                            </td>
                            <td className="px-3 py-3 space-y-1">
                              <div className="flex items-center gap-2"><SideColorChip side="w" /><span className="font-bold text-white">{m.whiteName}</span>{m.whiteElo != null && <span className="text-[#A7A6A2]">({m.whiteElo})</span>}</div>
                              <div className="flex items-center gap-2"><SideColorChip side="b" /><span className="font-bold text-white">{m.blackName}</span>{m.blackElo != null && <span className="text-[#A7A6A2]">({m.blackElo})</span>}</div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center justify-center gap-2">
                                <div className="font-mono text-xs font-bold leading-tight text-white"><div>{topScore}</div>{botScore && <div>{botScore}</div>}</div>
                                <span title={m.outcome === 'win' ? 'Thắng' : m.outcome === 'loss' ? 'Thua' : 'Hòa'} className={`flex h-5 w-5 items-center justify-center rounded text-xs font-black text-white ${badgeCls}`}>{badgeSym}</span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <span className="font-mono font-bold text-[#EBEBEB]">{m.accuracy != null ? `${Math.round(m.accuracy)}%` : '—'}</span>
                                <button type="button" disabled={!m.pgn?.trim()} onClick={() => onReviewMatchPgn(m.pgn, m.playerSide)} className="rounded-md bg-[#3C3A37] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#81B64C] disabled:opacity-40">Đánh giá</button>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center font-mono text-[#D4D3CF]">{m.movesCount > 0 ? m.movesCount : '—'}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-[#A7A6A2]">{formatViDate(m.playedAt)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">{renderFriendsPanel(false)}</div>
        </div>
      )}
    </div>
  );
};
