import React, { useCallback, useEffect, useState } from 'react';
import {
  Check, Copy, Edit3, KeyRound, Loader2, LogOut, RefreshCw,
  Search, Send, UserCheck, UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import { GameIcon, SideColorChip, VietnamFlagBadge } from '@/components/GameIcon';
import {
  apiFetchFriendsOverview,
  apiFetchLuffyBossStatus,
  apiFetchMatchHistory,
  apiRespondFriendRequest,
  apiSearchUsersForFriend,
  apiSendFriendRequest,
} from '@/services/duckchessApi';
import { getTierByElo } from '@/shared/constants';
import type {
  FriendshipOverview,
  FriendUserSummary,
  LuffyBossRaidStatus,
  MatchHistoryRecord,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';

export interface ProfileViewProps {
  onReviewMatchPgn: (pgn: string, playerSide: 'w' | 'b') => void;
}

const INPUT_CLS =
  'w-full rounded-xl border border-slate-400/[0.18] bg-[#0E121B] px-3.5 py-2 text-sm text-[#F1F5F9] placeholder:text-slate-500 transition duration-150 focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25';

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
  const {
    user,
    updateAccountMeta,
    changeAccountPassword,
    revokeOtherSessions,
    matchHistoryVersion,
    gemWalletStatus,
  } = useApp();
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
  const [luffyRaidStats, setLuffyRaidStats] = useState<LuffyBossRaidStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    void apiFetchLuffyBossStatus().then((st) => {
      if (!cancelled && st) setLuffyRaidStats(st);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, matchHistoryVersion]);

  const [searchResults, setSearchResults] = useState<FriendUserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadMatches = useCallback(async () => {
    if (!user) return;
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      setMatches(await apiFetchMatchHistory(user.id));
    } catch (err) {
      setMatchesError(err instanceof Error ? err.message : 'Không thể tải lịch sử ván đấu.');
    } finally {
      setMatchesLoading(false);
    }
  }, [user]);

  const loadFriends = useCallback(async () => {
    setFriendsLoading(true);
    try {
      setOverview(await apiFetchFriendsOverview());
    } finally {
      setFriendsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches, matchHistoryVersion]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  useEffect(() => {
    if (!editOpen && !securityOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditOpen(false);
        setSecurityOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editOpen, securityOpen]);

  if (!user) return null;

  const tierInfo = getTierByElo(user.eloRating);
  const wins = matches.filter((m) => m.outcome === 'win').length;
  const draws = matches.filter((m) => m.outcome === 'draw').length;
  const losses = matches.filter((m) => m.outcome === 'loss').length;
  const winRate = matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  const handleCopyPublicCode = async () => {
    if (!user.publicCode) return;
    try {
      await navigator.clipboard.writeText(user.publicCode);
    } catch {
      /* ignore */
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const openEditProfile = () => {
    setEditForm({
      displayName: user.displayName,
      username: user.username || '',
      bio: user.bio || '',
      currentPassword: '',
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMeta) return;
    setSavingMeta(true);
    setEditError(null);
    try {
      await updateAccountMeta({
        displayName: editForm.displayName.trim(),
        username: editForm.username.trim(),
        bio: editForm.bio.trim(),
        ...(editForm.currentPassword ? { currentPassword: editForm.currentPassword } : {}),
      });
      setEditOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    } finally {
      setSavingMeta(false);
    }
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
      setSecurityMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.',
      });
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
      setSecurityMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể thu hồi phiên đăng nhập.',
      });
    } finally {
      setSecurityBusy(false);
    }
  };

  const refreshSearch = async () => {
    if (friendQuery.trim()) {
      setSearchResults(await apiSearchUsersForFriend(friendQuery.trim()).catch(() => []));
    }
  };

  const handleSearchFriends = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = friendQuery.trim();
    if (!q || searching) return;
    setSearching(true);
    setFriendFeedback(null);
    try {
      const results = await apiSearchUsersForFriend(q);
      setSearchResults(results);
      if (results.length === 0) {
        setFriendFeedback({ ok: false, text: `Không tìm thấy kỳ thủ nào khớp với "${q}".` });
      }
    } catch (err) {
      setFriendFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Tìm kiếm thất bại.',
      });
    } finally {
      setSearching(false);
    }
  };

  const handleDirectSendRequest = async (target: string) => {
    const clean = target.trim();
    if (!clean || friendBusy) return;
    setFriendBusy(true);
    setFriendFeedback(null);
    try {
      const res = await apiSendFriendRequest(clean);
      setOverview(res.overview);
      setFriendFeedback({ ok: true, text: res.messageVi });
      await refreshSearch();
    } catch (err) {
      setFriendFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.',
      });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleRespondFriend = async (
    targetUserId: string,
    action: 'accept' | 'decline' | 'remove',
  ) => {
    if (friendBusy) return;
    setFriendBusy(true);
    setFriendFeedback(null);
    try {
      const res = await apiRespondFriendRequest(targetUserId, action);
      setOverview(res.overview);
      setFriendFeedback({ ok: true, text: res.messageVi });
      await refreshSearch();
    } catch (err) {
      setFriendFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Thao tác kết bạn thất bại.',
      });
    } finally {
      setFriendBusy(false);
    }
  };

  const renderFriendsPanel = (expanded: boolean) => (
    <div className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#9FD367]" />
          <h3 className="font-display text-base font-extrabold text-white">
            Bạn bè{' '}
            <span className="ml-1 font-display text-sm tabular-nums text-slate-400">
              ({overview.friends.length})
            </span>
          </h3>
        </div>
        {user.publicCode && (
          <button
            type="button"
            onClick={() => void handleCopyPublicCode()}
            className="rounded-lg border border-amber-400/30 bg-[#0E121B] px-2.5 py-1 font-mono text-[11px] font-bold text-amber-300 transition hover:border-amber-400/70"
          >
            ID: {user.publicCode}
          </button>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <form onSubmit={(e) => void handleSearchFriends(e)} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={friendQuery}
              onChange={(e) => setFriendQuery(e.target.value)}
              placeholder="Nhập @username hoặc Mã ID (VD: DC-100001, minhquan)..."
              className="flex-1 rounded-xl border border-slate-400/[0.18] bg-[#0E121B] px-3 py-2 text-xs text-[#F1F5F9] placeholder:text-slate-500 transition focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25"
            />
            <button
              type="submit"
              disabled={searching || !friendQuery.trim()}
              className="btn-chess-secondary px-3 py-1.5 text-xs"
            >
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5 text-[#9FD367]" />
              )}{' '}
              Tìm
            </button>
          </div>
          <button
            type="button"
            disabled={friendBusy || !friendQuery.trim()}
            onClick={() => void handleDirectSendRequest(friendQuery)}
            className="btn-chess-primary w-full py-2 text-xs"
          >
            <Send className="h-3.5 w-3.5" /> Gửi lời mời
          </button>
        </form>

        {friendFeedback && (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
              friendFeedback.ok
                ? 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#C5EE9B]'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {friendFeedback.text}
          </div>
        )}

        {searchResults.length > 0 && (
          <div className="mt-3.5 space-y-2 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3">
            <p className="font-display text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Kết quả tìm kiếm
            </p>
            {searchResults.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-400/[0.12] bg-[#151B28] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">{u.displayName}</p>
                  <p className="truncate font-mono text-[11px] text-slate-300">
                    @{u.username} · {u.publicCode} ·{' '}
                    <span className="font-display font-bold tabular-nums text-amber-300">
                      {u.eloRating} Elo
                    </span>
                  </p>
                </div>
                {u.relationStatus === 'friends' ? (
                  <span className="shrink-0 rounded-lg border border-[#81B64C]/35 bg-[#81B64C]/15 px-2.5 py-1 text-[11px] font-bold text-[#A7DC74]">
                    Đã là bạn bè
                  </span>
                ) : u.relationStatus === 'outgoing_pending' ? (
                  <span className="shrink-0 rounded-lg border border-slate-400/20 bg-[#1F2637] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                    Đã gửi lời mời
                  </span>
                ) : u.relationStatus === 'incoming_pending' ? (
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleRespondFriend(u.id, 'accept')}
                    className="btn-chess-primary shrink-0 px-2.5 py-1 text-[11px]"
                  >
                    Chấp nhận
                  </button>
                ) : u.relationStatus === 'self' ? (
                  <span className="shrink-0 text-[11px] font-semibold text-slate-400">Là bạn</span>
                ) : (
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleDirectSendRequest(u.publicCode || u.username)}
                    className="btn-chess-primary shrink-0 px-2.5 py-1 text-[11px]"
                  >
                    <UserPlus className="h-3 w-3" /> Kết bạn
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {overview.incoming.length > 0 && (
          <div className="mt-3.5 space-y-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3">
            <p className="font-display text-xs font-extrabold text-amber-300">
              Lời mời kết bạn đến ({overview.incoming.length})
            </p>
            {overview.incoming.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-400/[0.14] bg-[#141926] p-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{req.displayName}</p>
                  <p className="font-mono text-[11px] text-slate-300">
                    @{req.username} · {req.publicCode} ·{' '}
                    <span className="font-display font-bold tabular-nums text-amber-300">
                      {req.eloRating} Elo
                    </span>
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleRespondFriend(req.id, 'accept')}
                    className="btn-chess-primary px-2.5 py-1 text-[11px]"
                  >
                    Chấp nhận
                  </button>
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleRespondFriend(req.id, 'decline')}
                    className="btn-chess-secondary px-2.5 py-1 text-[11px]"
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 border-t border-white/[0.07] pt-3.5">
          {friendsLoading ? (
            <div className="flex items-center justify-center py-6 text-xs text-slate-300">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#81B64C]" /> Đang tải danh sách bạn bè...
            </div>
          ) : overview.friends.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-400/20 bg-[#0E121B]/70 px-4 py-5 text-center text-xs leading-relaxed text-slate-400">
              Chưa có bạn bè. Chia sẻ Mã ID{' '}
              <strong className="font-mono text-amber-300">{user.publicCode}</strong> hoặc nhập{' '}
              <span className="text-slate-200">@username</span> để kết bạn!
            </p>
          ) : (
            <div className={expanded ? 'grid gap-2.5 sm:grid-cols-2' : 'space-y-2'}>
              {overview.friends.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-400/[0.14] bg-[#0E121B] p-2.5 transition hover:border-slate-400/25"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-black text-white shadow"
                      style={{ backgroundColor: f.avatarColor || '#81B64C' }}
                    >
                      {(f.displayName || 'K').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-white">{f.displayName}</p>
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#81B64C]/30 bg-[#81B64C]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#A7DC74]">
                          Bạn bè
                        </span>
                      </div>
                      <p className="truncate font-mono text-[11px] text-slate-300">
                        @{f.username} · {f.publicCode} ·{' '}
                        <span className="font-display font-bold tabular-nums text-amber-300">
                          {f.eloRating} Elo
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleRespondFriend(f.id, 'remove')}
                    className="shrink-0 rounded-lg border border-slate-400/[0.16] bg-[#1A2130] px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-rose-500/60 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <UserMinus className="mr-1 inline h-3 w-3" /> Hủy kết bạn
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 text-slate-100">
      {/* Player Profile Dossier Header */}
      <div className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="relative bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="flex items-start gap-4 sm:gap-5">
              <div
                className="relative flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-300/20 font-display text-3xl sm:text-4xl font-black text-white shadow-[0_12px_28px_rgba(0,0,0,0.48)]"
                style={{ backgroundColor: user.avatarColor || '#81B64C' }}
              >
                {(user.displayName || 'D').charAt(0).toUpperCase()}
                <img
                  src="/assets/icons/duckchess-logo.png"
                  alt="DuckChess"
                  className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-full border border-slate-400/30 bg-[#0E121B] p-0.5 object-contain shadow"
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl sm:text-2xl font-black tracking-tight text-white">
                    {user.displayName}
                  </h1>
                  <VietnamFlagBadge />
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#81B64C]/40 bg-[#81B64C]/15 px-2 py-0.5 text-[11px] font-bold text-[#A7DC74]">
                    Kỳ thủ DuckChess
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="font-mono font-semibold text-slate-200">@{user.username}</span>
                  <span className="text-slate-500">•</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPublicCode()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-[#0E121B] px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300 transition hover:border-[#81B64C]"
                  >
                    <span>ID: {user.publicCode}</span>
                    {copiedId ? (
                      <span className="inline-flex items-center gap-0.5 text-[#9FD367]">
                        <Check className="h-3 w-3" /> Đã sao chép!
                      </span>
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>
                  {gemWalletStatus && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 font-display text-xs font-extrabold tabular-nums text-violet-200">
                      <GameIcon name="emerald" className="h-3 w-3 text-violet-300" />
                      {gemWalletStatus.balance} Gems
                    </span>
                  )}
                </div>

                <p className="text-xs italic text-slate-300">
                  {user.bio || 'Chưa cập nhật trạng thái — bấm Chỉnh sửa hồ sơ'}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-400">
                  <span>
                    <strong className="text-slate-200">{formatViDate(user.createdAt)}</strong> Đã tham gia
                  </span>
                  <span>
                    <strong className="font-display tabular-nums text-slate-200">
                      {overview.friends.length}
                    </strong>{' '}
                    Bạn bè
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#9FD367]">
                    <span className="h-2 w-2 rounded-full bg-[#81B64C] shadow-[0_0_8px_#81B64C]" /> Đang trực tuyến
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0 self-start">
              <button type="button" onClick={openSecurityModal} className="btn-chess-secondary text-xs sm:text-sm">
                <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                {user.provider === 'password' ? 'Bảo mật & Mật khẩu' : 'Đặt mật khẩu bảo vệ'}
              </button>
              <button type="button" onClick={openEditProfile} className="btn-chess-secondary text-xs sm:text-sm">
                <Edit3 className="h-3.5 w-3.5 text-[#9FD367]" /> Chỉnh sửa hồ sơ
              </button>
            </div>
          </div>
        </div>

        <div className="flex gap-6 border-t border-white/[0.07] bg-[#121621]/95 px-6">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`border-b-2 py-3 font-display text-xs sm:text-sm font-extrabold tracking-wide transition ${
              subTab === 'overview'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Tổng quan &amp; Ván đấu
          </button>
          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`flex items-center gap-2 border-b-2 py-3 font-display text-xs sm:text-sm font-extrabold tracking-wide transition ${
              subTab === 'friends'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Bạn bè &amp; Kết bạn (ID / Username)</span>
            {overview.incoming.length > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-display text-[10px] font-black tabular-nums text-white shadow">
                {overview.incoming.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Password & Session Security Modal */}
      {securityOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setSecurityOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-400/[0.18] bg-[#171C28] shadow-[0_24px_60px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.07)]"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
              <h3 className="font-display text-base font-extrabold text-white">
                {user.provider === 'password'
                  ? 'Bảo mật tài khoản & Phiên đăng nhập'
                  : 'Đặt mật khẩu bảo vệ tài khoản'}
              </h3>
              <button
                type="button"
                onClick={() => setSecurityOpen(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {securityMsg && (
                <p
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    securityMsg.ok
                      ? 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#C5EE9B]'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {securityMsg.text}
                </p>
              )}

              <form onSubmit={(e) => void handleChangePasswordSubmit(e)} className="space-y-3">
                {user.provider === 'password' ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-300">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      type="password"
                      required
                      maxLength={128}
                      value={pwdForm.currentPassword}
                      onChange={(e) =>
                        setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))
                      }
                      placeholder="Nhập mật khẩu hiện tại..."
                      className={INPUT_CLS}
                    />
                  </div>
                ) : (
                  <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
                    Tài khoản <strong>@{user.username}</strong> hiện chưa có mật khẩu. Đặt mật khẩu
                    giúp bạn đăng nhập lại trên mọi thiết bị và mở khóa mã giọng đọc nội bộ an toàn.
                  </p>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-300">
                    Mật khẩu mới (tối thiểu 6 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={pwdForm.newPassword}
                    onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                    placeholder="Nhập mật khẩu mới..."
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-300">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={pwdForm.confirmPassword}
                    onChange={(e) =>
                      setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))
                    }
                    placeholder="Nhập lại mật khẩu mới..."
                    className={INPUT_CLS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={securityBusy}
                  className="btn-chess-primary w-full py-2.5 text-xs"
                >
                  {securityBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  {user.provider === 'password'
                    ? 'Cập nhật mật khẩu & Thu hồi phiên cũ'
                    : 'Lưu mật khẩu bảo vệ tài khoản'}
                </button>
              </form>

              <div className="border-t border-white/[0.07] pt-3">
                <button
                  type="button"
                  disabled={securityBusy}
                  onClick={() => void handleRevokeOtherDevices()}
                  className="btn-chess-secondary w-full py-2 text-xs text-rose-300 hover:border-rose-500/60 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" /> Đăng xuất khỏi toàn bộ thiết bị khác
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-400/[0.18] bg-[#171C28] shadow-[0_24px_60px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.07)]"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
              <h3 className="font-display text-base font-extrabold text-white">
                Chỉnh sửa hồ sơ DuckChess
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5">
              {editError && (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                  {editError}
                </p>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">Tên hiển thị</label>
                <input
                  type="text"
                  maxLength={28}
                  value={editForm.displayName}
                  onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">Username (@)</label>
                <input
                  type="text"
                  maxLength={24}
                  value={editForm.username}
                  onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              {user.provider === 'password' &&
                editForm.username.trim().toLowerCase() !== (user.username || '').toLowerCase() && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-amber-300">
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
                      className={`${INPUT_CLS} border-amber-400/50`}
                    />
                  </div>
                )}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">
                  Trạng thái / Tiểu sử
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={editForm.bio}
                  onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="Đăng trạng thái học cờ của bạn..."
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="btn-chess-secondary text-xs"
                >
                  Hủy
                </button>
                <button type="submit" disabled={savingMeta} className="btn-chess-primary text-xs">
                  {savingMeta ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}{' '}
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {subTab === 'friends' ? (
        renderFriendsPanel(true)
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Stat Tiles */}
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <GameIcon name="trophy-cup" className="h-4 w-4 text-[#9FD367]" /> Elo Hiện Tại
                </div>
                <p className="mt-1.5 font-display text-2xl font-black tabular-nums text-white">
                  {user.eloRating}
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-[#9FD367]">{tierInfo.labelVi}</p>
              </div>

              <div className="rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <GameIcon name="flame" className="h-4 w-4 text-amber-400" /> Chuỗi &amp; Kinh Nghiệm
                </div>
                <p className="mt-1.5 font-display text-xl font-black tabular-nums text-white">
                  {user.streak} ngày · <span className="text-amber-300">{user.xp} XP</span>
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  Hạng: {user.tier.toUpperCase()}
                </p>
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <GameIcon name="open-book" className="h-4 w-4 text-sky-400" /> Bài Học &amp; Tỉ Lệ Thắng
                </div>
                <p className="mt-1.5 font-display text-xl font-black tabular-nums text-white">
                  {user.completedLessonIds.length}{' '}
                  <span className="text-sm font-semibold text-slate-400">/ 56 bài</span>
                </p>
                <p className="mt-0.5 font-display text-[11px] font-bold tabular-nums text-slate-300">
                  <span className="text-[#9FD367]">{wins}T</span> / {draws}H /{' '}
                  <span className="text-rose-400">{losses}B</span> ({winRate}%)
                </p>
              </div>
            </div>

            {/* Practice Arena Records */}
            <div className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-4 py-3">
                <div className="flex items-center gap-2 font-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <GameIcon name="power-lightning" className="h-4 w-4 text-amber-400" /> Kỷ Lục Phòng Tập
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums text-slate-300">
                  {(user.masteredOpeningIds ?? []).length}/8 Khai cuộc ·{' '}
                  {(user.completedEndgameIds ?? []).length}/6 Tàn cuộc
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5 p-4 text-center">
                <div className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-2.5 shadow-inner">
                  <p className="text-[11px] font-bold text-slate-400">Blitz 3 Phút</p>
                  <p className="mt-0.5 font-display text-xl font-black tabular-nums text-white">
                    {user.puzzleBestBlitz ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-2.5 shadow-inner">
                  <p className="inline-flex items-center justify-center text-[11px] font-bold text-slate-400">
                    Sinh Tồn 3
                    <GameIcon name="hearts" className="ml-1 inline h-3 w-3 text-rose-400" />
                  </p>
                  <p className="mt-0.5 font-display text-xl font-black tabular-nums text-white">
                    {user.puzzleBestSurvival ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-2.5 shadow-inner">
                  <p className="text-[11px] font-bold text-slate-400">Tọa Độ 60s</p>
                  <p className="mt-0.5 font-display text-xl font-black tabular-nums text-white">
                    {user.coordBest60s ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Boss Luffy Raid Achievement Banner */}
            {luffyRaidStats && (luffyRaidStats.totalAttempts > 0 || luffyRaidStats.voiceUnlocked) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-[#281C14] via-[#1B1A26] to-[#151A28] p-4 shadow-lg">
                <div className="flex items-center gap-3.5">
                  <img
                    src={
                      luffyRaidStats.winsCount > 0
                        ? '/assets/bosses/luffy/gear5-avatar.jpg'
                        : '/assets/bosses/luffy/gear1-avatar.jpg'
                    }
                    alt="Boss Luffy"
                    className="h-12 w-12 rounded-xl border border-amber-400/70 object-cover shadow"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-display text-xs sm:text-sm font-black text-white">
                      <span>Khiêu Chiến Boss Tiến Hóa · Luffy</span>
                      {luffyRaidStats.fullPowerWin && (
                        <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 ring-1 ring-amber-400/50">
                          Tứ Hoàng · 100% Sức Mạnh
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      Đã thắng{' '}
                      <strong className="font-display tabular-nums text-[#9FD367]">
                        {luffyRaidStats.winsCount}
                      </strong>{' '}
                      / {luffyRaidStats.totalAttempts} lượt khiêu chiến
                      {luffyRaidStats.voiceUnlocked ? ' • Đã mở khóa Giọng Gia Sư Luffy 24/7' : ''}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Match History Card */}
            <div className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
                <h2 className="font-display text-base font-extrabold text-white">
                  Lịch sử ván đấu{' '}
                  <span className="tabular-nums text-slate-400">({matches.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void loadMatches()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2.5 py-1 text-xs font-semibold text-slate-300 transition hover:border-slate-400/30 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#9FD367]" /> Làm mới
                </button>
              </div>

              {matchesLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-300">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#81B64C]" /> Đang tải lịch sử ván đấu...
                </div>
              ) : matchesError ? (
                <div className="space-y-2.5 p-8 text-center">
                  <p className="text-sm font-medium text-rose-300">{matchesError}</p>
                  <button
                    type="button"
                    onClick={() => void loadMatches()}
                    className="btn-chess-secondary text-xs"
                  >
                    Thử lại
                  </button>
                </div>
              ) : matches.length === 0 ? (
                <div className="space-y-2 px-6 py-10 text-center">
                  <GameIcon name="crossed-swords" className="mx-auto h-8 w-8 text-[#9FD367]" />
                  <p className="font-display text-sm font-bold text-white">
                    Chưa có ván đấu nào được ghi nhận
                  </p>
                  <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-400">
                    Hãy vào mục <strong className="text-slate-200">Luyện Đấu Bot</strong> hoặc{' '}
                    <strong className="text-slate-200">Bác Sĩ Cờ (Phân tích PGN)</strong> để hoàn
                    thành ván cờ đầu tiên và xem lại đánh giá độ chính xác tại đây!
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.07] bg-[#0E121B] font-display text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Chế độ</th>
                        <th className="px-3 py-2.5">Các kỳ thủ</th>
                        <th className="px-3 py-2.5 text-center">Kết quả</th>
                        <th className="px-3 py-2.5 text-center">Độ chính xác</th>
                        <th className="px-3 py-2.5 text-center">Các nước đi</th>
                        <th className="px-4 py-2.5 text-right">Ngày</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {matches.map((m) => {
                        const [topScore, botScore] = formatScoreLines(m.result);
                        const modeVi =
                          m.mode === 'boss'
                            ? 'Đấu Trùm'
                            : m.mode === 'review'
                              ? 'Phân tích'
                              : 'Đấu Bot';
                        const badgeCls =
                          m.outcome === 'win'
                            ? 'bg-[#81B64C]'
                            : m.outcome === 'loss'
                              ? 'bg-rose-500'
                              : 'bg-slate-600';
                        const badgeSym =
                          m.outcome === 'win' ? '+' : m.outcome === 'loss' ? '−' : '=';
                        return (
                          <tr key={m.id} className="transition hover:bg-[#1E2536]">
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-200">
                              <div className="flex items-center gap-2">
                                {m.mode === 'boss' ? (
                                  <GameIcon name="crowned-skull" className="h-4 w-4 text-amber-300" />
                                ) : m.mode === 'review' ? (
                                  <GameIcon name="magnifying-glass" className="h-4 w-4 text-sky-400" />
                                ) : (
                                  <GameIcon name="crossed-swords" className="h-4 w-4 text-[#9FD367]" />
                                )}
                                <span>{modeVi}</span>
                              </div>
                            </td>
                            <td className="space-y-1 px-3 py-3">
                              <div className="flex items-center gap-2">
                                <SideColorChip side="w" />
                                <span className="font-bold text-white">{m.whiteName}</span>
                                {m.whiteElo != null && (
                                  <span className="font-display tabular-nums text-slate-400">
                                    ({m.whiteElo})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <SideColorChip side="b" />
                                <span className="font-bold text-white">{m.blackName}</span>
                                {m.blackElo != null && (
                                  <span className="font-display tabular-nums text-slate-400">
                                    ({m.blackElo})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center justify-center gap-2">
                                <div className="font-mono text-xs font-bold tabular-nums leading-tight text-white">
                                  <div>{topScore}</div>
                                  {botScore && <div>{botScore}</div>}
                                </div>
                                <span
                                  title={
                                    m.outcome === 'win'
                                      ? 'Thắng'
                                      : m.outcome === 'loss'
                                        ? 'Thua'
                                        : 'Hòa'
                                  }
                                  className={`flex h-5 w-5 items-center justify-center rounded-md text-xs font-black text-white shadow-sm ${badgeCls}`}
                                >
                                  {badgeSym}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <span className="font-display font-extrabold tabular-nums text-slate-100">
                                  {m.accuracy != null ? `${Math.round(m.accuracy)}%` : '—'}
                                </span>
                                <button
                                  type="button"
                                  disabled={!m.pgn?.trim()}
                                  onClick={() => onReviewMatchPgn(m.pgn, m.playerSide)}
                                  className="rounded-lg border border-slate-400/[0.18] bg-[#21283A] px-2.5 py-1.5 text-[11px] font-bold text-slate-100 transition hover:border-[#81B64C] hover:bg-[#81B64C] hover:text-white disabled:opacity-40"
                                >
                                  Đánh giá
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center font-display font-bold tabular-nums text-slate-300">
                              {m.movesCount > 0 ? m.movesCount : '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-slate-400">
                              {formatViDate(m.playedAt)}
                            </td>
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
