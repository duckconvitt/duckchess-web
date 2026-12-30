import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { GameIcon, SideColorChip, VietnamFlagBadge } from '@/components/GameIcon';
import {
  AcademyMapIcon,
  HeartLifeIcon,
  PuzzleKnightIcon,
  RatingTrophyIcon,
  StreakFlameIcon,
  WinRateChartIcon,
} from '@/components/ProfileStatIcons';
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
  AppTab,
  FriendshipOverview,
  FriendUserSummary,
  LuffyBossRaidStatus,
  MatchHistoryRecord,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';

export interface ProfileViewProps {
  onReviewMatchPgn: (pgn: string, playerSide: 'w' | 'b') => void;
  onNavigateTab?: (tab: AppTab) => void;
}

type ProfileSubTab = 'overview' | 'friends';
type MatchFilterId = 'all' | 'win' | 'loss' | 'draw' | 'boss';

const AVATAR_COLOR_SWATCHES = [
  '#81B64C',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#EF4444',
  '#14B8A6',
  '#64748B',
] as const;

const TOTAL_CAMPAIGN_TILES = 64;

const formatViDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? 'Hôm nay'
    : `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  onReviewMatchPgn,
  onNavigateTab,
}) => {
  const {
    user,
    gemWalletStatus,
    updateAccountMeta,
    changeAccountPassword,
    revokeOtherSessions,
    matchHistoryVersion,
  } = useApp();

  const [subTab, setSubTab] = useState<ProfileSubTab>('overview');
  const [tabSlideDir, setTabSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [matchFilter, setMatchFilter] = useState<MatchFilterId>('all');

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
    avatarColor: '#81B64C',
    currentPassword: '',
  });
  const [savingMeta, setSavingMeta] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [matches, setMatches] = useState<MatchHistoryRecord[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const [overview, setOverview] = useState<FriendshipOverview>({
    friends: [],
    incoming: [],
    outgoing: [],
  });
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [friendQuery, setFriendQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendUserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [armedRemoveId, setArmedRemoveId] = useState<string | null>(null);

  const [luffyRaidStats, setLuffyRaidStats] = useState<LuffyBossRaidStatus | null>(null);

  const switchSubTab = (next: ProfileSubTab) => {
    if (next === subTab) return;
    setTabSlideDir(next === 'friends' ? 'right' : 'left');
    setSubTab(next);
    setFriendFeedback(null);
  };

  useEffect(() => {
    let cancelled = false;
    void apiFetchLuffyBossStatus().then((st) => {
      if (!cancelled && st) setLuffyRaidStats(st);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, matchHistoryVersion]);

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

  // Effortless live auto-search when typing >= 2 characters on Friends tab
  useEffect(() => {
    if (subTab !== 'friends') return;
    const q = friendQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      apiSearchUsersForFriend(q)
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [friendQuery, subTab]);

  useEffect(() => {
    if (!armedRemoveId) return;
    const id = window.setTimeout(() => setArmedRemoveId(null), 3500);
    return () => window.clearTimeout(id);
  }, [armedRemoveId]);

  const completedCampaignTiles = useMemo(() => {
    if (!user) return 0;
    if (gemWalletStatus?.milestones?.campaignFull?.completedTiles !== undefined) {
      return gemWalletStatus.milestones.campaignFull.completedTiles;
    }
    const lessonCount = new Set(
      (user.completedLessonIds ?? []).filter((id) => /^s[0-7]-l[1-7]$/.test(id)),
    ).size;
    const bossCount = new Set(
      (user.completedBossStageIds ?? []).filter((id) => /^stage-[0-7]$/.test(id)),
    ).size;
    return Math.min(TOTAL_CAMPAIGN_TILES, lessonCount + bossCount);
  }, [user, gemWalletStatus]);

  const filteredMatches = useMemo(() => {
    if (matchFilter === 'all') return matches;
    if (matchFilter === 'boss') return matches.filter((m) => m.mode === 'boss');
    return matches.filter((m) => m.outcome === matchFilter);
  }, [matches, matchFilter]);

  if (!user) return null;

  const hasPasswordSet = Boolean(user.hasPassword || user.provider === 'password');
  const isGoogleAuth = user.provider === 'google';
  const tierInfo = getTierByElo(user.eloRating);

  const wins = matches.filter((m) => m.outcome === 'win').length;
  const draws = matches.filter((m) => m.outcome === 'draw').length;
  const losses = matches.filter((m) => m.outcome === 'loss').length;
  const totalMatches = matches.length;
  const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;
  const campaignPct = Math.min(100, Math.round((completedCampaignTiles / TOTAL_CAMPAIGN_TILES) * 100));

  const handleCopyPublicCode = async () => {
    if (!user.publicCode) return;
    try {
      await navigator.clipboard.writeText(user.publicCode);
    } catch {
      // Ignore clipboard permission errors
    }
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 2000);
  };

  const openEditProfile = () => {
    setEditForm({
      displayName: user.displayName,
      username: user.username || '',
      bio: user.bio || '',
      avatarColor: user.avatarColor || '#81B64C',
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
        avatarColor: editForm.avatarColor,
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
        ...(hasPasswordSet ? { currentPassword: pwdForm.currentPassword } : {}),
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
    const q = friendQuery.trim();
    if (q.length >= 2) {
      setSearchResults(await apiSearchUsersForFriend(q).catch(() => []));
    }
  };

  const handleSearchFriendsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = friendQuery.trim();
    if (q.length < 2 || searching) return;
    setSearching(true);
    setFriendFeedback(null);
    try {
      const results = await apiSearchUsersForFriend(q);
      setSearchResults(results);
      if (results.length === 0) {
        setFriendFeedback({
          ok: false,
          text: `Không tìm thấy kỳ thủ nào khớp với "${q}".`,
        });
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
    setArmedRemoveId(null);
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

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-3 py-4 sm:px-5 sm:py-5 text-[#EBEBEB]">
      {/* 1. Clean Player Identity Header Card */}
      <div className="overflow-hidden rounded-2xl border border-[#363430] bg-[#22201D] shadow-xl">
        <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={openEditProfile}
              title="Bấm để đổi màu đại diện & chỉnh sửa hồ sơ"
              className="group relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-white/10 text-2xl font-black text-white shadow-inner transition hover:scale-[1.03] sm:h-20 sm:w-20 sm:text-3xl"
              style={{ backgroundColor: user.avatarColor || '#81B64C' }}
            >
              {(user.displayName || 'K').charAt(0).toUpperCase()}
              <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-[#363430] bg-[#181715] text-[#CFCBC4] shadow group-hover:text-white">
                <Edit3 className="h-3 w-3" />
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-extrabold text-white sm:text-xl">
                  {user.displayName}
                </h1>
                <VietnamFlagBadge />
                <span className="inline-flex items-center rounded-md border border-[#81B64C]/35 bg-[#81B64C]/12 px-2 py-0.5 text-[11px] font-bold text-[#9FD367]">
                  {tierInfo.labelVi}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3A09A]">
                <span className="font-mono font-semibold text-[#D4D2CE]">@{user.username}</span>
                {user.publicCode && (
                  <>
                    <span className="text-[#5C5954]">·</span>
                    <button
                      type="button"
                      data-testid="profile-copy-public-id-btn"
                      onClick={() => void handleCopyPublicCode()}
                      title="Sao chép Mã ID để gửi bạn bè"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#383531] bg-[#181715] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F5C563] transition hover:border-[#81B64C]/70"
                    >
                      <span>{user.publicCode}</span>
                      {copiedId ? (
                        <span className="inline-flex items-center gap-0.5 font-sans text-[11px] text-[#9FD367]">
                          <Check className="h-3 w-3" />
                          Đã chép
                        </span>
                      ) : (
                        <Copy className="h-3 w-3 text-[#8E8C88]" />
                      )}
                    </button>
                  </>
                )}
              </div>

              {user.bio ? (
                <p className="line-clamp-1 text-xs text-[#CFCBC4]">{user.bio}</p>
              ) : (
                <button
                  type="button"
                  onClick={openEditProfile}
                  className="text-xs text-[#8E8C88] transition hover:text-[#CFCBC4]"
                >
                  + Thêm lời giới thiệu ngắn...
                </button>
              )}

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-0.5 text-[11px] text-[#8E8C88]">
                <span>Tham gia {formatViDate(user.createdAt)}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => switchSubTab('friends')}
                  className="font-semibold text-[#CFCBC4] transition hover:text-white"
                >
                  {overview.friends.length} Bạn bè
                </button>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#9FD367]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#81B64C]" />
                  Trực tuyến
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openEditProfile}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3B3935] bg-[#2B2926] px-3 py-2 text-xs font-bold text-[#EBEBEB] transition hover:border-[#524F4A] hover:bg-[#33302C]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#CFCBC4]" />
              <span>Chỉnh sửa</span>
            </button>

            <button
              type="button"
              onClick={openSecurityModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3B3935] bg-[#2B2926] px-3 py-2 text-xs font-bold text-[#EBEBEB] transition hover:border-[#524F4A] hover:bg-[#33302C]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#F5C563]" />
              <span>{hasPasswordSet || isGoogleAuth ? 'Bảo mật' : 'Đặt mật khẩu'}</span>
            </button>
          </div>
        </div>

        {/* Clean Segmented Bar with Sliding Green Active Tab Pill */}
        <div className="flex items-center justify-between border-t border-[#2E2C28] bg-[#1A1917] px-4 py-2 sm:px-5">
          <div className="relative grid grid-cols-2 rounded-xl border border-[#2C2A26] bg-[#121110] p-1">
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${subTab === 'friends' ? 100 : 0}%, 0, 0)`,
              }}
              className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc((100%-8px)/2)] rounded-lg bg-[#81B64C] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            />

            <button
              type="button"
              data-testid="profile-tab-overview"
              onClick={() => switchSubTab('overview')}
              className={`relative z-10 inline-flex min-w-[132px] items-center justify-center whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:min-w-[152px] ${
                subTab === 'overview' ? 'text-[#131D0C]' : 'text-[#A3A09A] hover:text-white'
              }`}
            >
              Tổng quan & Ván đấu
            </button>

            <button
              type="button"
              data-testid="profile-tab-friends"
              onClick={() => switchSubTab('friends')}
              className={`relative z-10 inline-flex min-w-[132px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:min-w-[152px] ${
                subTab === 'friends' ? 'text-[#131D0C]' : 'text-[#A3A09A] hover:text-white'
              }`}
            >
              <span>Bạn bè ({overview.friends.length})</span>
              {overview.incoming.length > 0 && (
                <span className="rounded-full bg-[#EF4444] px-1.5 py-0.5 font-mono text-[10px] font-black leading-none text-white">
                  {overview.incoming.length}
                </span>
              )}
            </button>
          </div>

          {overview.incoming.length > 0 && subTab === 'overview' && (
            <button
              type="button"
              onClick={() => switchSubTab('friends')}
              className="hidden items-center gap-1.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-2.5 py-1 text-[11px] font-bold text-[#FDE68A] transition hover:bg-[#F59E0B]/20 sm:inline-flex"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{overview.incoming.length} lời mời kết bạn mới</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Tab Content with Smooth Directional Slide */}
      <div
        key={subTab}
        className={
          tabSlideDir === 'right'
            ? 'animate-ct-tab-slide-right'
            : tabSlideDir === 'left'
              ? 'animate-ct-tab-slide-left'
              : ''
        }
      >
        {subTab === 'overview' ? (
          <div className="space-y-4">
            {/* 4 Clean Balanced Stat Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#9E9B95]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F5C563]/14 text-[#F5C563]">
                    <RatingTrophyIcon className="h-4 w-4" />
                  </span>
                  <span>Hệ số Elo</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-black tabular-nums text-white">
                  {user.eloRating}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#9FD367]">
                  {tierInfo.labelVi}
                </div>
              </div>

              <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#9E9B95]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF8C24]/14">
                    <StreakFlameIcon className="h-4 w-4" />
                  </span>
                  <span>Chuỗi ngày</span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-black tabular-nums text-white">
                    {user.streak}
                  </span>
                  <span className="text-xs font-bold text-[#9E9B95]">ngày</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#F5C563]">
                  {user.xp.toLocaleString('vi-VN')} XP tích lũy
                </div>
              </div>

              <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-3.5">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#9E9B95]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#56B4E9]/14 text-[#56B4E9]">
                      <AcademyMapIcon className="h-4 w-4" />
                    </span>
                    <span>Học Vượt Ải</span>
                  </div>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('learn')}
                      className="text-[11px] font-bold text-[#56B4E9] hover:underline"
                    >
                      Mở
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-mono text-2xl font-black tabular-nums text-white">
                    {completedCampaignTiles}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#8E8C88]">
                    / {TOTAL_CAMPAIGN_TILES} ải
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#161513]">
                  <div
                    className="h-full rounded-full bg-[#56B4E9] transition-all duration-300"
                    style={{ width: `${Math.max(completedCampaignTiles > 0 ? 5 : 0, campaignPct)}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#9E9B95]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#81B64C]/15 text-[#81B64C]">
                    <WinRateChartIcon className="h-4 w-4" />
                  </span>
                  <span>Tỉ lệ thắng</span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-black tabular-nums text-white">
                    {winRate}%
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#9E9B95]">
                    ({totalMatches} ván)
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-bold">
                  <span className="text-[#9FD367]">{wins}T</span>
                  <span className="mx-1 text-[#6E6C68]">·</span>
                  <span className="text-[#CFCBC4]">{draws}H</span>
                  <span className="mx-1 text-[#6E6C68]">·</span>
                  <span className="text-[#F87171]">{losses}B</span>
                </div>
              </div>
            </div>

            {/* Compact 2-Column Achievements Row: Puzzle & Boss Luffy */}
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#A855F7]/15 text-[#C084FC]">
                      <PuzzleKnightIcon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-extrabold text-white">Kỷ lục Puzzle</span>
                    <span className="font-mono text-[11px] text-[#8E8C88]">
                      · {(user.masteredOpeningIds ?? []).length}/8 Khai cuộc ·{' '}
                      {(user.completedEndgameIds ?? []).length}/6 Tàn cuộc
                    </span>
                  </div>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('practice')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#C084FC] transition hover:text-white"
                    >
                      <span>Luyện Puzzle</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#2E2C29] bg-[#191816] px-2.5 py-2">
                    <div className="text-[10.5px] font-semibold text-[#9E9B95]">Blitz 3 phút</div>
                    <div className="mt-0.5 font-mono text-lg font-black tabular-nums text-white">
                      {user.puzzleBestBlitz ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2E2C29] bg-[#191816] px-2.5 py-2">
                    <div className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold text-[#9E9B95]">
                      <span>Sinh tồn</span>
                      <HeartLifeIcon className="h-3 w-3 text-[#EF4444]" />
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-black tabular-nums text-white">
                      {user.puzzleBestSurvival ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2E2C29] bg-[#191816] px-2.5 py-2">
                    <div className="text-[10.5px] font-semibold text-[#9E9B95]">Tọa độ 60s</div>
                    <div className="mt-0.5 font-mono text-lg font-black tabular-nums text-white">
                      {user.coordBest60s ?? 0}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#4A3723] bg-gradient-to-br from-[#251C15] via-[#1F1B18] to-[#1A1816] p-4 lg:col-span-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={
                        (luffyRaidStats?.winsCount ?? 0) > 0 || luffyRaidStats?.voiceUnlocked
                          ? '/assets/bosses/luffy/gear5-avatar.jpg'
                          : '/assets/bosses/luffy/gear1-avatar.jpg'
                      }
                      alt="Boss Luffy"
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#F59E0B]/70 object-cover shadow"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-white">
                          Đấu Boss · Monkey D. Luffy
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#CFCBC4]">
                        Thắng{' '}
                        <strong className="font-mono text-[#9FD367]">
                          {luffyRaidStats?.winsCount ?? 0}
                        </strong>{' '}
                        / <span className="font-mono">{luffyRaidStats?.totalAttempts ?? 0}</span> trận
                      </div>
                    </div>
                  </div>

                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('sparring')}
                      className="shrink-0 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-3 py-1.5 text-xs font-extrabold text-[#FDE68A] transition hover:bg-[#F59E0B]/25"
                    >
                      Đấu Boss
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                  {luffyRaidStats?.fullPowerWin ? (
                    <span className="font-bold text-[#FDE68A]">Danh hiệu: Tứ Hoàng 100% Sức mạnh</span>
                  ) : luffyRaidStats?.voiceUnlocked ? (
                    <span className="font-bold text-[#9FD367]">✓ Đã mở khóa Giọng Gia Sư Luffy</span>
                  ) : (
                    <span className="text-[#A69F95]">Thưởng thắng: Giọng Luffy + 5 Gems</span>
                  )}
                  <span className="font-mono text-[10.5px] text-[#8E8C88]">4 Gear · 5 phút</span>
                </div>
              </div>
            </div>

            {/* Clean Filterable Match History Card */}
            <div className="overflow-hidden rounded-2xl border border-[#34322E] bg-[#22201D]">
              <div className="flex flex-col justify-between gap-3 border-b border-[#2E2C28] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-extrabold text-white sm:text-base">
                    Lịch sử ván đấu
                  </h2>
                  <span className="rounded-md bg-[#181715] px-2 py-0.5 font-mono text-xs font-bold text-[#9E9B95]">
                    {filteredMatches.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Tất cả' },
                      { id: 'win', label: 'Thắng' },
                      { id: 'draw', label: 'Hòa' },
                      { id: 'loss', label: 'Thua' },
                      { id: 'boss', label: 'Đấu Boss' },
                    ] as const
                  ).map((f) => {
                    const active = matchFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMatchFilter(f.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? 'bg-[#81B64C] text-[#131D0C]'
                            : 'bg-[#181715] text-[#9E9B95] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => void loadMatches()}
                    title="Làm mới lịch sử đấu"
                    className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#34322E] bg-[#181715] text-[#9E9B95] transition hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${matchesLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {matchesLoading ? (
                <div className="flex items-center justify-center py-12 text-xs font-semibold text-[#9E9B95]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#81B64C]" />
                  Đang tải lịch sử ván đấu...
                </div>
              ) : matchesError ? (
                <div className="space-y-2.5 p-8 text-center">
                  <p className="text-xs font-semibold text-[#FCA5A5]">{matchesError}</p>
                  <button
                    type="button"
                    onClick={() => void loadMatches()}
                    className="btn-chess-secondary text-xs"
                  >
                    Thử lại
                  </button>
                </div>
              ) : matches.length === 0 ? (
                <div className="space-y-3 px-6 py-10 text-center">
                  <p className="text-sm font-extrabold text-white">Chưa có ván đấu nào được lưu</p>
                  <p className="mx-auto max-w-md text-xs text-[#9E9B95]">
                    Hoàn thành một ván ở <strong>Đấu Bot</strong> hoặc nhập biên bản ở{' '}
                    <strong>Phân Tích Ván</strong> để lưu lại lịch sử và xem độ chính xác của bạn.
                  </p>
                  {onNavigateTab && (
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigateTab('sparring')}
                        className="rounded-xl bg-[#81B64C] px-3.5 py-2 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657]"
                      >
                        Vào Đấu Bot
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('doctor')}
                        className="rounded-xl border border-[#3B3935] bg-[#2B2926] px-3.5 py-2 text-xs font-bold text-[#EBEBEB] transition hover:text-white"
                      >
                        Mở Phân Tích Ván
                      </button>
                    </div>
                  )}
                </div>
              ) : filteredMatches.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8E8C88]">
                  Không có ván đấu nào thuộc bộ lọc này.
                </div>
              ) : (
                <div className="divide-y divide-[#2C2A27]">
                  {filteredMatches.map((m) => {
                    const modeVi =
                      m.mode === 'boss'
                        ? 'Đấu Boss'
                        : m.mode === 'review'
                          ? 'Phân tích'
                          : 'Đấu Bot';
                    const outcomeMeta =
                      m.outcome === 'win'
                        ? {
                            label: 'Thắng',
                            cls: 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#9FD367]',
                          }
                        : m.outcome === 'loss'
                          ? {
                              label: 'Thua',
                              cls: 'border-[#EF4444]/40 bg-[#EF4444]/14 text-[#FCA5A5]',
                            }
                          : {
                              label: 'Hòa',
                              cls: 'border-[#6E6C68]/40 bg-[#3A3834]/50 text-[#D4D2CE]',
                            };

                    return (
                      <div
                        key={m.id}
                        className="flex flex-col justify-between gap-3 px-4 py-3 transition hover:bg-[#282622] sm:flex-row sm:items-center sm:px-5"
                      >
                        {/* Players & Mode */}
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`inline-flex w-14 shrink-0 items-center justify-center rounded-lg border py-1 text-[11px] font-extrabold ${outcomeMeta.cls}`}
                          >
                            {outcomeMeta.label}
                          </span>

                          <div className="min-w-0 space-y-1 text-xs">
                            <div className="flex items-center gap-2">
                              <SideColorChip side="w" />
                              <span className="truncate font-bold text-white">{m.whiteName}</span>
                              {m.whiteElo != null && (
                                <span className="font-mono text-[11px] text-[#8E8C88]">
                                  ({m.whiteElo})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <SideColorChip side="b" />
                              <span className="truncate font-bold text-[#D4D2CE]">
                                {m.blackName}
                              </span>
                              {m.blackElo != null && (
                                <span className="font-mono text-[11px] text-[#8E8C88]">
                                  ({m.blackElo})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Meta & 1-Click Game Review */}
                        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                          <div className="flex items-center gap-3 text-[11px] text-[#9E9B95]">
                            <span className="rounded bg-[#181715] px-2 py-0.5 font-semibold text-[#CFCBC4]">
                              {modeVi}
                            </span>
                            {m.accuracy != null && (
                              <span className="font-mono font-bold text-white">
                                {Math.round(m.accuracy)}% chính xác
                              </span>
                            )}
                            {m.movesCount > 0 && (
                              <span className="font-mono">{m.movesCount} nước</span>
                            )}
                            <span className="hidden md:inline">{formatViDate(m.playedAt)}</span>
                          </div>

                          <button
                            type="button"
                            disabled={!m.pgn?.trim()}
                            onClick={() => onReviewMatchPgn(m.pgn, m.playerSide)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B3935] bg-[#2E2C28] px-3 py-1.5 text-xs font-bold text-white transition hover:border-[#81B64C] hover:bg-[#81B64C] hover:text-[#131D0C] disabled:opacity-40"
                          >
                            <GameIcon name="magnifying-glass" className="h-3.5 w-3.5" />
                            <span>Phân tích</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* 3. Dedicated Effortless Friends & Instant Search View */
          <div className="space-y-4">
            {/* Smart Unified Search Card */}
            <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-white sm:text-base">
                    Tìm & Kết bạn nhanh
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9E9B95]">
                    Gõ tên tài khoản (@username) hoặc Mã ID để tìm tự động và kết bạn chỉ với 1 chạm.
                  </p>
                </div>

                {user.publicCode && (
                  <button
                    type="button"
                    onClick={() => void handleCopyPublicCode()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#383531] bg-[#181715] px-3 py-1.5 font-mono text-xs font-bold text-[#F5C563] transition hover:border-[#81B64C]"
                  >
                    <span>Mã của bạn: {user.publicCode}</span>
                    {copiedId ? (
                      <Check className="h-3.5 w-3.5 text-[#81B64C]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#8E8C88]" />
                    )}
                  </button>
                )}
              </div>

              <form onSubmit={(e) => void handleSearchFriendsSubmit(e)} className="mt-3.5 flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#787570]" />
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => {
                      setFriendQuery(e.target.value);
                      if (friendFeedback) setFriendFeedback(null);
                    }}
                    placeholder="Nhập @username hoặc Mã ID (VD: DC-100001)..."
                    className="w-full rounded-xl border border-[#383531] bg-[#161513] py-2.5 pl-9 pr-9 text-xs font-semibold text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none"
                  />
                  {friendQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setFriendQuery('');
                        setSearchResults([]);
                        setFriendFeedback(null);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#787570] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={searching || friendQuery.trim().length < 2}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 py-2.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657] disabled:opacity-45"
                >
                  {searching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>Tìm</span>
                </button>
              </form>

              {friendFeedback && (
                <div
                  className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    friendFeedback.ok
                      ? 'border-[#81B64C]/40 bg-[#81B64C]/14 text-[#D5F0B5]'
                      : 'border-[#EF4444]/40 bg-[#EF4444]/14 text-[#FECACA]'
                  }`}
                >
                  {friendFeedback.text}
                </div>
              )}

              {/* Instant Live Search Results */}
              {searchResults.length > 0 && (
                <div className="mt-3 divide-y divide-[#2B2926] overflow-hidden rounded-xl border border-[#32302C] bg-[#181715]">
                  {searchResults.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white"
                          style={{ backgroundColor: u.avatarColor || '#81B64C' }}
                        >
                          {(u.displayName || 'K').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-white">{u.displayName}</div>
                          <div className="truncate font-mono text-[11px] text-[#9E9B95]">
                            @{u.username} · {u.publicCode} ·{' '}
                            <span className="text-[#F5C563]">{u.eloRating} Elo</span>
                          </div>
                        </div>
                      </div>

                      {u.relationStatus === 'friends' ? (
                        <span className="shrink-0 rounded-lg bg-[#81B64C]/15 px-2.5 py-1 text-[11px] font-bold text-[#9FD367]">
                          ✓ Bạn bè
                        </span>
                      ) : u.relationStatus === 'outgoing_pending' ? (
                        <span className="shrink-0 rounded-lg bg-[#2A2825] px-2.5 py-1 text-[11px] font-semibold text-[#9E9B95]">
                          Đã gửi lời mời
                        </span>
                      ) : u.relationStatus === 'incoming_pending' ? (
                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => void handleRespondFriend(u.id, 'accept')}
                          className="shrink-0 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657]"
                        >
                          Chấp nhận
                        </button>
                      ) : u.relationStatus === 'self' ? (
                        <span className="shrink-0 text-[11px] font-semibold text-[#787570]">
                          Tài khoản của bạn
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => void handleDirectSendRequest(u.publicCode || u.username)}
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#81B64C] px-3 py-1.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Kết bạn</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Direct send option if user typed an exact code/handle and wants 1-click send */}
              {friendQuery.trim().length >= 3 && !searching && searchResults.length === 0 && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#2F2D29] bg-[#181715] px-3.5 py-2.5 text-xs">
                  <span className="truncate text-[#9E9B95]">
                    Gửi trực tiếp lời mời tới <strong className="text-white">{friendQuery.trim()}</strong>?
                  </span>
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={() => void handleDirectSendRequest(friendQuery)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#81B64C]/50 bg-[#81B64C]/15 px-3 py-1.5 text-xs font-bold text-[#9FD367] transition hover:bg-[#81B64C] hover:text-[#131D0C]"
                  >
                    <Send className="h-3 w-3" />
                    <span>Gửi lời mời</span>
                  </button>
                </div>
              )}
            </div>

            {/* Incoming Friend Requests */}
            {overview.incoming.length > 0 && (
              <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#241E16] p-4">
                <div className="mb-2.5 text-xs font-extrabold text-[#FDE68A]">
                  Lời mời kết bạn đến ({overview.incoming.length})
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {overview.incoming.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[#3A3227] bg-[#1A1714] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-white">{req.displayName}</div>
                        <div className="truncate font-mono text-[11px] text-[#9E9B95]">
                          @{req.username} · {req.eloRating} Elo
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => void handleRespondFriend(req.id, 'accept')}
                          className="rounded-lg bg-[#81B64C] px-2.5 py-1.5 text-xs font-extrabold text-[#131D0C] hover:bg-[#8FC657]"
                        >
                          Đồng ý
                        </button>
                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => void handleRespondFriend(req.id, 'decline')}
                          className="rounded-lg border border-[#3B3935] bg-[#262421] px-2.5 py-1.5 text-xs font-bold text-[#CFCBC4] hover:text-white"
                        >
                          Bỏ qua
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends List + Outgoing Pending */}
            <div className="rounded-2xl border border-[#34322E] bg-[#22201D] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#81B64C]" />
                  <h3 className="text-sm font-extrabold text-white">
                    Danh sách bạn bè ({overview.friends.length})
                  </h3>
                </div>
                {overview.outgoing.length > 0 && (
                  <span className="text-[11px] font-semibold text-[#8E8C88]">
                    Đang chờ phản hồi: {overview.outgoing.length}
                  </span>
                )}
              </div>

              {friendsLoading ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#9E9B95]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#81B64C]" />
                  Đang tải danh sách bạn bè...
                </div>
              ) : overview.friends.length === 0 ? (
                <div className="rounded-xl border border-[#2D2B27] bg-[#181715] px-4 py-8 text-center">
                  <p className="text-xs font-bold text-[#D4D2CE]">Bạn chưa có người bạn nào</p>
                  <p className="mt-1 text-xs text-[#8E8C88]">
                    Gửi mã <strong className="font-mono text-[#F5C563]">{user.publicCode}</strong>{' '}
                    cho bạn bè hoặc tìm tên tài khoản ở ô phía trên để kết nối.
                  </p>
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {overview.friends.map((f) => {
                    const confirmRemove = armedRemoveId === f.id;
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#302E2A] bg-[#181715] p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white"
                            style={{ backgroundColor: f.avatarColor || '#81B64C' }}
                          >
                            {(f.displayName || 'K').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">
                              {f.displayName}
                            </div>
                            <div className="truncate font-mono text-[11px] text-[#9E9B95]">
                              @{f.username} · <span className="text-[#F5C563]">{f.eloRating} Elo</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => {
                            if (!confirmRemove) {
                              setArmedRemoveId(f.id);
                              return;
                            }
                            void handleRespondFriend(f.id, 'remove');
                          }}
                          title="Hủy kết bạn"
                          className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                            confirmRemove
                              ? 'border-[#EF4444] bg-[#EF4444] text-white'
                              : 'border-[#32302C] bg-[#22201D] text-[#9E9B95] hover:border-[#EF4444]/50 hover:text-[#FCA5A5]'
                          }`}
                        >
                          {confirmRemove ? (
                            'Xác nhận xóa?'
                          ) : (
                            <UserMinus className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {overview.outgoing.length > 0 && (
                <div className="mt-4 border-t border-[#2E2C28] pt-3">
                  <div className="mb-2 text-[11px] font-bold text-[#8E8C88]">
                    Lời mời đã gửi ({overview.outgoing.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {overview.outgoing.map((o) => (
                      <span
                        key={o.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F2D29] bg-[#181715] px-2.5 py-1 text-xs text-[#CFCBC4]"
                      >
                        <span className="font-semibold text-white">{o.displayName}</span>
                        <span className="font-mono text-[10.5px] text-[#8E8C88]">@{o.username}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. Security & Password Modal */}
      {securityOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => setSecurityOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#383531] bg-[#1F1D1A] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#2E2C28] pb-3">
              <h3 className="text-sm font-extrabold text-white sm:text-base">
                {hasPasswordSet
                  ? 'Bảo mật tài khoản & Phiên đăng nhập'
                  : isGoogleAuth
                    ? 'Bảo mật tài khoản Google'
                    : 'Đặt mật khẩu bảo vệ tài khoản'}
              </h3>
              <button
                type="button"
                onClick={() => setSecurityOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#9E9B95] hover:bg-[#2A2825] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {securityMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  securityMsg.ok
                    ? 'border-[#81B64C]/40 bg-[#81B64C]/15 text-[#D5F0B5]'
                    : 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FECACA]'
                }`}
              >
                {securityMsg.text}
              </p>
            )}

            {isGoogleAuth && !hasPasswordSet ? (
              <div className="flex items-start gap-3 rounded-xl border border-[#81B64C]/35 bg-[#81B64C]/10 p-3.5 text-xs text-[#D5F0B5]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#9FD367]" />
                <div>
                  Tài khoản <strong>@{user.username}</strong> được bảo vệ trực tiếp qua đăng nhập{' '}
                  <strong>Google</strong>. Bạn có thể quản lý phiên đăng nhập trên các thiết bị bên dưới.
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleChangePasswordSubmit(e)} className="space-y-3">
                {hasPasswordSet ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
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
                      className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                    />
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2.5 text-xs text-[#FDE68A]">
                    Đặt mật khẩu cho <strong>@{user.username}</strong> giúp bạn đăng nhập lại trên
                    mọi thiết bị và bảo vệ ví Gem cùng giọng đọc đã mở.
                  </p>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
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
                    className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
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
                    className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={securityBusy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#81B64C] py-2.5 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657] disabled:opacity-50"
                >
                  {securityBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {hasPasswordSet
                      ? 'Cập nhật mật khẩu & Thu hồi phiên cũ'
                      : 'Lưu mật khẩu bảo vệ'}
                  </span>
                </button>
              </form>
            )}

            <div className="border-t border-[#2E2C28] pt-3">
              <button
                type="button"
                disabled={securityBusy}
                onClick={() => void handleRevokeOtherDevices()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3B3935] bg-[#262421] py-2.5 text-xs font-bold text-[#FCA5A5] transition hover:border-[#EF4444]/60 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Đăng xuất khỏi toàn bộ thiết bị khác</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Edit Profile & Avatar Color Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-2xl border border-[#383531] bg-[#1F1D1A] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#2E2C28] pb-3">
              <h3 className="text-sm font-extrabold text-white sm:text-base">
                Chỉnh sửa hồ sơ cá nhân
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#9E9B95] hover:bg-[#2A2825] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <p className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-3.5 py-2.5 text-xs font-semibold text-[#FECACA]">
                {editError}
              </p>
            )}

            {/* Avatar Color Swatch Selector */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#CFCBC4]">
                Màu biểu tượng đại diện
              </label>
              <div className="flex items-center gap-2">
                {AVATAR_COLOR_SWATCHES.map((hex) => {
                  const selected = editForm.avatarColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setEditForm((f) => ({ ...f, avatarColor: hex }))}
                      className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                        selected ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#1F1D1A]' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Chọn màu ${hex}`}
                    >
                      {selected && <Check className="h-4 w-4 stroke-[3] text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
                Tên hiển thị
              </label>
              <input
                type="text"
                maxLength={28}
                value={editForm.displayName}
                onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
                Tên tài khoản (@username)
              </label>
              <input
                type="text"
                maxLength={24}
                value={editForm.username}
                onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 font-mono text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
              />
            </div>

            {hasPasswordSet &&
              editForm.username.trim().toLowerCase() !== (user.username || '').toLowerCase() && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#FDE68A]">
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
                    className="w-full rounded-xl border border-[#F59E0B]/50 bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
                  />
                </div>
              )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CFCBC4]">
                Lời giới thiệu ngắn
              </label>
              <input
                type="text"
                maxLength={120}
                value={editForm.bio}
                onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                placeholder="Chia sẻ mục tiêu hoặc khai cuộc yêu thích của bạn..."
                className="w-full rounded-xl border border-[#34312D] bg-[#141312] px-3 py-2 text-xs font-semibold text-white focus:border-[#81B64C] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-xl border border-[#3B3935] bg-[#262421] px-4 py-2 text-xs font-bold text-[#CFCBC4] hover:text-white"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-extrabold text-[#131D0C] transition hover:bg-[#8FC657] disabled:opacity-50"
              >
                {savingMeta ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" />
                )}
                <span>Lưu thay đổi</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
