import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { CapturedMaterialStrip } from '@/components/CapturedMaterialStrip';
import { GameIcon, SideColorChip } from '@/components/GameIcon';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import {
  HeartLifeIcon,
  PuzzleKnightIcon,
  RatingTrophyIcon,
} from '@/components/ProfileStatIcons';
import { applyUciMove, parseUciMove } from '@/core/chess/boardUtils';
import { isKnightJumpGeometry } from '@/core/coach/boardAnnotations';
import { TACTICAL_MOTIF_META, TACTICAL_PUZZLES } from '@/data/tacticalPuzzles';
import { apiStartPuzzleRun, apiSubmitPuzzleRun } from '@/services/duckchessApi';
import type {
  BoardArrowAnnotation,
  PuzzleRunMode,
  PuzzleSolveProofItem,
  TacticalMotifCategory,
  TacticalPuzzleItem,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound, playStreakChime } from '@/utils/chessSounds';
import { speakVietnamese, stopSpeech } from '@/utils/speech';

interface TacticalRushSectionProps {
  initialCompetitiveMode?: 'blitz_3m' | 'survival_3';
  onPlayPositionVsBot: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
  onOpenLeaderboard?: () => void;
}

const SHORT_MOTIF_LABELS: Record<TacticalMotifCategory, string> = {
  fork: 'Chĩa đôi',
  pin: 'Ghim quân',
  skewer: 'Xiên quân',
  discovered: 'Tấn công mở',
  deflection: 'Đánh lạc hướng',
  back_rank: 'Hàng cuối',
  mating_net: 'Chiếu hết',
};

function buildProgressiveRunQueue(all: TacticalPuzzleItem[]): TacticalPuzzleItem[] {
  const sorted = [...all].sort((a, b) => a.difficultyElo - b.difficultyElo);
  const bandSize = Math.max(1, Math.ceil(sorted.length / 6));
  const out: TacticalPuzzleItem[] = [];
  for (let i = 0; i < sorted.length; i += bandSize) {
    const slice = sorted.slice(i, i + bandSize);
    for (let j = slice.length - 1; j > 0; j -= 1) {
      const k = Math.floor(Math.random() * (j + 1));
      [slice[j], slice[k]] = [slice[k], slice[j]];
    }
    out.push(...slice);
  }
  return out;
}

function formatSecMmSs(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export const TacticalRushSection: React.FC<TacticalRushSectionProps> = ({
  initialCompetitiveMode,
  onPlayPositionVsBot,
  onOpenLeaderboard,
}) => {
  const {
    user,
    recordPracticeSession,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
    toggleVoiceMute,
  } = useApp();

  // Default directly into live, interactive puzzle solving ('themed' = Giải Tự Do) so the board is NEVER dead on arrival!
  const [initialQueue] = useState<TacticalPuzzleItem[]>(() =>
    buildProgressiveRunQueue(TACTICAL_PUZZLES),
  );
  const [mode, setMode] = useState<PuzzleRunMode>(initialCompetitiveMode ?? 'themed');
  const [selectedMotif, setSelectedMotif] = useState<TacticalMotifCategory | 'all'>('all');
  const [runStatus, setRunStatus] = useState<'idle' | 'active' | 'finished'>(
    initialCompetitiveMode ? 'idle' : 'active',
  );
  const [reviewingMissedOnly, setReviewingMissedOnly] = useState<boolean>(false);

  const [queue, setQueue] = useState<TacticalPuzzleItem[]>(initialQueue);
  const [cursor, setCursor] = useState<number>(0);
  const [boardFen, setBoardFen] = useState<string>(
    initialQueue[0]?.fen ?? TACTICAL_PUZZLES[0]?.fen ?? new Chess().fen(),
  );
  const [phaseStep, setPhaseStep] = useState<1 | 2>(1);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [puzzleDoneState, setPuzzleDoneState] = useState<'playing' | 'solved' | 'failed'>('playing');
  const [celebration, setCelebration] = useState<SolvedCelebration | null>(null);

  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreakInRun, setBestStreakInRun] = useState<number>(0);
  const [livesLeft, setLivesLeft] = useState<number>(3);
  const [skipAvailable, setSkipAvailable] = useState<boolean>(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(180);
  const [missedPuzzles, setMissedPuzzles] = useState<TacticalPuzzleItem[]>([]);
  const [coachMsg, setCoachMsg] = useState<string>(
    initialQueue[0]?.promptVi ?? 'Tìm nước đi chiến thuật sắc bén nhất trên bàn cờ.',
  );

  const stepTimerRef = useRef<number | null>(null);
  const scoreRef = useRef<number>(0);
  scoreRef.current = score;

  const runTokenRef = useRef<{ mode: PuzzleRunMode; token: string; issuedAtMs: number } | null>(
    null,
  );
  const runTokenPromiseRef = useRef<Promise<{ token: string; issuedAtMs: number } | null> | null>(
    null,
  );
  const activeStepMovesRef = useRef<string[]>([]);
  const solvedProofsRef = useRef<PuzzleSolveProofItem[]>([]);
  const submittedTokensRef = useRef<Set<string>>(new Set());
  const failedOrHintedCurrentRef = useRef<boolean>(false);

  const requestFreshRunTicket = useCallback((targetMode: PuzzleRunMode) => {
    runTokenRef.current = null;
    if (targetMode !== 'blitz_3m' && targetMode !== 'survival_3') {
      runTokenPromiseRef.current = null;
      return Promise.resolve(null);
    }
    const p = apiStartPuzzleRun(targetMode)
      .then((res) => {
        const info = { mode: res.mode, token: res.runToken, issuedAtMs: res.issuedAtMs };
        runTokenRef.current = info;
        return { token: res.runToken, issuedAtMs: res.issuedAtMs };
      })
      .catch(() => null);
    runTokenPromiseRef.current = p;
    return p;
  }, []);

  const submitVerifiedProofs = useCallback(
    async (
      targetMode: PuzzleRunMode,
      solvesToSend: PuzzleSolveProofItem[],
      refreshTicketAfter = false,
    ) => {
      if (solvesToSend.length === 0) return;
      const ticket =
        runTokenRef.current && runTokenRef.current.mode === targetMode
          ? { token: runTokenRef.current.token, issuedAtMs: runTokenRef.current.issuedAtMs }
          : await runTokenPromiseRef.current;

      if (!ticket?.token || submittedTokensRef.current.has(ticket.token)) {
        if (refreshTicketAfter) {
          void requestFreshRunTicket(targetMode);
        }
        return;
      }

      submittedTokensRef.current.add(ticket.token);
      if (refreshTicketAfter) {
        void requestFreshRunTicket(targetMode);
      } else {
        runTokenRef.current = null;
      }

      const elapsed = Date.now() - ticket.issuedAtMs;
      const minWait = targetMode === 'themed' ? Math.max(0, 320 - elapsed) : 0;
      if (minWait > 0) {
        await new Promise((r) => window.setTimeout(r, minWait));
      }

      try {
        await apiSubmitPuzzleRun({
          mode: targetMode,
          runToken: ticket.token,
          solves: solvesToSend,
        });
      } catch {
        // Offline / non-blocking fallback
      }
    },
    [requestFreshRunTicket],
  );

  const clearStepTimer = () => {
    if (stepTimerRef.current !== null) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  };

  useEffect(() => () => clearStepTimer(), []);

  const speakCoach = useCallback(
    (text: string) => {
      if (!text || voiceMuted || voiceVolume <= 0.001) return;
      speakVietnamese(text, {
        gender: voiceGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: voiceMuted,
        queueIfSpeaking: false,
      });
    },
    [voiceGender, voiceMuted, voiceRate, voiceVolume],
  );

  const activePuzzle: TacticalPuzzleItem | null = queue[cursor] ?? null;

  const loadPuzzleIntoBoard = useCallback(
    (p: TacticalPuzzleItem | undefined, announce = false) => {
      if (!p) return;
      clearStepTimer();
      activeStepMovesRef.current = [];
      failedOrHintedCurrentRef.current = false;
      setBoardFen(p.fen);
      setPhaseStep(1);
      setLastMoveUci(null);
      setHintLevel(0);
      setPuzzleDoneState('playing');
      setCelebration(null);
      setCoachMsg(p.promptVi);
      if (announce) {
        speakCoach(p.promptVi);
      }
    },
    [speakCoach],
  );

  const finishTimedOrSurvivalRun = useCallback(
    (finalScore: number, runMode: PuzzleRunMode, reasonVi: string) => {
      clearStepTimer();
      setRunStatus('finished');
      playMoveSound('victory');
      setCoachMsg(reasonVi);
      const proofs = [...solvedProofsRef.current];
      solvedProofsRef.current = [];
      if (proofs.length > 0) {
        void submitVerifiedProofs(runMode, proofs, false);
      }
      recordPracticeSession({
        mode: runMode,
        score: finalScore,
        puzzlesSolved: finalScore,
      });
    },
    [recordPracticeSession, submitVerifiedProofs],
  );

  // Blitz 3:00 countdown timer
  useEffect(() => {
    if (mode !== 'blitz_3m' || runStatus !== 'active') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishTimedOrSurvivalRun(
            scoreRef.current,
            'blitz_3m',
            `Hết 3 phút! Bạn giải đúng ${scoreRef.current} thế cờ.`,
          );
          return 0;
        }
        if (prev <= 11) {
          playMoveSound('lowTime');
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishTimedOrSurvivalRun, mode, runStatus]);

  const startRun = (
    targetMode: PuzzleRunMode = mode,
    motifFilter: TacticalMotifCategory | 'all' = selectedMotif,
    customList?: TacticalPuzzleItem[],
    announceFirst = false,
  ) => {
    clearStepTimer();
    stopSpeech();
    const pool =
      customList && customList.length > 0
        ? customList
        : targetMode === 'themed' && motifFilter !== 'all'
          ? TACTICAL_PUZZLES.filter((p) => p.motif === motifFilter)
          : buildProgressiveRunQueue(TACTICAL_PUZZLES);

    const safePool = pool.length > 0 ? pool : TACTICAL_PUZZLES;
    const isMissedReview = Boolean(customList && customList.length > 0);
    setMode(targetMode);
    setReviewingMissedOnly(isMissedReview);
    solvedProofsRef.current = [];
    activeStepMovesRef.current = [];
    if (!isMissedReview) {
      void requestFreshRunTicket(targetMode);
    } else {
      runTokenRef.current = null;
    }
    setQueue(safePool);
    setCursor(0);
    setScore(0);
    setStreak(0);
    setBestStreakInRun(0);
    setLivesLeft(3);
    setSkipAvailable(true);
    setSecondsLeft(180);
    if (!customList) {
      setMissedPuzzles([]);
    }
    setRunStatus('active');
    if (targetMode !== 'themed') {
      playMoveSound('gameStart');
    }
    loadPuzzleIntoBoard(safePool[0], announceFirst);
  };

  const advanceToNextPuzzle = useCallback(
    (currentQueue: TacticalPuzzleItem[], currentIdx: number, currentMode: PuzzleRunMode) => {
      const nextIdx = currentIdx + 1;
      if (nextIdx >= currentQueue.length) {
        if (currentMode === 'themed') {
          setCursor(0);
          loadPuzzleIntoBoard(currentQueue[0], false);
        } else {
          finishTimedOrSurvivalRun(
            scoreRef.current,
            currentMode,
            `Xuất sắc! Bạn đã vượt qua toàn bộ ${currentQueue.length} thế cờ với ${scoreRef.current} điểm!`,
          );
        }
        return;
      }
      setCursor(nextIdx);
      loadPuzzleIntoBoard(currentQueue[nextIdx], false);
    },
    [finishTimedOrSurvivalRun, loadPuzzleIntoBoard],
  );

  const handleBoardAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (runStatus !== 'active' || !activePuzzle || puzzleDoneState !== 'playing') return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const expectedList =
      phaseStep === 1
        ? activePuzzle.solutionUci
        : (activePuzzle.secondSolutionUci ?? []);
    const isCorrect = expectedList.some(
      (sol) =>
        sol.toLowerCase() === uci.toLowerCase() ||
        (sol.length === 4 && sol === `${from}${to}`),
    );

    if (!isCorrect) {
      playMoveSound('wrong');
      setStreak(0);

      if (mode === 'themed') {
        failedOrHintedCurrentRef.current = true;
        setCoachMsg('Chưa phải nước tối ưu — hãy thử lại hoặc bấm "Gợi ý" bên dưới.');
        if (!reviewingMissedOnly) {
          setMissedPuzzles((prev) =>
            prev.some((x) => x.id === activePuzzle.id) ? prev : [...prev, activePuzzle],
          );
        }
        return;
      }

      setPuzzleDoneState('failed');
      setHintLevel(2);
      setMissedPuzzles((prev) =>
        prev.some((x) => x.id === activePuzzle.id) ? prev : [...prev, activePuzzle],
      );
      const nextLives = livesLeft - 1;
      setLivesLeft(nextLives);
      setCoachMsg(`Đáp án đúng: ${activePuzzle.explanationVi}`);

      if (mode === 'survival_3' && nextLives <= 0) {
        stepTimerRef.current = window.setTimeout(() => {
          finishTimedOrSurvivalRun(
            scoreRef.current,
            'survival_3',
            `Kết thúc lượt Sinh Tồn với ${scoreRef.current} câu giải đúng.`,
          );
        }, 700);
        return;
      }

      stepTimerRef.current = window.setTimeout(() => {
        advanceToNextPuzzle(queue, cursor, mode);
      }, 650);
      return;
    }

    const c = new Chess(boardFen);
    const matchedUci =
      expectedList.find((sol) => sol.toLowerCase() === uci.toLowerCase()) ?? expectedList[0];
    const moved = applyUciMove(c, matchedUci);
    if (!moved) return;

    setBoardFen(c.fen());
    setLastMoveUci(matchedUci);
    setHintLevel(0);
    activeStepMovesRef.current =
      phaseStep === 1 ? [matchedUci] : [...activeStepMovesRef.current, matchedUci];

    if (
      phaseStep === 1 &&
      activePuzzle.opponentReplyUci &&
      activePuzzle.secondSolutionUci &&
      activePuzzle.secondSolutionUci.length > 0
    ) {
      playMoveSound('move');
      setCoachMsg('Nước 1 chính xác! Đối phương vừa đỡ — hãy đi tiếp nước kết liễu!');
      clearStepTimer();
      stepTimerRef.current = window.setTimeout(() => {
        const afterReply = new Chess(c.fen());
        const oppMoved = applyUciMove(afterReply, activePuzzle.opponentReplyUci!);
        if (oppMoved) {
          playMoveSound(oppMoved.captured ? 'capture' : 'move');
          setBoardFen(afterReply.fen());
          setLastMoveUci(activePuzzle.opponentReplyUci!);
          setPhaseStep(2);
        }
      }, 340);
      return;
    }

    const nextScore = score + 1;
    const nextStreak = streak + 1;
    setScore(nextScore);
    setStreak(nextStreak);
    setBestStreakInRun((prev) => Math.max(prev, nextStreak));
    setPuzzleDoneState('solved');
    playStreakChime(nextStreak);
    setCelebration({
      targetSquare: to,
      xpGain: mode === 'themed' ? 5 : undefined,
      badgeKind: nextStreak >= 5 ? 'brilliant' : undefined,
      labelVi: nextStreak >= 3 ? `Combo x${nextStreak}!` : 'Chính xác!',
    });
    setCoachMsg(activePuzzle.explanationVi);

    const completedProof: PuzzleSolveProofItem = {
      puzzleId: activePuzzle.id,
      movesUci: [...activeStepMovesRef.current],
    };
    activeStepMovesRef.current = [];

    if (!reviewingMissedOnly && (mode === 'blitz_3m' || mode === 'survival_3')) {
      if (!solvedProofsRef.current.some((x) => x.puzzleId === completedProof.puzzleId)) {
        solvedProofsRef.current.push(completedProof);
      }
    }

    if (mode === 'themed') {
      speakCoach(activePuzzle.explanationVi);
      recordPracticeSession({
        mode: 'themed',
        score: 2,
        puzzlesSolved: 1,
      });
      return;
    }

    clearStepTimer();
    stepTimerRef.current = window.setTimeout(() => {
      advanceToNextPuzzle(queue, cursor, mode);
    }, 420);
  };

  const activeSolutionUci = useMemo(() => {
    if (!activePuzzle) return null;
    const list =
      phaseStep === 1
        ? activePuzzle.solutionUci
        : (activePuzzle.secondSolutionUci ?? activePuzzle.solutionUci);
    return list[0] ?? null;
  }, [activePuzzle, phaseStep]);

  const boardArrows = useMemo<BoardArrowAnnotation[]>(() => {
    if (!activeSolutionUci || hintLevel < 2) return [];
    const parsed = parseUciMove(activeSolutionUci);
    if (!parsed) return [];
    return [
      {
        from: parsed.from,
        to: parsed.to,
        color: puzzleDoneState === 'failed' ? 'red' : 'green',
        isKnightL: isKnightJumpGeometry(parsed.from, parsed.to),
      },
    ];
  }, [activeSolutionUci, hintLevel, puzzleDoneState]);

  const hintPieceSquare = useMemo(() => {
    if (!activeSolutionUci || hintLevel < 1 || puzzleDoneState !== 'playing') return null;
    return activeSolutionUci.slice(0, 2);
  }, [activeSolutionUci, hintLevel, puzzleDoneState]);

  const orientation: 'white' | 'black' =
    activePuzzle?.sideToMove === 'b' ? 'black' : 'white';
  const sideLabelVi = activePuzzle?.sideToMove === 'b' ? 'Quân Đen đi' : 'Quân Trắng đi';

  const handleSelectMode = (nextMode: PuzzleRunMode) => {
    if (nextMode === mode && runStatus !== 'finished') return;
    if (runStatus === 'active' && mode !== 'themed' && solvedProofsRef.current.length > 0) {
      const pending = [...solvedProofsRef.current];
      solvedProofsRef.current = [];
      void submitVerifiedProofs(mode, pending, false);
    }
    clearStepTimer();
    stopSpeech();
    setMode(nextMode);
    if (nextMode === 'themed') {
      startRun('themed', selectedMotif, undefined, false);
    } else {
      setRunStatus('idle');
      setPuzzleDoneState('playing');
      setHintLevel(0);
      setCelebration(null);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
      {/* Left: Chess Board */}
      <div className="flex flex-col items-center">
        {/* Clean Minimal Board Top Bar */}
        <div className="mb-1.5 flex w-full items-center justify-between gap-2 px-1 text-xs font-bold text-[#EBEBEB]">
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#383632] bg-[#21201D] px-2.5 py-1 text-xs font-extrabold text-white">
              <SideColorChip side={activePuzzle?.sideToMove === 'b' ? 'b' : 'w'} />
              <span>{sideLabelVi}</span>
            </span>
            {activePuzzle && runStatus === 'active' && (
              <span className="font-mono text-xs font-bold text-[#9E9B95]">
                ~{activePuzzle.difficultyElo} Elo
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {streak >= 2 && runStatus === 'active' && (
              <span
                data-testid="puzzle-combo-badge"
                className="inline-flex items-center gap-1 rounded-full border border-[#FFA459]/45 bg-[#2A1C13] px-2.5 py-0.5 font-mono text-[11px] font-black text-white"
              >
                <GameIcon name="flame" className="h-3.5 w-3.5 text-[#FFA459]" />
                <span>x{streak}</span>
              </span>
            )}
            <CapturedMaterialStrip
              fen={boardFen}
              side={orientation === 'white' ? 'w' : 'b'}
              className="hidden sm:inline-flex"
            />
          </div>
        </div>

        {/* Interactive Board with Clear Overlay When Timed/Survival Mode Awaits Start */}
        <div className="relative">
          <InteractiveBoard
            fen={boardFen}
            orientation={orientation}
            interactive={runStatus === 'active' && puzzleDoneState === 'playing'}
            lastMoveUci={lastMoveUci}
            arrows={boardArrows}
            hintPieceSquare={hintPieceSquare}
            solvedCelebration={celebration}
            onAttemptMove={handleBoardAttemptMove}
            disableAutoResetSpawn={mode === 'blitz_3m' && runStatus === 'active'}
            useViewportSizing
          />

          {runStatus === 'idle' && mode !== 'themed' && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-[#12110F]/65 backdrop-blur-[2px]">
              <div className="mx-4 max-w-xs rounded-2xl border border-[#3E3B36] bg-[#21201D]/95 p-5 text-center shadow-2xl space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#81B64C]/35 bg-[#283020] text-[#9FD367]">
                  {mode === 'blitz_3m' ? (
                    <Zap className="h-5 w-5 text-[#F5C563]" />
                  ) : (
                    <HeartLifeIcon className="h-5 w-5 text-[#FA412D]" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {mode === 'blitz_3m' ? 'Đua Tốc Độ 3 Phút' : 'Sinh Tồn 3 Mạng'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#A7A6A2]">
                    {mode === 'blitz_3m'
                      ? 'Nhấn Bắt đầu để mở bàn cờ và tính giờ 3:00.'
                      : 'Nhấn Bắt đầu để mở bàn cờ — tối đa 3 lần đi sai.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startRun(mode)}
                  className="btn-chess-primary w-full py-2.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Bắt đầu ngay</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-1.5 flex w-full items-center justify-between px-1 text-xs font-semibold text-[#9E9B95]">
          <span>
            {activePuzzle ? `${ SHORT_MOTIF_LABELS[activePuzzle.motif] ?? activePuzzle.motifLabelVi }` : 'Chiến thuật'}
          </span>
          {activePuzzle && (
            <button
              type="button"
              onClick={() =>
                onPlayPositionVsBot({
                  fen: activePuzzle.fen,
                  labelVi: `Thế cờ · ${activePuzzle.titleVi}`,
                  playerColor: activePuzzle.sideToMove,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#34322F] bg-[#21201D] px-2.5 py-1 text-[11px] font-bold text-[#C8C6C1] transition hover:border-[#81B64C] hover:text-white"
            >
              <GameIcon name="crossed-swords" className="h-3.5 w-3.5 text-[#81B64C]" />
              <span>Đánh tiếp với Bot</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Clean, Direct Chess.com-Style Puzzle Control Panel */}
      <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height chess-side-panel lg:my-8 overflow-hidden">
        {/* 1. Compact Header + 3-Mode Switcher */}
        <div className="border-b border-[#32302C] bg-[#201E1B] px-3.5 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <PuzzleKnightIcon className="h-4 w-4 text-[#81B64C]" />
              <span>Giải Thế Cờ</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleVoiceMute}
                title={voiceMuted ? 'Bật giọng giảng giải' : 'Tắt giọng giảng giải'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#34322F] bg-[#181715] text-[#A7A6A2] transition hover:text-white"
              >
                {voiceMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-[#8E8C88]" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-[#81B64C]" />
                )}
              </button>

              {onOpenLeaderboard && (
                <button
                  type="button"
                  data-testid="tactical-open-leaderboard-btn"
                  onClick={async () => {
                    if (
                      runStatus === 'active' &&
                      mode !== 'themed' &&
                      solvedProofsRef.current.length > 0
                    ) {
                      const pending = [...solvedProofsRef.current];
                      solvedProofsRef.current = [];
                      clearStepTimer();
                      setRunStatus('finished');
                      await submitVerifiedProofs(mode, pending, false);
                    }
                    onOpenLeaderboard();
                  }}
                  title="Xem Bảng Xếp Hạng Ngày / Tháng / Tổng"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#383632] bg-[#181715] px-2.5 py-1 text-[11px] font-extrabold text-[#EBEBEB] transition hover:border-[#81B64C] hover:text-white"
                >
                  <RatingTrophyIcon className="h-3.5 w-3.5 text-[#F5C563]" />
                  <span>BXH</span>
                </button>
              )}
            </div>
          </div>

          {/* 3 Clean Mode Buttons */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#32302C] bg-[#181715] p-1">
            <button
              type="button"
              data-testid="puzzle-mode-themed"
              onClick={() => handleSelectMode('themed')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                mode === 'themed'
                  ? 'bg-[#81B64C] text-[#141E0D] shadow-sm'
                  : 'text-[#A7A6A2] hover:text-white'
              }`}
            >
              <PuzzleKnightIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Giải Tự Do</span>
            </button>

            <button
              type="button"
              data-testid="puzzle-mode-blitz_3m"
              onClick={() => handleSelectMode('blitz_3m')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                mode === 'blitz_3m'
                  ? 'bg-[#81B64C] text-[#141E0D] shadow-sm'
                  : 'text-[#A7A6A2] hover:text-white'
              }`}
            >
              <Zap
                className={`h-3.5 w-3.5 shrink-0 ${
                  mode === 'blitz_3m' ? 'text-[#141E0D]' : 'text-[#F5C563]'
                }`}
              />
              <span>Đua 3 Phút</span>
            </button>

            <button
              type="button"
              data-testid="puzzle-mode-survival_3"
              onClick={() => handleSelectMode('survival_3')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                mode === 'survival_3'
                  ? 'bg-[#81B64C] text-[#141E0D] shadow-sm'
                  : 'text-[#A7A6A2] hover:text-white'
              }`}
            >
              <HeartLifeIcon
                className={`h-3.5 w-3.5 shrink-0 ${
                  mode === 'survival_3' ? 'text-[#141E0D]' : 'text-[#FA412D]'
                }`}
              />
              <span>Sinh Tồn</span>
            </button>
          </div>
        </div>

        {/* 2. Focused Body */}
        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5 min-h-0 overflow-y-auto">
          {runStatus === 'idle' && mode !== 'themed' ? (
            /* Clean Single Pre-Start Screen for Blitz / Survival (Zero redundant 0/3:00/x0 boxes!) */
            <div className="my-auto rounded-xl border border-[#363430] bg-[#1E1D1A] p-5 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F5C563]/30 bg-[#2A2419]">
                {mode === 'blitz_3m' ? (
                  <Zap className="h-7 w-7 text-[#F5C563]" />
                ) : (
                  <HeartLifeIcon className="h-7 w-7 text-[#FA412D]" />
                )}
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-black text-white">
                  {mode === 'blitz_3m' ? 'Đua Tốc Độ 3 Phút' : 'Sinh Tồn 3 Mạng'}
                </h3>
                <p className="text-xs leading-relaxed text-[#A7A6A2]">
                  {mode === 'blitz_3m'
                    ? 'Giải đúng càng nhiều thế cờ càng tốt trong 3 phút. Độ khó tăng dần từ dễ đến cao thủ.'
                    : 'Không giới hạn thời gian suy nghĩ. Bạn có 3 mạng và 1 quyền Bỏ qua cứu nguy.'}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 rounded-lg border border-[#32302C] bg-[#161513] px-3 py-1.5 text-xs font-bold text-[#D4D2CE]">
                <span>Kỷ lục của bạn:</span>
                <span className="font-mono font-black text-[#F5C563]">
                  {mode === 'blitz_3m' ? (user?.puzzleBestBlitz ?? 0) : (user?.puzzleBestSurvival ?? 0)}{' '}
                  câu
                </span>
              </div>

              <button
                type="button"
                data-testid="start-puzzle-rush-btn"
                onClick={() => startRun(mode)}
                className="btn-chess-primary w-full py-3 text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {mode === 'blitz_3m' ? 'Bắt đầu Đua 3 Phút' : 'Bắt đầu Sinh Tồn'}
                </span>
              </button>
            </div>
          ) : runStatus === 'finished' ? (
            /* Post-Run Result Summary */
            <div
              data-testid="puzzle-run-summary"
              className="my-auto rounded-xl border border-[#81B64C]/55 bg-[#22291D] p-5 space-y-4 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#81B64C]/20 text-[#F5C563]">
                <RatingTrophyIcon className="h-6 w-6" />
              </div>

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#9FD367]">
                  Hoàn thành lượt đấu
                </div>
                <div className="mt-1 font-mono text-3xl font-black text-white">
                  {score} <span className="text-base font-bold text-[#A7A6A2]">câu đúng</span>
                </div>
                <p className="mt-1 text-xs text-[#C8C6C1]">
                  Chuỗi liên tiếp cao nhất: <strong className="text-[#F5C563]">x{bestStreakInRun}</strong> ·{' '}
                  <strong className="text-[#9FD367]">
                    +{score > 0 ? Math.min(35, Math.max(5, score * 3)) : 0} XP
                  </strong>
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => startRun(mode)}
                  className="btn-chess-primary w-full py-2.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Chơi lượt mới</span>
                </button>

                {missedPuzzles.length > 0 && (
                  <button
                    type="button"
                    data-testid="retry-missed-puzzles-btn"
                    onClick={() => startRun('themed', 'all', missedPuzzles)}
                    className="btn-chess-secondary w-full py-2 text-xs text-[#FFE29A]"
                  >
                    <span>Ôn lại {missedPuzzles.length} câu vừa sai</span>
                  </button>
                )}

                {onOpenLeaderboard && (
                  <button
                    type="button"
                    data-testid="summary-open-leaderboard-btn"
                    onClick={onOpenLeaderboard}
                    className="btn-chess-secondary w-full py-2 text-xs text-[#D4D2CE]"
                  >
                    <RatingTrophyIcon className="h-3.5 w-3.5 text-[#F5C563]" />
                    <span>Xem Bảng Xếp Hạng</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Active Solving View (Direct, Uncluttered, Self-Explanatory) */
            <div className="flex flex-1 flex-col justify-between gap-3">
              <div className="space-y-3">
                {/* Clear Turn & Status Banner (Tells user immediately what to do on the board) */}
                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    puzzleDoneState === 'solved'
                      ? 'border-[#81B64C]/60 bg-[#222B1D]'
                      : puzzleDoneState === 'failed'
                        ? 'border-[#EF4444]/50 bg-[#2B1D1D]'
                        : 'border-[#383632] bg-[#1E1D1A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {puzzleDoneState === 'solved' ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#81B64C]" />
                      ) : puzzleDoneState === 'failed' ? (
                        <XCircle className="h-5 w-5 shrink-0 text-[#EF4444]" />
                      ) : (
                        <SideColorChip side={activePuzzle?.sideToMove === 'b' ? 'b' : 'w'} />
                      )}
                      <span className="text-sm font-black text-white">
                        {puzzleDoneState === 'solved'
                          ? 'Chính xác!'
                          : puzzleDoneState === 'failed'
                            ? 'Chưa chính xác'
                            : phaseStep === 2
                              ? 'Bước 2: Đi nước kết liễu!'
                              : `${sideLabelVi} — Tìm nước tốt nhất`}
                      </span>
                    </div>

                    {activePuzzle && (
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-extrabold"
                        style={{
                          backgroundColor: `${TACTICAL_MOTIF_META[activePuzzle.motif].accentHex}22`,
                          color: TACTICAL_MOTIF_META[activePuzzle.motif].accentHex,
                        }}
                      >
                        {SHORT_MOTIF_LABELS[activePuzzle.motif] ?? activePuzzle.motifLabelVi}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[#C8C6C1]">{coachMsg}</p>
                </div>

                {/* Live HUD for Blitz / Survival, OR Clean Topic Filter for Giải Tự Do */}
                {mode !== 'themed' ? (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-[#34322F] bg-[#1C1B18] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Đã giải</div>
                      <div
                        data-testid="puzzle-score-value"
                        className="mt-0.5 font-mono text-2xl font-black text-[#81B64C]"
                      >
                        {score}
                      </div>
                    </div>

                    {mode === 'blitz_3m' ? (
                      <div className="rounded-xl border border-[#34322F] bg-[#1C1B18] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Thời gian</div>
                        <div
                          className={`mt-0.5 font-mono text-2xl font-black tabular-nums ${
                            secondsLeft <= 15 ? 'animate-pulse text-[#FA412D]' : 'text-white'
                          }`}
                        >
                          {formatSecMmSs(secondsLeft)}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#34322F] bg-[#1C1B18] p-2.5">
                        <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Mạng</div>
                        <div className="mt-2 flex items-center justify-center gap-1.5">
                          {[0, 1, 2].map((idx) => (
                            <HeartLifeIcon
                              key={idx}
                              className={`h-4 w-4 transition-colors ${
                                idx < livesLeft ? 'text-[#FA412D]' : 'text-[#3F3D39]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#34322F] bg-[#1C1B18] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Chuỗi</div>
                      <div className="mt-0.5 font-mono text-2xl font-black text-[#F5C563]">
                        x{bestStreakInRun}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-xl border border-[#34322F] bg-[#1C1B18] px-3 py-2 text-xs">
                      <span className="font-semibold text-[#9E9B95]">
                        {reviewingMissedOnly
                          ? `Ôn câu sai (${cursor + 1}/${queue.length})`
                          : `Câu ${cursor + 1}/${queue.length}`}
                      </span>
                      <span className="font-mono font-bold text-[#EBEBEB]">
                        Đúng:{' '}
                        <strong data-testid="puzzle-score-value" className="text-[#81B64C]">
                          {score}
                        </strong>
                        {streak >= 2 && (
                          <span className="ml-2 text-[#F5C563]">· Combo x{streak}</span>
                        )}
                      </span>
                    </div>

                    {/* Clean Compact Motif Chips */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[#9E9B95]">Chủ đề đòn đánh</div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMotif('all');
                            startRun('themed', 'all');
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            selectedMotif === 'all' && !reviewingMissedOnly
                              ? 'border-[#81B64C] bg-[#2D3526] text-white'
                              : 'border-[#34322F] bg-[#1C1B18] text-[#9E9B95] hover:text-white'
                          }`}
                        >
                          Ngẫu nhiên ({TACTICAL_PUZZLES.length})
                        </button>
                        {(Object.keys(TACTICAL_MOTIF_META) as TacticalMotifCategory[]).map(
                          (mKey) => {
                            const active = selectedMotif === mKey && !reviewingMissedOnly;
                            return (
                              <button
                                key={mKey}
                                type="button"
                                data-testid={`motif-filter-${mKey}`}
                                onClick={() => {
                                  setSelectedMotif(mKey);
                                  startRun('themed', mKey);
                                }}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                  active
                                    ? 'border-[#81B64C] bg-[#2D3526] text-white'
                                    : 'border-[#34322F] bg-[#1C1B18] text-[#9E9B95] hover:text-white'
                                }`}
                              >
                                {SHORT_MOTIF_LABELS[mKey]}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Action Controls */}
              {mode === 'themed' && activePuzzle ? (
                <div className="pt-1">
                  {puzzleDoneState === 'playing' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="themed-puzzle-hint-btn"
                        onClick={() => {
                          failedOrHintedCurrentRef.current = true;
                          const next = hintLevel === 0 ? 1 : 2;
                          setHintLevel(next);
                          const msg =
                            next === 1 ? activePuzzle.hintPieceVi : activePuzzle.hintVi;
                          setCoachMsg(msg);
                          speakCoach(msg);
                        }}
                        className="btn-chess-secondary py-2.5 text-xs text-[#FFE29A]"
                      >
                        <Lightbulb className="h-3.5 w-3.5 text-[#F5C563]" />
                        <span>{hintLevel === 0 ? 'Gợi ý quân đi' : 'Xem đáp án'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="themed-skip-puzzle-btn"
                        onClick={() => advanceToNextPuzzle(queue, cursor, 'themed')}
                        className="btn-chess-secondary py-2.5 text-xs text-[#C8C6C1]"
                      >
                        <span>Câu khác</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="themed-next-puzzle-btn"
                      onClick={() => advanceToNextPuzzle(queue, cursor, 'themed')}
                      className="btn-chess-primary w-full py-2.5 text-xs"
                    >
                      <span>Câu tiếp theo</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {mode === 'survival_3' && skipAvailable && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkipAvailable(false);
                        playMoveSound('move');
                        advanceToNextPuzzle(queue, cursor, 'survival_3');
                      }}
                      className="btn-chess-secondary w-full py-2 text-xs text-[#FFE29A]"
                    >
                      <SkipForward className="h-3.5 w-3.5 text-[#F5C563]" />
                      <span>Bỏ qua câu này (còn 1 lượt)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      finishTimedOrSurvivalRun(
                        score,
                        mode,
                        `Đã kết thúc lượt đấu với ${score} câu giải đúng.`,
                      )
                    }
                    className="w-full rounded-lg border border-[#383632] bg-[#1C1B18] py-2 text-xs font-bold text-[#C8C6C1] transition hover:border-[#EF4444]/50 hover:text-white"
                  >
                    Kết thúc lượt & Lưu điểm
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
