import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowUpDown,
  Check,
  Copy,
  Flag,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import { CapturedMaterialStrip } from '@/components/CapturedMaterialStrip';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import {
  applyUciMove,
  getKingSquare,
  getMaterialBalanceCp,
  moveToUci,
} from '@/core/chess/boardUtils';
import {
  applyMoveClockIncrement,
  formatBossClockMs,
  hasSufficientMatingMaterial,
} from '@/core/chess/bossClock';
import { prewarmLivePositionWithStockfish } from '@/core/chesscom/chessComService';
import { shouldCommentateLiveMatchMove } from '@/core/coach/coachCommentary';
import {
  analyzeMoveOffThread,
  chooseBotMoveOffThread,
  evaluateFenOffThread,
} from '@/core/engine/engineClient';
import {
  BOT_PERSONALITIES,
  BOT_SPEED_MS,
  GM_BOT_PRESETS,
  SPARRING_TIME_CONTROLS,
} from '@/shared/constants';
import {
  LuffyBossChallengeCard,
  LuffyGearTransformOverlay,
  LuffyVictoryRewardModal,
} from '@/components/LuffyBossRaidUI';
import { LuffyBossRaidSidePanel } from '@/components/LuffyBossRaidSidePanel';
import { StrawHatBoardWatermark } from '@/components/StrawHatBoardWatermark';
import {
  apiCompleteLuffyBossChallenge,
  apiFetchLuffyBossStatus,
  apiPlayLuffyBossMove,
  apiStartLuffyBossChallenge,
} from '@/services/duckchessApi';
import {
  computeBossMaterialDeficit,
  computeLuffyTargetGear,
  LUFFY_GEAR_FREEZE_MS,
  LUFFY_GEAR_SPECS,
  type LuffyDifficultyTier,
  type LuffyGearPhase,
} from '@/shared/luffyBossConfig';
import type {
  BotPersonalityId,
  ExternalSparringRequest,
  GmLegendId,
  LuffyBossRaidStatus,
  SparringTimeControlId,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { detectEcoOpeningFromMoves } from '@/utils/ecoOpeningDetector';
import {
  LUFFY_CUE_POOLS,
  type LuffyBossLineCue,
  type LuffyLaughKind,
  playLuffyBossLine,
  setLuffyGear5DrumsMuted,
  setLuffyGear5DrumsUrgency,
  startLuffyGear5Drums,
  stopAllLuffyBossAudio,
  stopLuffyGear5Drums,
} from '@/utils/luffyBossAudio';
import { prefetchVietnameseTts, speakVietnamese, stopSpeech } from '@/utils/speech';

export interface SparringViewProps {
  externalSparringRequest?: ExternalSparringRequest | null;
  onReviewCompletedMatch?: (pgn: string, playerSide: 'w' | 'b') => void;
}

const STANDARD_START_FEN = new Chess().fen();

const ELO_PRESETS = [
  { label: '450 · Tập sự', value: 450 },
  { label: '750 · Cơ bản', value: 750 },
  { label: '1050 · Trung cấp', value: 1050 },
  { label: '1200 · Thực chiến', value: 1200 },
  { label: '1350 · Khá', value: 1350 },
  { label: '1600 · CLB (SF)', value: 1600 },
  { label: '1900 · Cao thủ (SF)', value: 1900 },
  { label: '2200 · Kiện tướng (SF19)', value: 2200 },
];

const GM_BOSS_ORDER: ReadonlyArray<GmLegendId> = ['magnus', 'hikaru', 'tal', 'karpov'];

const RAID_PIECE_VALUE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function countNonKingPiecesInFen(fen: string): number {
  const boardPart = (fen || '').split(' ')[0] || '';
  let count = 0;
  for (const ch of boardPart) {
    if (/[pnbrqPNBRQ]/.test(ch)) count += 1;
  }
  return count;
}

interface UndoSnapshot {
  fen: string;
  movesSan: string[];
  lastMoveUci: string | null;
}

function buildSparringPgn(params: {
  startFen: string;
  whiteName: string;
  blackName: string;
  whiteElo: number;
  blackElo: number;
  timeControlPgn: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  movesSan: string[];
}): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const isCustomFen = params.startFen !== STANDARD_START_FEN;

  try {
    const builder = new Chess(params.startFen);
    for (const san of params.movesSan) {
      builder.move(san);
    }
    const headers: string[] = [
      `[Event "DuckChess Sparring"]`,
      `[Site "DuckChess Academy"]`,
      `[Date "${dateStr}"]`,
      `[White "${params.whiteName.replace(/"/g, "'")}"]`,
      `[Black "${params.blackName.replace(/"/g, "'")}"]`,
      `[WhiteElo "${params.whiteElo}"]`,
      `[BlackElo "${params.blackElo}"]`,
      ...(params.timeControlPgn !== '-' ? [`[TimeControl "${params.timeControlPgn}"]`] : []),
      ...(isCustomFen ? [`[SetUp "1"]`, `[FEN "${params.startFen}"]`] : []),
      `[Result "${params.result}"]`,
    ];

    const rawPgn = builder.pgn();
    const bodyOnly = rawPgn.replace(/^\[[^\]]*\]\s*/gm, '').trim();
    const cleanBody = bodyOnly
      ? `${bodyOnly.replace(/\s+(?:1-0|0-1|1\/2-1\/2|\*)\s*$/, '')} ${params.result}`
      : params.result;
    return `${headers.join('\n')}\n\n${cleanBody}`;
  } catch {
    const fallbackHeaders = [
      `[Event "DuckChess Sparring"]`,
      `[Site "DuckChess Academy"]`,
      `[Date "${dateStr}"]`,
      `[White "${params.whiteName.replace(/"/g, "'")}"]`,
      `[Black "${params.blackName.replace(/"/g, "'")}"]`,
      `[WhiteElo "${params.whiteElo}"]`,
      `[BlackElo "${params.blackElo}"]`,
      `[Result "${params.result}"]`,
    ];
    const moveTokens: string[] = [];
    for (let i = 0; i < params.movesSan.length; i += 2) {
      const moveNum = Math.floor(i / 2) + 1;
      const wMove = params.movesSan[i];
      const bMove = params.movesSan[i + 1];
      moveTokens.push(bMove ? `${moveNum}. ${wMove} ${bMove}` : `${moveNum}. ${wMove}`);
    }
    const body =
      moveTokens.length > 0 ? `${moveTokens.join(' ')} ${params.result}` : params.result;
    return `${fallbackHeaders.join('\n')}\n\n${body}`;
  }
}

export const SparringView: React.FC<SparringViewProps> = ({
  externalSparringRequest,
  onReviewCompletedMatch,
}) => {
  const {
    user,
    recordCompletedMatch,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
    toggleVoiceMute,
    sfxMuted,
    isLuffyUnlocked,
    markLuffyVoiceUnlockedFromBoss,
    refreshVoiceStatus,
    refreshGemWalletStatus,
    isVoiceStatusPending,
  } = useApp();

  const [startFen, setStartFen] = useState<string>(STANDARD_START_FEN);
  const [customScenarioLabel, setCustomScenarioLabel] = useState<string | null>(null);
  const [fen, setFen] = useState<string>(STANDARD_START_FEN);
  const [moveHistorySan, setMoveHistorySan] = useState<string[]>([]);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [boardFlip, setBoardFlip] = useState(false);
  const [botElo, setBotElo] = useState<number>(750);
  const [botPersonality, setBotPersonality] = useState<BotPersonalityId>('coach');
  const [hoveredPersonality, setHoveredPersonality] = useState<BotPersonalityId | null>(null);
  const [selectedGmId, setSelectedGmId] = useState<GmLegendId | null>(null);
  const [hoveredGmId, setHoveredGmId] = useState<GmLegendId | null>(null);
  const [timeControl, setTimeControl] = useState<SparringTimeControlId>('unlimited');
  const [blunderShield, setBlunderShield] = useState(true);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [hintArrowUci, setHintArrowUci] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState(false);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [activePremove, setActivePremove] = useState<{ from: Square; to: Square } | null>(null);
  const [solvedCelebration, setSolvedCelebration] = useState<SolvedCelebration | null>(null);
  const [coachMsg, setCoachMsg] = useState(
    'Chào bạn! Gia sư chỉ lên tiếng khi bạn đi Nước Thiên Tài (!!), Sai Lầm (?) hoặc Sai Lầm Nghiêm Trọng (??) để bạn tập trung thi đấu.',
  );
  const [coachMood, setCoachMood] = useState<'happy' | 'thinking' | 'warning' | 'celebrate'>('happy');
  const [pendingBlunderWarning, setPendingBlunderWarning] = useState<{
    fenBefore: string;
    historyBefore: string[];
    bestSan: string;
  } | null>(null);
  const [manualEndState, setManualEndState] = useState<{
    outcome: 'win' | 'loss' | 'draw';
    textVi: string;
  } | null>(null);
  const [lastCompletedPgn, setLastCompletedPgn] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [undoCount, setUndoCount] = useState<number>(0);

  // Fischer Dual Clock State (active whenever `timeControl !== 'unlimited'`)
  const [whiteClockMs, setWhiteClockMs] = useState<number>(0);
  const [blackClockMs, setBlackClockMs] = useState<number>(0);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  const turnStartMsRef = useRef<number>(Date.now());
  const whiteBaseMsRef = useRef<number>(0);
  const blackBaseMsRef = useRef<number>(0);
  const lastLowTimeSecRef = useRef<number | null>(null);

  const botTimerRef = useRef<number | null>(null);
  const matchSeqRef = useRef<number>(0);
  const recordedMatchRef = useRef<boolean>(false);
  const movesHistoryRef = useRef<string[]>([]);
  const undoStackRef = useRef<UndoSnapshot[]>([]);
  const handledExternalIdRef = useRef<number | null>(null);
  const [evalCp, setEvalCp] = useState<number>(0);
  const voiceRef = useRef({ voiceGender, voiceRate, voiceVolume, voiceMuted });
  voiceRef.current = { voiceGender, voiceRate, voiceVolume, voiceMuted };

  // Boss Luffy Evolving Raid State (Base -> Gear 3 -> Gear 4 -> Gear 5, 5m clock, 10m server cooldown)
  const [luffyBossStatus, setLuffyBossStatus] = useState<LuffyBossRaidStatus | null>(null);
  const [luffyCooldownSec, setLuffyCooldownSec] = useState<number>(0);
  const [startingLuffyRaid, setStartingLuffyRaid] = useState<boolean>(false);
  const [luffyRaidError, setLuffyRaidError] = useState<string | null>(null);
  const [luffyRaidSession, setLuffyRaidSession] = useState<{
    attemptId: string;
    attemptNumber: number;
    difficultyTier: LuffyDifficultyTier;
    gearElos: { 1: number; 3: number; 4: number; 5: number };
    currentGear: LuffyGearPhase;
  } | null>(null);
  const luffyRaidRef = useRef(luffyRaidSession);
  luffyRaidRef.current = luffyRaidSession;
  const lastLuffyCueRef = useRef<LuffyBossLineCue>('01_intro_t1');
  const preRaidSettingsRef = useRef<{
    botElo: number;
    timeControl: SparringTimeControlId;
    playerColor: 'w' | 'b';
  } | null>(null);

  const [gearTransformOverlay, setGearTransformOverlay] = useState<{
    gear: LuffyGearPhase;
    prevElo: number;
    nextElo: number;
  } | null>(null);
  const gearOverlayTimerRef = useRef<number | null>(null);
  const [luffyDrumsMuted, setLuffyDrumsMuted] = useState<boolean>(false);
  const luffyDrumsMutedRef = useRef<boolean>(false);
  luffyDrumsMutedRef.current = luffyDrumsMuted;
  const warnedLuffyLowClockRef = useRef<boolean>(false);
  const lastLuffyReactionAtRef = useRef<number>(0);
  const spokenLuffyCuesRef = useRef<Set<LuffyBossLineCue>>(new Set());
  const prevPlayerCapturedValRef = useRef<number>(0);
  const prevBotCapturedValRef = useRef<number>(0);
  const lastPlayerRaidUciRef = useRef<string>('');
  const [luffyVictoryModal, setLuffyVictoryModal] = useState<{
    earnedFullPowerBadge: boolean;
    gemsAwarded: number;
    messageVi: string;
  } | null>(null);

  const isLuffyRaidActive = Boolean(luffyRaidSession);
  const activeLuffyGearSpec = luffyRaidSession
    ? LUFFY_GEAR_SPECS[luffyRaidSession.currentGear]
    : null;
  const activeLuffyElo = luffyRaidSession
    ? luffyRaidSession.gearElos[luffyRaidSession.currentGear]
    : null;

  const activePersonalitySpec = BOT_PERSONALITIES[botPersonality];
  const previewPersonalitySpec = BOT_PERSONALITIES[hoveredPersonality ?? botPersonality];
  const activeGmPreset = !isLuffyRaidActive && selectedGmId ? GM_BOT_PRESETS[selectedGmId] : null;
  const previewGmPreset = (hoveredGmId ? GM_BOT_PRESETS[hoveredGmId] : null) ?? activeGmPreset;
  const activeBotTitleVi = activeLuffyGearSpec
    ? activeLuffyGearSpec.nameVi
    : activeGmPreset
      ? activeGmPreset.nameVi
      : activePersonalitySpec.nameVi;
  const activeBotDisplayLabelVi =
    activeLuffyGearSpec && activeLuffyElo !== null
      ? `${activeLuffyGearSpec.nameVi} (${activeLuffyElo} Elo)`
      : activeGmPreset
        ? `${activeGmPreset.nameVi} (${activeGmPreset.elo} Elo)`
        : `${activePersonalitySpec.nameVi} (${botElo})`;
  const activeTimeSpec = SPARRING_TIME_CONTROLS[isLuffyRaidActive ? 'blitz_5_0' : timeControl];
  const isTimedMatch = isLuffyRaidActive || timeControl !== 'unlimited';

  const chessState = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const gameOverText = manualEndState
    ? manualEndState.textVi
    : chessState.isCheckmate()
      ? chessState.turn() === playerColor
        ? `${activeBotTitleVi} thắng bằng Chiếu hết`
        : 'Bạn thắng bằng Chiếu hết!'
      : chessState.isDraw()
        ? 'Hòa cờ'
        : null;

  const speakLuffyRaidCue = (
    cue: LuffyBossLineCue,
    options?: { withLaugh?: LuffyLaughKind | null; forceUnmuted?: boolean },
  ): string => {
    lastLuffyCueRef.current = cue;
    spokenLuffyCuesRef.current.add(cue);
    const v = voiceRef.current;
    return playLuffyBossLine(cue, {
      withLaugh: options?.withLaugh ?? null,
      volume: v.voiceVolume > 0.02 ? v.voiceVolume : 0.85,
      muted: options?.forceUnmuted ? false : v.voiceMuted,
    });
  };

  const pickAndSpeakLuffyPool = (
    pool: readonly LuffyBossLineCue[],
    options?: { withLaugh?: LuffyLaughKind | null },
  ): boolean => {
    const available = pool.filter((c) => !spokenLuffyCuesRef.current.has(c));
    if (available.length === 0) return false;
    const chosen = available[Math.floor(Math.random() * available.length)];
    lastLuffyReactionAtRef.current = Date.now();
    const line = speakLuffyRaidCue(chosen, options);
    setCoachMsg(line);
    return true;
  };

  const speakCoach = (text: string, queueIfSpeaking = true) => {
    // During an active Boss Luffy Raid, Boss Luffy speaks directly with his own Eleven v4 Raid lines
    if (luffyRaidRef.current) return;
    const v = voiceRef.current;
    if (v.voiceMuted || v.voiceVolume <= 0.001) return;
    speakVietnamese(text, {
      gender: v.voiceGender,
      rate: v.voiceRate,
      volume: v.voiceVolume,
      muted: v.voiceMuted,
      queueIfSpeaking,
    });
  };

  const clearGearOverlayTimer = () => {
    if (gearOverlayTimerRef.current !== null) {
      window.clearTimeout(gearOverlayTimerRef.current);
      gearOverlayTimerRef.current = null;
    }
  };

  const clearBotTimer = () => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearBotTimer();
      clearGearOverlayTimer();
      stopAllLuffyBossAudio();
    };
  }, []);

  // Load & tick Boss Luffy 10-minute server cooldown status
  useEffect(() => {
    let cancelled = false;
    void apiFetchLuffyBossStatus().then((st) => {
      if (!cancelled && st) {
        setLuffyBossStatus(st);
        setLuffyCooldownSec(st.remainingCooldownSec);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!luffyBossStatus?.cooldownUntil) {
      setLuffyCooldownSec(0);
      return;
    }
    const cdMs = Date.parse(luffyBossStatus.cooldownUntil);
    if (!Number.isFinite(cdMs)) return;

    const syncRem = () => {
      const rem = Math.max(0, Math.ceil((cdMs - Date.now()) / 1000));
      setLuffyCooldownSec(rem);
    };
    syncRem();
    const id = window.setInterval(syncRem, 1000);
    return () => window.clearInterval(id);
  }, [luffyBossStatus?.cooldownUntil]);

  const checkAndTriggerLuffyGearEvolution = (
    plyCount: number,
    boardFen: string,
    activePlayerSide: 'w' | 'b',
  ): LuffyGearPhase => {
    const raid = luffyRaidRef.current;
    if (!raid) return 1;
    const bossSide: 'w' | 'b' = activePlayerSide === 'w' ? 'b' : 'w';
    const deficit = computeBossMaterialDeficit(boardFen, bossSide);
    const computed = computeLuffyTargetGear(plyCount, deficit);
    if (computed <= raid.currentGear) {
      return raid.currentGear;
    }

    const prevElo = raid.gearElos[raid.currentGear];
    const nextElo = raid.gearElos[computed];
    const updatedRaid = { ...raid, currentGear: computed };
    luffyRaidRef.current = updatedRaid;
    setLuffyRaidSession(updatedRaid);
    setBotElo(nextElo);

    // Freeze player clock during the 1.85s Gear Transformation animation!
    turnStartMsRef.current += LUFFY_GEAR_FREEZE_MS;
    clearGearOverlayTimer();
    setGearTransformOverlay({ gear: computed, prevElo, nextElo });
    gearOverlayTimerRef.current = window.setTimeout(() => {
      setGearTransformOverlay(null);
      gearOverlayTimerRef.current = null;
    }, LUFFY_GEAR_FREEZE_MS);

    const cue: LuffyBossLineCue =
      computed === 5 ? '06_gear5' : computed === 4 ? '05_gear4' : '04_gear3';
    lastLuffyReactionAtRef.current = Date.now();
    const calloutVi = speakLuffyRaidCue(cue, {
      withLaugh: computed === 5 ? 'gear5' : null,
    });
    setCoachMood(computed === 5 ? 'celebrate' : 'warning');
    setCoachMsg(calloutVi);

    if (computed === 5) {
      startLuffyGear5Drums({
        muted: luffyDrumsMutedRef.current || sfxMuted,
        masterVolume: voiceRef.current.voiceVolume,
      });
    }
    return computed;
  };

  const recordSparringMatch = (
    outcome: 'win' | 'loss' | 'draw',
    movesSan: string[],
    side: 'w' | 'b' = playerColor,
    originFen: string = startFen,
    raidEndKind?: 'win' | 'loss' | 'draw' | 'timeout' | 'resign',
    finalMoveUci?: string,
  ) => {
    const raid = luffyRaidRef.current;
    const result: '1-0' | '0-1' | '1/2-1/2' =
      outcome === 'draw'
        ? '1/2-1/2'
        : (outcome === 'win') === (side === 'w')
          ? '1-0'
          : '0-1';
    const playerName = user?.displayName ?? 'Bạn';
    const effectiveBotElo = raid
      ? raid.gearElos[raid.currentGear]
      : activeGmPreset
        ? activeGmPreset.elo
        : botElo;
    const botName = raid
      ? `${LUFFY_GEAR_SPECS[raid.currentGear].nameVi} (${effectiveBotElo} Elo)`
      : activeGmPreset
        ? `${activeGmPreset.nameVi} (${activeGmPreset.elo} Elo)`
        : `${activePersonalitySpec.nameVi} (${botElo})`;
    const playerElo = user?.eloRating ?? 800;
    const whiteName = side === 'w' ? playerName : botName;
    const blackName = side === 'b' ? playerName : botName;
    const whiteElo = side === 'w' ? playerElo : effectiveBotElo;
    const blackElo = side === 'b' ? playerElo : effectiveBotElo;
    const pgn = buildSparringPgn({
      startFen: originFen,
      whiteName,
      blackName,
      whiteElo,
      blackElo,
      timeControlPgn: activeTimeSpec.pgnHeader,
      result,
      movesSan,
    });

    if (movesSan.length > 0) {
      setLastCompletedPgn(pgn);
    }
    if (recordedMatchRef.current) return;
    if (!raid && movesSan.length === 0) return;
    recordedMatchRef.current = true;

    if (raid) {
      stopLuffyGear5Drums();
      const finalKind = raidEndKind ?? outcome;
      const optimisticCooldownIso = new Date(Date.now() + 20 * 60_000).toISOString();
      setLuffyCooldownSec(20 * 60);
      setLuffyBossStatus((prev) =>
        prev
          ? {
              ...prev,
              cooldownUntil: optimisticCooldownIso,
              remainingCooldownSec: 20 * 60,
            }
          : prev,
      );
      if (finalKind === 'win') {
        const line = speakLuffyRaidCue('16_player_victory');
        setCoachMood('celebrate');
        setCoachMsg(line);
      } else if (finalKind === 'timeout') {
        const line = speakLuffyRaidCue('14_boss_win_time', { withLaugh: 'shishishi' });
        setCoachMood('warning');
        setCoachMsg(line);
      } else if (finalKind === 'draw') {
        const line = speakLuffyRaidCue('15_draw');
        setCoachMood('thinking');
        setCoachMsg(line);
      } else {
        const line = speakLuffyRaidCue('13_boss_win_mate', { withLaugh: 'hahaha' });
        setCoachMood('warning');
        setCoachMsg(line);
      }

      void apiCompleteLuffyBossChallenge({
        attemptId: raid.attemptId,
        outcome: finalKind,
        pgn,
        playerColor: side,
        ...(finalMoveUci ? { finalMoveUci } : {}),
      })
        .then((res) => {
          setLuffyBossStatus(res.status);
          setLuffyCooldownSec(res.status.remainingCooldownSec);
          if (res.voiceUnlocked) {
            markLuffyVoiceUnlockedFromBoss(false);
            void refreshVoiceStatus();
            void refreshGemWalletStatus();
            if (finalKind === 'win') {
              setLuffyVictoryModal({
                earnedFullPowerBadge: res.earnedFullPowerBadge,
                gemsAwarded: res.gemsAwarded ?? 0,
                messageVi: res.messageVi,
              });
            }
          }
        })
        .catch(() => {
          void apiFetchLuffyBossStatus().then((st) => {
            if (st) {
              setLuffyBossStatus(st);
              setLuffyCooldownSec(st.remainingCooldownSec);
            }
          });
        });
    }

    if (movesSan.length > 0) {
      void recordCompletedMatch({
        mode: raid ? 'boss' : 'sparring',
        timeLabel: raid
          ? 'Đấu Boss Luffy · 5p'
          : isTimedMatch
            ? `Đấu Bot · ${activeTimeSpec.shortVi}`
            : 'Đấu Bot',
        whiteName,
        blackName,
        whiteElo,
        blackElo,
        playerSide: side,
        result,
        outcome,
        movesCount: Math.max(1, Math.ceil(movesSan.length / 2)),
        pgn,
      });
    }
  };

  // Fischer Clock live 100ms ticker & flag detection
  useEffect(() => {
    if (!isTimedMatch || gameOverText || pendingBlunderWarning || moveHistorySan.length === 0) {
      return;
    }
    turnStartMsRef.current = Date.now();
    setLiveNowMs(Date.now());

    const interval = window.setInterval(() => {
      const now = Date.now();
      setLiveNowMs(now);
      const elapsed = Math.max(0, now - turnStartMsRef.current);
      const turn = chessState.turn();
      const rem =
        turn === 'w'
          ? whiteBaseMsRef.current - elapsed
          : blackBaseMsRef.current - elapsed;

      if (turn === playerColor && rem > 0 && rem <= 30_000 && luffyRaidRef.current) {
        setLuffyGear5DrumsUrgency(true);
        if (!warnedLuffyLowClockRef.current) {
          warnedLuffyLowClockRef.current = true;
          const warnTxt = speakLuffyRaidCue('11_low_time');
          setCoachMood('warning');
          setCoachMsg(warnTxt);
        }
      }

      if (turn === playerColor && rem > 0 && rem <= 10_000) {
        const wholeSec = Math.ceil(rem / 1_000);
        if (lastLowTimeSecRef.current !== wholeSec) {
          lastLowTimeSecRef.current = wholeSec;
          playMoveSound('lowTime');
        }
      }

      if (rem <= 0) {
        window.clearInterval(interval);
        matchSeqRef.current += 1;
        clearBotTimer();
        setBotThinking(false);
        if (turn === 'w') {
          whiteBaseMsRef.current = 0;
          setWhiteClockMs(0);
        } else {
          blackBaseMsRef.current = 0;
          setBlackClockMs(0);
        }

        const otherSide: 'w' | 'b' = turn === 'w' ? 'b' : 'w';
        const otherCanMate = hasSufficientMatingMaterial(chessState, otherSide);
        if (!otherCanMate) {
          const txt = 'Hết giờ nhưng đối phương không đủ quân chiếu hết — Ván cờ Hòa!';
          setManualEndState({ outcome: 'draw', textVi: txt });
          setCoachMood('thinking');
          setCoachMsg(txt);
          recordSparringMatch('draw', movesHistoryRef.current, playerColor);
        } else if (turn === playerColor) {
          playMoveSound('defeat');
          const txt = `Hết giờ (${activeTimeSpec.shortVi}) — ${activeBotTitleVi} chiến thắng!`;
          setManualEndState({ outcome: 'loss', textVi: txt });
          setCoachMood('warning');
          setCoachMsg('Đồng hồ đã điểm 0:00! Hãy thử chọn mức thời gian dài hơn hoặc đặt nước trước (Premove) ở cờ chớp nhé.');
          recordSparringMatch('loss', movesHistoryRef.current, playerColor, startFen, 'timeout');
        } else {
          playMoveSound('victory');
          const txt = `Bot hết giờ — Bạn chiến thắng!`;
          setManualEndState({ outcome: 'win', textVi: txt });
          setCoachMood('celebrate');
          setCoachMsg('Tuyệt vời! Bạn đã gây áp lực khiến đối thủ cạn sạch thời gian thi đấu.');
          recordSparringMatch('win', movesHistoryRef.current, playerColor);
        }
      }
    }, 100);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimedMatch, fen, gameOverText, pendingBlunderWarning, moveHistorySan.length, playerColor]);

  const commitSideClockMove = (movingSide: 'w' | 'b'): boolean => {
    if (!isTimedMatch || moveHistorySan.length === 0) {
      turnStartMsRef.current = Date.now();
      return true;
    }
    const now = Date.now();
    const elapsed = Math.max(0, now - turnStartMsRef.current);
    const incMs = activeTimeSpec.incrementSec * 1_000;
    const baseMs = movingSide === 'w' ? whiteBaseMsRef.current : blackBaseMsRef.current;
    const res = applyMoveClockIncrement(baseMs, elapsed, incMs);
    turnStartMsRef.current = now;
    setLiveNowMs(now);
    if (movingSide === 'w') {
      whiteBaseMsRef.current = res.nextRemainingMs;
      setWhiteClockMs(res.nextRemainingMs);
    } else {
      blackBaseMsRef.current = res.nextRemainingMs;
      setBlackClockMs(res.nextRemainingMs);
    }
    return !res.expired;
  };

  // Automatically read the initial Coach greeting when entering the "Đấu Bot" tab
  // (waits until initial F5 /api/voice/status check settles so custom unlocked voices never speak in default voice!)
  const hasSpokenInitialGreetingRef = useRef(false);
  useEffect(() => {
    if (isVoiceStatusPending || hasSpokenInitialGreetingRef.current) return;
    const timer = window.setTimeout(() => {
      hasSpokenInitialGreetingRef.current = true;
      speakCoach(coachMsg, false);
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVoiceStatusPending]);

  // Pre-evaluate current position while it is the player's turn so mistake/blunder detection takes ~40ms!
  useEffect(() => {
    if (luffyRaidRef.current) return;
    try {
      const c = new Chess(fen);
      if (!c.isGameOver() && c.turn() === playerColor && !botThinking) {
        void prewarmLivePositionWithStockfish(fen);
      }
    } catch {
      // Ignore invalid FEN
    }
  }, [fen, playerColor, botThinking]);

  // Pre-warm critical match commentary lines so playback starts instantaneously
  useEffect(() => {
    prefetchVietnameseTts(
      [
        'Xuất sắc! Bạn vừa chiếu hết Bot Gia Sư!',
        'Chiếu hết rồi! Đừng lo, hãy bấm "Ván mới" để rút kinh nghiệm từ ván đấu này nhé.',
        'Ván đấu hòa! Hai bên đã phòng thủ rất chặt chẽ.',
      ],
      { gender: voiceGender, rate: voiceRate, muted: voiceMuted },
    );
  }, [voiceGender, voiceRate, voiceMuted]);

  const orientation: 'white' | 'black' =
    (playerColor === 'w' && !boardFlip) || (playerColor === 'b' && boardFlip) ? 'white' : 'black';

  const triggerBotTurn = (
    currentFen: string,
    expectedSeq?: number,
    activeSide: 'w' | 'b' = playerColor,
    overrideElo?: number,
    overridePersonality?: BotPersonalityId,
    overrideGmId?: GmLegendId | null,
    overrideTimeControl?: SparringTimeControlId,
    precomputedBotPromise?: ReturnType<typeof chooseBotMoveOffThread>,
  ) => {
    const checkChess = new Chess(currentFen);
    if (checkChess.isGameOver() || checkChess.turn() === activeSide) return;

    const seq = expectedSeq ?? ++matchSeqRef.current;
    const raid = luffyRaidRef.current;
    const effectiveGmId = raid
      ? null
      : overrideGmId !== undefined
        ? overrideGmId
        : selectedGmId;
    const effectiveElo = raid
      ? raid.gearElos[raid.currentGear]
      : (overrideElo ?? (effectiveGmId ? GM_BOT_PRESETS[effectiveGmId].elo : botElo));
    const effectivePers = raid
      ? LUFFY_GEAR_SPECS[raid.currentGear].personality
      : (overridePersonality ?? botPersonality);
    const effectiveTc = raid ? 'blitz_5_0' : (overrideTimeControl ?? timeControl);
    const effectiveTimed = effectiveTc !== 'unlimited';
    const botSide = checkChess.turn();
    const rawBotBaseMs =
      botSide === 'w' ? whiteBaseMsRef.current : blackBaseMsRef.current;
    const botRemainingMs = effectiveTimed
      ? Math.max(
          1,
          rawBotBaseMs -
            (movesHistoryRef.current.length > 0
              ? Math.max(0, Date.now() - turnStartMsRef.current)
              : 0),
        )
      : null;
    const uiDelayMs =
      effectiveTimed &&
      (effectiveTc === 'bullet_1_0' || (botRemainingMs !== null && botRemainingMs < 30_000))
        ? 45
        : BOT_SPEED_MS.fast.delayMs;

    setBotThinking(true);
    clearBotTimer();

    const raidMoveUci = raid ? lastPlayerRaidUciRef.current : '';
    const botComputePromise =
      precomputedBotPromise ??
      (raid && raidMoveUci
        ? apiPlayLuffyBossMove({
            attemptId: raid.attemptId,
            moveUci: raidMoveUci,
          }).then((res) => ({
            candidate: res.bossMoveUci
              ? {
                  uci: res.bossMoveUci,
                  san: res.bossMoveSan ?? res.bossMoveUci,
                  cp: res.evalAfterCp,
                }
              : null,
            evalAfterCp: res.evalAfterCp,
          }))
        : chooseBotMoveOffThread(
            currentFen,
            effectiveElo,
            effectivePers,
            effectiveGmId,
            botRemainingMs,
          ));
    const delayPromise = precomputedBotPromise
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          botTimerRef.current = window.setTimeout(() => {
            botTimerRef.current = null;
            resolve();
          }, uiDelayMs);
        });

    Promise.all([botComputePromise, delayPromise])
      .then(([{ candidate, evalAfterCp }]) => {
        if (seq !== matchSeqRef.current) return;
        if (candidate) {
          const next = new Chess(currentFen);
          const botSide = next.turn();
          const moved = applyUciMove(next, candidate.uci);
          if (moved) {
            commitSideClockMove(botSide);
            if (next.inCheck()) playMoveSound('check');
            else if (moved.promotion) playMoveSound('promote');
            else if (moved.san.startsWith('O-O')) playMoveSound('castle');
            else if (moved.captured) playMoveSound('capture');
            else playMoveSound('move');

            const updatedMoves = [...movesHistoryRef.current, moved.san];
            movesHistoryRef.current = updatedMoves;
            setFen(next.fen());
            setEvalCp(evalAfterCp);
            setMoveHistorySan(updatedMoves);
            setLastMoveUci(candidate.uci);
            setHintArrowUci(null);

            if (next.isCheckmate()) {
              playMoveSound('defeat');
              const msg =
                'Chiếu hết rồi! Đừng lo, hãy bấm "Phân tích ngay ván vừa đấu" để xem bước ngoặt và rút kinh nghiệm nhé.';
              setCoachMood('warning');
              setCoachMsg(msg);
              setSolvedCelebration({
                targetSquare: moved.to,
                isCheckmate: true,
                winnerKingSquare:
                  getKingSquare(next, activeSide === 'w' ? 'b' : 'w') ?? undefined,
                loserKingSquare: getKingSquare(next, activeSide) ?? undefined,
                labelVi: 'Chiếu hết!',
              });
              speakCoach(msg, true);
              recordSparringMatch('loss', updatedMoves, activeSide);
            } else if (next.isDraw()) {
              const msg = 'Ván đấu hòa! Hai bên đã phòng thủ rất chặt chẽ.';
              setCoachMood('thinking');
              setCoachMsg(msg);
              speakCoach(msg, true);
              recordSparringMatch('draw', updatedMoves, activeSide);
            } else if (luffyRaidRef.current) {
              const prevGear = luffyRaidRef.current.currentGear;
              const afterGear = checkAndTriggerLuffyGearEvolution(
                updatedMoves.length,
                next.fen(),
                activeSide,
              );
              const bossCapVal = moved.captured ? (RAID_PIECE_VALUE[moved.captured] ?? 0) : 0;
              const playerJustCapVal = prevPlayerCapturedValRef.current;
              prevPlayerCapturedValRef.current = 0;
              prevBotCapturedValRef.current = bossCapVal;

              const nowMs = Date.now();
              const elapsedMs = nowMs - lastLuffyReactionAtRef.current;

              if (afterGear === prevGear) {
                const rawBalCp = getMaterialBalanceCp(next);
                const bossLeadCp = activeSide === 'w' ? -rawBalCp : rawBalCp;
                const isEqualRecapture =
                  bossCapVal >= 3 &&
                  playerJustCapVal > 0 &&
                  (playerJustCapVal >= bossCapVal - 1 || Math.abs(bossLeadCp) <= 100);
                const isTrueMaterialWin =
                  bossCapVal >= 3 && playerJustCapVal === 0 && bossLeadCp >= 200;
                const nonKingPieces = countNonKingPiecesInFen(next.fen());

                if (next.inCheck() && elapsedMs >= 16_000 && Math.random() < 0.75) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.bossCheck);
                } else if (isTrueMaterialWin && elapsedMs >= 16_000) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.winMaterial, {
                    withLaugh: Math.random() < 0.3 ? 'shishishi' : null,
                  });
                } else if (isEqualRecapture && elapsedMs >= 18_000 && Math.random() < 0.72) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.equalTrade);
                } else if (moved.san.startsWith('O-O') && elapsedMs >= 17_000) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.bossCastle);
                } else if (
                  moved.piece === 'p' &&
                  (moved.to[1] === '2' || moved.to[1] === '7' || Boolean(moved.promotion)) &&
                  elapsedMs >= 18_000
                ) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.deepPawnPush);
                } else if (
                  updatedMoves.length >= 42 &&
                  nonKingPieces <= 12 &&
                  elapsedMs >= 20_000
                ) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.endgameStart);
                } else if (
                  updatedMoves.length >= 18 &&
                  updatedMoves.length <= 56 &&
                  !moved.captured &&
                  !next.inCheck() &&
                  elapsedMs >= 24_000 &&
                  Math.random() < 0.65
                ) {
                  pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.midgameTense);
                }
              }
            } else if (effectivePers !== 'coach') {
              const pers = BOT_PERSONALITIES[effectivePers];
              if (next.inCheck()) {
                setCoachMsg(pers.checkBanterVi);
              } else if (moved.captured && Math.random() < 0.45) {
                setCoachMsg(pers.captureBanterVi);
              } else if (updatedMoves.length === 36) {
                setCoachMsg(pers.endgameBanterVi);
              }
            }
          }
        }
        setBotThinking(false);
      })
      .catch((err: unknown) => {
        if (seq === matchSeqRef.current) {
          setBotThinking(false);
          if (raid) {
            const snap = undoStackRef.current.pop();
            if (snap) {
              movesHistoryRef.current = snap.movesSan;
              setFen(snap.fen);
              setMoveHistorySan(snap.movesSan);
              setLastMoveUci(snap.lastMoveUci);
              setUndoCount(undoStackRef.current.length);
            }
            setCoachMood('warning');
            setCoachMsg(
              err instanceof Error
                ? err.message
                : 'Kết nối máy chủ Boss Luffy bị gián đoạn — vui lòng đi lại nước vừa rồi nhé.',
            );
          }
        }
      });
  };

  const startFreshOrCustomGame = (options?: {
    color?: 'w' | 'b';
    customFen?: string;
    scenarioLabelVi?: string | null;
    nextTimeControl?: SparringTimeControlId;
    nextElo?: number;
    nextPersonality?: BotPersonalityId;
    nextGmId?: GmLegendId | null;
    keepLuffyRaid?: boolean;
  }) => {
    let targetFen = STANDARD_START_FEN;
    if (options?.customFen) {
      try {
        targetFen = new Chess(options.customFen).fen();
      } catch {
        targetFen = STANDARD_START_FEN;
      }
    }
    const startBoard = new Chess(targetFen);
    const color: 'w' | 'b' = options?.color ?? playerColor;
    const tcId = options?.nextTimeControl ?? timeControl;
    const tcSpec = SPARRING_TIME_CONTROLS[tcId];
    const initMs = tcSpec.initialTimeSec * 1_000;
    const nextGm = options?.nextGmId !== undefined ? options.nextGmId : selectedGmId;
    const nextGmPreset = nextGm ? GM_BOT_PRESETS[nextGm] : null;
    const nextPers = options?.nextPersonality ?? botPersonality;
    const nextBotElo = options?.nextElo ?? (nextGmPreset ? nextGmPreset.elo : botElo);

    matchSeqRef.current += 1;
    recordedMatchRef.current = false;
    movesHistoryRef.current = [];
    undoStackRef.current = [];
    lastPlayerRaidUciRef.current = '';
    setUndoCount(0);
    setLastCompletedPgn(null);
    setHintArrowUci(null);
    clearBotTimer();
    clearGearOverlayTimer();
    setGearTransformOverlay(null);
    if (!options?.keepLuffyRaid) {
      luffyRaidRef.current = null;
      setLuffyRaidSession(null);
      stopAllLuffyBossAudio();
    }
    stopSpeech();
    setBotThinking(false);
    setPendingBlunderWarning(null);
    setManualEndState(null);
    setSolvedCelebration(null);

    setStartFen(targetFen);
    setCustomScenarioLabel(
      targetFen === STANDARD_START_FEN ? null : (options?.scenarioLabelVi ?? 'Thế cờ tùy chọn'),
    );
    setFen(targetFen);
    setEvalCp(0);
    setMoveHistorySan([]);
    setLastMoveUci(null);
    setPlayerColor(color);
    setBoardFlip(false);

    whiteBaseMsRef.current = initMs;
    blackBaseMsRef.current = initMs;
    setWhiteClockMs(initMs);
    setBlackClockMs(initMs);
    turnStartMsRef.current = Date.now();
    lastLowTimeSecRef.current = null;
    playMoveSound('gameStart');

    setCoachMood('happy');
    const persSpec = BOT_PERSONALITIES[nextPers];
    const introNoticeVi = nextGmPreset ? nextGmPreset.selectionNoticeVi : persSpec.selectionNoticeVi;
    const msg =
      options?.scenarioLabelVi && targetFen !== STANDARD_START_FEN
        ? `Bắt đầu thực chiến từ "${options.scenarioLabelVi}"! Bạn cầm quân ${
            color === 'w' ? 'Trắng' : 'Đen'
          }.`
        : `${introNoticeVi} Bạn cầm ${color === 'w' ? 'Trắng' : 'Đen'}${
            tcId !== 'unlimited' ? ` · Đồng hồ ${tcSpec.shortVi}` : ''
          }.`;
    setCoachMsg(msg);

    evaluateFenOffThread(targetFen).then(setEvalCp).catch(() => {});

    if (!startBoard.isGameOver() && startBoard.turn() !== color) {
      triggerBotTurn(targetFen, undefined, color, nextBotElo, nextPers, nextGm, tcId);
    }
  };

  const handleStartLuffyBossRaid = async () => {
    if (startingLuffyRaid || (isLuffyRaidActive && !gameOverText)) return;
    setLuffyRaidError(null);
    setStartingLuffyRaid(true);
    try {
      const attemptNo = luffyBossStatus?.nextAttemptNumber ?? 1;
      preRaidSettingsRef.current = {
        botElo,
        timeControl: isLuffyRaidActive ? 'unlimited' : timeControl,
        playerColor,
      };
      const started = await apiStartLuffyBossChallenge();
      setLuffyBossStatus(started.status);
      setLuffyCooldownSec(started.status.remainingCooldownSec);
      setSelectedGmId(null);

      const newSession = {
        attemptId: started.attemptId,
        attemptNumber: attemptNo,
        difficultyTier: started.difficultyTier,
        gearElos: started.gearElos,
        currentGear: 1 as LuffyGearPhase,
      };
      luffyRaidRef.current = newSession;
      setLuffyRaidSession(newSession);
      warnedLuffyLowClockRef.current = false;
      spokenLuffyCuesRef.current = new Set();
      prevPlayerCapturedValRef.current = 0;
      prevBotCapturedValRef.current = 0;
      lastPlayerRaidUciRef.current = '';
      lastLuffyReactionAtRef.current = Date.now();
      setBotElo(started.gearElos[1]);
      setTimeControl('blitz_5_0');

      startFreshOrCustomGame({
        color: 'w',
        customFen: STANDARD_START_FEN,
        scenarioLabelVi: null,
        nextTimeControl: 'blitz_5_0',
        nextElo: started.gearElos[1],
        nextPersonality: 'tricky',
        nextGmId: null,
        keepLuffyRaid: true,
      });

      const introCue: LuffyBossLineCue =
        started.difficultyTier === 3
          ? '03_intro_t3'
          : started.difficultyTier === 2
            ? '02_intro_t2'
            : '01_intro_t1';
      const introLine = speakLuffyRaidCue(introCue, {
        withLaugh: started.difficultyTier === 1 ? 'shishishi' : null,
      });
      setCoachMood('happy');
      setCoachMsg(introLine);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể bắt đầu khiêu chiến Boss Luffy lúc này.';
      setLuffyRaidError(msg);
      void apiFetchLuffyBossStatus().then((st) => {
        if (st) {
          setLuffyBossStatus(st);
          setLuffyCooldownSec(st.remainingCooldownSec);
        }
      });
    } finally {
      setStartingLuffyRaid(false);
    }
  };

  const handleClickLockedBossAid = () => {
    if (gameOverText) return;
    const line = speakLuffyRaidCue('12_no_aid', {
      withLaugh: 'shishishi',
    });
    setCoachMood('warning');
    setCoachMsg(line);
  };

  const handleResignLuffyRaid = () => {
    if (!luffyRaidRef.current || gameOverText) return;
    matchSeqRef.current += 1;
    clearBotTimer();
    setBotThinking(false);
    playMoveSound('defeat');
    setManualEndState({
      outcome: 'loss',
      textVi: 'Bạn đã rút lui khỏi lượt khiêu chiến Boss Luffy',
    });
    setCoachMood('warning');
    recordSparringMatch('loss', movesHistoryRef.current, playerColor, startFen, 'resign');
  };

  const handleExitLuffyRaidToNormal = () => {
    if (luffyRaidRef.current && !recordedMatchRef.current) {
      recordSparringMatch('loss', movesHistoryRef.current, playerColor, startFen, 'resign');
    }
    const saved = preRaidSettingsRef.current;
    const restoredElo = saved?.botElo ?? 1200;
    const restoredTc = saved?.timeControl ?? 'unlimited';
    const restoredColor = saved?.playerColor ?? 'w';
    preRaidSettingsRef.current = null;
    setBotElo(restoredElo);
    setTimeControl(restoredTc);
    startFreshOrCustomGame({
      color: restoredColor,
      customFen: STANDARD_START_FEN,
      scenarioLabelVi: null,
      nextTimeControl: restoredTc,
      nextElo: restoredElo,
      keepLuffyRaid: false,
    });
  };

  const resetGame = (color: 'w' | 'b' = playerColor) => {
    startFreshOrCustomGame({
      color,
      customFen: customScenarioLabel ? startFen : STANDARD_START_FEN,
      scenarioLabelVi: customScenarioLabel,
    });
  };

  // Handle incoming cross-tab "Đánh tiếp thế cờ này với Bot" requests from Practice Arena or Game Review
  useEffect(() => {
    if (!externalSparringRequest) return;
    if (handledExternalIdRef.current === externalSparringRequest.requestId) return;
    handledExternalIdRef.current = externalSparringRequest.requestId;

    let inferredSide: 'w' | 'b' = externalSparringRequest.playerColor ?? 'w';
    try {
      const c = new Chess(externalSparringRequest.fen);
      if (!externalSparringRequest.playerColor) {
        inferredSide = c.turn();
      }
    } catch {
      // Keep default
    }
    if (externalSparringRequest.botElo) {
      setSelectedGmId(null);
      setBotElo(externalSparringRequest.botElo);
    }
    if (externalSparringRequest.personality) {
      setBotPersonality(externalSparringRequest.personality);
    }
    startFreshOrCustomGame({
      color: inferredSide,
      customFen: externalSparringRequest.fen,
      scenarioLabelVi: externalSparringRequest.labelVi,
      nextElo: externalSparringRequest.botElo ?? botElo,
      nextPersonality: externalSparringRequest.personality ?? botPersonality,
      nextGmId: externalSparringRequest.botElo ? null : selectedGmId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSparringRequest]);

  const handleUndoLastTurn = () => {
    if (isTimedMatch || undoStackRef.current.length === 0 || gameOverText) return;
    matchSeqRef.current += 1;
    clearBotTimer();
    setBotThinking(false);
    setPendingBlunderWarning(null);
    setHintArrowUci(null);
    setSolvedCelebration(null);
    const snap = undoStackRef.current.pop()!;
    setUndoCount(undoStackRef.current.length);
    movesHistoryRef.current = snap.movesSan;
    setFen(snap.fen);
    setMoveHistorySan(snap.movesSan);
    setLastMoveUci(snap.lastMoveUci);
    setCoachMood('thinking');
    setCoachMsg('Đã lùi lại 1 lượt đi! Bạn hãy bình tĩnh tính toán phương án mới nhé.');
    evaluateFenOffThread(snap.fen).then(setEvalCp).catch(() => {});
  };

  const handleRequestHint = async () => {
    if (isTimedMatch || hintLoading || botThinking || gameOverText) return;
    const c = new Chess(fen);
    if (c.isGameOver() || c.turn() !== playerColor) return;
    setHintLoading(true);
    try {
      const { candidate } = await chooseBotMoveOffThread(fen, 1900, 'coach');
      if (candidate) {
        setHintArrowUci(candidate.uci);
        const hintText = `Gợi ý chiến thuật: bạn hãy cân nhắc nước ${candidate.san} (mũi tên màu cam trên bàn cờ).`;
        setCoachMood('thinking');
        setCoachMsg(hintText);
        speakCoach(hintText, false);
      }
    } finally {
      setHintLoading(false);
    }
  };

  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (botThinking || pendingBlunderWarning || manualEndState) return;
    const chess = new Chess(fen);
    if (chess.turn() !== playerColor || chess.isGameOver()) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const fenBefore = fen;
    const historyBefore = [...movesHistoryRef.current];
    const prevLastUci = lastMoveUci;
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    if (!commitSideClockMove(playerColor)) {
      return;
    }

    undoStackRef.current.push({
      fen: fenBefore,
      movesSan: historyBefore,
      lastMoveUci: prevLastUci,
    });
    setUndoCount(undoStackRef.current.length);
    setHintArrowUci(null);

    const nextFen = chess.fen();
    const seq = ++matchSeqRef.current;
    const nextMoves = [...historyBefore, moved.san];
    const normalizedPlayedUci = moveToUci(moved);
    if (luffyRaidRef.current) {
      lastPlayerRaidUciRef.current = normalizedPlayedUci;
    }
    movesHistoryRef.current = nextMoves;
    setFen(nextFen);
    setMoveHistorySan(nextMoves);
    setLastMoveUci(normalizedPlayedUci);
    setSolvedCelebration(null);

    if (chess.isCheckmate()) {
      playMoveSound('victory');
      setEvalCp(playerColor === 'w' ? 90000 : -90000);
      setCoachMood('celebrate');
      const winMsg = `Xuất sắc! Bạn vừa chiếu hết ${activeBotTitleVi}!`;
      setCoachMsg(winMsg);
      setSolvedCelebration({
        targetSquare: to,
        xpGain: 50,
        isCheckmate: true,
        winnerKingSquare: getKingSquare(chess, playerColor) ?? undefined,
        loserKingSquare: getKingSquare(chess, playerColor === 'w' ? 'b' : 'w') ?? undefined,
        labelVi: 'Chiến thắng!',
      });
      speakCoach(winMsg, true);
      recordSparringMatch('win', nextMoves, playerColor, startFen, 'win', normalizedPlayedUci);
      return;
    }

    if (chess.isDraw()) {
      setEvalCp(0);
      const drawMsg = 'Ván đấu hòa! Hai bên đã phòng thủ rất chặt chẽ.';
      setCoachMood('thinking');
      setCoachMsg(drawMsg);
      speakCoach(drawMsg, true);
      recordSparringMatch('draw', nextMoves, playerColor, startFen, 'draw', normalizedPlayedUci);
      return;
    }

    const effectiveShield = blunderShield && !isTimedMatch && !luffyRaidRef.current;
    if (luffyRaidRef.current) {
      const playerCapVal = moved.captured ? (RAID_PIECE_VALUE[moved.captured] ?? 0) : 0;
      const botJustCapVal = prevBotCapturedValRef.current;
      prevPlayerCapturedValRef.current = playerCapVal;
      prevBotCapturedValRef.current = 0;

      const prevGear = luffyRaidRef.current.currentGear;
      const afterGear = checkAndTriggerLuffyGearEvolution(
        nextMoves.length,
        nextFen,
        playerColor,
      );
      const elapsedMs = Date.now() - lastLuffyReactionAtRef.current;
      if (afterGear === prevGear) {
        const isUnansweredMajorHit = playerCapVal >= 5 && botJustCapVal < playerCapVal;
        if (isUnansweredMajorHit && elapsedMs >= 13_000) {
          pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.playerStrongHit);
        } else if (chess.inCheck() && elapsedMs >= 16_000) {
          pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.playerCheck);
        } else if (moved.san.startsWith('O-O') && elapsedMs >= 15_000) {
          pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.playerCastle);
        } else if (
          moved.piece === 'p' &&
          (to[1] === '7' || to[1] === '2' || Boolean(moved.promotion)) &&
          elapsedMs >= 16_000
        ) {
          pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.deepPawnPush);
        }
      }
    }
    setBotThinking(true);
    // Start computing the bot's reply IMMEDIATELY in parallel even when Blunder Shield is active,
    // so non-blunder moves play instantaneously as soon as Coach check finishes!
    const precomputedShieldBotPromise = effectiveShield
      ? chooseBotMoveOffThread(
          nextFen,
          selectedGmId ? GM_BOT_PRESETS[selectedGmId].elo : botElo,
          botPersonality,
          selectedGmId,
          null,
        )
      : undefined;
    if (!effectiveShield) {
      triggerBotTurn(nextFen, seq);
    }

    let shieldBotLaunched = false;
    const launchShieldBotOnce = () => {
      if (shieldBotLaunched || !effectiveShield || seq !== matchSeqRef.current) return;
      shieldBotLaunched = true;
      triggerBotTurn(
        nextFen,
        seq,
        playerColor,
        undefined,
        undefined,
        undefined,
        undefined,
        precomputedShieldBotPromise,
      );
    };
    const shieldMaxWaitTimer = effectiveShield
      ? window.setTimeout(launchShieldBotOnce, 460)
      : null;

    analyzeMoveOffThread(fenBefore, uci, nextFen)
      .then(({ analysis, evalAfterCp }) => {
        if (shieldMaxWaitTimer !== null) window.clearTimeout(shieldMaxWaitTimer);
        if (recordedMatchRef.current) return;
        if (seq === matchSeqRef.current) {
          setEvalCp(evalAfterCp);
        }

        if (analysis && (analysis.quality === 'blunder' || analysis.quality === 'mistake')) {
          if (!luffyRaidRef.current) {
            setCoachMood('warning');
            setCoachMsg(analysis.coachSpeechVi);
          } else if (
            analysis.quality === 'blunder' &&
            Date.now() - lastLuffyReactionAtRef.current >= 18_000
          ) {
            pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.playerBlunderSpotted);
          }
          if (seq === matchSeqRef.current) {
            setSolvedCelebration({
              targetSquare: to,
              badgeKind: analysis.quality === 'blunder' ? 'blunder' : 'mistake',
              labelVi: analysis.quality === 'blunder' ? 'Sai lầm nghiêm trọng' : 'Sai lầm',
            });
          }
          speakCoach(analysis.coachSpeechVi, false);

          if (effectiveShield && !shieldBotLaunched && seq === matchSeqRef.current) {
            shieldBotLaunched = true;
            setBotThinking(false);
            setPendingBlunderWarning({
              fenBefore,
              historyBefore,
              bestSan: analysis.bestMoveSan,
            });
            return;
          }
        } else if (shouldCommentateLiveMatchMove(analysis) && analysis?.quality === 'brilliant') {
          playMoveSound('success');
          if (!luffyRaidRef.current) {
            setCoachMood('celebrate');
            setCoachMsg(analysis.coachSpeechVi);
          } else if (Date.now() - lastLuffyReactionAtRef.current >= 13_000) {
            pickAndSpeakLuffyPool(LUFFY_CUE_POOLS.playerTacticalShot);
          }
          if (seq === matchSeqRef.current) {
            setSolvedCelebration({
              targetSquare: to,
              badgeKind: 'brilliant',
              labelVi: 'Nước đi thiên tài!!',
            });
          }
          speakCoach(analysis.coachSpeechVi, false);
        }

        launchShieldBotOnce();
      })
      .catch(() => {
        if (shieldMaxWaitTimer !== null) window.clearTimeout(shieldMaxWaitTimer);
        launchShieldBotOnce();
      });
  };

  const detectedOpening = useMemo(() => {
    if (startFen !== STANDARD_START_FEN || moveHistorySan.length === 0) return null;
    return detectEcoOpeningFromMoves(moveHistorySan);
  }, [moveHistorySan, startFen]);

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; white: string; black?: string }> = [];
    let startBlackTurn = false;
    let baseMoveNum = 1;
    try {
      const c = new Chess(startFen);
      startBlackTurn = c.turn() === 'b';
      baseMoveNum = c.moveNumber();
    } catch {
      // default
    }

    if (!startBlackTurn) {
      for (let i = 0; i < moveHistorySan.length; i += 2) {
        pairs.push({
          num: baseMoveNum + Math.floor(i / 2),
          white: moveHistorySan[i],
          black: moveHistorySan[i + 1],
        });
      }
    } else if (moveHistorySan.length > 0) {
      pairs.push({
        num: baseMoveNum,
        white: '...',
        black: moveHistorySan[0],
      });
      for (let i = 1; i < moveHistorySan.length; i += 2) {
        pairs.push({
          num: baseMoveNum + 1 + Math.floor((i - 1) / 2),
          white: moveHistorySan[i],
          black: moveHistorySan[i + 1],
        });
      }
    }
    return pairs;
  }, [moveHistorySan, startFen]);

  const playerMaterialLeadCp = useMemo(() => {
    try {
      const bal = getMaterialBalanceCp(new Chess(fen));
      return playerColor === 'w' ? bal : -bal;
    } catch {
      return 0;
    }
  }, [fen, playerColor]);

  const canClaimBotResign =
    !isLuffyRaidActive &&
    !gameOverText &&
    !pendingBlunderWarning &&
    moveHistorySan.length >= 10 &&
    playerMaterialLeadCp >= 700;

  const getDisplayClockMs = (side: 'w' | 'b'): number => {
    const base = side === 'w' ? whiteClockMs : blackClockMs;
    if (!isTimedMatch || gameOverText || pendingBlunderWarning || moveHistorySan.length === 0) {
      return base;
    }
    if (chessState.turn() !== side) return base;
    return Math.max(0, base - Math.max(0, liveNowMs - turnStartMsRef.current));
  };

  const topSide: 'w' | 'b' = orientation === 'white' ? 'b' : 'w';
  const bottomSide: 'w' | 'b' = orientation === 'white' ? 'w' : 'b';

  const renderClockPill = (side: 'w' | 'b') => {
    if (!isTimedMatch) return null;
    const ms = getDisplayClockMs(side);
    const isActiveTurn = !gameOverText && moveHistorySan.length > 0 && chessState.turn() === side;
    const isLow = ms < 10_000 && !gameOverText;
    return (
      <span
        data-testid={`sparring-clock-${side}`}
        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-xs font-black transition ${
          isLow
            ? 'animate-pulse border-[#FA412D] bg-[#FA412D]/25 text-[#FFB4AB]'
            : isActiveTurn
              ? 'border-[#81B64C] bg-[#262421] text-white shadow-[0_0_10px_rgba(129,182,76,0.28)]'
              : 'border-[#3B3936] bg-[#1D1C19] text-[#9E9C97]'
        }`}
      >
        <GameIcon name="stopwatch" className="h-3 w-3" />
        {formatBossClockMs(ms)}
      </span>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
      {/* Left: Full-Viewport EvalBar + PlayerBars + Chessboard */}
      <div className="flex flex-col items-center">
        {/* Top Player Bar */}
        <div className="mb-1.5 flex w-full items-center justify-between gap-2 pl-8 text-xs font-bold text-[#EBEBEB]">
          <div className="flex min-w-0 items-center gap-2">
            {topSide !== playerColor && (activeLuffyGearSpec || activeGmPreset) ? (
              <div
                className="h-7 w-7 shrink-0 overflow-hidden rounded border bg-[#262421]"
                style={{
                  borderColor: (activeLuffyGearSpec ?? activeGmPreset)!.accentHex,
                }}
              >
                <img
                  src={(activeLuffyGearSpec ?? activeGmPreset)!.avatarSrc}
                  alt={(activeLuffyGearSpec ?? activeGmPreset)!.nameVi}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="h-7 w-7 shrink-0 rounded border border-[#3B3936] bg-[#262421] p-1">
                <ChessPieceSvg color={topSide} type="k" className="h-full w-full" />
              </div>
            )}
            <span className="truncate">
              {topSide === playerColor
                ? user?.displayName ?? 'Bạn'
                : activeBotDisplayLabelVi}
            </span>
            {topSide !== playerColor && (
              <span
                className="hidden sm:inline-flex rounded px-1.5 py-0.5 text-[10px] font-extrabold"
                style={{
                  backgroundColor: `${(activeLuffyGearSpec ?? activeGmPreset ?? activePersonalitySpec).accentHex}24`,
                  color: (activeLuffyGearSpec ?? activeGmPreset ?? activePersonalitySpec).accentHex,
                }}
              >
                {activeLuffyGearSpec
                  ? `RAID BOSS · ${activeLuffyGearSpec.shortVi.toUpperCase()}`
                  : activeGmPreset
                    ? 'GM BOSS'
                    : activePersonalitySpec.badgeVi}
              </span>
            )}
            <CapturedMaterialStrip fen={fen} side={topSide} className="hidden sm:inline-flex" />
            {botThinking && topSide !== playerColor && (
              <span className="rounded bg-[#81B64C]/20 px-2 py-0.5 text-[10px] text-[#9fd367]">
                Đang nghĩ...
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {detectedOpening && (
              <span
                data-testid="live-eco-opening-badge"
                className="hidden md:inline-flex max-w-[230px] items-center gap-1 truncate rounded-md border border-[#3B3936] bg-[#21201D] px-2 py-0.5 text-[10px] font-bold text-[#D4D2CE]"
                title={`${detectedOpening.ecoCode} · ${detectedOpening.nameVi}`}
              >
                <GameIcon name="open-book" className="h-3 w-3 shrink-0 text-[#F5C563]" />
                <span className="font-mono text-[#F5C563]">{detectedOpening.ecoCode}</span>
                <span className="truncate">{detectedOpening.nameVi}</span>
              </span>
            )}
            {renderClockPill(topSide)}
            <button
              type="button"
              onClick={() => setBoardFlip((f) => !f)}
              className="inline-flex items-center gap-1 rounded bg-[#262421] px-2 py-1 text-[11px] text-[#A7A6A2] hover:bg-[#3C3A37] hover:text-white"
              title="Lật bàn cờ"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Lật bàn
            </button>
          </div>
        </div>

        <div className="relative flex items-stretch justify-center gap-2.5">
          {gearTransformOverlay && (
            <LuffyGearTransformOverlay
              gear={gearTransformOverlay.gear}
              prevElo={gearTransformOverlay.prevElo}
              nextElo={gearTransformOverlay.nextElo}
            />
          )}
          <EvalBar evalCp={evalCp} orientation={orientation} className="chess-eval-bar-height" />
          <InteractiveBoard
            fen={fen}
            orientation={orientation}
            themeOverride={isLuffyRaidActive ? 'walnut' : undefined}
            boardWatermark={
              isLuffyRaidActive ? (
                <StrawHatBoardWatermark gear={luffyRaidSession?.currentGear ?? 1} />
              ) : undefined
            }
            className={
              isLuffyRaidActive
                ? 'ring-2 ring-[#B47824]/75 shadow-[0_14px_38px_rgba(0,0,0,0.65)]'
                : ''
            }
            interactive={!botThinking && !pendingBlunderWarning && !gameOverText}
            allowPremove={!pendingBlunderWarning && !gameOverText}
            playerColor={playerColor}
            onPremoveStateChange={setActivePremove}
            lastMoveUci={lastMoveUci}
            arrowUci={hintArrowUci}
            highlightedSquares={hoveredSquare ? [hoveredSquare] : []}
            solvedCelebration={solvedCelebration}
            onAttemptMove={handlePlayerMove}
            useViewportSizing
          />
        </div>

        {/* Bottom Player Bar */}
        <div className="mt-1.5 flex w-full items-center justify-between gap-2 pl-8 text-xs font-bold text-[#EBEBEB]">
          <div className="flex min-w-0 items-center gap-2">
            {bottomSide !== playerColor && (activeLuffyGearSpec || activeGmPreset) ? (
              <div
                className="h-7 w-7 shrink-0 overflow-hidden rounded border bg-[#262421]"
                style={{
                  borderColor: (activeLuffyGearSpec ?? activeGmPreset)!.accentHex,
                }}
              >
                <img
                  src={(activeLuffyGearSpec ?? activeGmPreset)!.avatarSrc}
                  alt={(activeLuffyGearSpec ?? activeGmPreset)!.nameVi}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="h-7 w-7 shrink-0 rounded border border-[#3B3936] bg-[#262421] p-1">
                <ChessPieceSvg color={bottomSide} type="k" className="h-full w-full" />
              </div>
            )}
            <span className="truncate">
              {bottomSide === playerColor
                ? user?.displayName ?? 'Bạn'
                : activeBotDisplayLabelVi}
            </span>
            <CapturedMaterialStrip fen={fen} side={bottomSide} />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {renderClockPill(bottomSide)}
            <span className="font-mono text-[11px] text-[#8E8C88]">
              {moveHistorySan.length} nửa nước
            </span>
          </div>
        </div>
      </div>

      {/* Right: Dedicated Raid Boss Luffy Panel OR Normal Chess.com Control & Speaking Coach Panel */}
      {isLuffyRaidActive && luffyRaidSession ? (
        <LuffyBossRaidSidePanel
          currentGear={luffyRaidSession.currentGear}
          difficultyTier={luffyRaidSession.difficultyTier}
          attemptNumber={luffyRaidSession.attemptNumber}
          gearElos={luffyRaidSession.gearElos}
          fullMovesPlayed={Math.floor(moveHistorySan.length / 2)}
          movePairs={movePairs}
          playerColor={playerColor}
          playerDisplayName={user?.displayName ?? 'Bạn'}
          botThinking={botThinking}
          bossSpeechVi={coachMsg}
          voiceMuted={voiceMuted}
          onToggleVoiceMute={toggleVoiceMute}
          onReplayBossSpeech={() => {
            speakLuffyRaidCue(lastLuffyCueRef.current, { forceUnmuted: true });
          }}
          drumsMuted={luffyDrumsMuted}
          onToggleDrumsMute={() => {
            const next = !luffyDrumsMuted;
            setLuffyDrumsMuted(next);
            setLuffyGear5DrumsMuted(next);
          }}
          onClickLockedAid={handleClickLockedBossAid}
          isLuffyVoiceUnlocked={isLuffyUnlocked || Boolean(luffyBossStatus?.voiceUnlocked)}
          hasFullPowerBadge={Boolean(luffyBossStatus?.fullPowerWin)}
          activePremove={activePremove}
          gameOverText={gameOverText}
          isVictoryOutcome={
            manualEndState
              ? manualEndState.outcome === 'win'
              : chessState.isCheckmate() && chessState.turn() !== playerColor
          }
          remainingCooldownSec={luffyCooldownSec}
          lastCompletedPgn={lastCompletedPgn}
          copiedPgn={copiedPgn}
          onCopyPgn={() => {
            if (!lastCompletedPgn) return;
            navigator.clipboard?.writeText(lastCompletedPgn).catch(() => {});
            setCopiedPgn(true);
            window.setTimeout(() => setCopiedPgn(false), 1800);
          }}
          onReviewCompletedMatch={
            lastCompletedPgn && onReviewCompletedMatch
              ? () => onReviewCompletedMatch(lastCompletedPgn, playerColor)
              : undefined
          }
          onResignRaid={handleResignLuffyRaid}
          onExitRaidToNormal={handleExitLuffyRaidToNormal}
        />
      ) : (
      <div className="flex shrink-0 flex-col gap-2.5 chess-side-panel lg:min-h-[calc(var(--board-size)+68px)]">
        {/* 1. Standalone Raid Boss Card: Monkey D. Luffy (Separate from Normal Bot Gia Sư Frame) */}
        <LuffyBossChallengeCard
          status={luffyBossStatus}
          liveCooldownSec={luffyCooldownSec}
          isRaidActive={false}
          startingRaid={startingLuffyRaid}
          isLuffyVoiceUnlocked={isLuffyUnlocked || Boolean(luffyBossStatus?.voiceUnlocked)}
          onStartRaid={() => void handleStartLuffyBossRaid()}
          errorTextVi={luffyRaidError}
        />

        {/* 2. Normal Sparring Bot Gia Sư Control & Speaking Coach Frame */}
        <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <GameIcon name="robot-antennas" className="h-4 w-4 text-[#81B64C]" />
            Đấu Với Bot Gia Sư
          </div>
          <button
            type="button"
            disabled={isTimedMatch}
            onClick={() => setBlunderShield((v) => !v)}
            title={
              isTimedMatch
                ? 'Khiên Gia Sư tự động tắt khi đấu có đồng hồ tính giờ thực chiến'
                : 'Bật/tắt cảnh báo cho phép rút lại nước sai lầm'
            }
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
              blunderShield && !isTimedMatch
                ? 'bg-[#81B64C]/25 text-[#a6dc70]'
                : 'bg-[#3C3A37] text-[#A7A6A2]'
            }`}
          >
            <GameIcon name="magic-shield" className="h-3.5 w-3.5" />
            Khiên Gia Sư: {blunderShield && !isTimedMatch ? 'BẬT' : 'TẮT'}
          </button>
        </div>

        {/* Speaking Human Coach */}
        <div className="relative z-30 border-b border-[#1E1D1A] bg-[#262421] px-3.5 py-2.5 overflow-visible">
          <HumanCoachHeader
            messageVi={coachMsg}
            turnLabel={
              botThinking
                ? `${activeBotDisplayLabelVi} đang nghĩ...`
                : `${activeGmPreset ? activeBotDisplayLabelVi : activePersonalitySpec.nameVi} · Giọng đọc AI`
            }
            turnColor={chessState.turn()}
            mood={coachMood}
            onHoverSquare={setHoveredSquare}
          />
        </div>

        <div className="flex flex-1 flex-col gap-2 p-3 min-h-0 overflow-hidden">
          {customScenarioLabel && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#F5C563]/45 bg-[#F5C563]/10 px-3 py-1.5 text-[11px]">
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-bold text-[#FFE29A]">
                <GameIcon name="bullseye" className="h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
                <span className="truncate">Thế cờ: {customScenarioLabel}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  startFreshOrCustomGame({
                    color: playerColor,
                    customFen: STANDARD_START_FEN,
                    scenarioLabelVi: null,
                  })
                }
                className="inline-flex shrink-0 items-center gap-0.5 font-bold text-[#D4D2CE] hover:text-white"
                title="Quay về bàn cờ tiêu chuẩn đầu ván"
              >
                <X className="h-3.5 w-3.5" />
                Ván chuẩn
              </button>
            </div>
          )}

          {/* 4 Bot Personalities Selector — Single Horizontal 4-Icon Row (Green · Red · Blue · Purple) */}
          <div className="shrink-0">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
              <span>Phong cách đối thủ AI</span>
              <span
                className="truncate transition-colors duration-150"
                style={{ color: previewPersonalitySpec.accentHex }}
              >
                {previewPersonalitySpec.nameVi} • {previewPersonalitySpec.badgeVi}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(Object.keys(BOT_PERSONALITIES) as BotPersonalityId[]).map((pid) => {
                const spec = BOT_PERSONALITIES[pid];
                const active = botPersonality === pid;
                const hovered = hoveredPersonality === pid;
                const lit = active || hovered;
                return (
                  <button
                    key={pid}
                    type="button"
                    disabled={Boolean(isLuffyRaidActive && !gameOverText)}
                    data-testid={`bot-personality-${pid}`}
                    aria-label={spec.nameVi}
                    title={`${spec.nameVi} (${spec.badgeVi})`}
                    onMouseEnter={() => setHoveredPersonality(pid)}
                    onMouseLeave={() =>
                      setHoveredPersonality((cur) => (cur === pid ? null : cur))
                    }
                    onFocus={() => setHoveredPersonality(pid)}
                    onBlur={() =>
                      setHoveredPersonality((cur) => (cur === pid ? null : cur))
                    }
                    onClick={() => {
                      stopSpeech();
                      setBotPersonality(pid);
                      setCoachMood('happy');
                      setCoachMsg(spec.selectionNoticeVi);
                    }}
                    className="group relative flex h-12 items-center justify-center rounded-xl border transition-all duration-150"
                    style={{
                      borderColor: lit ? spec.accentHex : '#34322F',
                      backgroundColor: hovered
                        ? `${spec.accentHex}24`
                        : active
                          ? `${spec.accentHex}17`
                          : '#201F1C',
                      boxShadow: hovered
                        ? `0 0 18px ${spec.accentHex}4D, inset 0 0 10px ${spec.accentHex}26`
                        : active
                          ? `0 0 10px ${spec.accentHex}2E`
                          : undefined,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-7 w-7 transition-all duration-150 ${
                        hovered ? 'scale-110' : active ? 'scale-105' : 'opacity-70'
                      }`}
                      style={{
                        backgroundColor: lit ? spec.accentHex : '#9E9B95',
                        WebkitMaskImage: `url(${spec.iconSrc})`,
                        maskImage: `url(${spec.iconSrc})`,
                        WebkitMaskRepeat: 'no-repeat',
                        maskRepeat: 'no-repeat',
                        WebkitMaskPosition: 'center',
                        maskPosition: 'center',
                        WebkitMaskSize: 'contain',
                        maskSize: 'contain',
                        filter: lit ? `drop-shadow(0 0 6px ${spec.accentHex}80)` : undefined,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* GM Legends Portrait Row — 4 Real Grandmaster Headshot Cards */}
          <div className="shrink-0">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
              <span>Khiêu chiến Đại Kiện Tướng</span>
              {previewGmPreset ? (
                <span
                  className="truncate transition-colors duration-150"
                  style={{ color: previewGmPreset.accentHex }}
                >
                  {previewGmPreset.nameVi} • {previewGmPreset.elo}
                </span>
              ) : (
                <span className="truncate text-[#6E6C68]">Chọn chân dung để thách đấu</span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {GM_BOSS_ORDER.map((id) => {
                const gm = GM_BOT_PRESETS[id];
                const active = selectedGmId === gm.id;
                const hovered = hoveredGmId === gm.id;
                const lit = active || hovered;
                return (
                  <button
                    key={gm.id}
                    type="button"
                    disabled={Boolean(isLuffyRaidActive && !gameOverText)}
                    data-testid={`gm-boss-${gm.id}`}
                    aria-label={`${gm.nameVi} (${gm.elo} Elo)`}
                    aria-pressed={active}
                    title={`${gm.nameVi} (${gm.elo} Elo) — ${gm.titleVi}`}
                    onMouseEnter={() => setHoveredGmId(gm.id)}
                    onMouseLeave={() => setHoveredGmId((cur) => (cur === gm.id ? null : cur))}
                    onFocus={() => setHoveredGmId(gm.id)}
                    onBlur={() => setHoveredGmId((cur) => (cur === gm.id ? null : cur))}
                    onClick={() => {
                      stopSpeech();
                      setCoachMood('happy');
                      if (selectedGmId === gm.id) {
                        setSelectedGmId(null);
                        setBotElo(1200);
                        setCoachMsg(BOT_PERSONALITIES[botPersonality].selectionNoticeVi);
                      } else {
                        setSelectedGmId(gm.id);
                        setBotElo(gm.elo);
                        setBotPersonality(gm.basePersonality);
                        setCoachMsg(gm.selectionNoticeVi);
                      }
                    }}
                    className="group relative flex h-14 items-center justify-center rounded-xl border transition-all duration-150"
                    style={{
                      borderColor: lit ? gm.accentHex : '#34322F',
                      backgroundColor: hovered
                        ? `${gm.accentHex}24`
                        : active
                          ? `${gm.accentHex}18`
                          : '#201F1C',
                      boxShadow: hovered
                        ? `0 0 18px ${gm.accentHex}4D, inset 0 0 10px ${gm.accentHex}26`
                        : active
                          ? `0 0 12px ${gm.accentHex}33`
                          : undefined,
                    }}
                  >
                    <div
                      className={`h-11 w-11 overflow-hidden rounded-lg border transition-all duration-150 ${
                        hovered
                          ? 'scale-105'
                          : active
                            ? 'scale-[1.03]'
                            : 'opacity-85 group-hover:opacity-100'
                      }`}
                      style={{
                        borderColor: lit ? gm.accentHex : '#3E3C38',
                      }}
                    >
                      <img
                        src={gm.avatarSrc}
                        alt={gm.nameVi}
                        loading="eager"
                        decoding="async"
                        className="h-full w-full object-cover select-none"
                      />
                    </div>
                    <span
                      className="pointer-events-none absolute bottom-0.5 right-1 rounded px-1 py-[0.5px] font-mono text-[9px] font-black leading-tight shadow"
                      style={{
                        backgroundColor: lit ? gm.accentHex : '#161513E6',
                        color: lit ? '#141311' : '#CFCBC4',
                      }}
                    >
                      {gm.elo}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Elo + Time Control (Bot always plays at fast pacing) */}
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <div>
              <div className="mb-1 flex items-center justify-between gap-1 text-[10px] font-bold text-[#8E8C88]">
                <label htmlFor="sparring-elo-select">Trình độ</label>
                {activeGmPreset && (
                  <span
                    data-testid="sparring-gm-elo-indicator"
                    className="truncate font-extrabold"
                    style={{ color: activeGmPreset.accentHex }}
                  >
                    {activeGmPreset.nameVi} ({activeGmPreset.elo} Elo)
                  </span>
                )}
              </div>
              <select
                id="sparring-elo-select"
                data-testid="sparring-elo-select"
                value={botElo}
                disabled={Boolean(isLuffyRaidActive && !gameOverText)}
                onChange={(e) => {
                  setSelectedGmId(null);
                  setBotElo(Number(e.target.value));
                }}
                className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-[#81B64C] focus:outline-none"
              >
                {activeGmPreset && (
                  <option value={activeGmPreset.elo}>
                    {activeGmPreset.nameVi} ({activeGmPreset.elo} Elo)
                  </option>
                )}
                {!activeGmPreset && !ELO_PRESETS.some((p) => p.value === botElo) && (
                  <option value={botElo}>{botElo} · Tự chọn</option>
                )}
                {ELO_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-[#8E8C88]">Đồng hồ</label>
              <select
                data-testid="sparring-time-select"
                value={isLuffyRaidActive ? 'blitz_5_0' : timeControl}
                disabled={Boolean(isLuffyRaidActive && !gameOverText)}
                onChange={(e) => {
                  const nextTc = e.target.value as SparringTimeControlId;
                  setTimeControl(nextTc);
                  startFreshOrCustomGame({
                    color: playerColor,
                    customFen: customScenarioLabel ? startFen : STANDARD_START_FEN,
                    scenarioLabelVi: customScenarioLabel,
                    nextTimeControl: nextTc,
                  });
                }}
                className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-[#81B64C] focus:outline-none"
              >
                {(Object.keys(SPARRING_TIME_CONTROLS) as SparringTimeControlId[]).map((k) => (
                  <option key={k} value={k}>
                    {SPARRING_TIME_CONTROLS[k].shortVi}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Unlimited Mode Practice Aids: Takeback (Đi lại) & Tactical Hint (Gợi ý) */}
          {!isTimedMatch && !gameOverText && (
            <div className="grid grid-cols-2 gap-2 shrink-0">
              <button
                type="button"
                data-testid="sparring-undo-btn"
                disabled={undoCount === 0 || botThinking}
                onClick={handleUndoLastTurn}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#2F2D2A] px-2.5 py-1.5 text-[11px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:text-white disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5 text-[#81B64C]" />
                Đi lại 1 lượt
              </button>
              <button
                type="button"
                data-testid="sparring-hint-btn"
                disabled={hintLoading || botThinking || chessState.turn() !== playerColor}
                onClick={() => void handleRequestHint()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#2F2D2A] px-2.5 py-1.5 text-[11px] font-bold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white disabled:opacity-40"
              >
                <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#F5C563]" />
                {hintLoading ? 'Đang tính...' : 'Gợi ý nước đi'}
              </button>
            </div>
          )}

          {activePremove && (
            <div className="shrink-0 flex items-center justify-between rounded-lg border border-[#EB4436]/55 bg-[#EB4436]/15 px-3 py-1.5 text-xs font-bold text-[#ffb4ad]">
              <span className="inline-flex items-center gap-1.5">
                <GameIcon name="power-lightning" className="h-3.5 w-3.5 text-[#F5C563]" />
                <span>
                  Đặt trước: <span className="font-mono text-white">{activePremove.from} → {activePremove.to}</span>
                </span>
              </span>
              <span className="text-[10px] text-[#ffb4ad]/80">Chuột phải / Esc hủy</span>
            </div>
          )}

          {pendingBlunderWarning && (
            <div className="shrink-0 rounded-lg border border-[#E58F2A]/60 bg-[#E58F2A]/15 p-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#F5C563]">
                <GameIcon name="magic-shield" className="h-4 w-4 text-[#F5C563]" />
                <span>Khiên Gia Sư phát hiện nước đi nguy hiểm!</span>
              </div>
              <p className="mt-1 text-xs text-[#EBEBEB]">
                Rút lại nước vừa đi? Gợi ý tốt hơn:{' '}
                <span className="font-mono font-bold text-[#81B64C]">
                  {pendingBlunderWarning.bestSan}
                </span>
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    matchSeqRef.current += 1;
                    undoStackRef.current.pop();
                    setUndoCount(undoStackRef.current.length);
                    const restoredFen = pendingBlunderWarning.fenBefore;
                    movesHistoryRef.current = pendingBlunderWarning.historyBefore;
                    setFen(restoredFen);
                    setMoveHistorySan(pendingBlunderWarning.historyBefore);
                    setLastMoveUci(null);
                    setSolvedCelebration(null);
                    setPendingBlunderWarning(null);
                    setCoachMood('thinking');
                    evaluateFenOffThread(restoredFen).then(setEvalCp).catch(() => {});
                  }}
                  className="btn-chess-primary flex-1 py-1.5 text-xs"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Đi lại nước khác
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const current = fen;
                    setPendingBlunderWarning(null);
                    triggerBotTurn(current);
                  }}
                  className="btn-chess-secondary py-1.5 text-xs"
                >
                  Giữ nguyên
                </button>
              </div>
            </div>
          )}

          {/* 2-Column PGN Move Sheet */}
          <div className="flex-1 min-h-[60px] overflow-y-auto rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
            {movePairs.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#787570] text-center px-4">
                Chưa có nước đi nào — kéo quân trên bàn cờ để bắt đầu và nghe Gia sư bình luận trực tiếp!
              </div>
            ) : (
              <div className="space-y-0.5 font-mono text-xs">
                {movePairs.map((p) => (
                  <div
                    key={p.num}
                    className="grid grid-cols-12 items-center rounded px-2 py-1 odd:bg-[#262421]"
                  >
                    <span className="col-span-2 text-[#787570]">{p.num}.</span>
                    <span className="col-span-5 font-bold text-white">{p.white}</span>
                    <span className="col-span-5 font-bold text-[#C2BFBA]">{p.black ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {canClaimBotResign && (
            <button
              type="button"
              onClick={() => {
                matchSeqRef.current += 1;
                clearBotTimer();
                setBotThinking(false);
                playMoveSound('victory');
                const winText = `${activeBotDisplayLabelVi} xin thua — Bạn thắng áp đảo!`;
                setManualEndState({ outcome: 'win', textVi: winText });
                setCoachMood('celebrate');
                setCoachMsg('Thế trận áp đảo hoàn toàn! Đối thủ xin thua và ván đấu đã được lưu vào Hồ sơ.');
                recordSparringMatch('win', movesHistoryRef.current, playerColor);
              }}
              className="btn-chess-primary shrink-0 py-2 text-xs"
            >
              <GameIcon name="trophy-cup" className="h-3.5 w-3.5" />
              Hơn {(playerMaterialLeadCp / 100).toFixed(0)} điểm quân — Nhận Thắng!
            </button>
          )}

          {gameOverText && (
            <div className="shrink-0 space-y-2 rounded-lg border border-[#81B64C]/60 bg-[#81B64C]/15 p-3 text-center">
              <div className="text-sm font-extrabold text-white">{gameOverText}</div>
              {lastCompletedPgn && (
                <div className="flex gap-2">
                  {onReviewCompletedMatch && (
                    <button
                      type="button"
                      data-testid="sparring-postgame-review-btn"
                      onClick={() => onReviewCompletedMatch(lastCompletedPgn, playerColor)}
                      className="btn-chess-primary flex-1 py-1.5 text-xs"
                    >
                      <GameIcon name="magnifying-glass" className="h-3.5 w-3.5" />
                      Phân tích ngay ván vừa đấu
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastCompletedPgn).catch(() => {});
                      setCopiedPgn(true);
                      window.setTimeout(() => setCopiedPgn(false), 1800);
                    }}
                    className="btn-chess-secondary px-2.5 py-1.5 text-xs"
                    title="Sao chép biên bản PGN"
                  >
                    {copiedPgn ? (
                      <Check className="h-3.5 w-3.5 text-[#81B64C]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    PGN
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex gap-2 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] px-3 py-2.5">
          {!gameOverText && !pendingBlunderWarning && moveHistorySan.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                matchSeqRef.current += 1;
                clearBotTimer();
                setBotThinking(false);
                playMoveSound('defeat');
                setManualEndState({
                  outcome: 'loss',
                  textVi: 'Bạn đã xin thua — Ván đấu đã lưu vào Lịch sử',
                });
                setCoachMood('thinking');
                setCoachMsg(
                  'Không sao cả! Bấm ngay nút "Phân tích ngay ván vừa đấu" ở trên để xem lại các bước ngoặt nhé.',
                );
                recordSparringMatch('loss', movesHistoryRef.current, playerColor, startFen, 'resign');
              }}
              className="btn-chess-secondary px-2.5 text-xs text-[#E5A9A4] hover:text-white"
              title="Xin thua và lưu ván đấu vào lịch sử"
            >
              <Flag className="h-3.5 w-3.5" />
              Xin thua
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(isLuffyRaidActive && !gameOverText)}
            onClick={() => resetGame(playerColor === 'w' ? 'b' : 'w')}
            className="btn-chess-secondary flex-1 text-xs disabled:opacity-40"
          >
            Đổi bên ({playerColor === 'w' ? 'Đen' : 'Trắng'})
          </button>
          <button
            type="button"
            onClick={() => resetGame(playerColor)}
            className="btn-chess-primary flex-1 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ván mới
          </button>
        </div>
        </div>
      </div>
      )}

      {luffyVictoryModal && (
        <LuffyVictoryRewardModal
          earnedFullPowerBadge={luffyVictoryModal.earnedFullPowerBadge}
          gemsAwarded={luffyVictoryModal.gemsAwarded}
          messageVi={luffyVictoryModal.messageVi}
          onEquipLuffyVoiceNow={() => {
            markLuffyVoiceUnlockedFromBoss(true);
            setLuffyVictoryModal(null);
            speakVietnamese(
              'Nước đi thiên tài! Bạn táo bạo thí Xe ở f2 để mở toang thế tấn công quyết định vào Vua đối phương.',
              {
                gender: 'luffy',
                rate: 1.0,
                volume: voiceVolume > 0.02 ? voiceVolume : 0.85,
                muted: false,
                force: true,
                mood: 'celebrate',
              },
            );
          }}
          onClose={() => setLuffyVictoryModal(null)}
        />
      )}
    </div>
  );
};
