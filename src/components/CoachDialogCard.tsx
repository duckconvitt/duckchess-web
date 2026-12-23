import React from 'react';
import { Volume2 } from 'lucide-react';
import { CoachAvatarSpeaker } from '@/components/CoachAvatarSpeaker';
import { MoveQualityIcon, SanMoveWithFigurine } from '@/components/MoveQualityIcon';
import type { MoveQuality } from '@/shared/types';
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

const MOOD_BADGE: Record<
  NonNullable<CoachDialogCardProps['mood']>,
  { label: string; dotColor: string; pillClass: string }
> = {
  happy: {
    label: 'Huấn luyện viên Cờ Vua',
    dotColor: '#81B64C',
    pillClass: 'bg-[#81B64C]/20 text-[#9fd367]',
  },
  thinking: {
    label: 'Đang phân tích',
    dotColor: '#5C8BB0',
    pillClass: 'bg-[#5C8BB0]/20 text-[#8ec1eb]',
  },
  warning: {
    label: 'Cảnh báo nước đi',
    dotColor: '#FA412D',
    pillClass: 'bg-[#FA412D]/20 text-[#ff7e70]',
  },
  celebrate: {
    label: 'Tuyệt vời!',
    dotColor: '#1BACA6',
    pillClass: 'bg-[#1BACA6]/20 text-[#49dcd5]',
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
            className="mx-0.5 inline-flex items-center rounded border border-[#81B64C] bg-[#E8F2D6] px-1.5 py-0.2 font-mono text-xs font-extrabold text-[#3A6522] transition hover:bg-[#d7eab8]"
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

  return (
    <div className="space-y-2 overflow-visible">
      {/* Mini status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold ${moodMeta.pillClass}`}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: moodMeta.dotColor }}
          />
          {title ?? (voiceGender === 'mahiru' && mood === 'happy' ? 'Trợ lý Mahiru' : moodMeta.label)}
        </span>

        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1 rounded-md bg-[#3C3A37] px-2.5 py-1 text-[11px] font-bold text-[#EBEBEB] transition hover:bg-[#4A4844]"
          title="Nghe gia sư đọc lời giảng"
        >
          <Volume2 className="h-3.5 w-3.5 text-[#81B64C]" />
          Nghe
        </button>
      </div>

      {/* Avatar Speaker + Chess.com White Speech Bubble */}
      <div className="relative flex items-start gap-3.5 overflow-visible">
        <CoachAvatarSpeaker
          size={compact ? 'md' : 'lg'}
          speakingText={messageVi}
          mood={mood}
        />

        <div className="relative min-w-0 flex-1 rounded-xl bg-[#F8F8F6] px-3.5 py-3 text-[#262421] shadow-md">
          {/* Speech bubble tail */}
          <div className="absolute -left-2 top-4 h-0 w-0 border-y-[7px] border-r-[8px] border-y-transparent border-r-[#F8F8F6]" />
          {moveHeader && (
            <div className="mb-1.5 flex items-center justify-between gap-1.5 border-b border-[#E5E3DD] pb-1.5">
              <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-extrabold text-[#262421]">
                <MoveQualityIcon quality={moveHeader.quality} size={18} />
                <span className="truncate">
                  <SanMoveWithFigurine
                    san={moveHeader.san}
                    side={moveHeader.side}
                    className="font-black text-[#1A1917]"
                  />{' '}
                  <span className="font-bold text-[#3C3A37]">{moveHeader.verdictVi}</span>
                </span>
              </div>
              {moveHeader.evalText && (
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold shadow-xs ${
                    moveHeader.evalAdvantage === 'b'
                      ? 'bg-[#262421] text-white'
                      : 'border border-[#D2D0CA] bg-white text-[#262421]'
                  }`}
                >
                  {moveHeader.evalText}
                </span>
              )}
            </div>
          )}
          <p className="text-[13.5px] lg:text-[14px] font-medium leading-relaxed text-[#262421]">
            {renderRichMessage(messageVi)}
          </p>
        </div>
      </div>
    </div>
  );
};
