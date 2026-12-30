import React, { useEffect, useState } from 'react';
import {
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
import { ChessPieceSvg } from '@/components/ChessPieces';
import { GameIcon } from '@/components/GameIcon';
import { BOARD_THEMES, buildMahiruFeedbackFormUrl, PIECE_THEMES } from '@/shared/constants';
import type { BoardThemeId, PieceThemeId, VoiceGender } from '@/shared/types';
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

export const SettingsView: React.FC = () => {
  const {
    boardTheme,
    setBoardTheme,
    pieceTheme,
    setPieceTheme,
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
    isDoraemonUnlocked,
    unlockInternalVoice,
    refreshVoiceStatus,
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
    voiceGender === 'luffy' ||
    voiceGender === 'doraemon';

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
      nextVoice === 'luffy' ||
      nextVoice === 'doraemon';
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
          res.voiceId === 'doraemon'
            ? 'doraemon'
            : res.voiceId === 'luffy'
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
      nextGender === 'luffy' ||
      nextGender === 'doraemon';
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

  const unlockedInternalCount =
    Number(isMahiruUnlocked) +
    Number(isDopamineUnlocked) +
    Number(isAatroxUnlocked) +
    Number(isRemUnlocked) +
    Number(isLuffyUnlocked) +
    Number(isDoraemonUnlocked);
  const anyInternalUnlocked = unlockedInternalCount > 0;
  const currentVoiceLabel =
    isDoraemonUnlocked && voiceGender === 'doraemon'
      ? 'Mèo Ú Doraemon'
      : isLuffyUnlocked && voiceGender === 'luffy'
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
    <div className="mx-auto w-full max-w-5xl space-y-5 py-2 pb-10">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#383531] bg-[#24221F] px-5 py-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#81B64C]/15 text-[#9FD367] ring-1 ring-[#81B64C]/30">
            <GameIcon name="cog" className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
              Cài Đặt Giọng Đọc & Giao Diện
            </h1>
            <p className="text-xs sm:text-sm text-[#A7A6A2]">
              Tùy chỉnh giọng huấn luyện viên, tốc độ đọc lời giảng và màu sắc bàn cờ.
            </p>
          </div>
        </div>

        {anyInternalUnlocked && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#E5B869]/30 bg-[#1B1917] px-3 py-1.5 text-xs font-bold text-[#F2CE88]">
            <Smartphone className="h-3.5 w-3.5 text-[#E5B869]" />
            <span>Gói nội bộ 24/7 • Mobile & Web đã mở khóa</span>
          </div>
        )}
      </div>

      {/* Section 1: Voice Character Cards */}
      <section className="rounded-2xl border border-[#383531] bg-[#24221F] p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic2 className="h-4 w-4 text-[#81B64C]" />
            <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-white">
              1. Chọn Giọng Huấn Luyện Viên
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#9E9B95]">
              Giọng đã mở khóa gắn vĩnh viễn với tài khoản · Đổi qua lại 1 chạm không mất
            </span>
            <button
              type="button"
              data-testid="sync-owned-voices-btn"
              disabled={reviewCheckLoading}
              onClick={async () => {
                setReviewCheckLoading(true);
                try {
                  await refreshVoiceStatus({ forceFormSync: true });
                  setUnlockFeedback({
                    ok: true,
                    text: 'Đã đồng bộ toàn bộ giọng đọc gắn với tài khoản của bạn từ máy chủ!',
                  });
                } finally {
                  setReviewCheckLoading(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E3B36] bg-[#1C1B18] px-2.5 py-1 text-[11px] font-bold text-[#D5D2CC] transition hover:border-[#81B64C]/60 hover:text-white disabled:opacity-50"
            >
              <RotateCcw className={`h-3 w-3 text-[#81B64C] ${reviewCheckLoading ? 'animate-spin' : ''}`} />
              <span>Đồng bộ giọng đã sở hữu</span>
            </button>
          </div>
        </div>

        {/* Unlocked Internal Voice Cards (Only visible to accounts with redeemed invite codes!) */}
        {anyInternalUnlocked && (
          <div
            className={`grid grid-cols-1 gap-4 ${
              unlockedInternalCount >= 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
            }`}
          >
            {isDoraemonUnlocked && (
              <div
                data-testid="settings-voice-card-doraemon"
                onClick={() =>
                  handleChooseVoice(
                    'doraemon',
                    'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
                    'celebrate',
                  )
                }
                className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                  voiceGender === 'doraemon'
                    ? 'border-[#38BDF8] bg-gradient-to-br from-[#122D45] via-[#152233] to-[#131820] shadow-[0_0_28px_rgba(56,189,248,0.24)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#2C5F8A] hover:bg-[#1C232D]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#164A75]/70 to-[#121821]/90 p-2 ring-1 ring-white/10">
                    <img
                      src={getProtectedCoachAssetUrl('doraemon.png', voiceGrants.doraemon)}
                      alt="Mèo Ú Doraemon Voice"
                      className={`h-full w-full object-contain select-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.72)] transition-transform duration-300 ${
                        voiceGender === 'doraemon' && isSpeaking
                          ? 'scale-105'
                          : 'group-hover:scale-[1.03]'
                      }`}
                    />
                    {voiceGender === 'doraemon' && isSpeaking && (
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#38BDF8]/75 bg-[#131820]/90 px-1.5 py-1 shadow">
                        <span className="h-2 w-[2.5px] animate-bounce rounded-full bg-[#38BDF8] [animation-duration:500ms]" />
                        <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-[#BAE6FD] [animation-delay:110ms] [animation-duration:440ms]" />
                        <span className="h-2.5 w-[2.5px] animate-bounce rounded-full bg-[#38BDF8] [animation-delay:210ms] [animation-duration:560ms]" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#38BDF8]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#BAE6FD] ring-1 ring-[#38BDF8]/40">
                        <GameIcon name="sparkles" className="h-3 w-3" />
                        Bảo bối Rương Báu • 24/7
                      </span>
                      {voiceGender === 'doraemon' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74]">
                          <CheckCircle2 className="h-3 w-3" />
                          Đang chọn
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-black text-white">Mèo Ú Doraemon</h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
                      Giọng Mèo Ú thế kỷ 22 lanh lảnh, thân thuộc và vui nhộn kèm túi bảo bối chiến
                      thuật đồng hành 24/7 trên cả điện thoại và máy tính.
                    </p>

                    <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleChooseVoice(
                            'doraemon',
                            'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
                            'celebrate',
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                          voiceGender === 'doraemon'
                            ? 'bg-[#0284C7] text-white shadow hover:bg-[#38BDF8] hover:text-[#0E1924]'
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
                        }`}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {voiceGender === 'doraemon' ? 'Nghe thử Doraemon' : 'Chọn & Nghe thử'}
                      </button>

                      {voiceGender === 'doraemon' && (
                        <button
                          type="button"
                          data-testid="settings-default-voice-from-doraemon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectGender('female');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                    ? 'border-[#F59E0B] bg-gradient-to-br from-[#332213] via-[#241A13] to-[#171310] shadow-[0_0_28px_rgba(245,158,11,0.24)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#7C5321] hover:bg-[#262019]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#5A3412]/70 to-[#161310]/90 p-2 ring-1 ring-white/10">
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
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#F59E0B]/75 bg-[#171310]/90 px-1.5 py-1 shadow">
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

                    <h3 className="text-lg font-black text-white">Thuyền Trưởng Luffy</h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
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
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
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
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                    ? 'border-[#60A5FA] bg-gradient-to-br from-[#1A2A40] via-[#192231] to-[#151820] shadow-[0_0_28px_rgba(96,165,250,0.22)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#3E587D] hover:bg-[#1E232B]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#233E63]/70 to-[#141820]/90 p-2 ring-1 ring-white/10">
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
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#60A5FA]/75 bg-[#151820]/90 px-1.5 py-1 shadow">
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

                    <h3 className="text-lg font-black text-white">Hầu Gái Rem</h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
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
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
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
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                    ? 'border-[#EF4444] bg-gradient-to-br from-[#341618] via-[#241618] to-[#181314] shadow-[0_0_28px_rgba(239,68,68,0.20)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#6E3235] hover:bg-[#251E1F]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#4B191D]/70 to-[#161213]/90 p-2 ring-1 ring-white/10">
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
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#EF4444]/75 bg-[#181314]/90 px-1.5 py-1 shadow">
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

                    <h3 className="text-lg font-black text-white">Quỷ Kiếm Aatrox</h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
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
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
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
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                    ? 'border-[#FF9F43] bg-gradient-to-br from-[#33261A] via-[#26201B] to-[#1B1916] shadow-[0_0_28px_rgba(255,159,67,0.18)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#6A523B] hover:bg-[#25221E]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#45311E]/65 to-[#181614]/85 p-2 ring-1 ring-white/10">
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
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#FF9F43]/75 bg-[#181715]/90 px-1.5 py-1 shadow">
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

                    <h3 className="text-lg font-black text-white">Full Thanh Đôpamine</h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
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
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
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
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                    ? 'border-[#E5B869] bg-gradient-to-br from-[#2E2922] via-[#25221E] to-[#1C1A17] shadow-[0_0_28px_rgba(229,184,105,0.16)]'
                    : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#57524A] hover:bg-[#252320]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  <div className="relative flex h-44 w-36 shrink-0 items-end justify-center rounded-2xl bg-gradient-to-b from-[#3A3229]/60 to-[#181614]/80 p-2 ring-1 ring-white/10">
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
                      <div className="absolute bottom-2 right-2 flex h-5 items-end gap-[2px] rounded-md border border-[#E5B869]/70 bg-[#181715]/90 px-1.5 py-1 shadow">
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

                    <h3 className="text-lg font-black text-white">
                      Trợ Lý Mahiru (Gói Giọng Nội Bộ)
                    </h3>
                    <p className="text-xs leading-relaxed text-[#B9B6B0]">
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
                            : 'bg-[#312E2A] text-white hover:bg-[#3E3A35]'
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
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3D3A35] bg-[#1C1A17] px-3 py-2 text-xs font-bold text-[#CFCBC4] transition hover:border-[#81B64C]/60 hover:text-white"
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
                ? 'border-[#81B64C] bg-[#262A22]'
                : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#4D4943]'
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white">Cô Hoài My (Nữ)</span>
                {voiceGender === 'female' && (
                  <span className="rounded-full bg-[#81B64C]/20 px-2 py-0.5 text-[10px] font-bold text-[#9FD367]">
                    Đang chọn
                  </span>
                )}
              </div>
              <p className="text-xs text-[#9E9B95]">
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
              className="shrink-0 rounded-xl bg-[#2E2C28] px-3.5 py-2 text-xs font-bold text-[#EBEBEB] transition hover:bg-[#3C3934]"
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
                ? 'border-[#81B64C] bg-[#262A22]'
                : 'border-[#36332F] bg-[#1E1C1A] hover:border-[#4D4943]'
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white">Thầy Nam Minh (Nam)</span>
                {voiceGender === 'male' && (
                  <span className="rounded-full bg-[#81B64C]/20 px-2 py-0.5 text-[10px] font-bold text-[#9FD367]">
                    Đang chọn
                  </span>
                )}
              </div>
              <p className="text-xs text-[#9E9B95]">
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
              className="shrink-0 rounded-xl bg-[#2E2C28] px-3.5 py-2 text-xs font-bold text-[#EBEBEB] transition hover:bg-[#3C3934]"
            >
              Chọn
            </button>
          </div>
        </div>

        {/* Discreet Internal Invite Code Unlock Box (shown until all internal packs are unlocked) */}
        {(!isMahiruUnlocked ||
          !isDopamineUnlocked ||
          !isAatroxUnlocked ||
          !isRemUnlocked ||
          !isLuffyUnlocked ||
          !isDoraemonUnlocked) && (
          <form
            onSubmit={handleSubmitInviteCode}
            className="rounded-xl border border-[#32302C] bg-[#1B1A18] p-3.5"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[#B5B2AC]">
                <KeyRound className="h-4 w-4 shrink-0 text-[#8E8C88]" />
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
                  className="w-full sm:w-56 rounded-xl border border-[#383531] bg-[#131210] px-3 py-1.5 text-xs text-white placeholder-[#6A6762] focus:border-[#81B64C] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="internal-voice-unlock-btn"
                  disabled={unlockLoading || !inviteCodeInput.trim()}
                  className="shrink-0 rounded-xl bg-[#2F2D29] px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#3E3B36] disabled:opacity-50"
                >
                  {unlockLoading ? 'Đang kiểm tra...' : 'Mở khóa'}
                </button>
              </div>
            </div>
            {unlockFeedback && (
              <p
                className={`mt-2 text-xs font-semibold ${
                  unlockFeedback.ok ? 'text-[#9FD367]' : 'text-[#FF7E70]'
                }`}
              >
                {unlockFeedback.text}
              </p>
            )}
            {!isMahiruUnlocked && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#2E2C28] pt-2 text-[11px]">
                <span className="text-[#9E9B95]">
                  Gửi đánh giá trên Google Form để hệ thống tự động mở khóa Mahiru theo ID:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildMahiruFeedbackFormUrl(user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-extrabold text-[#F0C77B] transition hover:text-[#FFE3A8] hover:underline"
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
                    className="rounded-lg border border-[#E5B869]/45 bg-[#2B2418] px-2.5 py-1 font-bold text-[#F5CE7E] transition hover:border-[#E5B869] hover:text-white disabled:opacity-50"
                  >
                    {reviewCheckLoading ? 'Đang đối chiếu...' : 'Đã gửi Form? Nhận ngay'}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </section>

      {/* Unified Vertical Game Settings List (LoL / Chess.com style — no fragmented multi-column cards) */}
      <div
        data-testid="settings-vertical-list"
        className="divide-y divide-[#312F2B] rounded-2xl border border-[#383531] bg-[#24221F] px-5 sm:px-6 shadow-lg"
      >
        {/* Row 1: Âm Lượng Lời Giảng */}
        <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 sm:max-w-sm">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Gauge className="h-4 w-4 text-[#81B64C]" />
              <span>Âm lượng lời giảng</span>
            </div>
            <p className="text-xs text-[#9E9B95]">
              Điều chỉnh độ lớn giọng bình luận của Huấn luyện viên AI trong ván đấu.
            </p>
          </div>

          <div className="flex w-full items-center gap-3 sm:max-w-md">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePct}
              onChange={handleVolumeInput}
              className="h-2 flex-1 cursor-pointer accent-[#81B64C]"
            />
            <span className="w-10 text-right font-mono text-xs font-extrabold text-[#9FD367]">
              {volumePct}%
            </span>
            <button
              type="button"
              onClick={() => {
                if (!effectivelyMuted) stopSpeech();
                toggleVoiceMute();
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                effectivelyMuted
                  ? 'bg-[#FA412D]/20 text-[#FF7E70]'
                  : 'bg-[#1A1917] text-[#CFCBC4] hover:text-white'
              }`}
            >
              {effectivelyMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" /> Đang tắt
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#81B64C]" /> Đang bật
                </>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Tốc Độ Phát Giọng */}
        <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 sm:max-w-sm">
            <div className="text-sm font-extrabold text-white">Tốc độ phát giọng</div>
            <p className="text-xs text-[#9E9B95]">
              {isCustomVoiceSelected
                ? 'Khuyên dùng 1.0x để giữ nguyên chất giọng nhân vật tự nhiên nhất.'
                : 'Khuyên dùng 1.3x cho nhịp huấn luyện cờ nhanh rõ ràng.'}
            </p>
          </div>

          <div className="grid grid-cols-5 gap-1.5 sm:w-[340px]">
            {SPEED_OPTIONS.map((opt) => {
              const active = Math.abs(voiceRate - opt.value) < 0.03;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setVoiceRate(opt.value)}
                  title={opt.hint}
                  className={`rounded-lg border py-1.5 font-mono text-xs font-extrabold transition ${
                    active
                      ? 'border-[#81B64C] bg-[#81B64C]/20 text-white'
                      : 'border-[#32302C] bg-[#1A1917] text-[#9E9B95] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Nghe Thử Lời Giảng Mẫu */}
        <div className="space-y-3.5 py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Volume2 className="h-4 w-4 text-[#81B64C]" />
                <span>Nghe thử lời giảng mẫu</span>
              </div>
              <p className="text-xs text-[#9E9B95]">
                Bấm vào từng câu thoại hoặc nhập ký hiệu cờ vua (Qxf7#, Rxf2!!, O-O) để kiểm tra giọng đọc.
              </p>
            </div>
            <span className="text-xs font-bold text-[#CFCBC4]">
              Giọng hiện tại: <span className="text-[#9FD367]">{currentVoiceLabel}</span>
            </span>
          </div>

          <div className="divide-y divide-[#2C2A26] overflow-hidden rounded-xl border border-[#302E2A] bg-[#1B1A18]">
            {SAMPLE_LINES.map((item) => {
              const playingThis = isSpeaking && activePreviewId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePlayLine(item.id, item.text, item.mood)}
                  className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition ${
                    playingThis ? 'bg-[#252B1F]' : 'hover:bg-[#22201D]'
                  }`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2A2824] text-[#9FD367]">
                    {playingThis ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                  </span>
                  <span className="w-24 shrink-0 text-xs font-extrabold text-[#9FD367]">
                    {item.badge}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-[#D5D2CC]">
                    {item.text}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="custom-voice-test-input"
              type="text"
              aria-label="Thử câu tình huống cờ vua"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handlePlayLine('custom', customPrompt, 'happy');
                }
              }}
              placeholder="Nhập tình huống cờ vua muốn nghe thử (hỗ trợ Qxf7#, Rxf2!!, O-O)..."
              className="flex-1 rounded-xl border border-[#34312D] bg-[#161513] px-3.5 py-2 text-xs sm:text-sm text-white placeholder-[#6F6C66] focus:border-[#81B64C] focus:outline-none"
            />
            <button
              type="button"
              data-testid="settings-play-custom-btn"
              onClick={() => handlePlayLine('custom', customPrompt, 'happy')}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#81B64C] px-4 py-2 text-xs font-extrabold text-[#141E0D] shadow transition hover:bg-[#91C859]"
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

        {/* Row 4: Màu Sắc Bàn Cờ */}
        <div className="space-y-3 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Palette className="h-4 w-4 text-[#81B64C]" />
              <span>Mẫu bàn cờ</span>
            </div>
            <span className="text-xs font-semibold text-[#9FD367]">
              {BOARD_THEMES[boardTheme].labelVi}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
              const t = BOARD_THEMES[id];
              const active = boardTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`settings-board-theme-${id}`}
                  onClick={() => setBoardTheme(id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                    active
                      ? 'border-[#81B64C] bg-[#282C22] text-white'
                      : 'border-[#32302C] bg-[#1A1917] text-[#A7A6A2] hover:border-[#4A4741] hover:text-white'
                  }`}
                >
                  <div className="grid h-7 w-7 shrink-0 grid-cols-2 overflow-hidden rounded-md shadow-sm">
                    <div style={{ backgroundColor: t.lightHex }} />
                    <div style={{ backgroundColor: t.darkHex }} />
                    <div style={{ backgroundColor: t.darkHex }} />
                    <div style={{ backgroundColor: t.lightHex }} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-white">{t.shortVi}</div>
                    <div className="truncate font-mono text-[10px] text-[#8E8C88]">{t.darkHex}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 5: Quân Cờ */}
        <div className="space-y-3 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <GameIcon name="chess-knight" className="h-4 w-4 text-[#81B64C]" />
              <span>Quân cờ</span>
            </div>
            <span className="text-xs font-semibold text-[#9FD367]">
              {PIECE_THEMES[pieceTheme].labelVi}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(PIECE_THEMES) as PieceThemeId[]).map((id) => {
              const p = PIECE_THEMES[id];
              const active = pieceTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`settings-piece-theme-${id}`}
                  onClick={() => setPieceTheme(id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                    active
                      ? 'border-[#81B64C] bg-[#282C22] text-white'
                      : 'border-[#32302C] bg-[#1A1917] text-[#A7A6A2] hover:border-[#4A4741] hover:text-white'
                  }`}
                >
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md shadow-sm"
                    style={{ backgroundColor: p.previewBgHex }}
                  >
                    <ChessPieceSvg
                      color="w"
                      type="n"
                      themeOverride={id}
                      className="h-5 w-5"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-white">{p.shortVi}</div>
                    <div className="truncate text-[10px] text-[#8E8C88]">{p.labelVi}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 6: Âm Thanh Quân Cờ */}
        <div className="flex flex-col gap-3.5 py-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-0.5 lg:max-w-md">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <GameIcon name="crossed-swords" className="h-4 w-4 text-[#81B64C]" />
              <span>Âm thanh quân cờ</span>
            </div>
            <p className="text-xs leading-relaxed text-[#9E9B95]">
              Tách biệt hoàn toàn với Giọng đọc Huấn luyện viên: bật hoặc tắt tiếng gõ quân cờ gỗ thực chiến.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#32302C] bg-[#1A1917] px-3 py-1.5 text-xs font-bold text-[#E5E4E2] transition hover:border-[#81B64C]/60 hover:text-white disabled:opacity-40"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#81B64C]" />
                {btn.labelVi}
              </button>
            ))}

            <button
              type="button"
              data-testid="settings-toggle-sfx-btn"
              onClick={toggleSfxMute}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                !sfxMuted
                  ? 'bg-[#81B64C]/20 text-[#A7DC74] ring-1 ring-[#81B64C]/50 hover:bg-[#81B64C]/30'
                  : 'bg-[#33302C] text-[#A7A6A2] hover:text-white'
              }`}
            >
              {sfxMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {sfxMuted ? 'Đang tắt tiếng cờ' : 'Đang bật tiếng cờ'}
            </button>
          </div>
        </div>

        {/* Row 7: Đóng Góp Ý Kiến & Báo Lỗi DuckChess */}
        <div
          data-testid="settings-feedback-card"
          className="flex flex-col gap-3.5 py-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1 sm:max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <GameIcon name="quill-ink" className="h-4 w-4 text-[#81B64C]" />
                <span>Đóng góp ý kiến & Báo lỗi DuckChess</span>
              </div>
              {isMahiruUnlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#81B64C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#A7DC74] ring-1 ring-[#81B64C]/40">
                  <CheckCircle2 className="h-3 w-3" />
                  Đã nhận thưởng Voice Mahiru
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E5B869]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F5D28B] ring-1 ring-[#E5B869]/40">
                  <GameIcon name="present" className="h-3 w-3 text-[#E5B869]" />
                  Tặng miễn phí Voice Mahiru
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[#9E9B95]">
              Mọi ý kiến đóng góp, đề xuất tính năng hoặc báo lỗi đều giúp DuckChess hoàn thiện hơn mỗi ngày. Mã định danh tài khoản được điền sẵn trên biểu mẫu.
            </p>
          </div>

          <a
            href={buildMahiruFeedbackFormUrl(user)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="settings-feedback-form-link"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#81B64C] px-4 py-2.5 text-xs font-extrabold text-[#141E0D] shadow transition hover:bg-[#91C859]"
          >
            <GameIcon name="quill-ink" className="h-4 w-4" />
            <span>Mở biểu mẫu góp ý & Báo lỗi</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <p className="pt-1 text-center text-[11px] text-[#787570]">
        Biểu tượng trò chơi: Game-Icons.net (CC BY 3.0)
      </p>
    </div>
  );
};
