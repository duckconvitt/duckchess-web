import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  List,
  Lock,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon, StageBadgeIcon } from '@/components/GameIcon';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import {
  InteractiveBoard,
  type LevelCompleteBanner,
  type SolvedCelebration,
} from '@/components/InteractiveBoard';
import {
  IsometricAdventureMap,
  type AdventureMapNode,
} from '@/components/IsometricAdventureMap';
import {
  applyUciMove,
  getKingSquare,
  getMaterialBalanceCp,
  getStepHintPieceSpeechVi,
  moveToUci,
} from '@/core/chess/boardUtils';
import {
  applyMoveClockIncrement,
  formatBossClockMs,
  hasSufficientMatingMaterial,
  resolveBossClockSpec,
} from '@/core/chess/bossClock';
import { shouldCommentateLiveMatchMove } from '@/core/coach/coachCommentary';
import {
  buildAdventureMapProgression,
  resolveActiveFrontierNodeIndex,
} from '@/core/curriculum/mapProgression';
import {
  analyzeMoveOffThread,
  chooseBotMoveOffThread,
  evaluateFenOffThread,
} from '@/core/engine/engineClient';
import { CURRICULUM_STAGES } from '@/data/curriculum';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { prefetchVietnameseTts, speakVietnamese, stopSpeech } from '@/utils/speech';

interface LearnAdventureViewProps {
  onOpenProModal?: () => void;
}

type PanelMode = 'map' | 'solve' | 'boss';

const FILES_STR = 'abcdefgh';

function stripLeadingNodePrefix(title: string): string {
  return title.replace(/^Ải\s*\d+\s*:\s*/i, '').trim();
}

function buildBossMatchPgn(params: {
  whiteName: string;
  blackName: string;
  whiteElo: number;
  blackElo: number;
  timeControlHeader: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  movesSan: string[];
}): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    `[Event "DuckChess Stage Boss Battle"]`,
    `[Site "DuckChess Academy"]`,
    `[Date "${dateStr}"]`,
    `[TimeControl "${params.timeControlHeader}"]`,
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
  const body = moveTokens.length > 0 ? `${moveTokens.join(' ')} ${params.result}` : params.result;
  return `${headers.join('\n')}\n\n${body}`;
}

/** Computes step-by-step square footprints for a move (supports sliding pieces & Knight L-paths). */
function computeMoveFootprints(from: string, to: string): string[] {
  if (from.length < 2 || to.length < 2 || from === to) return [];
  const f1 = FILES_STR.indexOf(from[0]);
  const r1 = Number(from[1]);
  const f2 = FILES_STR.indexOf(to[0]);
  const r2 = Number(to[1]);
  if (f1 < 0 || f2 < 0 || !Number.isFinite(r1) || !Number.isFinite(r2)) return [];

  const df = f2 - f1;
  const dr = r2 - r1;
  const adf = Math.abs(df);
  const adr = Math.abs(dr);

  // Knight L-jump: step along longer axis first, then turn 1 square
  if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) {
    const path: string[] = [from];
    if (adr === 2) {
      const sr = Math.sign(dr);
      path.push(`${FILES_STR[f1]}${r1 + sr}`);
      path.push(`${FILES_STR[f1]}${r1 + 2 * sr}`);
      path.push(to);
    } else {
      const sf = Math.sign(df);
      path.push(`${FILES_STR[f1 + sf]}${r1}`);
      path.push(`${FILES_STR[f1 + 2 * sf]}${r1}`);
      path.push(to);
    }
    return path;
  }

  // Straight / diagonal line
  const steps = Math.max(adf, adr);
  if (steps <= 1) return [from, to];
  if (df === 0 || dr === 0 || adf === adr) {
    const sf = Math.sign(df);
    const sr = Math.sign(dr);
    const path: string[] = [];
    for (let i = 0; i <= steps; i++) {
      path.push(`${FILES_STR[f1 + sf * i]}${r1 + sr * i}`);
    }
    return path;
  }
  return [from, to];
}

export const LearnAdventureView: React.FC<LearnAdventureViewProps> = () => {
  const {
    user,
    completeLesson,
    completeStageBoss,
    recordCompletedMatch,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();

  const completedBossIds = user?.completedBossStageIds ?? [];
  const completedLessonIds = user?.completedLessonIds ?? [];
  const unlockedStageIds = user?.unlockedStageIds ?? ['stage-0'];

  // Flatten ALL 8 Stages dynamically with strict sequential anti-skip progression (64 continuous free tiles)
  const { allNodes, stageStartIndices, stageBossIndices, stageReachableFlags } = useMemo(
    () =>
      buildAdventureMapProgression({
        stages: CURRICULUM_STAGES,
        completedLessonIds,
        completedBossStageIds: completedBossIds,
        unlockedStageIds,
      }),
    [completedLessonIds, completedBossIds, unlockedStageIds],
  );

  // Determine initial active global index strictly at an unlocked frontier tile (never on a sequence-locked tile)
  const initialGlobalIdx = useMemo(
    () =>
      resolveActiveFrontierNodeIndex({
        allNodes,
        stageStartIndices,
        stages: CURRICULUM_STAGES,
        targetStageId: user?.recommendedStageId,
      }),
    [],
  );

  const [selectedGlobalIdx, setSelectedGlobalIdx] = useState<number>(initialGlobalIdx);
  const [displayPawnIdx, setDisplayPawnIdx] = useState<number>(initialGlobalIdx);
  const [hopFromIndex, setHopFromIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [pendingTileRevealIdx, setPendingTileRevealIdx] = useState<number | null>(null);
  const [stageDrawerOpen, setStageDrawerOpen] = useState(false);
  const [mode, setMode] = useState<PanelMode>('map');

  const safeGlobalIdx = Math.max(0, Math.min(allNodes.length - 1, selectedGlobalIdx));
  const selectedNode = allNodes[safeGlobalIdx] ?? allNodes[0];
  const stageIndex = selectedNode?.stageIndex ?? 0;
  const localIdx = selectedNode?.localLessonIndex ?? 0;
  const stage = CURRICULUM_STAGES[stageIndex] ?? CURRICULUM_STAGES[0];
  const activeLesson = stage.lessons[localIdx] ?? stage.lessons[0];

  // Solve state
  const [stepIdx, setStepIdx] = useState(0);
  const activeStep = activeLesson?.steps[stepIdx] ?? activeLesson?.steps[0];
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>(
    () => activeStep?.orientation ?? 'white',
  );
  const [boardFen, setBoardFen] = useState(activeStep?.fen ?? new Chess().fen());
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [stepFootprints, setStepFootprints] = useState<string[]>([]);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [coachMood, setCoachMood] = useState<'happy' | 'thinking' | 'warning' | 'celebrate'>('happy');
  const [coachText, setCoachText] = useState(
    `Chào mừng đến ${stage.titleVi}! Bấm "Giải Ải ${safeGlobalIdx + 1}" để bắt đầu nhé.`,
  );
  const [solvePassed, setSolvePassed] = useState(false);
  const [lastSolvedGlobalIdx, setLastSolvedGlobalIdx] = useState<number | null>(null);

  // Multi-beat Board celebration overlays
  const [solvedCelebration, setSolvedCelebration] = useState<SolvedCelebration | null>(null);
  const [levelCompleteBanner, setLevelCompleteBanner] = useState<LevelCompleteBanner | null>(null);

  // Boss Battle State & 5p + 1s Fischer Clock
  const bossClockSpec = useMemo(() => resolveBossClockSpec(stage.boss), [stage.boss]);
  const [bossFen, setBossFen] = useState(new Chess().fen());
  const [bossMovesSan, setBossMovesSan] = useState<string[]>([]);
  const [bossLastUci, setBossLastUci] = useState<string | null>(null);
  const [bossThinking, setBossThinking] = useState(false);
  const [bossFinished, setBossFinished] = useState<'win' | 'loss' | 'draw' | null>(null);
  const [bossUndoSnapshot, setBossUndoSnapshot] = useState<{
    fen: string;
    moves: string[];
    whiteMaxMsOnUndo: number;
  } | null>(null);
  const [bossWhiteDisplayMs, setBossWhiteDisplayMs] = useState<number>(bossClockSpec.initialTimeMs);
  const [bossBlackDisplayMs, setBossBlackDisplayMs] = useState<number>(bossClockSpec.initialTimeMs);
  const [bossIncrementFlashSide, setBossIncrementFlashSide] = useState<'w' | 'b' | null>(null);

  const timerRef = useRef<number | null>(null);
  const choreoTimersRef = useRef<number[]>([]);
  const isAnimatingHopRef = useRef(false);
  const bossSeqRef = useRef<number>(0);
  const bossRecordedRef = useRef<boolean>(false);
  const bossWhiteBaseMsRef = useRef<number>(bossClockSpec.initialTimeMs);
  const bossBlackBaseMsRef = useRef<number>(bossClockSpec.initialTimeMs);
  const bossTurnStartedAtRef = useRef<number>(0);
  const bossActiveClockSideRef = useRef<'w' | 'b' | null>(null);
  const bossFenRef = useRef<string>(bossFen);
  bossFenRef.current = bossFen;
  const bossMovesSanRef = useRef<string[]>(bossMovesSan);
  bossMovesSanRef.current = bossMovesSan;
  const [currentEvalCp, setCurrentEvalCp] = useState<number>(0);

  const recordBossMatchOutcome = (
    outcome: 'win' | 'loss' | 'draw',
    movesSan: string[],
    allowZeroMoveTimeout = false,
  ) => {
    if (bossRecordedRef.current || (movesSan.length === 0 && !allowZeroMoveTimeout)) return;
    bossRecordedRef.current = true;
    const result: '1-0' | '0-1' | '1/2-1/2' =
      outcome === 'win' ? '1-0' : outcome === 'loss' ? '0-1' : '1/2-1/2';
    const whiteName = user?.displayName ?? 'Bạn';
    const blackName = stage.boss.nameVi;
    const whiteElo = user?.eloRating ?? 800;
    const blackElo = stage.boss.elo;
    const pgn = buildBossMatchPgn({
      whiteName,
      blackName,
      whiteElo,
      blackElo,
      timeControlHeader: bossClockSpec.pgnHeader,
      result,
      movesSan,
    });
    void recordCompletedMatch({
      mode: 'boss',
      timeLabel: `Đấu Trùm (${bossClockSpec.shortLabelVi})`,
      whiteName,
      blackName,
      whiteElo,
      blackElo,
      playerSide: 'w',
      result,
      outcome,
      movesCount: Math.max(1, Math.ceil(movesSan.length / 2)),
      pgn,
    });
  };

  const voiceRef = useRef({ voiceGender, voiceRate, voiceVolume, voiceMuted });
  voiceRef.current = { voiceGender, voiceRate, voiceVolume, voiceMuted };

  const speakCoach = (text: string, queueIfSpeaking = false) => {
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

  const clearChoreoTimers = () => {
    for (const id of choreoTimersRef.current) {
      window.clearTimeout(id);
    }
    choreoTimersRef.current = [];
  };

  const scheduleChoreo = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    choreoTimersRef.current.push(id);
    return id;
  };

  const handleBossTimeout = (expiredSide: 'w' | 'b') => {
    bossActiveClockSideRef.current = null;
    bossSeqRef.current += 1;
    setBossThinking(false);
    setBossUndoSnapshot(null);

    let liveChess: Chess;
    try {
      liveChess = new Chess(bossFenRef.current);
    } catch {
      liveChess = new Chess();
    }

    if (expiredSide === 'w') {
      setBossWhiteDisplayMs(0);
      if (!hasSufficientMatingMaterial(liveChess, 'b')) {
        setBossFinished('draw');
        setCoachMood('thinking');
        const drawMsg =
          'Hết giờ nhưng Boss không còn đủ quân để chiếu hết — ván đấu được xử Hòa!';
        setCoachText(drawMsg);
        speakCoach(drawMsg);
        recordBossMatchOutcome('draw', bossMovesSanRef.current, true);
        return;
      }
      playMoveSound('wrong');
      setBossFinished('loss');
      setCoachMood('warning');
      const lossMsg =
        'Hết giờ thi đấu (5 phút + 1 giây/nước)! Đừng nản — bấm "Đấu lại" để phục thù nhanh và quyết đoán hơn nhé.';
      setCoachText(lossMsg);
      speakCoach(lossMsg);
      recordBossMatchOutcome('loss', bossMovesSanRef.current, true);
      return;
    }

    // Boss ('b') ran out of time
    setBossBlackDisplayMs(0);
    if (!hasSufficientMatingMaterial(liveChess, 'w')) {
      setBossFinished('draw');
      setCoachMood('thinking');
      const drawMsg = 'Boss hết giờ nhưng bên Trắng không đủ quân chiếu hết — ván đấu Hòa!';
      setCoachText(drawMsg);
      speakCoach(drawMsg);
      recordBossMatchOutcome('draw', bossMovesSanRef.current, true);
      return;
    }
    playMoveSound('success');
    setBossFinished('win');
    setLevelCompleteBanner({
      titleVi: `Thắng Giờ ${stage.boss.nameVi}!`,
      subtitleVi: `+${stage.boss.xpReward} XP · Mở khóa Chặng sau`,
      xpGain: stage.boss.xpReward,
    });
    setCoachMood('celebrate');
    setCoachText(stage.boss.victorySpeechVi);
    speakCoach(stage.boss.victorySpeechVi);
    const nextStage = CURRICULUM_STAGES[stageIndex + 1];
    completeStageBoss(stage.id, stage.boss.xpReward, nextStage?.id);
    recordBossMatchOutcome('win', bossMovesSanRef.current, true);
  };

  useEffect(() => {
    if (mode !== 'boss' || bossFinished) return undefined;
    const id = window.setInterval(() => {
      const activeSide = bossActiveClockSideRef.current;
      if (!activeSide) return;
      const elapsed = Math.max(0, performance.now() - bossTurnStartedAtRef.current);
      if (activeSide === 'w') {
        const rem = Math.max(0, bossWhiteBaseMsRef.current - elapsed);
        setBossWhiteDisplayMs(rem);
        if (rem <= 0) {
          handleBossTimeout('w');
        }
      } else {
        const rem = Math.max(0, bossBlackBaseMsRef.current - elapsed);
        setBossBlackDisplayMs(rem);
        if (rem <= 0) {
          handleBossTimeout('b');
        }
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [mode, bossFinished, stage.id, stageIndex]);

  useEffect(() => {
    if (!bossIncrementFlashSide) return undefined;
    const id = window.setTimeout(() => setBossIncrementFlashSide(null), 750);
    return () => window.clearTimeout(id);
  }, [bossIncrementFlashSide, bossMovesSan.length]);

  useEffect(() => {
    if (mode === 'solve' && !solvePassed) {
      timerRef.current = window.setInterval(() => {
        setElapsedSec((s) => s + 1);
      }, 1000);
      return () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
      };
    }
    return undefined;
  }, [mode, solvePassed]);

  useEffect(
    () => () => {
      bossActiveClockSideRef.current = null;
      clearChoreoTimers();
      stopSpeech();
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    [],
  );

  // Proactively pre-warm upcoming lesson, 2-step hints & boss voice lines so playback starts in <20ms!
  useEffect(() => {
    const nextLesson = stage.lessons[localIdx + 1];
    const s0 = activeLesson?.steps[0];
    const s1 = activeLesson?.steps[1];
    const s2 = activeLesson?.steps[2];
    const textsToWarm: Array<string | undefined> = [
      s0?.instructionVi,
      s0 ? getStepHintPieceSpeechVi(s0.fen, s0.expectedMovesUci[0], s0.hintPieceVi).speechVi : undefined,
      s0?.hintVi,
      s0?.successFeedbackVi,
      s0?.wrongMoveFeedbackVi,
      s1?.instructionVi,
      s1 ? getStepHintPieceSpeechVi(s1.fen, s1.expectedMovesUci[0], s1.hintPieceVi).speechVi : undefined,
      s1?.hintVi,
      s1?.successFeedbackVi,
      s2?.instructionVi,
      s2?.hintVi,
      s2?.successFeedbackVi,
      nextLesson?.steps[0]?.instructionVi,
      stage.boss.introSpeechVi,
    ];
    prefetchVietnameseTts(textsToWarm, {
      gender: voiceGender,
      rate: voiceRate,
      muted: voiceMuted,
    });
  }, [activeLesson?.id, localIdx, stage.id, voiceGender, voiceRate, voiceMuted]);

  const didSpeakInitialMapRef = useRef(false);
  const initialMapTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (initialMapTimerRef.current !== null) {
        window.clearTimeout(initialMapTimerRef.current);
      }
    },
    [],
  );

  // Sync map board preview ONLY when manually browsing nodes (skip right after solving a lesson while celebrating / waiting for "Ải tiếp theo >")
  useEffect(() => {
    if (
      mode !== 'map' ||
      isAnimatingHopRef.current ||
      levelCompleteBanner ||
      lastSolvedGlobalIdx !== null
    ) {
      return;
    }
    const node = allNodes[safeGlobalIdx];
    if (!node) return;
    const s = CURRICULUM_STAGES[node.stageIndex ?? 0] ?? CURRICULUM_STAGES[0];
    const lIdx = node.localLessonIndex ?? 0;
    let nextMapSpeech = '';
    if (node.kind === 'boss') {
      setBoardOrientation('white');
      setBoardFen(new Chess().fen());
      setLastMoveUci(null);
      setStepFootprints([]);
      setCoachMood('thinking');
      nextMapSpeech = s.boss.introSpeechVi;
      setCoachText(nextMapSpeech);
    } else if (s.lessons[lIdx]) {
      const lesson = s.lessons[lIdx];
      const cleanTitle = stripLeadingNodePrefix(lesson.titleVi);
      setBoardOrientation(lesson.steps[0]?.orientation ?? 'white');
      setBoardFen(lesson.steps[0].fen);
      setLastMoveUci(null);
      setStepFootprints([]);
      setCoachMood('happy');
      nextMapSpeech = `Ải ${node.index}: ${cleanTitle}. Bấm nút xanh bên dưới để vào giải ngay!`;
      setCoachText(nextMapSpeech);
    }
    if (nextMapSpeech && !didSpeakInitialMapRef.current) {
      if (initialMapTimerRef.current !== null) {
        window.clearTimeout(initialMapTimerRef.current);
      }
      initialMapTimerRef.current = window.setTimeout(() => {
        didSpeakInitialMapRef.current = true;
        initialMapTimerRef.current = null;
        speakCoach(nextMapSpeech, false);
      }, 60);
    }
  }, [mode, safeGlobalIdx, lastSolvedGlobalIdx]);

  // Never allow the Pawn to remain parked on a sequence-locked tile
  useEffect(() => {
    if (mode !== 'map' || isAnimatingHopRef.current || lastSolvedGlobalIdx !== null) {
      return;
    }
    const current = allNodes[safeGlobalIdx];
    if (current?.sequenceLocked) {
      const fallbackIdx = resolveActiveFrontierNodeIndex({
        allNodes,
        stageStartIndices,
        stages: CURRICULUM_STAGES,
        targetStageId: user?.recommendedStageId,
      });
      setSelectedGlobalIdx(fallbackIdx);
      setDisplayPawnIdx(fallbackIdx);
    }
  }, [allNodes, mode, safeGlobalIdx, lastSolvedGlobalIdx, stageStartIndices, user?.recommendedStageId]);

  const warnSequenceLocked = (node: AdventureMapNode) => {
    playMoveSound('wrong');
    setCoachMood('warning');
    const prereqLabel = node.prerequisiteIndex ? `Ải ${node.prerequisiteIndex}` : 'ải trước đó';
    const msg =
      node.kind === 'boss'
        ? `Chưa thể nhảy cóc đấu ${node.titleVi}! Bạn cần hoàn thành ${prereqLabel} và đủ các ải trong chặng này trước nhé.`
        : `Không thể nhảy cóc tới Ải ${node.index}! Bạn hãy hoàn thành ${prereqLabel} trước để mở đường nhé.`;
    setCoachText(msg);
    speakCoach(msg);
  };

  const startLessonNode = (globalIdx: number) => {
    const node = allNodes[globalIdx];
    if (!node) return;

    const justUnlockedByPrevSolve =
      lastSolvedGlobalIdx !== null && globalIdx === lastSolvedGlobalIdx + 1;
    if (node.sequenceLocked && !justUnlockedByPrevSolve) {
      warnSequenceLocked(node);
      return;
    }

    const s = CURRICULUM_STAGES[node.stageIndex ?? 0] ?? CURRICULUM_STAGES[0];
    const lIdx = node.localLessonIndex ?? 0;

    clearChoreoTimers();
    isAnimatingHopRef.current = false;
    setLastSolvedGlobalIdx(null);
    setLevelCompleteBanner(null);
    setSolvedCelebration(null);
    setHopFromIndex(null);
    setJustCompletedIndex(null);
    setPendingTileRevealIdx(null);
    setStepFootprints([]);
    setSelectedGlobalIdx(globalIdx);
    setDisplayPawnIdx(globalIdx);

    if (node.kind === 'boss') {
      const targetSpec = resolveBossClockSpec(s.boss);
      bossSeqRef.current += 1;
      bossRecordedRef.current = false;
      const fresh = new Chess().fen();
      bossWhiteBaseMsRef.current = targetSpec.initialTimeMs;
      bossBlackBaseMsRef.current = targetSpec.initialTimeMs;
      bossTurnStartedAtRef.current = performance.now();
      bossActiveClockSideRef.current = 'w';
      setBossWhiteDisplayMs(targetSpec.initialTimeMs);
      setBossBlackDisplayMs(targetSpec.initialTimeMs);
      setBossIncrementFlashSide(null);
      setBoardOrientation('white');
      setBossFen(fresh);
      setBossThinking(false);
      setCurrentEvalCp(0);
      setBossMovesSan([]);
      setBossLastUci(null);
      setBossFinished(null);
      setBossUndoSnapshot(null);
      setMode('boss');
      setCoachMood('thinking');
      setCoachText(s.boss.introSpeechVi);
      speakCoach(s.boss.introSpeechVi);
      return;
    }

    bossActiveClockSideRef.current = null;

    const lesson = s.lessons[lIdx];
    if (!lesson) return;
    setStepIdx(0);
    setBoardOrientation(lesson.steps[0]?.orientation ?? 'white');
    setBoardFen(lesson.steps[0].fen);
    setLastMoveUci(null);
    setHintLevel(0);
    setElapsedSec(0);
    setSolvePassed(false);
    setMode('solve');
    setCoachMood(lesson.steps[0].coachMood);
    setCoachText(lesson.steps[0].instructionVi);
    speakCoach(lesson.steps[0].instructionVi);
  };

  const handleSolveAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (mode !== 'solve' || solvePassed || !activeStep || !activeLesson) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const isExpected =
      activeStep.expectedMovesUci.includes(uci) ||
      activeStep.expectedMovesUci.includes(`${from}${to}`);

    const chess = new Chess(boardFen);
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    const footprints = computeMoveFootprints(from, to);

    if (!isExpected) {
      playMoveSound('wrong');
      setCoachMood('warning');
      setCoachText(activeStep.wrongMoveFeedbackVi);
      speakCoach(activeStep.wrongMoveFeedbackVi);
      setBoardFen(chess.fen());
      setLastMoveUci(uci);
      setStepFootprints([]);
      scheduleChoreo(() => {
        setBoardFen(activeStep.fen);
        setLastMoveUci(null);
      }, 850);
      return;
    }

    // Correct move! Beat 1: Glide + Step Footprints + Chess.com Solved Overlay
    setBoardFen(chess.fen());
    setLastMoveUci(uci);
    setStepFootprints(footprints);

    const finalizeStep = (finalFen: string, finalChess: Chess) => {
      if (stepIdx + 1 < activeLesson.steps.length) {
        setSolvedCelebration({
          targetSquare: to,
          labelVi: `Bước ${stepIdx + 1}/${activeLesson.steps.length} chuẩn xác!`,
        });
        setCoachMood('celebrate');
        setCoachText(activeStep.successFeedbackVi);
        speakCoach(activeStep.successFeedbackVi);
        scheduleChoreo(() => {
          const nextStep = activeLesson.steps[stepIdx + 1];
          setStepIdx(stepIdx + 1);
          setBoardOrientation(nextStep.orientation);
          setBoardFen(nextStep.fen);
          setLastMoveUci(null);
          setStepFootprints([]);
          setSolvedCelebration(null);
          setHintLevel(0);
          setCoachMood(nextStep.coachMood);
          setCoachText(nextStep.instructionVi);
          speakCoach(nextStep.instructionVi);
        }, 720);
        return;
      }

      // === EXACT 3-BEAT CHESS.COM + CANDY CRUSH CHOREOGRAPHY ===
      const solvedIdx = safeGlobalIdx;
      const nextIdx = Math.min(allNodes.length - 1, solvedIdx + 1);
      const isMate = finalChess.isCheckmate();
      const playerCol = activeStep.orientation === 'white' ? 'w' : 'b';
      const oppCol = playerCol === 'w' ? 'b' : 'w';

      // Beat 1 & Beat 2 (0ms–1150ms): Persist completion & advance target index IMMEDIATELY so clicking
      // "Ải tiếp theo >" at ANY moment (even before the 2500ms popup!) opens nextIdx instead of replaying solvedIdx!
      playMoveSound('success');
      completeLesson(activeLesson.id, activeLesson.xpReward, stage.id);
      setSolvePassed(true);
      setLastSolvedGlobalIdx(solvedIdx);
      setPendingTileRevealIdx(solvedIdx);
      setDisplayPawnIdx(solvedIdx);
      setSelectedGlobalIdx(nextIdx);
      setSolvedCelebration({
        targetSquare: to,
        xpGain: activeLesson.xpReward,
        isCheckmate: isMate,
        winnerKingSquare: isMate ? getKingSquare(finalChess, playerCol) ?? undefined : undefined,
        loserKingSquare: isMate ? getKingSquare(finalChess, oppCol) ?? undefined : undefined,
        labelVi: isMate ? 'Chiếu hết tuyệt đẹp!' : 'Chuẩn xác!',
      });
      setCoachMood('celebrate');
      setCoachText(activeStep.successFeedbackVi);
      speakCoach(activeStep.successFeedbackVi);

      isAnimatingHopRef.current = true;

      // Beat 3a (1150ms): Open Map with Pawn STILL standing on Tile N!
      scheduleChoreo(() => {
        setDisplayPawnIdx(solvedIdx);
        setHopFromIndex(null);
        setJustCompletedIndex(null);
        setMode('map');
        setBoardFen(finalFen);
      }, 1150);

      // Beat 3b (1460ms): Tile N flips/sparkles into Emerald Green ✓!
      scheduleChoreo(() => {
        setPendingTileRevealIdx(null);
        setJustCompletedIndex(solvedIdx);
      }, 1460);

      // Beat 3c (1740ms): 3D Green Pawn squashes & hops in 720ms parabolic arc onto Tile N+1!
      scheduleChoreo(() => {
        setHopFromIndex(solvedIdx);
        setDisplayPawnIdx(nextIdx);
        setSelectedGlobalIdx(nextIdx);
      }, 1740);

      // Beat 3d (2500ms): Level Emblem Banner with Confetti & clean settle
      scheduleChoreo(() => {
        setLevelCompleteBanner({
          badgeNumber: String(solvedIdx + 1),
          titleVi: `Hoàn thành Ải ${solvedIdx + 1}!`,
          subtitleVi: `+${activeLesson.xpReward} XP · +15 Elo`,
          xpGain: activeLesson.xpReward,
        });
        setHopFromIndex(null);
        setJustCompletedIndex(null);
        setPendingTileRevealIdx(null);
        isAnimatingHopRef.current = false;
      }, 2500);
    };

    if (activeStep.opponentReplyUci) {
      scheduleChoreo(() => {
        const nextChess = new Chess(chess.fen());
        const reply = applyUciMove(nextChess, activeStep.opponentReplyUci!);
        if (reply) {
          playMoveSound(reply.captured ? 'capture' : 'move');
          setBoardFen(nextChess.fen());
          setLastMoveUci(activeStep.opponentReplyUci!);
          setStepFootprints(computeMoveFootprints(reply.from, reply.to));
          finalizeStep(nextChess.fen(), nextChess);
        } else {
          finalizeStep(chess.fen(), chess);
        }
      }, 420);
    } else {
      finalizeStep(chess.fen(), chess);
    }
  };

  // Replay step-by-step animation with footprints when clicking ↺
  const handleReplaySolvedMove = () => {
    const gIdx = lastSolvedGlobalIdx ?? safeGlobalIdx;
    const node = allNodes[gIdx];
    const s = CURRICULUM_STAGES[node?.stageIndex ?? 0];
    const lesson = s?.lessons[node?.localLessonIndex ?? 0];
    if (!lesson) return;

    clearChoreoTimers();
    setLevelCompleteBanner(null);
    setSolvedCelebration(null);
    setStepFootprints([]);

    const step = lesson.steps[0];
    setBoardOrientation(step.orientation);
    setBoardFen(step.fen);
    setLastMoveUci(null);

    scheduleChoreo(() => {
      const c = new Chess(step.fen);
      const uci = step.expectedMovesUci[0];
      const m = applyUciMove(c, uci);
      if (m) {
        playMoveSound(m.captured ? 'capture' : 'move');
        setBoardFen(c.fen());
        setLastMoveUci(uci);
        setStepFootprints(computeMoveFootprints(m.from, m.to));
      }
      if (step.opponentReplyUci) {
        scheduleChoreo(() => {
          const r = applyUciMove(c, step.opponentReplyUci!);
          if (r) {
            playMoveSound(r.captured ? 'capture' : 'move');
            setBoardFen(c.fen());
            setLastMoveUci(step.opponentReplyUci!);
            setStepFootprints(computeMoveFootprints(r.from, r.to));
          }
        }, 680);
      }
    }, 420);
  };

  // Stage Boss Battle Move Handler (5p + 1s Fischer Clock + Off-Thread Web Worker Search)
  const handleBossPlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (mode !== 'boss' || bossThinking || bossFinished) return;
    if (bossActiveClockSideRef.current !== 'w') return;

    const nowMs = performance.now();
    const playerElapsedMs = Math.max(0, nowMs - bossTurnStartedAtRef.current);
    const wClock = applyMoveClockIncrement(
      bossWhiteBaseMsRef.current,
      playerElapsedMs,
      bossClockSpec.incrementMs,
    );
    if (wClock.expired) {
      handleBossTimeout('w');
      return;
    }

    const chess = new Chess(bossFen);
    if (chess.turn() !== 'w' || chess.isGameOver()) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const prevFen = bossFen;
    const prevMoves = [...bossMovesSan];
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    const whiteRemainingBeforeIncrement = Math.max(
      1,
      bossWhiteBaseMsRef.current - Math.round(playerElapsedMs),
    );

    // 1. Apply player move immediately on Frame 0 (<0.1ms) for silky 144 FPS glide
    const nextFen = chess.fen();
    const seq = ++bossSeqRef.current;
    const updatedPlayerMoves = [...prevMoves, moved.san];
    bossFenRef.current = nextFen;
    bossMovesSanRef.current = updatedPlayerMoves;
    setBossUndoSnapshot({
      fen: prevFen,
      moves: prevMoves,
      whiteMaxMsOnUndo: whiteRemainingBeforeIncrement,
    });
    setBossFen(nextFen);
    setBossMovesSan(updatedPlayerMoves);
    setBossLastUci(moveToUci(moved));
    setSolvedCelebration(null);

    if (chess.isCheckmate()) {
      bossActiveClockSideRef.current = null;
      setBossWhiteDisplayMs(whiteRemainingBeforeIncrement);
      playMoveSound('success');
      setCurrentEvalCp(90000);
      setBossFinished('win');
      setSolvedCelebration({
        targetSquare: to,
        xpGain: stage.boss.xpReward,
        isCheckmate: true,
        winnerKingSquare: getKingSquare(chess, 'w') ?? undefined,
        loserKingSquare: getKingSquare(chess, 'b') ?? undefined,
        labelVi: 'Hạ Gục Boss!',
      });
      setLevelCompleteBanner({
        titleVi: `Hạ Gục ${stage.boss.nameVi}!`,
        subtitleVi: `+${stage.boss.xpReward} XP · +30 Elo`,
        xpGain: stage.boss.xpReward,
      });
      setCoachMood('celebrate');
      setCoachText(stage.boss.victorySpeechVi);
      speakCoach(stage.boss.victorySpeechVi, true);
      const nextStage = CURRICULUM_STAGES[stageIndex + 1];
      completeStageBoss(stage.id, stage.boss.xpReward, nextStage?.id);
      recordBossMatchOutcome('win', updatedPlayerMoves);
      return;
    }

    if (chess.isDraw()) {
      bossActiveClockSideRef.current = null;
      setBossWhiteDisplayMs(whiteRemainingBeforeIncrement);
      setCurrentEvalCp(0);
      setBossFinished('draw');
      const drawMsg = 'Ván đấu hòa! Bạn đã giữ vững thế trận trước Boss.';
      setCoachText(drawMsg);
      speakCoach(drawMsg, true);
      recordBossMatchOutcome('draw', updatedPlayerMoves);
      return;
    }

    // Player completed legal move within time -> grant +1s Fischer increment & start Boss clock!
    bossWhiteBaseMsRef.current = wClock.nextRemainingMs;
    setBossWhiteDisplayMs(wClock.nextRemainingMs);
    if (bossClockSpec.incrementMs > 0) {
      setBossIncrementFlashSide('w');
    }
    bossTurnStartedAtRef.current = nowMs;
    bossActiveClockSideRef.current = 'b';

    // 2. Run Coach commentary analysis & Boss search in parallel on the background Web Worker!
    setBossThinking(true);
    analyzeMoveOffThread(prevFen, uci, nextFen)
      .then(({ analysis, evalAfterCp }) => {
        if (seq !== bossSeqRef.current) return;
        setCurrentEvalCp(evalAfterCp);
        if (shouldCommentateLiveMatchMove(analysis) && analysis) {
          const isBrilliant = analysis.quality === 'brilliant';
          if (isBrilliant) {
            playMoveSound('success');
          }
          setSolvedCelebration({
            targetSquare: to,
            badgeKind: isBrilliant
              ? 'brilliant'
              : analysis.quality === 'blunder'
                ? 'blunder'
                : 'mistake',
            labelVi: isBrilliant
              ? 'Nước đi thiên tài!!'
              : analysis.quality === 'blunder'
                ? 'Sai lầm nghiêm trọng'
                : 'Sai lầm',
          });
          setCoachMood(isBrilliant ? 'celebrate' : 'warning');
          setCoachText(analysis.coachSpeechVi);
          speakCoach(analysis.coachSpeechVi, false);
        }
      })
      .catch(() => {});

    const botPromise = chooseBotMoveOffThread(nextFen, stage.boss.elo);
    const delayPromise = new Promise<void>((resolve) => {
      scheduleChoreo(resolve, 480);
    });

    Promise.all([botPromise, delayPromise])
      .then(([{ candidate: botPick, evalAfterCp }]) => {
        if (seq !== bossSeqRef.current || bossActiveClockSideRef.current !== 'b') return;
        const botNowMs = performance.now();
        const botElapsedMs = Math.max(0, botNowMs - bossTurnStartedAtRef.current);
        const bClock = applyMoveClockIncrement(
          bossBlackBaseMsRef.current,
          botElapsedMs,
          bossClockSpec.incrementMs,
        );
        if (bClock.expired) {
          handleBossTimeout('b');
          return;
        }

        if (botPick) {
          const botChess = new Chess(nextFen);
          const botMoved = applyUciMove(botChess, botPick.uci);
          if (botMoved) {
            if (botChess.inCheck()) playMoveSound('check');
            else if (botMoved.san.startsWith('O-O')) playMoveSound('castle');
            else if (botMoved.captured) playMoveSound('capture');
            else playMoveSound('move');

            const updatedBossMoves = [...updatedPlayerMoves, botMoved.san];
            const botNextFen = botChess.fen();
            bossFenRef.current = botNextFen;
            bossMovesSanRef.current = updatedBossMoves;
            setBossFen(botNextFen);
            setCurrentEvalCp(evalAfterCp);
            setBossMovesSan(updatedBossMoves);
            setBossLastUci(botPick.uci);

            if (botChess.isCheckmate()) {
              bossActiveClockSideRef.current = null;
              setBossBlackDisplayMs(Math.max(1, bossBlackBaseMsRef.current - Math.round(botElapsedMs)));
              setBossFinished('loss');
              const lossMsg = 'Bot vừa chiếu hết! Đừng nản — bấm "Đấu lại" để phục thù ngay nhé.';
              setCoachMood('warning');
              setCoachText(lossMsg);
              speakCoach(lossMsg, true);
              recordBossMatchOutcome('loss', updatedBossMoves);
              setBossThinking(false);
              return;
            }
            if (botChess.isDraw()) {
              bossActiveClockSideRef.current = null;
              setBossBlackDisplayMs(Math.max(1, bossBlackBaseMsRef.current - Math.round(botElapsedMs)));
              setBossFinished('draw');
              const drawMsg = 'Ván đấu kết thúc hòa!';
              setCoachMood('thinking');
              setCoachText(drawMsg);
              speakCoach(drawMsg, true);
              recordBossMatchOutcome('draw', updatedBossMoves);
              setBossThinking(false);
              return;
            }

            // Boss move completed -> grant +1s Fischer increment to Boss & hand clock back to Player!
            bossBlackBaseMsRef.current = bClock.nextRemainingMs;
            setBossBlackDisplayMs(bClock.nextRemainingMs);
            if (bossClockSpec.incrementMs > 0) {
              setBossIncrementFlashSide('b');
            }
            bossTurnStartedAtRef.current = botNowMs;
            bossActiveClockSideRef.current = 'w';
          }
        }
        setBossThinking(false);
      })
      .catch(() => {
        if (seq === bossSeqRef.current) {
          setBossThinking(false);
        }
      });
  };

  const bossMaterialLeadCp = useMemo(() => {
    if (mode !== 'boss') return 0;
    try {
      return getMaterialBalanceCp(new Chess(bossFen));
    } catch {
      return 0;
    }
  }, [bossFen, mode]);

  const canClaimBossResign =
    mode === 'boss' && !bossFinished && bossMovesSan.length >= 10 && bossMaterialLeadCp >= 600;

  // Off-thread EvalBar updates for Map & Lesson Solve modes (Boss mode updates directly from worker above)
  useEffect(() => {
    if (mode === 'boss') return;
    let cancelled = false;
    const isProtectedSolve = Boolean(
      mode === 'solve' && activeStep && (solvePassed || solvedCelebration),
    );
    const stepBaseFen = activeStep?.fen;
    const isWhiteSolver = boardOrientation === 'white';

    Promise.all([
      evaluateFenOffThread(boardFen),
      isProtectedSolve && stepBaseFen ? evaluateFenOffThread(stepBaseFen) : Promise.resolve(null),
    ])
      .then(([rawEval, baseEval]) => {
        if (cancelled) return;
        if (isProtectedSolve && baseEval !== null && Math.abs(rawEval) < 50000) {
          setCurrentEvalCp(
            isWhiteSolver ? Math.max(rawEval, baseEval) : Math.min(rawEval, baseEval),
          );
        } else {
          setCurrentEvalCp(rawEval);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [boardFen, mode, activeStep?.fen, boardOrientation, solvePassed, Boolean(solvedCelebration)]);

  const totalCompletedNodes = allNodes.filter((n) => n.completed).length;
  const stageStart = stageStartIndices[stageIndex] ?? 0;
  const stageEnd = (stageBossIndices[stageIndex] ?? stageStart) + 1;
  const stageNodes = allNodes.slice(stageStart, stageEnd);
  const completedInStage = stageNodes.filter((n) => n.completed).length;
  const stagePct = Math.round((completedInStage / Math.max(1, stageNodes.length)) * 100);

  const formatClock = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="flex flex-col items-center justify-center gap-4 lg:flex-row lg:items-stretch stage-layout-sidebar">
      {/* LEFT: Full-Viewport Chessboard Stage */}
      <div className="flex items-stretch justify-center gap-2.5">
        <EvalBar
          evalCp={currentEvalCp}
          orientation={boardOrientation}
          className="chess-eval-bar-height"
        />
        <InteractiveBoard
          fen={mode === 'boss' ? bossFen : boardFen}
          orientation={boardOrientation}
          interactive={
            (mode === 'solve' && !solvePassed) ||
            (mode === 'boss' && !bossThinking && !bossFinished)
          }
          allowPremove={
            (mode === 'boss' && !bossFinished) ||
            (mode === 'solve' && !solvePassed)
          }
          playerColor={mode === 'boss' ? 'w' : boardOrientation === 'black' ? 'b' : 'w'}
          lastMoveUci={mode === 'boss' ? bossLastUci : lastMoveUci}
          hintPieceSquare={
            mode === 'solve' && !solvePassed && hintLevel >= 1 && activeStep
              ? getStepHintPieceSpeechVi(
                  activeStep.fen,
                  activeStep.arrowUci ?? activeStep.expectedMovesUci[0],
                  activeStep.hintPieceVi,
                ).square
              : null
          }
          arrowUci={
            mode === 'solve' && !solvePassed && hintLevel >= 2 && activeStep
              ? activeStep.arrowUci ?? activeStep.expectedMovesUci[0] ?? null
              : null
          }
          highlightedSquares={hoveredSquare ? [hoveredSquare] : []}
          stepFootprints={stepFootprints}
          solvedCelebration={solvedCelebration}
          levelCompleteBanner={levelCompleteBanner}
          onAttemptMove={mode === 'boss' ? handleBossPlayerMove : handleSolveAttemptMove}
          useViewportSizing
        />
      </div>

      {/* RIGHT: Chess.com-style Isometric 64-Tile Adventure / Solve / Boss Panel */}
      <div className="relative flex shrink-0 flex-col rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm chess-panel-height chess-side-panel overflow-hidden">
        {/* Top Emerald-Obsidian / Dark Slate Header */}
        <div
          className={`flex items-center justify-between px-4 py-3.5 border-b shrink-0 ${
            mode === 'map'
              ? 'border-emerald-400/15 bg-gradient-to-r from-[#152822] via-[#16222B] to-[#141925]'
              : 'border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {mode !== 'map' && (
              <button
                type="button"
                onClick={() => {
                  bossActiveClockSideRef.current = null;
                  clearChoreoTimers();
                  stopSpeech();
                  isAnimatingHopRef.current = false;
                  setPendingTileRevealIdx(null);
                  setDisplayPawnIdx(safeGlobalIdx);
                  setMode('map');
                  setLevelCompleteBanner(null);
                  setSolvedCelebration(null);
                  setStepFootprints([]);
                }}
                className="rounded-xl border border-slate-400/[0.16] bg-[#1F2637] p-1.5 text-slate-200 transition hover:bg-[#283147] hover:text-white shrink-0"
                title="Về Bản đồ Ải"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <StageBadgeIcon badge={stage.badgeIcon} className="h-5 w-5 shrink-0 text-[#F5C563]" />
            <div className="min-w-0">
              <div className="truncate font-display text-[15px] font-extrabold tracking-wide text-white leading-tight">
                {mode === 'boss'
                  ? stage.boss.nameVi
                  : mode === 'solve' && activeLesson
                    ? `Ải ${safeGlobalIdx + 1}: ${stripLeadingNodePrefix(activeLesson.titleVi)}`
                    : stage.titleVi}
              </div>
              <div className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {mode === 'boss' ? (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <span>Thực chiến Tốt nghiệp · {stage.boss.elo} Elo ·</span>
                    <GameIcon name="stopwatch" className="h-3 w-3 text-[#F5C563]" />
                    <span>{bossClockSpec.shortLabelVi}</span>
                  </span>
                ) : (
                  `${stage.eloRangeLabel} · ${totalCompletedNodes}/${allNodes.length} ải toàn khóa`
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 rounded-xl border border-slate-400/[0.16] bg-[#0E121B]/90 px-3 py-1.5 font-display text-xs font-extrabold tabular-nums text-[#F5C563] shadow-inner">
            <GameIcon name="sparkles" className="h-3.5 w-3.5 text-[#F0B323]" />
            {user?.xp ?? 0}
          </div>
        </div>

        {/* Fixed Top Coach Chat Bar (Avatar with YouTube Volume + Nam/Nữ + 1.3x floats cleanly over map!) */}
        <div
          className={`relative z-30 border-b px-3.5 py-3 shrink-0 overflow-visible ${
            mode === 'map'
              ? 'border-emerald-400/15 bg-gradient-to-r from-[#152822]/90 via-[#16222B]/90 to-[#141925]/95'
              : 'border-white/[0.07] bg-[#141925]/80'
          }`}
        >
          <HumanCoachHeader
            messageVi={coachText}
            turnLabel={
              mode === 'solve' && activeStep
                ? `${activeStep.orientation === 'white' ? 'Trắng đi' : 'Đen đi'}${
                    activeLesson && activeLesson.steps.length > 1
                      ? ` · Bước ${stepIdx + 1}/${activeLesson.steps.length}`
                      : ''
                  }`
                : mode === 'boss'
                  ? bossThinking
                    ? `Bot ${stage.boss.elo} đang nghĩ... (Có thể đặt nước trước)`
                    : 'Lượt của bạn (Trắng)'
                  : `Chặng ${stage.order}: ${completedInStage}/${stageNodes.length} ải`
            }
            turnColor={mode === 'solve' && boardOrientation === 'black' ? 'b' : 'w'}
            mood={coachMood}
            onHoverSquare={setHoveredSquare}
          />
        </div>

        {/* Center Body by Mode */}
        {mode === 'map' && (
          <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden">
            <IsometricAdventureMap
              nodes={
                pendingTileRevealIdx === null
                  ? allNodes
                  : allNodes.map((n, i) =>
                      i === pendingTileRevealIdx ? { ...n, completed: false } : n,
                    )
              }
              currentNodeIndex={safeGlobalIdx}
              displayPawnIndex={displayPawnIdx}
              hopFromIndex={hopFromIndex}
              justCompletedIndex={justCompletedIndex}
              onSelectNode={(node) => {
                const idx = node.globalIndex ?? node.index - 1;
                const liveNode = allNodes[idx] ?? node;
                if (liveNode.sequenceLocked) {
                  warnSequenceLocked(liveNode);
                  return;
                }
                clearChoreoTimers();
                isAnimatingHopRef.current = false;
                setLastSolvedGlobalIdx(null);
                setPendingTileRevealIdx(null);
                setHopFromIndex(null);
                setJustCompletedIndex(null);
                setLevelCompleteBanner(null);
                setSolvedCelebration(null);
                setSelectedGlobalIdx(idx);
                setDisplayPawnIdx(idx);
              }}
              onHopSound={() => playMoveSound('pawnHop')}
            />
          </div>
        )}

        {mode === 'solve' && (
          <div className="flex flex-1 flex-col justify-between bg-transparent p-4 min-h-0 overflow-y-auto">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-slate-400/[0.16] bg-[#1F2637] px-2.5 py-0.5 font-display tabular-nums text-white">
                    {user?.xp ?? 0} XP
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-400/[0.16] bg-[#1F2637] px-2 py-0.5 font-display tabular-nums text-[#FFA459]">
                    <GameIcon name="flame" className="h-3.5 w-3.5" /> {user?.streak ?? 1}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2.5 py-0.5 font-display tabular-nums text-slate-300">
                  <Clock className="h-3.5 w-3.5" /> {formatClock(elapsedSec)}
                </span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full border border-white/[0.06] bg-[#0E121B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#73A83E] to-[#98D15E] transition-all duration-300"
                  style={{ width: `${Math.max(12, stagePct)}%` }}
                />
              </div>

              {/* Authoritative Curriculum Source & Concept Tags */}
              {(activeLesson?.sourceRef || (activeLesson?.conceptTags && activeLesson.conceptTags.length > 0)) && (
                <div className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3 space-y-2 shadow-inner">
                  {activeLesson.sourceRef && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#9fd367]">
                      <GameIcon name="open-book" className="h-3.5 w-3.5 shrink-0" />
                      <span>Giáo trình: {activeLesson.sourceRef.replace(/^Giáo trình:?\s*/i, '')}</span>
                    </div>
                  )}
                  {activeLesson.conceptTags && activeLesson.conceptTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeLesson.conceptTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg border border-slate-400/[0.16] bg-[#1F2637] px-2 py-0.5 text-[10.5px] font-bold text-slate-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {hintLevel >= 1 && activeStep && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    hintLevel === 1
                      ? 'border-[#38BDF8]/50 bg-[#38BDF8]/12 text-[#BAE6FD]'
                      : 'border-[#E58F2A]/50 bg-[#E58F2A]/15 text-[#F5C563]'
                  }`}
                >
                  {hintLevel === 1 ? (
                    <span className="inline-flex items-start gap-1.5">
                      <GameIcon name="light-bulb" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                      <span>
                        <strong>Gợi ý 1/2 (Chọn quân):</strong>{' '}
                        {
                          getStepHintPieceSpeechVi(
                            activeStep.fen,
                            activeStep.arrowUci ?? activeStep.expectedMovesUci[0],
                            activeStep.hintPieceVi,
                          ).speechVi
                        }{' '}
                        <span className="opacity-80">(Bấm &quot;Chỉ đường đi&quot; bên dưới nếu vẫn cần xem nước đi)</span>
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-start gap-1.5">
                      <GameIcon name="target-arrows" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
                      <span>
                        <strong>Gợi ý 2/2 (Chỉ đường đi):</strong> {activeStep.hintVi}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-3.5 text-center text-xs text-slate-300 shadow-inner">
              Kéo hoặc bấm chọn quân cờ trên bàn cờ bên trái để giải ải. Hỗ trợ kéo Vua thẳng lên Xe để Nhập thành.
            </div>
          </div>
        )}

        {mode === 'boss' && (
          <div className="flex flex-1 flex-col justify-between bg-transparent p-3.5 min-h-0 overflow-hidden">
            {/* Dual 5p + 1s Fischer Digital Chess Clocks (Boss Black vs Player White) */}
            <div className="mb-2.5 grid grid-cols-2 gap-2 shrink-0" data-testid="boss-dual-clocks">
              {/* Boss (Black) Clock */}
              <div
                className={`flex flex-col justify-between rounded-xl border px-3 py-2 transition ${
                  !bossFinished && bossThinking
                    ? bossBlackDisplayMs < 30_000
                      ? 'border-[#FA412D] bg-[#FA412D]/15 ring-1 ring-[#FA412D]/50'
                      : 'border-amber-400/60 bg-[#1F2637] ring-1 ring-amber-400/25 shadow-[0_0_16px_rgba(245,158,11,0.14)]'
                    : 'border-slate-400/[0.16] bg-[#0E121B]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 truncate font-display text-[11px] font-bold tabular-nums text-slate-300">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/30 bg-[#0D1017]" />
                    <span className="truncate">Boss {stage.boss.elo}</span>
                  </span>
                  {bossIncrementFlashSide === 'b' && (
                    <span className="rounded bg-[#81B64C]/25 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#A9E06E]">
                      +{Math.round(bossClockSpec.incrementMs / 1000)}s
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 flex items-center gap-1.5 font-display text-lg font-black tracking-tight tabular-nums ${
                    !bossFinished && bossBlackDisplayMs < 30_000
                      ? 'text-[#FF8A7A]'
                      : !bossFinished && bossThinking
                        ? 'text-[#F5C563]'
                        : 'text-slate-300'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span>{formatBossClockMs(bossBlackDisplayMs)}</span>
                </div>
              </div>

              {/* Player (White) Clock */}
              <div
                className={`flex flex-col justify-between rounded-xl border px-3 py-2 transition ${
                  !bossFinished && !bossThinking
                    ? bossWhiteDisplayMs < 30_000
                      ? 'border-[#FA412D] bg-[#FA412D]/15 ring-1 ring-[#FA412D]/60 animate-pulse'
                      : 'border-[#81B64C] bg-[#1A2821] ring-1 ring-[#81B64C]/40 shadow-[0_0_16px_rgba(129,182,76,0.18)]'
                    : 'border-slate-400/[0.16] bg-[#0E121B]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 truncate font-display text-[11px] font-bold text-white">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-black/40 bg-[#F4F3EF]" />
                    <span className="truncate">Bạn ({bossClockSpec.shortLabelVi})</span>
                  </span>
                  {bossIncrementFlashSide === 'w' && (
                    <span className="rounded bg-[#81B64C]/30 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#B7F07B]">
                      +{Math.round(bossClockSpec.incrementMs / 1000)}s
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 flex items-center gap-1.5 font-display text-lg font-black tracking-tight tabular-nums ${
                    !bossFinished && bossWhiteDisplayMs < 30_000
                      ? 'text-[#FF8A7A]'
                      : !bossFinished && !bossThinking
                        ? 'text-white'
                        : 'text-slate-300'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <span>{formatBossClockMs(bossWhiteDisplayMs)}</span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-2 shadow-inner">
              {bossMovesSan.length === 0 ? (
                <div className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-400">
                  Bạn cầm Trắng đi trước — thể thức {bossClockSpec.shortLabelVi} (5 phút, mỗi nước +1 giây) với Bot {stage.boss.elo} Elo!
                </div>
              ) : (
                <div className="space-y-0.5 font-mono text-xs tabular-nums">
                  {Array.from({ length: Math.ceil(bossMovesSan.length / 2) }).map((_, rowIdx) => (
                    <div
                      key={rowIdx}
                      className="grid grid-cols-12 items-center rounded-lg px-2.5 py-1 odd:bg-white/[0.03]"
                    >
                      <span className="col-span-2 text-slate-400">{rowIdx + 1}.</span>
                      <span className="col-span-5 font-bold text-white">
                        {bossMovesSan[rowIdx * 2]}
                      </span>
                      <span className="col-span-5 font-bold text-slate-300">
                        {bossMovesSan[rowIdx * 2 + 1] ?? ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canClaimBossResign && (
              <button
                type="button"
                onClick={() => {
                  bossActiveClockSideRef.current = null;
                  playMoveSound('success');
                  setBossFinished('win');
                  setLevelCompleteBanner({
                    titleVi: `Bot ${stage.boss.elo} Xin Thua!`,
                    subtitleVi: `+${stage.boss.xpReward} XP · Mở khóa Chặng sau`,
                    xpGain: stage.boss.xpReward,
                  });
                  setCoachMood('celebrate');
                  setCoachText(stage.boss.victorySpeechVi);
                  speakCoach(stage.boss.victorySpeechVi);
                  const nextStage = CURRICULUM_STAGES[stageIndex + 1];
                  completeStageBoss(stage.id, stage.boss.xpReward, nextStage?.id);
                  recordBossMatchOutcome('win', bossMovesSan);
                }}
                className="btn-chess-primary mt-2.5 w-full py-2 text-xs"
              >
                <GameIcon name="trophy-cup" className="h-4 w-4" />
                Hơn {(bossMaterialLeadCp / 100).toFixed(0)} điểm quân — Nhận Thắng & Qua Chặng!
              </button>
            )}

            {bossFinished === 'win' && (
              <div className="mt-2.5 rounded-lg border border-[#81B64C]/60 bg-[#81B64C]/15 p-2.5 text-center text-xs font-extrabold text-[#b7e488]">
                {stage.boss.victorySpeechVi}
              </div>
            )}

            {bossFinished === 'loss' && (
              <div className="mt-2.5 rounded-lg border border-[#FA412D]/60 bg-[#FA412D]/15 p-2.5 text-center text-xs font-extrabold text-[#FF9B8E]">
                {bossWhiteDisplayMs <= 0 ? (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <GameIcon name="stopwatch" className="h-3.5 w-3.5 shrink-0" />
                    <span>Hết giờ thi đấu (5p + 1s)! Bấm &quot;Đấu lại&quot; bên dưới để phục thù Boss ngay.</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <GameIcon name="crossed-swords" className="h-3.5 w-3.5 shrink-0" />
                    <span>Boss đã giành chiến thắng ván này — bấm &quot;Đấu lại&quot; để thử lại nhé!</span>
                  </span>
                )}
              </div>
            )}

            {bossFinished === 'draw' && (
              <div className="mt-2.5 rounded-lg border border-[#E5B869]/50 bg-[#E5B869]/12 p-2.5 text-center text-xs font-extrabold text-[#F5C563]">
                <span className="inline-flex items-center justify-center gap-1.5">
                  <GameIcon name="shaking-hands" className="h-3.5 w-3.5 shrink-0" />
                  <span>Ván đấu Hòa — bạn cần Chiến thắng trước Boss để mở khóa Chặng kế tiếp!</span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Stage Selector Overlay Drawer (All 8 Stages · 64 Tiles) */}
        {stageDrawerOpen && (
          <div className="absolute inset-0 z-40 flex flex-col bg-[#121621]/98 p-4 backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold tracking-wide text-white">
                Lộ Trình Học ({CURRICULUM_STAGES.length} Chặng · {allNodes.length} Ải)
              </h3>
              <button
                type="button"
                onClick={() => setStageDrawerOpen(false)}
                className="rounded-xl border border-slate-400/[0.16] bg-[#1F2637] px-3 py-1 text-xs font-bold text-slate-200 transition hover:bg-[#283147] hover:text-white"
              >
                Đóng
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
              {CURRICULUM_STAGES.map((s, idx) => {
                const isBeat = completedBossIds.includes(s.id);
                const isActive = idx === stageIndex;
                const isStageOpen = stageReachableFlags[idx] ?? idx === 0;
                const firstNum = (stageStartIndices[idx] ?? 0) + 1;
                const lastLessonNum = firstNum + s.lessons.length - 1;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (!isStageOpen) {
                        const firstStageNode = allNodes[stageStartIndices[idx] ?? 0];
                        if (firstStageNode) {
                          warnSequenceLocked(firstStageNode);
                        }
                        return;
                      }
                      const targetGlobal = resolveActiveFrontierNodeIndex({
                        allNodes,
                        stageStartIndices,
                        stages: CURRICULUM_STAGES,
                        targetStageId: s.id,
                      });
                      bossActiveClockSideRef.current = null;
                      isAnimatingHopRef.current = false;
                      setLastSolvedGlobalIdx(null);
                      setSelectedGlobalIdx(targetGlobal);
                      setDisplayPawnIdx(targetGlobal);
                      setHopFromIndex(null);
                      setJustCompletedIndex(null);
                      setStageDrawerOpen(false);
                      setMode('map');
                      setLevelCompleteBanner(null);
                      setSolvedCelebration(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      !isStageOpen
                        ? 'cursor-not-allowed border-slate-400/[0.10] bg-[#0E121B]/80 opacity-60'
                        : isActive
                          ? 'border-[#81B64C] bg-[#1F2637] shadow-[0_0_18px_rgba(129,182,76,0.16)]'
                          : 'border-slate-400/[0.16] bg-[#171C28] hover:border-[#81B64C]/60 hover:bg-[#1F2637]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StageBadgeIcon badge={s.badgeIcon} className="h-5 w-5 shrink-0 text-[#9fd367]" />
                      <div className="min-w-0">
                        <div className="truncate font-display text-xs font-extrabold tracking-wide text-white">
                          {s.titleVi}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-[11px] tabular-nums text-slate-300">
                          <span>Ải {firstNum}–{lastLessonNum} +</span>
                          <GameIcon name="crossed-swords" className="h-3 w-3 text-[#F5C563]" />
                          <span>Bot {s.boss.elo} Elo ({resolveBossClockSpec(s.boss).shortLabelVi})</span>
                        </div>
                        {s.sourceRef && (
                          <div className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#81B64C]">
                            <GameIcon name="book-cover" className="h-3 w-3 shrink-0 text-[#81B64C]" />
                            <span className="truncate">{s.sourceRef}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {isBeat ? (
                      <GameIcon name="crown" className="h-4 w-4 shrink-0 text-[#F5C563]" />
                    ) : !isStageOpen ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-400/[0.16] bg-[#1F2637] px-2 py-1 text-[10px] font-bold text-slate-300">
                        <Lock className="h-3 w-3" />
                        Chưa mở
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Action Footer */}
        <div className="border-t border-white/[0.07] bg-[#121621]/95 p-3 shrink-0">
          {mode === 'map' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums text-slate-300">
                <span>{completedInStage} / {stageNodes.length} chặng này</span>
                <div className="mx-2 h-2 flex-1 overflow-hidden rounded-full border border-white/[0.06] bg-[#0E121B]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#73A83E] to-[#98D15E] transition-all duration-300"
                    style={{ width: `${stagePct}%` }}
                  />
                </div>
                <span className="inline-flex items-center gap-1 font-display font-extrabold tabular-nums text-[#F5C563]">
                  <GameIcon name="crowned-skull" className="h-3.5 w-3.5 text-[#F5C563]" />
                  {stage.boss.elo}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStageDrawerOpen(true)}
                  className="btn-chess-secondary px-3 py-2.5"
                  title="Chọn Chặng khác"
                >
                  <List className="h-4 w-4" />
                </button>

                {lastSolvedGlobalIdx !== null && (
                  <>
                    <button
                      type="button"
                      onClick={handleReplaySolvedMove}
                      className="btn-chess-secondary px-3 py-2.5"
                      title="Xem lại từng bước đi"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLevelCompleteBanner(null);
                        startLessonNode(lastSolvedGlobalIdx);
                      }}
                      className="btn-chess-secondary px-3 py-2.5"
                      title="Giải thích / Làm lại"
                    >
                      <Search className="h-4 w-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => startLessonNode(safeGlobalIdx)}
                  className="btn-chess-primary flex-1 py-3 text-[15px]"
                >
                  {selectedNode?.kind === 'boss' ? (
                    <>
                      <GameIcon name="crossed-swords" className="h-4 w-4" />
                      Đấu Boss {stage.boss.elo} Elo ({bossClockSpec.shortLabelVi})
                    </>
                  ) : lastSolvedGlobalIdx !== null ? (
                    <>
                      Ải tiếp theo
                      <ChevronRight className="h-5 w-5" />
                    </>
                  ) : (
                    <>
                      <GameIcon name="sparkles" className="h-4 w-4" />
                      Giải Ải {safeGlobalIdx + 1}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {mode === 'solve' && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={solvePassed}
                onClick={() => {
                  if (!activeStep || solvePassed) return;
                  const targetUci = activeStep.arrowUci ?? activeStep.expectedMovesUci[0];
                  if (hintLevel === 0) {
                    const h1 = getStepHintPieceSpeechVi(
                      activeStep.fen,
                      targetUci,
                      activeStep.hintPieceVi,
                    );
                    setHintLevel(1);
                    setCoachMood('thinking');
                    setCoachText(h1.speechVi);
                    speakCoach(h1.speechVi);
                  } else {
                    setHintLevel(2);
                    setCoachMood('happy');
                    setCoachText(activeStep.hintVi);
                    speakCoach(activeStep.hintVi);
                  }
                }}
                className={`btn-chess-secondary flex-1 py-2.5 text-xs ${
                  hintLevel === 1 ? 'ring-1 ring-[#38BDF8]/70 text-[#BAE6FD]' : ''
                }`}
              >
                <HelpCircle
                  className={`h-4 w-4 ${hintLevel === 1 ? 'text-[#38BDF8]' : 'text-[#F5C563]'}`}
                />
                {hintLevel === 0
                  ? 'Gợi ý'
                  : hintLevel === 1
                    ? 'Gợi ý (Chỉ đường đi)'
                    : 'Nghe lại gợi ý'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeStep) return;
                  setBoardFen(activeStep.fen);
                  setLastMoveUci(null);
                  setStepFootprints([]);
                  setHintLevel(0);
                  setCoachMood(activeStep.coachMood);
                  setCoachText(activeStep.instructionVi);
                }}
                className="btn-chess-secondary px-3 py-2.5 text-xs"
                title="Đặt lại bàn cờ và ẩn gợi ý"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          )}

          {mode === 'boss' && (
            <div className="flex gap-2">
              {bossUndoSnapshot && !bossFinished && (
                <button
                  type="button"
                  onClick={() => {
                    bossSeqRef.current += 1;
                    setBossThinking(false);
                    const nowPerf = performance.now();
                    const liveWhiteMs =
                      bossActiveClockSideRef.current === 'w'
                        ? bossWhiteBaseMsRef.current -
                          Math.max(0, nowPerf - bossTurnStartedAtRef.current)
                        : bossWhiteBaseMsRef.current;
                    const clampedWhiteMs = Math.max(
                      500,
                      Math.min(Math.round(liveWhiteMs), bossUndoSnapshot.whiteMaxMsOnUndo),
                    );
                    bossWhiteBaseMsRef.current = clampedWhiteMs;
                    setBossWhiteDisplayMs(clampedWhiteMs);
                    bossTurnStartedAtRef.current = nowPerf;
                    bossActiveClockSideRef.current = 'w';
                    setBossIncrementFlashSide(null);
                    const restoredFen = bossUndoSnapshot.fen;
                    bossFenRef.current = restoredFen;
                    bossMovesSanRef.current = bossUndoSnapshot.moves;
                    setBossFen(restoredFen);
                    setBossMovesSan(bossUndoSnapshot.moves);
                    setBossLastUci(null);
                    setSolvedCelebration(null);
                    setBossUndoSnapshot(null);
                    evaluateFenOffThread(restoredFen).then(setCurrentEvalCp).catch(() => {});
                  }}
                  className="btn-chess-secondary flex-1 py-2 text-xs"
                >
                  <Undo2 className="h-4 w-4 text-[#F5C563]" />
                  Đi lại 1 nước
                </button>
              )}
              {bossFinished === 'win' && stageIndex + 1 < CURRICULUM_STAGES.length ? (
                <button
                  type="button"
                  onClick={() => {
                    const nextStart = stageStartIndices[stageIndex + 1] ?? 0;
                    setLastSolvedGlobalIdx(null);
                    setSelectedGlobalIdx(nextStart);
                    setDisplayPawnIdx(nextStart);
                    setMode('map');
                    setLevelCompleteBanner(null);
                    setSolvedCelebration(null);
                  }}
                  className="btn-chess-primary flex-1 py-2 text-xs"
                >
                  Sang Chặng {stageIndex + 1} <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startLessonNode(stageBossIndices[stageIndex] ?? safeGlobalIdx)}
                  className="btn-chess-secondary flex-1 py-2 text-xs"
                >
                  <RotateCcw className="h-4 w-4" />
                  Đấu lại
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
