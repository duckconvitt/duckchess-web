import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Gauge,
  KeyRound,
  Mic2,
  Palette,
  Play,
  RotateCcw,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameIcon } from '@/components/GameIcon';
import { BOARD_THEMES, buildMahiruFeedbackFormUrl } from '@/shared/constants';
import type { BoardThemeId, SpecialVoiceId, VoiceGender } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import {
  getProtectedCoachAssetUrl,
  prefetchVietnameseTts,
  speakVietnamese,
  stopSpeech,
  updateLiveSpeechVolume,
  useIsSpeaking,
} from '@/utils/speech';

const SPEED_OPTIONS = [
  { value: 0.9, label: '0.9x', hint: 'Chậm rõ' },
  { value: 1.0, label: '1.0x', hint: 'Chuẩn tự nhiên' },
  { value: 1.15, label: '1.15x', hint: 'Hơi nhanh' },
  { value: 1.3, label: '1.3x', hint: 'Nhanh' },
  { value: 1.5, label: '1.5x', hint: 'Tốc độ cao' },
] as const;

const CHEST_VOICE_PREVIEWS: ReadonlyArray<{
  id: SpecialVoiceId;
  nameVi: string;
  thumbSrc: string;
  accentHex: string;
  rarityVi: string;
}> = [
  {
    id: 'mahiru',
    nameVi: 'Mahiru',
    thumbSrc: '/assets/chest/voices/mahiru.png',
    accentHex: '#3B82F6',
    rarityVi: 'Mil-Spec',
  },
  {
    id: 'dopamine',
    nameVi: 'Đôpamine',
    thumbSrc: '/assets/chest/voices/dopamine.png',
    accentHex: '#8B5CF6',
    rarityVi: 'Restricted',
  },
  {
    id: 'rem',
    nameVi: 'Rem',
    thumbSrc: '/assets/chest/voices/rem.png',
    accentHex: '#EC4899',
    rarityVi: 'Classified',
  },
  {
    id: 'aatrox',
    nameVi: 'Aatrox',
    thumbSrc: '/assets/chest/voices/aatrox.png',
    accentHex: '#EF4444',
    rarityVi: 'Covert',
  },
  {
    id: 'luffy',
    nameVi: 'Luffy',
    thumbSrc: '/assets/chest/voices/luffy.png',
    accentHex: '#F59E0B',
    rarityVi: 'Gold',
  },
];

const SAMPLE_LINES: Array<{
  id: string;
  badge: string;
  mood: 'celebrate' | 'happy' | 'thinking' | 'warning';
  text: string;
}> = [
  {
    id: 'welcome',
    badge: 'Chào mừng',
    mood: 'happy',
    text: 'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
  },
  {
    id: 'brilliant',
    badge: '!! Thiên tài',
    mood: 'celebrate',
    text: 'Nước đi thiên tài! Bạn táo bạo thí Xe ở [f2] để mở toang thế tấn công quyết định vào Vua đối phương.',
  },
  {
    id: 'tactic',
    badge: 'Chiến thuật',
    mood: 'thinking',
    text: 'Hãy quan sát thật kỹ, Tượng [b5] đang ghim chặt Mã [c6] vào Vua ở [e8] phía sau, bạn sẽ đi đâu tiếp theo?',
  },
  {
    id: 'blunder',
    badge: '?? Sai lầm',
    mood: 'warning',
    text: 'Sai lầm nghiêm trọng! Sau nước Tượng ăn [d1], Hậu của bạn ở [h5] bị bỏ không mà không có quân nào bảo vệ.',
  },
];

export interface SettingsViewProps {
  onOpenVoiceChest?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenVoiceChest }) => {
  const {
    boardTheme,
    setBoardTheme,
    voiceGender,
    setVoiceGender,
    voiceVolume,
    setVoiceVolume,
    user,
    voiceMuted,
    toggleVoiceMute,
    voiceRate,
    setVoiceRate,
    sfxMuted,
    toggleSfxMute,
    voiceGrants,
    isMahiruUnlocked,
    isDopamineUnlocked,
    isAatroxUnlocked,
    isRemUnlocked,
    isLuffyUnlocked,
    unlockInternalVoice,
    refreshVoiceStatus,
    gemWalletStatus,
  } = useApp();

  const isSpeaking = useIsSpeaking();
  const [customPrompt, setCustomPrompt] = useState<string>(
    'Quá xuất sắc! Đòn chĩa đôi bằng Mã ở c7 buộc đối thủ phải mất Hậu hoặc mất Xe ngay lập tức.',
  );
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);

  const [inviteCodeInput, setInviteCodeInput] = useState<string>('');
  const [unlockLoading, setUnlockLoading] = useState<boolean>(false);
  const [reviewCheckLoading, setReviewCheckLoading] = useState<boolean>(false);
  const [unlockFeedback, setUnlockFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    prefetchVietnameseTts(
      [...SAMPLE_LINES.map((s) => s.text), customPrompt],
      { gender: voiceGender, rate: voiceRate, muted: voiceMuted },
    );
  }, [voiceGender]);

  useEffect(() => {
    if (!isSpeaking) {
      setActivePreviewId(null);
    }
  }, [isSpeaking]);

  const effectivelyMuted = voiceMuted || voiceVolume <= 0.001;
  const volumePct = effectivelyMuted ? 0 : Math.round(voiceVolume * 100);
  const isCustomVoiceSelected =
    voiceGender === 'mahiru' ||
    voiceGender === 'dopamine' ||
    voiceGender === 'aatrox' ||
    voiceGender === 'rem' ||
    voiceGender === 'luffy';

  const handleChooseVoice = (
    nextVoice: VoiceGender,
    sampleText: string,
    mood: 'happy' | 'celebrate' = 'happy',
  ) => {
    setVoiceGender(nextVoice);
    const nextIsCustom =
      nextVoice === 'mahiru' ||
      nextVoice === 'dopamine' ||
      nextVoice === 'aatrox' ||
      nextVoice === 'rem' ||
      nextVoice === 'luffy';
    const nextRate =
      nextIsCustom && voiceRate > 1.05
        ? 1.0
        : !nextIsCustom && Math.abs(voiceRate - 1.0) < 0.02
          ? 1.3
          : voiceRate;
    if (nextRate !== voiceRate) {
      setVoiceRate(nextRate);
    }
    const vol = voiceVolume > 0.02 ? voiceVolume : 0.85;
    if (voiceMuted) {
      toggleVoiceMute();
    }
    setActivePreviewId(`voice-${nextVoice}`);
    speakVietnamese(sampleText, {
      gender: nextVoice,
      rate: nextRate,
      volume: vol,
      muted: false,
      force: true,
      mood,
    });
  };

  const handlePlayLine = (
    id: string,
    text: string,
    mood: 'celebrate' | 'happy' | 'thinking' | 'warning' = 'happy',
  ) => {
    if (!text.trim()) return;
    if (isSpeaking && activePreviewId === id) {
      stopSpeech();
      setActivePreviewId(null);
      return;
    }
    const vol = voiceVolume > 0.02 ? voiceVolume : 0.85;
    if (voiceMuted) {
      toggleVoiceMute();
    }
    setActivePreviewId(id);
    speakVietnamese(text, {
      gender: voiceGender,
      rate: voiceRate,
      volume: vol,
      muted: false,
      force: true,
      mood,
    });
  };

  const handleVolumeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pct = Number(e.target.value);
    const nextVol = Math.max(0, Math.min(1, pct / 100));
    setVoiceVolume(nextVol);
    updateLiveSpeechVolume(nextVol, nextVol <= 0.001);
  };

  const handleSubmitInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlockLoading) return;
    setUnlockLoading(true);
    setUnlockFeedback(null);
    try {
      const res = await unlockInternalVoice(inviteCodeInput);
      setUnlockFeedback({ ok: res.ok, text: res.messageVi });
      if (res.ok) {
        setInviteCodeInput('');
        const targetVoice: VoiceGender =
          res.voiceId === 'luffy'
            ? 'luffy'
            : res.voiceId === 'rem'
              ? 'rem'
              : res.voiceId === 'aatrox'
                ? 'aatrox'
                : res.voiceId === 'dopamine'
                  ? 'dopamine'
                  : 'mahiru';
        const vol = voiceVolume > 0.02 ? voiceVolume : 0.85;
        if (voiceMuted) toggleVoiceMute();
        speakVietnamese(
          'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
          {
            gender: targetVoice,
            rate: 1.0,
            volume: vol,
            muted: false,
            force: true,
            mood: 'celebrate',
          },
        );
      }
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleSelectGender = (nextGender: VoiceGender) => {
    stopSpeech();
    setActivePreviewId(null);
    setVoiceGender(nextGender);
    const nextIsCustom =
      nextGender === 'mahiru' ||
      nextGender === 'dopamine' ||
      nextGender === 'aatrox' ||
      nextGender === 'rem' ||
      nextGender === 'luffy';
    const nextRate =
      nextIsCustom && voiceRate > 1.05
        ? 1.0
        : !nextIsCustom && Math.abs(voiceRate - 1.0) < 0.02
          ? 1.3
          : voiceRate;
    if (nextRate !== voiceRate) {
      setVoiceRate(nextRate);
    }
  };

  const ownedByVoiceId: Record<SpecialVoiceId, boolean> = {
    mahiru: isMahiruUnlocked,
    dopamine: isDopamineUnlocked,
    rem: isRemUnlocked,
    aatrox: isAatroxUnlocked,
    luffy: isLuffyUnlocked,
  };

  const unlockedInternalCount =
    Number(isMahiruUnlocked) +
    Number(isDopamineUnlocked) +
    Number(isAatroxUnlocked) +
    Number(isRemUnlocked) +
    Number(isLuffyUnlocked);
  const anyInternalUnlocked = unlockedInternalCount > 0;

  const currentVoiceLabel =
    isLuffyUnlocked && voiceGender === 'luffy'
      ? 'Thuyền Trưởng Luffy'
      : isRemUnlocked && voiceGender === 'rem'
        ? 'Hầu Gái Rem'
        : isAatroxUnlocked && voiceGender === 'aatrox'
          ? 'Quỷ Kiếm Aatrox'
          : isDopamineUnlocked && voiceGender === 'dopamine'
            ? 'Full Thanh Đôpamine'
            : isMahiruUnlocked && voiceGender === 'mahiru'
              ? 'Trợ lý Mahiru'
              : voiceGender === 'male'
                ? 'Thầy Nam Minh'
                : 'Cô Hoài My';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 py-2 pb-10 text-slate-100">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-400/[0.15] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-4 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#81B64C]/15 text-[#9FD367] ring-1 ring-[#81B64C]/35 shadow-inner">
            <GameIcon name="cog" className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-black tracking-tight text-white">
              Cài Đặt Giọng Đọc &amp; Giao Diện
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Tùy chỉnh giọng huấn luyện viên, tốc độ đọc lời giảng và màu sắc bàn cờ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {gemWalletStatus && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-[#0E121B] px-3 py-1.5 font-display text-xs font-extrabold tabular-nums text-violet-200 shadow-inner">
              <GameIcon name="emerald" className="h-3.5 w-3.5 text-violet-300" />
              <span>{gemWalletStatus.balance} Gems</span>
            </div>
          )}
          {anyInternalUnlocked && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-[#0E121B] px-3 py-1.5 text-xs font-bold text-amber-200 shadow-inner">
              <Smartphone className="h-3.5 w-3.5 text-amber-400" />
              <span>Gói nội bộ 24/7 • Mobile &amp; Web đã mở khóa</span>
            </div>
          )}
        </div>
      </div>

      {/* Section 1: Voice Character Cards */}
      <section className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Mic2 className="h-4 w-4 text-[#9FD367]" />
            <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
              1. Chọn Giọng Huấn Luyện Viên
            </h2>
          </div>
          <span className="text-xs font-semibold text-slate-300">
            Áp dụng đồng bộ cho Học Vượt Ải, Đấu Bot, Định Vị Elo &amp; Phân Tích Ván
          </span>
        </div>

        <div className="space-y-4 p-5">
          {/* Prominent Voice Loot Chest Showcase Banner */}
          <div
            data-testid="settings-voice-chest-banner"
            className="relative overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-[#1C1833] via-[#151B2C] to-[#211A14] p-4 sm:p-5 shadow-[0_16px_40px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-500/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-14 -left-10 h-44 w-44 rounded-full bg-violet-500/15 blur-3xl"
            />

            <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                <div
                  onClick={onOpenVoiceChest}
                  role={onOpenVoiceChest ? 'button' : undefined}
                  tabIndex={onOpenVoiceChest ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (onOpenVoiceChest && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onOpenVoiceChest();
                    }
                  }}
                  className={`relative flex h-24 w-24 sm:h-28 sm:w-28 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-[#0E121B]/95 p-2 shadow-[0_0_28px_rgba(245,158,11,0.24)] ${
                    onOpenVoiceChest ? 'cursor-pointer transition hover:scale-[1.03] hover:border-amber-300' : ''
                  }`}
                >
                  <img
                    src="/assets/chest/voice-chest.png"
                    alt="Rương Báu Giọng Đọc"
                    className="h-full w-full object-contain select-none drop-shadow-[0_6px_14px_rgba(245,158,11,0.4)]"
                  />
                  <span className="absolute -bottom-2 rounded-full border border-amber-300/60 bg-[#1B140C] px-2 py-0.5 font-display text-[10px] font-black tabular-nums text-amber-300 shadow">
                    10 GEMS
                  </span>
                </div>

                <div className="flex-1 space-y-2.5 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/20 px-2.5 py-0.5 font-display text-[11px] font-extrabold uppercase tracking-wider text-violet-200">
                      <GameIcon name="sparkles" className="h-3 w-3 text-amber-300" />
                      Gacha Bảo Hiểm Không Trùng
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-display text-[11px] font-extrabold tabular-nums ${
                        unlockedInternalCount >= 5
                          ? 'border border-[#81B64C]/50 bg-[#81B64C]/20 text-[#B8EB85]'
                          : 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {unlockedInternalCount}/5 đã sở hữu
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-black tracking-tight text-white">
                      Rương Báu Giọng Đọc (10 Gems)
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                      Sưu tầm trọn bộ 5 giọng Huấn luyện viên Anime &amp; Chiến Tướng hoạt động 24/7 trên cả
                      điện thoại và máy tính — mỗi lần mở rương chắc chắn trúng 1 giọng mới chưa sở hữu!
                    </p>
                  </div>

                  {/* 5 Public Preview Thumbnails with Owned Checkmarks */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                    {CHEST_VOICE_PREVIEWS.map((item) => {
                      const owned = ownedByVoiceId[item.id];
                      return (
                        <div
                          key={item.id}
                          title={`${item.nameVi} (${item.rarityVi}) — ${owned ? 'Đã sở hữu' : 'Chưa sở hữu'}`}
                          className={`group relative flex items-center gap-2 rounded-xl border px-2 py-1.5 transition ${
                            owned
                              ? 'border-[#81B64C]/60 bg-[#0E1814]/95 shadow-[0_0_14px_rgba(129,182,76,0.18)]'
                              : 'border-slate-400/20 bg-[#0E121B]/90'
                          }`}
                        >
                          <div
                            className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-[#161C2B] ring-1"
                            style={{
                              boxShadow: `inset 0 0 10px ${item.accentHex}33`,
                              borderColor: item.accentHex,
                            }}
                          >
                            <img
                              src={item.thumbSrc}
                              alt={item.nameVi}
                              className="h-full w-full object-cover object-top select-none"
                            />
                            <span
                              className="absolute inset-x-0 bottom-0 h-[2.5px]"
                              style={{ backgroundColor: item.accentHex }}
                            />
                          </div>
                          <div className="pr-1 text-left">
                            <div className="flex items-center gap-1">
                              <span className="font-display text-[11px] font-extrabold text-white">
                                {item.nameVi}
                              </span>
                              {owned && (
                                <span
                                  aria-label={`Đã sở hữu ${item.nameVi}`}
                                  className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#81B64C] text-white shadow"
                                >
                                  <Check className="h-2.5 w-2.5" strokeWidth={3.2} />
                                </span>
                              )}
                            </div>
                            <span
                              className="block font-mono text-[9.5px] font-bold"
                              style={{ color: owned ? '#9FD367' : item.accentHex }}
                            >
                              {owned ? 'Đã sở hữu' : item.rarityVi}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {onOpenVoiceChest && (
                <div className="flex shrink-0 flex-col items-stretch sm:items-center lg:items-end gap-1.5">
                  <button
                    type="button"
                    data-testid="settings-open-voice-chest-btn"
                    onClick={onOpenVoiceChest}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] px-5 py-3 font-display text-xs sm:text-sm font-black tracking-wide text-[#17120A] shadow-[0_4px_0_#92400E,0_0_26px_rgba(245,158,11,0.45)] transition duration-150 hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#92400E]"
                  >
                    <GameIcon name="sparkles" className="h-4 w-4 text-[#17120A]" />
                    <span>Mở Rương Voice • 10 Gems</span>
                  </button>
                  <span className="text-center lg:text-right text-[11px] font-semibold text-slate-300">
                    {unlockedInternalCount >= 5
                      ? 'Bạn đã sưu tầm đủ 5/5 giọng đọc đặc biệt!'
                      : 'Điểm danh mỗi ngày hoặc ủng hộ để nhận Gems'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Unlocked Internal Voice Cards */}
          {anyInternalUnlocked && (
            <div
              className={`grid grid-cols-1 gap-4 ${
                unlockedInternalCount >= 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
              }`}
            >
              {isLuffyUnlocked && (
                <div
                  data-testid="settings-voice-card-luffy"
                  onClick={() =>
                    handleChooseVoice(
                      'luffy',
                      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                      'celebrate',
                    )
                  }
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                    voiceGender === 'luffy'
                      ? 'border-[#F59E0B] bg-gradient-to-br from-[#2D2013] via-[#1E1A22] to-[#121622] shadow-[0_0_28px_rgba(245,158,11,0.24)]'
                      : 'border-slate-400/[0.16] bg-[#121723] hover:border-amber-500/50 hover:bg-[#192030]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="relative flex h-44 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#5A3412]/70 to-[#0E121B]/95 p-2 ring-1 ring-white/10">
                      <img
                        src={getProtectedCoachAssetUrl('luffy.png', voiceGrants.luffy)}
                        alt="Thuyền Trưởng Luffy Voice"
                        className={`h-full w-full rounded-xl object-cover select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)] transition-transform duration-300 ${
                          voiceGender === 'luffy' && isSpeaking
                            ? 'scale-105'
                            : 'group-hover:scale-[1.03]'
                        }`}
                      />
                      {voiceGender === 'luffy' && isSpeaking && (
                        <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#F59E0B]/75 bg-[#0E121B]/95 px-1.5 py-1 shadow">
                          <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#F59E0B] [animation-duration:500ms]" />
                          <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#FDE68A] [animation-delay:110ms] [animation-duration:440ms]" />
                          <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#F59E0B] [animation-delay:210ms] [animation-duration:560ms]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/40">
                          <GameIcon name="trophy-cup" className="h-3 w-3" />
                          Chiến lợi phẩm Đấu Boss • 24/7
                        </span>
                        {voiceGender === 'luffy' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-black text-white">
                        Thuyền Trưởng Luffy
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Giọng gia sư nhiệt huyết, máu lửa kèm điệu cười Shishishi đặc trưng của Băng
                        Mũ Rơm — thu phục khi đánh bại Boss Luffy Tiến Hóa.
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleChooseVoice(
                              'luffy',
                              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                              'celebrate',
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                            voiceGender === 'luffy'
                              ? 'bg-[#F59E0B] text-[#14110E] shadow hover:bg-[#FBBF24]'
                              : 'border border-slate-400/20 bg-[#21283A] text-white hover:bg-[#2A3349]'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {voiceGender === 'luffy' ? 'Nghe thử giọng Luffy' : 'Chọn & Nghe thử'}
                        </button>

                        {voiceGender === 'luffy' && (
                          <button
                            type="button"
                            data-testid="settings-default-voice-from-luffy-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectGender('female');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:text-white"
                            title="Chuyển về giọng mặc định Cô Hoài My (gói giọng đã mở khóa vẫn được giữ nguyên)"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#9FD367]" />
                            Dùng giọng mặc định
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isRemUnlocked && (
                <div
                  data-testid="settings-voice-card-rem"
                  onClick={() =>
                    handleChooseVoice(
                      'rem',
                      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
                      'celebrate',
                    )
                  }
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                    voiceGender === 'rem'
                      ? 'border-[#60A5FA] bg-gradient-to-br from-[#192B44] via-[#172133] to-[#121622] shadow-[0_0_28px_rgba(96,165,250,0.22)]'
                      : 'border-slate-400/[0.16] bg-[#121723] hover:border-sky-400/50 hover:bg-[#192030]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#233E63]/70 to-[#0E121B]/95 p-2 ring-1 ring-white/10">
                      <img
                        src={getProtectedCoachAssetUrl('rem.png', voiceGrants.rem)}
                        alt="Hầu Gái Rem Voice"
                        className={`h-full w-full object-contain select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.72)] transition-transform duration-300 ${
                          voiceGender === 'rem' && isSpeaking
                            ? 'scale-105'
                            : 'group-hover:scale-[1.03]'
                        }`}
                      />
                      {voiceGender === 'rem' && isSpeaking && (
                        <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#60A5FA]/75 bg-[#0E121B]/95 px-1.5 py-1 shadow">
                          <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#60A5FA] [animation-duration:500ms]" />
                          <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#BAE6FD] [animation-delay:110ms] [animation-duration:440ms]" />
                          <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#60A5FA] [animation-delay:210ms] [animation-duration:560ms]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#60A5FA]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#BAE6FD] ring-1 ring-[#60A5FA]/40">
                          <GameIcon name="sparkles" className="h-3 w-3" />
                          Nội bộ riêng tư • 24/7
                        </span>
                        {voiceGender === 'rem' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-black text-white">Hầu Gái Rem</h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Giọng hầu gái dịu dàng, trong trẻo và tận tụy đồng hành cùng bạn qua từng nước
                        cờ — hoạt động 24/7 trên cả điện thoại và máy tính.
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleChooseVoice(
                              'rem',
                              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                              'celebrate',
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                            voiceGender === 'rem'
                              ? 'bg-[#3B82F6] text-white shadow hover:bg-[#60A5FA]'
                              : 'border border-slate-400/20 bg-[#21283A] text-white hover:bg-[#2A3349]'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {voiceGender === 'rem' ? 'Nghe thử giọng Rem' : 'Chọn & Nghe thử'}
                        </button>

                        {voiceGender === 'rem' && (
                          <button
                            type="button"
                            data-testid="settings-default-voice-from-rem-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectGender('female');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:text-white"
                            title="Chuyển về giọng mặc định Cô Hoài My (gói giọng đã mở khóa vẫn được giữ nguyên)"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#9FD367]" />
                            Dùng giọng mặc định
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isAatroxUnlocked && (
                <div
                  data-testid="settings-voice-card-aatrox"
                  onClick={() =>
                    handleChooseVoice(
                      'aatrox',
                      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                      'celebrate',
                    )
                  }
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                    voiceGender === 'aatrox'
                      ? 'border-[#EF4444] bg-gradient-to-br from-[#33161B] via-[#221722] to-[#121622] shadow-[0_0_28px_rgba(239,68,68,0.20)]'
                      : 'border-slate-400/[0.16] bg-[#121723] hover:border-rose-500/50 hover:bg-[#192030]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#4B191D]/70 to-[#0E121B]/95 p-2 ring-1 ring-white/10">
                      <img
                        src={getProtectedCoachAssetUrl('aatrox.png', voiceGrants.aatrox)}
                        alt="Quỷ Kiếm Aatrox Voice"
                        className={`h-full w-full object-contain select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)] transition-transform duration-300 ${
                          voiceGender === 'aatrox' && isSpeaking
                            ? 'scale-105'
                            : 'group-hover:scale-[1.03]'
                        }`}
                      />
                      {voiceGender === 'aatrox' && isSpeaking && (
                        <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#EF4444]/75 bg-[#0E121B]/95 px-1.5 py-1 shadow">
                          <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#EF4444] [animation-duration:500ms]" />
                          <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#FCA5A5] [animation-delay:110ms] [animation-duration:440ms]" />
                          <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#EF4444] [animation-delay:210ms] [animation-duration:560ms]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EF4444]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FCA5A5] ring-1 ring-[#EF4444]/40">
                          <GameIcon name="crossed-swords" className="h-3 w-3" />
                          Nội bộ riêng tư • 24/7
                        </span>
                        {voiceGender === 'aatrox' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-black text-white">
                        Quỷ Kiếm Aatrox
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Giọng chiến tướng trầm hùng, đanh thép và uy lực trên từng nước cờ — hoạt động
                        24/7 trên cả điện thoại và máy tính.
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleChooseVoice(
                              'aatrox',
                              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                              'celebrate',
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                            voiceGender === 'aatrox'
                              ? 'bg-[#DC2626] text-white shadow hover:bg-[#EF4444]'
                              : 'border border-slate-400/20 bg-[#21283A] text-white hover:bg-[#2A3349]'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {voiceGender === 'aatrox' ? 'Nghe thử Aatrox' : 'Chọn & Nghe thử'}
                        </button>

                        {voiceGender === 'aatrox' && (
                          <button
                            type="button"
                            data-testid="settings-default-voice-from-aatrox-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectGender('female');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:text-white"
                            title="Chuyển về giọng mặc định Cô Hoài My (gói giọng đã mở khóa vẫn được giữ nguyên)"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#9FD367]" />
                            Dùng giọng mặc định
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isDopamineUnlocked && (
                <div
                  data-testid="settings-voice-card-dopamine"
                  onClick={() =>
                    handleChooseVoice(
                      'dopamine',
                      'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                      'celebrate',
                    )
                  }
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                    voiceGender === 'dopamine'
                      ? 'border-[#FF9F43] bg-gradient-to-br from-[#30231A] via-[#211E28] to-[#121622] shadow-[0_0_28px_rgba(255,159,67,0.18)]'
                      : 'border-slate-400/[0.16] bg-[#121723] hover:border-orange-400/50 hover:bg-[#192030]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#45311E]/65 to-[#0E121B]/95 p-2 ring-1 ring-white/10">
                      <img
                        src={getProtectedCoachAssetUrl('dopamine.png', voiceGrants.dopamine)}
                        alt="Full Thanh Dopamine Voice"
                        className={`h-full w-full object-contain select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)] transition-transform duration-300 ${
                          voiceGender === 'dopamine' && isSpeaking
                            ? 'scale-105'
                            : 'group-hover:scale-[1.03]'
                        }`}
                      />
                      {voiceGender === 'dopamine' && isSpeaking && (
                        <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#FF9F43]/75 bg-[#0E121B]/95 px-1.5 py-1 shadow">
                          <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#FF9F43] [animation-duration:500ms]" />
                          <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#FFC37D] [animation-delay:110ms] [animation-duration:440ms]" />
                          <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#FF9F43] [animation-delay:210ms] [animation-duration:560ms]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9F43]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FFC078] ring-1 ring-[#FF9F43]/40">
                          <GameIcon name="flame" className="h-3 w-3" />
                          Nội bộ riêng tư • 24/7
                        </span>
                        {voiceGender === 'dopamine' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-black text-white">
                        Full Thanh Đôpamine
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Giọng bình luận bùng nổ năng lượng, hoạt động 24/7 trên cả điện thoại và máy
                        tính không cần bật PC nhà.
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleChooseVoice(
                              'dopamine',
                              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                              'celebrate',
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                            voiceGender === 'dopamine'
                              ? 'bg-[#FF9F43] text-[#1D140B] shadow hover:bg-[#FFB063]'
                              : 'border border-slate-400/20 bg-[#21283A] text-white hover:bg-[#2A3349]'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {voiceGender === 'dopamine' ? 'Nghe thử Đôpamine' : 'Chọn & Nghe thử'}
                        </button>

                        {voiceGender === 'dopamine' && (
                          <button
                            type="button"
                            data-testid="settings-default-voice-from-dopamine-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectGender('female');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:text-white"
                            title="Chuyển về giọng mặc định Cô Hoài My (gói giọng đã mở khóa vẫn được giữ nguyên)"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#9FD367]" />
                            Dùng giọng mặc định
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isMahiruUnlocked && (
                <div
                  data-testid="settings-voice-card-mahiru"
                  onClick={() =>
                    handleChooseVoice(
                      'mahiru',
                      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
                      'celebrate',
                    )
                  }
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                    voiceGender === 'mahiru'
                      ? 'border-[#E5B869] bg-gradient-to-br from-[#2B2620] via-[#1E202B] to-[#121622] shadow-[0_0_28px_rgba(229,184,105,0.18)]'
                      : 'border-slate-400/[0.16] bg-[#121723] hover:border-amber-300/50 hover:bg-[#192030]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#3A3229]/60 to-[#0E121B]/95 p-2 ring-1 ring-white/10">
                      <img
                        src={getProtectedCoachAssetUrl('mahiru.png', voiceGrants.mahiru)}
                        alt="Mahiru Internal Voice"
                        className={`h-full w-full object-contain select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)] transition-transform duration-300 ${
                          voiceGender === 'mahiru' && isSpeaking
                            ? 'scale-105'
                            : 'group-hover:scale-[1.03]'
                        }`}
                      />
                      {voiceGender === 'mahiru' && isSpeaking && (
                        <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#E5B869]/70 bg-[#0E121B]/95 px-1.5 py-1 shadow">
                          <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#E5B869] [animation-duration:500ms]" />
                          <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#F7D996] [animation-delay:110ms] [animation-duration:440ms]" />
                          <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#E5B869] [animation-delay:210ms] [animation-duration:560ms]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E5B869]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F5D28B] ring-1 ring-[#E5B869]/40">
                          <GameIcon name="sparkles" className="h-3 w-3" />
                          Nội bộ riêng tư • 24/7
                        </span>
                        {voiceGender === 'mahiru' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang chọn
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-black text-white">
                        Trợ Lý Mahiru (Gói Giọng Nội Bộ)
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Hoạt động 24/7 trên cả điện thoại và máy tính không cần bật PC nhà, phủ trọn
                        vẹn Học Vượt Ải, Định Vị Elo, Đấu Bot và Phân Tích Ván.
                      </p>

                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleChooseVoice(
                              'mahiru',
                              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                              'celebrate',
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                            voiceGender === 'mahiru'
                              ? 'bg-[#E5B869] text-[#1A1610] shadow hover:bg-[#F0C77B]'
                              : 'border border-slate-400/20 bg-[#21283A] text-white hover:bg-[#2A3349]'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {voiceGender === 'mahiru' ? 'Nghe thử giọng Mahiru' : 'Chọn & Nghe thử'}
                        </button>

                        {voiceGender === 'mahiru' && (
                          <button
                            type="button"
                            data-testid="settings-default-voice-from-mahiru-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectGender('female');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:text-white"
                            title="Chuyển về giọng mặc định Cô Hoài My (gói giọng đã mở khóa vẫn được giữ nguyên)"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#9FD367]" />
                            Dùng giọng mặc định
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Standard Legal Voices (Always visible) */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div
              data-testid="settings-voice-card-female"
              onClick={() =>
                handleChooseVoice(
                  'female',
                  'Đúng bài sách khai cuộc, bạn đưa Mã lên c3 và Tượng lên c4 giúp kiểm soát trung tâm rất nhanh.',
                )
              }
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 p-4 transition ${
                voiceGender === 'female'
                  ? 'border-[#81B64C] bg-gradient-to-br from-[#1B2A20] to-[#131A26] shadow-[0_0_20px_rgba(129,182,76,0.16)]'
                  : 'border-slate-400/[0.16] bg-[#121723] hover:border-slate-400/30 hover:bg-[#192030]'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-extrabold text-white">
                    Cô Hoài My (Nữ)
                  </span>
                  {voiceGender === 'female' && (
                    <span className="rounded-full bg-[#81B64C]/20 px-2 py-0.5 text-[10px] font-bold text-[#9FD367]">
                      Đang chọn
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">
                  Giọng nữ Neural tiêu chuẩn, phát âm rõ ràng, tốc độ phản hồi tức thì.
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleChooseVoice(
                    'female',
                    'Đúng bài sách khai cuộc, bạn đưa Mã lên c3 và Tượng lên c4 giúp kiểm soát trung tâm rất nhanh.',
                  );
                }}
                className="shrink-0 rounded-xl border border-slate-400/20 bg-[#21283A] px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-[#2A3349]"
              >
                Chọn
              </button>
            </div>

            <div
              data-testid="settings-voice-card-male"
              onClick={() =>
                handleChooseVoice(
                  'male',
                  'Trong tàn cuộc Vua và Tốt, việc đưa Vua chiếm thế đối diện ở ô e6 sẽ quyết định kết quả ván đấu.',
                )
              }
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 p-4 transition ${
                voiceGender === 'male'
                  ? 'border-[#81B64C] bg-gradient-to-br from-[#1B2A20] to-[#131A26] shadow-[0_0_20px_rgba(129,182,76,0.16)]'
                  : 'border-slate-400/[0.16] bg-[#121723] hover:border-slate-400/30 hover:bg-[#192030]'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-extrabold text-white">
                    Thầy Nam Minh (Nam)
                  </span>
                  {voiceGender === 'male' && (
                    <span className="rounded-full bg-[#81B64C]/20 px-2 py-0.5 text-[10px] font-bold text-[#9FD367]">
                      Đang chọn
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">
                  Giọng nam trầm ổn định, phù hợp phân tích chiến lược và tàn cuộc.
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleChooseVoice(
                    'male',
                    'Trong tàn cuộc Vua và Tốt, việc đưa Vua chiếm thế đối diện ở ô e6 sẽ quyết định kết quả ván đấu.',
                  );
                }}
                className="shrink-0 rounded-xl border border-slate-400/20 bg-[#21283A] px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-[#2A3349]"
              >
                Chọn
              </button>
            </div>
          </div>

          {/* Discreet Internal Invite Code Unlock Box */}
          {(!isMahiruUnlocked ||
            !isDopamineUnlocked ||
            !isAatroxUnlocked ||
            !isRemUnlocked ||
            !isLuffyUnlocked) && (
            <form
              onSubmit={handleSubmitInviteCode}
              className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3.5 shadow-inner"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    {anyInternalUnlocked
                      ? 'Mở khóa thêm gói giọng nội bộ khác (1 mã / 1 tài khoản duy nhất):'
                      : 'Mã mở khóa gói giọng nội bộ (1 mã / 1 tài khoản duy nhất • tự đồng bộ điện thoại & web):'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    data-testid="internal-voice-code-input"
                    value={inviteCodeInput}
                    onChange={(e) => setInviteCodeInput(e.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Nhập mã nội bộ..."
                    className="w-full sm:w-56 rounded-xl border border-slate-400/[0.18] bg-[#141926] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder:text-slate-500 transition focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25"
                  />
                  <button
                    type="submit"
                    data-testid="internal-voice-unlock-btn"
                    disabled={unlockLoading || !inviteCodeInput.trim()}
                    className="btn-chess-secondary shrink-0 px-3.5 py-1.5 text-xs font-extrabold"
                  >
                    {unlockLoading ? 'Đang kiểm tra...' : 'Mở khóa'}
                  </button>
                </div>
              </div>
              {unlockFeedback && (
                <p
                  className={`mt-2 text-xs font-semibold ${
                    unlockFeedback.ok ? 'text-[#9FD367]' : 'text-rose-300'
                  }`}
                >
                  {unlockFeedback.text}
                </p>
              )}
              {!isMahiruUnlocked && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px]">
                  <span className="text-slate-400">
                    Gửi đánh giá trên Google Form để hệ thống tự động mở khóa Mahiru theo ID:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildMahiruFeedbackFormUrl(user)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-extrabold text-amber-300 transition hover:text-amber-200 hover:underline"
                    >
                      <GameIcon name="quill-ink" className="h-3.5 w-3.5" />
                      <span>Viết đánh giá tặng Voice Mahiru</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      data-testid="check-review-reward-btn"
                      disabled={reviewCheckLoading}
                      onClick={async () => {
                        setReviewCheckLoading(true);
                        setUnlockFeedback(null);
                        try {
                          const res = await refreshVoiceStatus({ forceFormSync: true });
                          if (res.mahiruUnlocked) {
                            setUnlockFeedback({
                              ok: true,
                              text: 'Đã xác nhận đánh giá và tự động mở khóa Trợ lý Mahiru cho tài khoản của bạn!',
                            });
                          } else {
                            setUnlockFeedback({
                              ok: false,
                              text: `Chưa tìm thấy đánh giá khớp với ID ${
                                user?.publicCode ?? `@${user?.username ?? ''}`
                              }. Hãy bấm Gửi (Submit) trên Google Form rồi bấm lại nhé!`,
                            });
                          }
                        } finally {
                          setReviewCheckLoading(false);
                        }
                      }}
                      className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 transition hover:border-amber-300 hover:text-white disabled:opacity-50"
                    >
                      {reviewCheckLoading ? 'Đang đối chiếu...' : 'Đã gửi Form? Nhận ngay'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </section>

      {/* Section 2: Volume, Speed & Live Voice Playground */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
            <Gauge className="h-4 w-4 text-[#9FD367]" />
            <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
              2. Âm Lượng &amp; Tốc Độ Đọc
            </h2>
          </div>

          <div className="space-y-4 p-5">
            <div className="space-y-2 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3.5 shadow-inner">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">Âm lượng lời giảng</span>
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-extrabold tabular-nums text-[#9FD367]">
                    {volumePct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!effectivelyMuted) stopSpeech();
                      toggleVoiceMute();
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      effectivelyMuted
                        ? 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border border-slate-400/20 bg-[#1F2637] text-slate-200 hover:text-white'
                    }`}
                  >
                    {effectivelyMuted ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" /> Đang tắt
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-[#9FD367]" /> Đang bật
                      </>
                    )}
                  </button>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumePct}
                onChange={handleVolumeInput}
                className="h-2 w-full cursor-pointer accent-[#81B64C]"
              />
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3.5 shadow-inner">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">Tốc độ phát giọng</span>
                <span className="text-[11px] font-semibold text-[#9FD367]">
                  {isCustomVoiceSelected ? 'Khuyên dùng: 1.0x' : 'Khuyên dùng: 1.3x'}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {SPEED_OPTIONS.map((opt) => {
                  const active = Math.abs(voiceRate - opt.value) < 0.03;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setVoiceRate(opt.value)}
                      title={opt.hint}
                      className={`flex flex-col items-center rounded-xl border py-2 text-xs font-extrabold transition ${
                        active
                          ? 'border-[#81B64C] bg-[#81B64C]/20 text-white shadow-[0_0_12px_rgba(129,182,76,0.2)]'
                          : 'border-slate-400/[0.14] bg-[#161C2B] text-slate-400 hover:border-slate-400/30 hover:text-white'
                      }`}
                    >
                      <span className="font-display tabular-nums">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-[#9FD367]" />
              <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
                Nghe Thử Lời Giảng Mẫu
              </h2>
            </div>
            <span className="rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2.5 py-1 text-[11px] font-bold text-slate-200">
              Giọng hiện tại: <span className="text-[#9FD367]">{currentVoiceLabel}</span>
            </span>
          </div>

          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SAMPLE_LINES.map((item) => {
                const playingThis = isSpeaking && activePreviewId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePlayLine(item.id, item.text, item.mood)}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                      playingThis
                        ? 'border-[#81B64C] bg-[#19281F] shadow-[0_0_16px_rgba(129,182,76,0.16)]'
                        : 'border-slate-400/[0.15] bg-[#0E121B] hover:border-slate-400/30 hover:bg-[#151B29]'
                    }`}
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1F2637] text-[#9FD367]">
                      {playingThis ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[11px] font-extrabold text-[#9FD367]">
                        {item.badge}
                      </div>
                      <div className="line-clamp-2 text-xs text-slate-300">{item.text}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3.5 shadow-inner">
              <label
                htmlFor="custom-voice-test-input"
                className="block text-xs font-bold text-slate-200"
              >
                Thử câu tình huống cờ vua (hỗ trợ ký hiệu như Qxf7#, Rxf2!!, O-O):
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="custom-voice-test-input"
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handlePlayLine('custom', customPrompt, 'happy');
                    }
                  }}
                  placeholder="Nhập tình huống cờ vua muốn nghe thử..."
                  className="flex-1 rounded-xl border border-slate-400/[0.18] bg-[#141926] px-3.5 py-2 text-xs sm:text-sm text-[#F1F5F9] placeholder:text-slate-500 transition focus:border-[#81B64C] focus:outline-none focus:ring-2 focus:ring-[#81B64C]/25"
                />
                <button
                  type="button"
                  data-testid="settings-play-custom-btn"
                  onClick={() => handlePlayLine('custom', customPrompt, 'happy')}
                  className="btn-chess-primary shrink-0 px-4 py-2 text-xs"
                >
                  {isSpeaking && activePreviewId === 'custom' ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" /> Dừng đọc
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" /> Đọc thử ngay
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Section 3: Board Color Theme & Wooden Sound Effects */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#9FD367]" />
              <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
                3. Màu Sắc Bàn Cờ
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-300">
              {BOARD_THEMES[boardTheme].labelVi}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 p-5 sm:grid-cols-3">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
              const t = BOARD_THEMES[id];
              const active = boardTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`settings-board-theme-${id}`}
                  onClick={() => setBoardTheme(id)}
                  className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 text-left transition ${
                    active
                      ? 'border-[#81B64C] bg-[#19281F] text-white shadow-[0_0_16px_rgba(129,182,76,0.16)]'
                      : 'border-slate-400/[0.15] bg-[#0E121B] text-slate-300 hover:border-slate-400/30 hover:bg-[#151B29] hover:text-white'
                  }`}
                >
                  <div className="grid h-9 w-9 shrink-0 grid-cols-2 overflow-hidden rounded-lg ring-1 ring-white/15 shadow">
                    <div style={{ backgroundColor: t.lightHex }} />
                    <div style={{ backgroundColor: t.darkHex }} />
                    <div style={{ backgroundColor: t.darkHex }} />
                    <div style={{ backgroundColor: t.lightHex }} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-white">{t.labelVi}</div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      {t.shortVi} · {t.darkHex}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <GameIcon name="crossed-swords" className="h-4 w-4 text-[#9FD367]" />
              <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
                Âm Thanh Quân Cờ
              </h2>
            </div>
            <button
              type="button"
              data-testid="settings-toggle-sfx-btn"
              onClick={toggleSfxMute}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                !sfxMuted
                  ? 'bg-[#81B64C]/20 text-[#A7DC74] ring-1 ring-[#81B64C]/50 hover:bg-[#81B64C]/30'
                  : 'border border-slate-400/20 bg-[#0E121B] text-slate-300 hover:text-white'
              }`}
            >
              {sfxMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {sfxMuted ? 'Đang tắt tiếng cờ' : 'Đang bật tiếng cờ'}
            </button>
          </div>

          <div className="space-y-3.5 p-5">
            <p className="text-xs leading-relaxed text-slate-300">
              Tách biệt hoàn toàn với Giọng đọc Huấn luyện viên: bạn có thể tắt tiếng gõ quân cờ gỗ
              hoặc giữ tiếng gõ cờ thực chiến khi tắt giọng bình luận.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              {(
                [
                  { kind: 'move', labelVi: 'Đi quân' },
                  { kind: 'capture', labelVi: 'Ăn quân' },
                  { kind: 'check', labelVi: 'Chiếu Vua' },
                  { kind: 'promote', labelVi: 'Phong cấp' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.kind}
                  type="button"
                  disabled={sfxMuted}
                  onClick={() => playMoveSound(btn.kind)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#81B64C]/60 hover:bg-[#151B29] hover:text-white disabled:opacity-40"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#9FD367]" />
                  {btn.labelVi}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Permanent Feedback & Bug Report Card */}
      <section
        data-testid="settings-feedback-card"
        className="overflow-hidden rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-5 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)]"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <GameIcon name="quill-ink" className="h-4 w-4 text-[#9FD367]" />
                <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
                  4. Đóng Góp Ý Kiến &amp; Báo Lỗi DuckChess
                </h2>
              </div>
              {isMahiruUnlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74] ring-1 ring-[#81B64C]/40">
                  <CheckCircle2 className="h-3 w-3" />
                  Đã nhận thưởng Voice Mahiru
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200 ring-1 ring-amber-400/40">
                  <GameIcon name="present" className="h-3 w-3 text-amber-300" />
                  Tặng miễn phí Voice Mahiru
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Mọi ý kiến đóng góp, đề xuất tính năng hoặc báo lỗi của bạn đều giúp học viện cờ vua
              DuckChess hoàn thiện hơn mỗi ngày. Mã định danh tài khoản của bạn được điền sẵn trên
              biểu mẫu.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a
              href={buildMahiruFeedbackFormUrl(user)}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="settings-feedback-form-link"
              className="btn-chess-primary px-4 py-2.5 text-xs"
            >
              <GameIcon name="quill-ink" className="h-4 w-4" />
              <span>Mở biểu mẫu góp ý &amp; Báo lỗi</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      <p className="pt-1 text-center text-[11px] text-slate-500">
        Biểu tượng trò chơi: Game-Icons.net (CC BY 3.0)
      </p>
    </div>
  );
};
