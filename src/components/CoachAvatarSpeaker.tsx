import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Volume1, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '@/state/AppContext';
import type { VoiceGender } from '@/shared/types';
import {
  speakVietnamese,
  stopSpeech,
  syncSpeechPreferences,
  updateLiveSpeechVolume,
  useIsSpeaking,
} from '@/utils/speech';

export interface CoachAvatarSpeakerProps {
  size?: 'sm' | 'md' | 'lg';
  speakingText?: string;
  mood?: 'happy' | 'thinking' | 'warning' | 'celebrate';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CoachAvatarSpeakerProps['size']>, string> = {
  sm: 'h-12 w-12',
  md: 'h-14 w-14',
  lg: 'h-16 w-16',
};

const RATE_STEPS = [1.0, 1.15, 1.3, 1.5] as const;

const FemaleCoachPortrait: React.FC<{ mood: NonNullable<CoachAvatarSpeakerProps['mood']> }> = ({
  mood,
}) => {
  const bgTone =
    mood === 'warning'
      ? '#4A2B29'
      : mood === 'celebrate'
        ? '#284B2A'
        : mood === 'thinking'
          ? '#26384B'
          : '#2C3D4A';

  return (
    <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
      <rect width="80" height="80" rx="14" fill={bgTone} />
      {mood === 'celebrate' && (
        <>
          <circle cx="15" cy="18" r="2.2" fill="#F5C563" />
          <circle cx="66" cy="16" r="1.8" fill="#9FD367" />
          <circle cx="64" cy="28" r="1.3" fill="#F5C563" />
        </>
      )}
      {/* Flowing auburn/red hair back */}
      <path d="M20 34c0-14 9-23 20-23s20 9 20 23v18H20V34z" fill="#9E371E" />
      <path d="M23 35c0-11 8-19 17-19s17 8 17 19v16H23V35z" fill="#B84426" />
      {/* Dark charcoal blazer */}
      <path d="M10 80c3-15 15-22 30-22s27 7 30 22H10z" fill="#2A343E" />
      {/* Blazer lapels */}
      <path d="M28 59l12 18 12-18-5-1-7 12-7-12-5 1z" fill="#1F2730" />
      {/* Inner crisp white blouse */}
      <polygon points="33,58 47,58 40,74" fill="#F6F6F3" />
      {/* Neck */}
      <rect x="35" y="48" width="10" height="12" rx="4" fill="#F2C09E" />
      {/* Face */}
      <ellipse cx="40" cy="36" rx="13.5" ry="15.5" fill="#FBD3B6" />
      {/* Soft blush */}
      <ellipse cx="32.5" cy="40.5" rx="2.6" ry="1.4" fill="#F09B8A" opacity="0.45" />
      <ellipse cx="47.5" cy="40.5" rx="2.6" ry="1.4" fill="#F09B8A" opacity="0.45" />
      {/* Hair bangs & highlight */}
      <path
        d="M26 31c2-10 10-15 18-14 6 1 10 6 11 14-5-4-11-5-17-4-4 1-8 2-12 4z"
        fill="#CC5130"
      />
      {/* Eyebrows */}
      {mood === 'warning' ? (
        <>
          <path d="M31.5 31.5l5.5 1.5" stroke="#7A2D19" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M48.5 31.5l-5.5 1.5" stroke="#7A2D19" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : mood === 'thinking' ? (
        <>
          <path d="M31.5 32c2-1 4-1 5.5 0" stroke="#7A2D19" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M43 30.8c2-1.2 4-1 5.5 0.4" stroke="#7A2D19" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M31.5 31.5c1.8-1 3.8-1 5.5 0" stroke="#7A2D19" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M43 31.5c1.8-1 3.8-1 5.5 0" stroke="#7A2D19" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </>
      )}
      {/* Eyes */}
      <circle cx="34.5" cy="36.2" r="1.9" fill="#23201D" />
      <circle cx="45.5" cy="36.2" r="1.9" fill="#23201D" />
      <circle cx="35.1" cy="35.6" r="0.6" fill="#FFFFFF" />
      <circle cx="46.1" cy="35.6" r="0.6" fill="#FFFFFF" />
      {/* Expression */}
      {mood === 'warning' ? (
        <path d="M36 45.2c2-1.8 6-1.8 8 0" stroke="#9B4D3B" strokeWidth="1.9" fill="none" strokeLinecap="round" />
      ) : mood === 'thinking' ? (
        <path d="M36.5 44c2.5 0.6 5.5-0.4 7.5-1.2" stroke="#A64B3A" strokeWidth="1.9" fill="none" strokeLinecap="round" />
      ) : mood === 'celebrate' ? (
        <path d="M34.5 42.5c2.8 4.2 8.2 4.2 11 0z" fill="#D45747" stroke="#9E3B2E" strokeWidth="1" />
      ) : (
        <path d="M34.8 43c3 3.2 7.4 3.2 10.4 0" stroke="#B34A3B" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
};

const MaleCoachPortrait: React.FC<{ mood: NonNullable<CoachAvatarSpeakerProps['mood']> }> = ({
  mood,
}) => {
  const bgTone =
    mood === 'warning'
      ? '#4A2B29'
      : mood === 'celebrate'
        ? '#244A2D'
        : mood === 'thinking'
          ? '#24354A'
          : '#25374B';

  return (
    <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
      <rect width="80" height="80" rx="14" fill={bgTone} />
      {mood === 'celebrate' && (
        <>
          <circle cx="15" cy="17" r="2.2" fill="#F5C563" />
          <circle cx="65" cy="17" r="1.8" fill="#9FD367" />
        </>
      )}
      {/* Navy chess master jacket */}
      <path d="M9 80c3-15 15-22 31-22s28 7 31 22H9z" fill="#1F334B" />
      <path d="M27 59l13 18 13-18-5-1-8 12-8-12-5 1z" fill="#16263A" />
      {/* Shirt collar & emerald tie */}
      <polygon points="33,58 47,58 40,74" fill="#F3F5F7" />
      <polygon points="38.2,60 41.8,60 41,72 40,74 39,72" fill="#4D8A3B" />
      {/* Neck */}
      <rect x="34.5" y="47" width="11" height="13" rx="4" fill="#E8B994" />
      {/* Ears */}
      <circle cx="26.5" cy="37" r="3" fill="#F2C7A4" />
      <circle cx="53.5" cy="37" r="3" fill="#F2C7A4" />
      {/* Face */}
      <ellipse cx="40" cy="36" rx="13.5" ry="15.5" fill="#F6CCA9" />
      {/* Neatly styled dark hair */}
      <path
        d="M25.5 34c-0.5-11 6.5-20 15.5-20 9.5 0 14.5 7 14 19-2.5-6-6-10-12-10-5 0-9.5 2-14 6.5-1.5 1.5-2.5 3-3.5 4.5z"
        fill="#22252A"
      />
      <path d="M31 18c5-2.5 12-2.5 17 0.5-4-0.5-11 0-17-0.5z" fill="#3A3F47" />
      {/* Eyebrows */}
      {mood === 'warning' ? (
        <>
          <path d="M31 31.2l5.5 1.4" stroke="#22252A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M49 31.2l-5.5 1.4" stroke="#22252A" strokeWidth="1.7" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M31 31.3c1.8-0.9 3.8-0.9 5.5 0" stroke="#22252A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M43.5 31.3c1.8-0.9 3.8-0.9 5.5 0" stroke="#22252A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </>
      )}
      {/* Smart thin-rimmed glasses */}
      <rect x="29.5" y="33" width="9" height="6.8" rx="2.4" fill="#FFFFFF" fillOpacity="0.14" stroke="#2E3640" strokeWidth="1.5" />
      <rect x="41.5" y="33" width="9" height="6.8" rx="2.4" fill="#FFFFFF" fillOpacity="0.14" stroke="#2E3640" strokeWidth="1.5" />
      <line x1="38.5" y1="36.2" x2="41.5" y2="36.2" stroke="#2E3640" strokeWidth="1.4" />
      {/* Eyes */}
      <circle cx="34" cy="36.4" r="1.7" fill="#1F2328" />
      <circle cx="46" cy="36.4" r="1.7" fill="#1F2328" />
      <circle cx="34.5" cy="35.8" r="0.55" fill="#FFFFFF" />
      <circle cx="46.5" cy="35.8" r="0.55" fill="#FFFFFF" />
      {/* Expression */}
      {mood === 'warning' ? (
        <path d="M36 45.4c2-1.7 6-1.7 8 0" stroke="#8C4E3C" strokeWidth="1.9" fill="none" strokeLinecap="round" />
      ) : mood === 'thinking' ? (
        <path d="M36.5 44.2c2.5 0.4 5.2-0.4 7-1.1" stroke="#8C4E3C" strokeWidth="1.9" fill="none" strokeLinecap="round" />
      ) : mood === 'celebrate' ? (
        <path d="M34.5 42.6c2.8 4 8.2 4 11 0z" fill="#C95948" stroke="#8F3A2E" strokeWidth="1" />
      ) : (
        <path d="M35 43.2c2.8 2.8 7.2 2.8 10 0" stroke="#9A4E3B" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
};

export const CoachAvatarSpeaker: React.FC<CoachAvatarSpeakerProps> = ({
  size = 'md',
  speakingText,
  mood = 'happy',
  className = '',
}) => {
  const {
    voiceVolume,
    voiceMuted,
    voiceGender,
    voiceRate,
    setVoiceVolume,
    toggleVoiceMute,
    setVoiceGender,
    setVoiceRate,
  } = useApp();

  const isSpeaking = useIsSpeaking();
  const [controlsOpen, setControlsOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Keep speech engine volume & defaults continuously synced with AppContext
  useEffect(() => {
    syncSpeechPreferences({
      gender: voiceGender,
      rate: voiceRate,
      volume: voiceVolume,
      muted: voiceMuted,
    });
    updateLiveSpeechVolume(voiceVolume, voiceMuted);
  }, [voiceGender, voiceRate, voiceVolume, voiceMuted]);

  // Close pinned bar when clicking outside
  useEffect(() => {
    if (!pinnedOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setPinnedOpen(false);
        setControlsOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [pinnedOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const effectivelyMuted = voiceMuted || voiceVolume <= 0.001;
  const effectivePct = effectivelyMuted ? 0 : Math.round(voiceVolume * 100);
  const showSpeakingPulse = isSpeaking && !effectivelyMuted;

  const openBar = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setControlsOpen(true);
  };

  const scheduleCloseBar = () => {
    if (pinnedOpen) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setControlsOpen(false);
      closeTimerRef.current = null;
    }, 240);
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!effectivelyMuted) {
      stopSpeech();
    }
    toggleVoiceMute();
  };

  const handleVolumeSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pct = Number(e.target.value);
    const nextVol = Math.max(0, Math.min(1, pct / 100));
    setVoiceVolume(nextVol);
    updateLiveSpeechVolume(nextVol, nextVol <= 0.001);
  };

  const handleSelectGender = (nextGender: VoiceGender) => {
    setVoiceGender(nextGender);
    if (speakingText && !effectivelyMuted) {
      speakVietnamese(speakingText, {
        gender: nextGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: false,
      });
    }
  };

  const handleCycleRate = () => {
    const currentIndex = RATE_STEPS.findIndex((r) => Math.abs(r - voiceRate) < 0.05);
    const nextRate = RATE_STEPS[(currentIndex + 1) % RATE_STEPS.length];
    setVoiceRate(nextRate);
    if (speakingText && !effectivelyMuted && isSpeaking) {
      speakVietnamese(speakingText, {
        gender: voiceGender,
        rate: nextRate,
        volume: voiceVolume,
        muted: false,
      });
    }
  };

  const renderVolumeIcon = (iconSize = 'h-3 w-3') => {
    if (effectivelyMuted) return <VolumeX className={`${iconSize} text-[#FF7E70]`} />;
    if (voiceVolume < 0.5) return <Volume1 className={`${iconSize} text-[#9FD367]`} />;
    return <Volume2 className={`${iconSize} text-[#9FD367]`} />;
  };

  const isExpanded = controlsOpen || pinnedOpen;

  return (
    <div
      ref={containerRef}
      onMouseEnter={openBar}
      onMouseLeave={scheduleCloseBar}
      onFocus={openBar}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          if (!pinnedOpen) setControlsOpen(false);
        }
      }}
      className={`relative shrink-0 overflow-visible ${className}`}
    >
      {/* Avatar Frame */}
      <div
        className={`relative ${SIZE_CLASSES[size]} rounded-xl border-2 bg-[#21201D] shadow-md transition-all duration-200 ${
          showSpeakingPulse
            ? 'border-[#81B64C] ring-2 ring-[#81B64C] ring-offset-1 ring-offset-[#262421]'
            : 'border-[#3B3936]'
        }`}
      >
        <div className="h-full w-full overflow-hidden rounded-[10px]">
          {voiceGender === 'male' ? (
            <MaleCoachPortrait mood={mood} />
          ) : (
            <FemaleCoachPortrait mood={mood} />
          )}
        </div>

        {/* Animated green speaking equalizer bars (bottom-left) */}
        {showSpeakingPulse && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 -left-1 flex h-4 items-end gap-[2px] rounded-md border border-[#81B64C]/70 bg-[#181715]/90 px-1 py-0.5 shadow"
          >
            <span className="h-1.5 w-[2px] animate-bounce rounded-full bg-[#81B64C] [animation-duration:520ms]" />
            <span className="h-2.5 w-[2px] animate-bounce rounded-full bg-[#A3D96C] [animation-delay:120ms] [animation-duration:460ms]" />
            <span className="h-2 w-[2px] animate-bounce rounded-full bg-[#81B64C] [animation-delay:220ms] [animation-duration:580ms]" />
          </div>
        )}

        {/* Attached YouTube-style compact speaker pill on bottom-right corner */}
        <div className="absolute -bottom-1.5 -right-1.5 flex items-center rounded-full border border-white/15 bg-[#191816]/90 shadow-lg backdrop-blur-sm">
          <button
            type="button"
            data-testid="avatar-volume-toggle"
            aria-label="Tắt/bật âm lượng giọng đọc"
            title={
              effectivelyMuted
                ? 'Đang tắt tiếng (bấm để bật, rê chuột để chỉnh âm lượng & giọng)'
                : `Âm lượng ${effectivePct}% • Giọng ${voiceGender === 'male' ? 'Nam' : 'Nữ'} ${voiceRate.toFixed(1)}x`
            }
            onClick={handleToggleMute}
            className="flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/10"
          >
            {renderVolumeIcon('h-3 w-3')}
          </button>
          <button
            type="button"
            aria-label="Mở thanh chỉnh âm lượng và giọng đọc"
            title="Mở thanh chỉnh âm lượng & giọng đọc"
            onClick={(e) => {
              e.stopPropagation();
              setPinnedOpen((prev) => !prev);
              setControlsOpen(true);
            }}
            className="flex h-5 w-3.5 items-center justify-center rounded-r-full pr-0.5 text-[#A7A6A2] transition hover:text-white"
          >
            <ChevronDown
              className={`h-2.5 w-2.5 transition-transform duration-150 ${
                isExpanded ? 'rotate-180 text-[#81B64C]' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Hover bridge so mouse travels seamlessly from Avatar to floating bar */}
      {isExpanded && <div className="absolute left-0 top-full h-2.5 w-48" aria-hidden="true" />}

      {/* Sleek Horizontal YouTube-Style Floating Volume + Voice Bar */}
      <div
        role="group"
        aria-label="Điều khiển giọng đọc gia sư"
        className={`absolute left-0 top-full z-50 mt-2 flex w-max items-center gap-2 rounded-xl border border-white/15 bg-[#1B1A18]/95 px-2.5 py-1.5 text-white shadow-2xl backdrop-blur-md transition-all duration-150 ${
          isExpanded
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-1 opacity-0'
        }`}
      >
        {/* 1. Mute / Unmute Button */}
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={effectivelyMuted ? 'Bật âm lượng' : 'Tắt âm lượng'}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/5 transition hover:bg-white/15"
        >
          {renderVolumeIcon('h-3.5 w-3.5')}
        </button>

        {/* 2. YouTube-style Volume Slider + Live Percentage */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex w-[70px] items-center">
            <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#81B64C] transition-[width] duration-75"
                style={{ width: `${effectivePct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectivePct}
              aria-label="Âm lượng giọng đọc"
              title={`Âm lượng: ${effectivePct}%`}
              onChange={handleVolumeSliderChange}
              className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent accent-[#81B64C]"
            />
          </div>
          <span className="w-7 text-right font-mono text-[10px] font-bold text-[#CFCBC4]">
            {effectivePct}%
          </span>
        </div>

        <div className="h-4 w-px bg-white/15" />

        {/* 3. Segmented Nữ | Nam Voice Toggle */}
        <div className="flex items-center rounded-lg bg-[#2C2A27] p-0.5 text-[10.5px] font-extrabold">
          <button
            type="button"
            data-testid="voice-gender-female"
            onClick={(e) => {
              e.stopPropagation();
              handleSelectGender('female');
            }}
            className={`rounded-md px-1.5 py-0.5 transition ${
              voiceGender === 'female'
                ? 'bg-[#81B64C] text-[#172210] shadow-sm'
                : 'text-[#B5B3AE] hover:text-white'
            }`}
          >
            Nữ
          </button>
          <button
            type="button"
            data-testid="voice-gender-male"
            onClick={(e) => {
              e.stopPropagation();
              handleSelectGender('male');
            }}
            className={`rounded-md px-1.5 py-0.5 transition ${
              voiceGender === 'male'
                ? 'bg-[#81B64C] text-[#172210] shadow-sm'
                : 'text-[#B5B3AE] hover:text-white'
            }`}
          >
            Nam
          </button>
        </div>

        {/* 4. Speed Pill Button (1.0x / 1.15x / 1.3x / 1.5x) */}
        <button
          type="button"
          data-testid="voice-rate-btn"
          title="Đổi tốc độ đọc (1.0x / 1.15x / 1.3x / 1.5x)"
          onClick={(e) => {
            e.stopPropagation();
            handleCycleRate();
          }}
          className="rounded-md border border-white/10 bg-[#2C2A27] px-1.5 py-0.5 font-mono text-[10.5px] font-extrabold text-[#EBEBEB] transition hover:border-[#81B64C]/60 hover:text-[#9FD367]"
        >
          {Number.isInteger(voiceRate * 10) ? voiceRate.toFixed(1) : voiceRate.toFixed(2)}x
        </button>
      </div>
    </div>
  );
};
