import React, { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { CoachAvatarSpeaker } from '@/components/CoachAvatarSpeaker';
import { useApp } from '@/state/AppContext';
import { speakVietnamese } from '@/utils/speech';

export interface HumanCoachHeaderProps {
  messageVi: string;
  turnLabel?: string;
  turnColor?: 'w' | 'b';
  mood?: 'happy' | 'thinking' | 'warning' | 'celebrate';
  onHoverSquare?: (square: string | null) => void;
  onReplayVoice?: () => void;
  onToggleVoice?: () => void;
}

export const HumanCoachHeader: React.FC<HumanCoachHeaderProps> = ({
  messageVi,
  turnLabel,
  turnColor = 'w',
  mood = 'happy',
  onHoverSquare,
  onReplayVoice,
}) => {
  const { voiceGender, voiceRate, voiceVolume, voiceMuted, toggleVoiceMute } = useApp();
  const [visibleChars, setVisibleChars] = useState(0);

  useEffect(() => {
    setVisibleChars(0);
    if (!messageVi) return;
    const timer = window.setInterval(() => {
      setVisibleChars((prev) => {
        if (prev >= messageVi.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 2;
      });
    }, 18);
    return () => window.clearInterval(timer);
  }, [messageVi]);

  const displayedText = messageVi.slice(0, visibleChars);

  const handleReplay = (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const renderRichText = (text: string) => {
    const parts = text.split(/(\[[a-h][1-8]\])/gi);
    return parts.map((part, idx) => {
      const match = /^\[([a-h][1-8])\]$/i.exec(part);
      if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;
      const sq = match[1].toLowerCase();
      return (
        <button
          key={idx}
          type="button"
          onMouseEnter={() => onHoverSquare?.(sq)}
          onMouseLeave={() => onHoverSquare?.(null)}
          onClick={(e) => {
            e.stopPropagation();
            onHoverSquare?.(sq);
          }}
          className="mx-0.5 inline-flex items-center rounded border border-[#81B64C] bg-[#E8F2D6] px-1 py-0 font-mono text-[11px] font-extrabold text-[#3A6522] hover:bg-[#d7eab8]"
        >
          {sq}
        </button>
      );
    });
  };

  return (
    <div className="relative flex items-start gap-3.5 overflow-visible">
      <CoachAvatarSpeaker size="lg" speakingText={messageVi} mood={mood} />

      <div
        onClick={() => setVisibleChars(messageVi.length)}
        className="relative flex-1 cursor-pointer rounded-xl bg-white px-4 py-3 text-[#262421] shadow-lg"
        title="Bấm để hiện toàn bộ lời thoại"
      >
        {/* Left speech tail */}
        <div className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-r-[8px] border-y-transparent border-r-white" />

        <div className="mb-1 flex items-center justify-between gap-2">
          {turnLabel ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#3B3936]">
              <span
                className={`inline-block h-3.5 w-3.5 rounded-[3px] border ${
                  turnColor === 'w'
                    ? 'border-[#8E8C88] bg-white'
                    : 'border-[#121110] bg-[#2B2927]'
                }`}
              />
              {turnLabel}
            </span>
          ) : (
            <span className="text-xs font-extrabold text-[#457536]">
              {voiceGender === 'mahiru' ? 'Trợ lý Cờ Vua Mahiru' : 'Huấn luyện viên Cờ Vua'}
            </span>
          )}

          <button
            type="button"
            onClick={handleReplay}
            className="rounded-md bg-[#F0EFEA] p-1.5 text-[#4E4C47] transition hover:bg-[#E2E0D8] hover:text-[#262421]"
            title="Đọc lại lời thoại"
            aria-label="Đọc lại lời thoại"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <p className="min-h-[42px] text-[13.5px] lg:text-[14.5px] font-semibold leading-snug text-[#262421]">
          {renderRichText(displayedText)}
          {visibleChars < messageVi.length && (
            <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-[#81B64C]" />
          )}
        </p>
      </div>
    </div>
  );
};
