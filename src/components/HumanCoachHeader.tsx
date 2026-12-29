import React, { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { CoachAvatarSpeaker } from '@/components/CoachAvatarSpeaker';
import type { VoiceGender } from '@/shared/types';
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

const VOICE_TITLE_MAP: Record<VoiceGender, string> = {
  female: 'Cô Hoài My • Gia Sư AI',
  male: 'Thầy Nam Minh • Gia Sư AI',
  mahiru: 'Trợ Lý Mahiru',
  dopamine: 'Full Thanh Đôpamine',
  aatrox: 'Quỷ Kiếm Aatrox',
  rem: 'Hầu Gái Rem',
  luffy: 'Thuyền Trưởng Luffy',
};

const MOOD_ACCENT: Record<
  NonNullable<HumanCoachHeaderProps['mood']>,
  { borderClass: string; tailHex: string; labelClass: string }
> = {
  happy: {
    borderClass: 'border-[#81B64C]/35',
    tailHex: '#1D2436',
    labelClass: 'text-[#A7DC74]',
  },
  thinking: {
    borderClass: 'border-[#38BDF8]/35',
    tailHex: '#1D2436',
    labelClass: 'text-[#7DD3FC]',
  },
  warning: {
    borderClass: 'border-[#F87171]/40',
    tailHex: '#1D2436',
    labelClass: 'text-[#FCA5A5]',
  },
  celebrate: {
    borderClass: 'border-[#F59E0B]/45',
    tailHex: '#1D2436',
    labelClass: 'text-[#FCD34D]',
  },
};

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
  const accent = MOOD_ACCENT[mood];

  const tokens = React.useMemo(() => {
    const out: Array<
      | { kind: 'text'; text: string }
      | { kind: 'square'; text: string; sq: string }
      | { kind: 'highlight'; text: string; colorHex: string }
    > = [];
    if (!messageVi) return out;
    const parts = messageVi.split(/(\[[a-h][1-8]\]|\{\{#[0-9a-fA-F]{3,8}\|[^}]+\}\})/gi);
    for (const part of parts) {
      if (!part) continue;
      const sqMatch = /^\[([a-h][1-8])\]$/i.exec(part);
      if (sqMatch) {
        const sq = sqMatch[1].toLowerCase();
        out.push({ kind: 'square', text: sq, sq });
        continue;
      }
      const hlMatch = /^\{\{(#[0-9a-fA-F]{3,8})\|([^}]+)\}\}$/.exec(part);
      if (hlMatch) {
        out.push({ kind: 'highlight', colorHex: hlMatch[1], text: hlMatch[2] });
        continue;
      }
      out.push({ kind: 'text', text: part });
    }
    return out;
  }, [messageVi]);

  const totalPlainChars = React.useMemo(
    () => tokens.reduce((sum, t) => sum + t.text.length, 0),
    [tokens],
  );

  useEffect(() => {
    setVisibleChars(0);
    if (!totalPlainChars) return;
    const timer = window.setInterval(() => {
      setVisibleChars((prev) => {
        if (prev >= totalPlainChars) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 3;
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [messageVi, totalPlainChars]);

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

  const renderRichTokens = () => {
    let remaining = visibleChars;
    return tokens.map((tok, idx) => {
      if (remaining <= 0) return null;
      const sliceLen = Math.min(tok.text.length, remaining);
      remaining -= sliceLen;
      const shown = tok.text.slice(0, sliceLen);

      if (tok.kind === 'square') {
        return (
          <button
            key={idx}
            type="button"
            onMouseEnter={() => onHoverSquare?.(tok.sq)}
            onMouseLeave={() => onHoverSquare?.(null)}
            onClick={(e) => {
              e.stopPropagation();
              onHoverSquare?.(tok.sq);
            }}
            className="mx-0.5 inline-flex items-center rounded-md border border-[#81B64C]/55 bg-[#81B64C]/20 px-1.5 py-0 font-mono text-[11px] font-extrabold text-[#C9F29B] transition hover:border-[#A7DC74] hover:bg-[#81B64C]/35"
          >
            {shown}
          </button>
        );
      }

      if (tok.kind === 'highlight') {
        return (
          <strong key={idx} className="font-black" style={{ color: tok.colorHex }}>
            {shown}
          </strong>
        );
      }

      return <React.Fragment key={idx}>{shown}</React.Fragment>;
    });
  };

  return (
    <div className="relative flex items-start gap-3.5 overflow-visible">
      <CoachAvatarSpeaker size="lg" speakingText={messageVi} mood={mood} />

      <div
        onClick={() => setVisibleChars(totalPlainChars)}
        className={`relative flex-1 cursor-pointer rounded-2xl border bg-gradient-to-br from-[#1E2538] via-[#192030] to-[#141A27] px-3.5 py-2.5 text-[#F1F5F9] shadow-[0_10px_26px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.06)] transition hover:brightness-105 ${accent.borderClass}`}
        title="Bấm để hiện toàn bộ lời thoại"
      >
        {/* Left speech tail */}
        <div
          className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-r-[8px] border-y-transparent"
          style={{ borderRightColor: accent.tailHex }}
        />

        <div className="mb-1 flex items-center justify-between gap-2">
          {turnLabel ? (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[11.5px] font-extrabold text-slate-300">
              <span
                className={`inline-block h-3 w-3 shrink-0 rounded-[3px] border ${
                  turnColor === 'w'
                    ? 'border-slate-300 bg-white shadow-[0_0_6px_rgba(255,255,255,0.35)]'
                    : 'border-slate-500 bg-[#0B0E14]'
                }`}
              />
              <span className="truncate">{turnLabel}</span>
            </span>
          ) : (
            <span className={`text-xs font-extrabold ${accent.labelClass}`}>
              {VOICE_TITLE_MAP[voiceGender] ?? 'Huấn luyện viên Cờ Vua'}
            </span>
          )}

          <button
            type="button"
            onClick={handleReplay}
            className="shrink-0 rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-slate-300 transition hover:border-[#81B64C]/50 hover:bg-[#81B64C]/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81B64C]"
            title="Đọc lại lời thoại"
            aria-label="Đọc lại lời thoại"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="min-h-[40px] text-[13px] lg:text-[13.5px] font-semibold leading-relaxed text-[#EEF2F6]">
          {renderRichTokens()}
          {visibleChars < totalPlainChars && (
            <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-[#81B64C]" />
          )}
        </p>
      </div>
    </div>
  );
};
