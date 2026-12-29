import React from 'react';
import { Volume2 } from 'lucide-react';
import { CoachAvatarSpeaker } from '@/components/CoachAvatarSpeaker';
import { MoveQualityIcon, SanMoveWithFigurine } from '@/components/MoveQualityIcon';
import type { MoveQuality, VoiceGender } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { speakVietnamese } from '@/utils/speech';

export interface CoachMoveBubbleHeader {
  quality: MoveQuality;
  san: string;
  side: 'w' | 'b';
  verdictVi: string;
  evalText?: string;
  evalAdvantage?: 'w' | 'b';
}

export interface CoachDialogCardProps {
  title?: string;
  moveHeader?: CoachMoveBubbleHeader | null;
  messageVi: string;
  mood?: 'happy' | 'thinking' | 'warning' | 'celebrate';
  compact?: boolean;
  voiceEnabled?: boolean;
  onToggleVoice?: () => void;
  onReplayVoice?: () => void;
  onHoverSquare?: (square: string | null) => void;
}

const VOICE_TITLE_MAP: Record<VoiceGender, string> = {
  female: 'Cô Hoài My',
  male: 'Thầy Nam Minh',
  mahiru: 'Trợ Lý Mahiru',
  dopamine: 'Full Thanh Đôpamine',
  aatrox: 'Quỷ Kiếm Aatrox',
  rem: 'Hầu Gái Rem',
  luffy: 'Thuyền Trưởng Luffy',
};

const MOOD_BADGE: Record<
  NonNullable<CoachDialogCardProps['mood']>,
  { label: string; dotColor: string; pillClass: string; borderClass: string }
> = {
  happy: {
    label: 'Huấn luyện viên Cờ Vua',
    dotColor: '#81B64C',
    pillClass: 'bg-[#81B64C]/20 text-[#A7DC74] ring-1 ring-[#81B64C]/35',
    borderClass: 'border-[#81B64C]/30',
  },
  thinking: {
    label: 'Đang phân tích',
    dotColor: '#38BDF8',
    pillClass: 'bg-[#38BDF8]/18 text-[#7DD3FC] ring-1 ring-[#38BDF8]/35',
    borderClass: 'border-[#38BDF8]/30',
  },
  warning: {
    label: 'Cảnh báo nước đi',
    dotColor: '#F87171',
    pillClass: 'bg-[#EF4444]/20 text-[#FCA5A5] ring-1 ring-[#EF4444]/35',
    borderClass: 'border-[#EF4444]/35',
  },
  celebrate: {
    label: 'Tuyệt vời!',
    dotColor: '#F59E0B',
    pillClass: 'bg-[#F59E0B]/20 text-[#FCD34D] ring-1 ring-[#F59E0B]/40',
    borderClass: 'border-[#F59E0B]/40',
  },
};

export const CoachDialogCard: React.FC<CoachDialogCardProps> = ({
  title,
  moveHeader = null,
  messageVi,
  mood = 'happy',
  compact = false,
  onReplayVoice,
  onHoverSquare,
}) => {
  const { voiceGender, voiceRate, voiceVolume, voiceMuted, toggleVoiceMute } = useApp();
  const moodMeta = MOOD_BADGE[mood];

  const handleReplay = () => {
    if (onReplayVoice) {
      onReplayVoice();
      return;
    }
    const effectiveVol = voiceVolume > 0.01 ? voiceVolume : 0.85;
    if (voiceMuted) {
      toggleVoiceMute();
    }
    speakVietnamese(messageVi, {
      gender: voiceGender,
      rate: voiceRate,
      volume: effectiveVol,
      muted: false,
      force: true,
      mood,
    });
  };

  const renderRichMessage = (text: string) => {
    const parts = text.split(/(\[[a-h][1-8]\]|\{\{#[0-9a-fA-F]{3,8}\|[^}]+\}\})/gi);
    return parts.map((part, idx) => {
      const match = /^\[([a-h][1-8])\]$/i.exec(part);
      if (match) {
        const sq = match[1].toLowerCase();
        return (
          <button
            key={idx}
            type="button"
            onMouseEnter={() => onHoverSquare?.(sq)}
            onMouseLeave={() => onHoverSquare?.(null)}
            onClick={() => onHoverSquare?.(sq)}
            className="mx-0.5 inline-flex items-center rounded-md border border-[#81B64C]/55 bg-[#81B64C]/20 px-1.5 py-0 font-mono text-xs font-extrabold text-[#C9F29B] transition hover:border-[#A7DC74] hover:bg-[#81B64C]/35"
          >
            {sq}
          </button>
        );
      }
      const hlMatch = /^\{\{(#[0-9a-fA-F]{3,8})\|([^}]+)\}\}$/.exec(part);
      if (hlMatch) {
        return (
          <strong key={idx} className="font-black" style={{ color: hlMatch[1] }}>
            {hlMatch[2]}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const defaultSpeakerTitle =
    mood === 'happy' ? VOICE_TITLE_MAP[voiceGender] ?? moodMeta.label : moodMeta.label;

  return (
    <div className="space-y-2 overflow-visible">
      {/* Mini status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${moodMeta.pillClass}`}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: moodMeta.dotColor }}
          />
          {title ?? defaultSpeakerTitle}
        </span>

        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-400/20 bg-[#1F2637] px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-[#81B64C]/50 hover:bg-[#283147] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81B64C]"
          title="Nghe gia sư đọc lời giảng"
        >
          <Volume2 className="h-3.5 w-3.5 text-[#9FD367]" />
          Nghe
        </button>
      </div>

      {/* Avatar Speaker + Obsidian Glass Speech Bubble */}
      <div className="relative flex items-start gap-3.5 overflow-visible">
        <CoachAvatarSpeaker
          size={compact ? 'md' : 'lg'}
          speakingText={messageVi}
          mood={mood}
        />

        <div
          className={`relative min-w-0 flex-1 rounded-2xl border bg-gradient-to-br from-[#1E2538] via-[#192030] to-[#141A27] px-3.5 py-3 text-[#EEF2F6] shadow-[0_10px_26px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.06)] ${moodMeta.borderClass}`}
        >
          {/* Speech bubble tail */}
          <div className="absolute -left-2 top-4 h-0 w-0 border-y-[7px] border-r-[8px] border-y-transparent border-r-[#1E2538]" />
          {moveHeader && (
            <div className="mb-1.5 flex items-center justify-between gap-1.5 border-b border-white/[0.08] pb-1.5">
              <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-extrabold text-white">
                <MoveQualityIcon quality={moveHeader.quality} size={18} />
                <span className="truncate">
                  <SanMoveWithFigurine
                    san={moveHeader.san}
                    side={moveHeader.side}
                    className="font-black text-white"
                  />{' '}
                  <span className="font-bold text-slate-300">{moveHeader.verdictVi}</span>
                </span>
              </div>
              {moveHeader.evalText && (
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                    moveHeader.evalAdvantage === 'b'
                      ? 'border border-slate-500/40 bg-[#0B0E14] text-slate-100'
                      : 'bg-slate-100 text-[#0F172A]'
                  }`}
                >
                  {moveHeader.evalText}
                </span>
              )}
            </div>
          )}
          <p className="text-[13px] lg:text-[13.5px] font-medium leading-relaxed text-[#E8EDF5]">
            {renderRichMessage(messageVi)}
          </p>
        </div>
      </div>
    </div>
  );
};
